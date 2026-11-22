import {
  PDF_MUTED,
  PDF_NAVY,
  PDF_TEXT,
  drawPdfFooter,
  drawPdfLetterhead,
} from "@/lib/pdf-letterhead";
import {
  formatBookingDate,
  formatFacilitiesReport,
  formatInCharge,
  formatRoomLabel,
  PROGRAM_LABELS,
  type ClassroomProgram,
  type WeekendBookingsResponse,
} from "@/lib/classroom";

export type WeekendReportRow = {
  date: string;
  time: string;
  room: string;
  department: string;
  programme: string;
  inCharge: string;
  facilities: string;
  status: string;
};

function programLabel(program: ClassroomProgram | string | undefined) {
  if (!program) return "—";
  return PROGRAM_LABELS[program as ClassroomProgram] ?? program;
}

/** Flatten confirmed weekend bookings into report rows (one row per room on multi-room). */
export function buildWeekendReportRows(
  data: WeekendBookingsResponse,
): WeekendReportRow[] {
  const rows: WeekendReportRow[] = [];
  const sorted = [...data.bookings]
    .filter((b) => b.status === "CONFIRMED")
    .sort((a, b) => {
      const d = a.date.slice(0, 10).localeCompare(b.date.slice(0, 10));
      if (d !== 0) return d;
      return a.startTime.localeCompare(b.startTime);
    });

  for (const booking of sorted) {
    const date = booking.date.slice(0, 10);
    const rooms =
      booking.rooms.length > 0
        ? booking.rooms.map((r) => formatRoomLabel(r.room))
        : ["—"];
    const facilities = formatFacilitiesReport(
      booking.facilities,
      booking.facilitiesOther,
      booking.generatorReason,
    );
    const inCharge = formatInCharge(booking);
    const programme = programLabel(booking.program);

    for (const room of rooms) {
      rows.push({
        date,
        time: `${booking.startTime}–${booking.endTime}`,
        room,
        department: booking.department.name,
        programme,
        inCharge,
        facilities,
        status: "Confirmed",
      });
    }
  }
  return rows;
}

export function weekendReportBasename(saturdayISO: string) {
  const day = saturdayISO.slice(0, 10);
  return `Weekend-Classrooms-${day}`;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const REPORT_HEADERS = [
  "Date",
  "Time",
  "Room",
  "Department",
  "Programme",
  "In charge / Lecturer",
  "Facilities",
  "Status",
] as const;

export async function downloadWeekendClassroomPdf(input: {
  data: WeekendBookingsResponse;
  logoUrl?: string | null;
}) {
  const rows = buildWeekendReportRows(input.data);
  const [{ jsPDF }, autoTableModule] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const autoTable = autoTableModule.default;
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const generated = new Date().toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const contentY = await drawPdfLetterhead(doc, {
    title: "Weekend Classroom Bookings",
    dateLine: `Generated ${generated}`,
    logoUrl: input.logoUrl,
  });

  doc.setTextColor(...PDF_TEXT);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(
    `Weekend: ${formatBookingDate(input.data.saturday)} – ${formatBookingDate(input.data.sunday)}`,
    14,
    contentY,
  );
  doc.setFontSize(8);
  doc.setTextColor(...PDF_MUTED);
  doc.text(
    `${rows.length} confirmed booking row${rows.length === 1 ? "" : "s"} (Sat + Sun)`,
    14,
    contentY + 6,
  );

  autoTable(doc, {
    startY: contentY + 10,
    head: [REPORT_HEADERS as unknown as string[]],
    body:
      rows.length > 0
        ? rows.map((row) => [
            row.date,
            row.time,
            row.room,
            row.department,
            row.programme,
            row.inCharge,
            row.facilities,
            row.status,
          ])
        : [["No confirmed bookings", "—", "—", "—", "—", "—", "—", "—"]],
    styles: {
      font: "helvetica",
      fontSize: 7.5,
      cellPadding: 2.2,
      textColor: PDF_TEXT,
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      overflow: "linebreak",
    },
    headStyles: {
      fillColor: PDF_NAVY,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 7.5,
    },
    columnStyles: {
      0: { cellWidth: 22 },
      1: { cellWidth: 22 },
      2: { cellWidth: 36 },
      3: { cellWidth: 32 },
      4: { cellWidth: 20 },
      5: { cellWidth: 36 },
      6: { cellWidth: 50 },
      7: { cellWidth: 20 },
    },
    alternateRowStyles: { fillColor: [240, 243, 255] },
    margin: { left: 14, right: 14 },
    didDrawPage: (data) => {
      drawPdfFooter(doc, {
        leftText: "SCOT Campus  ·  Weekend Classroom Bookings",
        page: doc.getNumberOfPages(),
        marginX: data.settings.margin.left,
      });
    },
  });

  doc.save(`${weekendReportBasename(input.data.saturday)}.pdf`);
}

export async function downloadWeekendClassroomExcel(input: {
  data: WeekendBookingsResponse;
}) {
  const rows = buildWeekendReportRows(input.data);
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "SCOT Campus ERP";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Weekend Classrooms", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  sheet.columns = [
    { header: "Date", key: "date", width: 14 },
    { header: "Time", key: "time", width: 14 },
    { header: "Room", key: "room", width: 28 },
    { header: "Department", key: "department", width: 22 },
    { header: "Programme", key: "programme", width: 12 },
    { header: "In charge / Lecturer", key: "inCharge", width: 26 },
    { header: "Facilities", key: "facilities", width: 40 },
    { header: "Status", key: "status", width: 12 },
  ];

  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
  header.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF071B3C" },
  };
  header.alignment = { vertical: "middle" };

  if (rows.length === 0) {
    sheet.addRow({
      date: "No confirmed bookings",
      time: "—",
      room: "—",
      department: "—",
      programme: "—",
      inCharge: "—",
      facilities: "—",
      status: "—",
    });
  } else {
    for (const row of rows) sheet.addRow(row);
  }

  sheet.eachRow((row, index) => {
    if (index === 1) return;
    row.alignment = { vertical: "middle", wrapText: true };
    if (index % 2 === 0) {
      row.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFF0F3FF" },
      };
    }
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  triggerBlobDownload(blob, `${weekendReportBasename(input.data.saturday)}.xlsx`);
}
