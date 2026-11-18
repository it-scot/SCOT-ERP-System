import {
  PDF_MUTED,
  PDF_NAVY,
  PDF_TEXT,
  drawPdfFooter,
  drawPdfLetterhead,
} from "@/lib/pdf-letterhead";
import {
  formatBookingDate,
  formatRoomLabel,
  type WeekendBookingsResponse,
} from "@/lib/classroom";

export type WeekendReportRow = {
  date: string;
  day: "Saturday" | "Sunday";
  time: string;
  room: string;
  department: string;
  bookedBy: string;
  status: string;
};

function dayLabel(iso: string, saturday: string, sunday: string): "Saturday" | "Sunday" {
  const key = iso.slice(0, 10);
  if (key === saturday) return "Saturday";
  if (key === sunday) return "Sunday";
  const dow = new Date(`${key}T12:00:00Z`).getUTCDay();
  return dow === 6 ? "Saturday" : "Sunday";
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
    const day = dayLabel(date, data.saturday, data.sunday);
    const rooms =
      booking.rooms.length > 0
        ? booking.rooms.map((r) => formatRoomLabel(r.room))
        : ["—"];
    for (const room of rooms) {
      rows.push({
        date,
        day,
        time: `${booking.startTime}–${booking.endTime}`,
        room,
        department: booking.department.name,
        bookedBy: booking.booker.fullName,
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
    head: [["Date", "Day", "Time", "Room", "Department", "Booked by", "Status"]],
    body:
      rows.length > 0
        ? rows.map((row) => [
            row.date,
            row.day,
            row.time,
            row.room,
            row.department,
            row.bookedBy,
            row.status,
          ])
        : [["No confirmed bookings", "—", "—", "—", "—", "—", "—"]],
    styles: {
      font: "helvetica",
      fontSize: 8.5,
      cellPadding: 2.4,
      textColor: PDF_TEXT,
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: PDF_NAVY,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8.5,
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
    { header: "Day", key: "day", width: 12 },
    { header: "Time", key: "time", width: 14 },
    { header: "Room", key: "room", width: 28 },
    { header: "Department", key: "department", width: 22 },
    { header: "Booked by", key: "bookedBy", width: 24 },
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
      day: "—",
      time: "—",
      room: "—",
      department: "—",
      bookedBy: "—",
      status: "—",
    });
  } else {
    for (const row of rows) sheet.addRow(row);
  }

  sheet.eachRow((row, index) => {
    if (index === 1) return;
    row.alignment = { vertical: "middle" };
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
