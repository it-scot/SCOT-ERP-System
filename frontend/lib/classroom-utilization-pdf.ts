import {
  formatBookingDate,
  type ClassroomUtilizationReport,
} from "@/lib/classroom";
import { buildPdfFilename } from "@/lib/pdf-filename";
import {
  PDF_MUTED,
  PDF_NAVY,
  PDF_TEXT,
  drawPdfFooter,
  drawPdfLetterhead,
} from "@/lib/pdf-letterhead";

function roomLabel(row: { building: string; name: string }) {
  return `${row.building} · ${row.name}`;
}

type DocWithTable = {
  lastAutoTable?: { finalY: number };
};

export async function downloadClassroomUtilizationPdf(
  report: ClassroomUtilizationReport,
  options?: { logoUrl?: string | null },
) {
  const [{ jsPDF }, autoTableModule] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const autoTable = autoTableModule.default;
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const generated = new Date().toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  let cursor = await drawPdfLetterhead(doc, {
    title: "Classroom Utilization Report",
    dateLine: `Generated ${generated}`,
    logoUrl: options?.logoUrl,
  });

  doc.setTextColor(...PDF_TEXT);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(
    `Range: ${formatBookingDate(report.from)} – ${formatBookingDate(report.to)} (${report.dayCount} day${report.dayCount === 1 ? "" : "s"})`,
    14,
    cursor,
  );
  doc.setTextColor(...PDF_MUTED);
  doc.setFontSize(9);
  doc.text(
    `Available window: 08:00–18:00 (${report.hoursPerDay}h / room / day)`,
    14,
    cursor + 5,
  );
  cursor += 12;

  doc.setTextColor(...PDF_TEXT);
  doc.setFontSize(10);
  const s = report.summary;
  doc.text(
    `Overall utilization: ${s.utilizationPct}%  ·  Booked ${s.bookedHours}h / ${s.availableHours}h  ·  ${s.bookingCount} bookings  ·  ${s.roomCount} rooms`,
    14,
    cursor,
  );
  if (s.peakHourLabel) {
    doc.text(`Peak hour: ${s.peakHourLabel}`, 14, cursor + 5);
    cursor += 11;
  } else {
    cursor += 8;
  }

  const tableTheme = {
    styles: {
      font: "helvetica",
      fontSize: 8,
      cellPadding: 2,
      textColor: PDF_TEXT,
      lineColor: [226, 232, 240] as [number, number, number],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: PDF_NAVY,
      textColor: [255, 255, 255] as [number, number, number],
      fontStyle: "bold" as const,
      fontSize: 8,
    },
    alternateRowStyles: {
      fillColor: [240, 243, 255] as [number, number, number],
    },
    margin: { left: 14, right: 14 },
    didDrawPage: (data: { settings: { margin: { left: number } } }) => {
      drawPdfFooter(doc, {
        leftText: "SCOT Campus  ·  Classroom Utilization",
        page: doc.getNumberOfPages(),
        marginX: data.settings.margin.left,
      });
    },
  };

  autoTable(doc, {
    ...tableTheme,
    startY: cursor,
    head: [["Room", "Booked h", "Available h", "Util %", "Bookings"]],
    body: report.rooms.map((r) => [
      roomLabel(r),
      String(r.bookedHours),
      String(r.availableHours),
      `${r.utilizationPct}%`,
      String(r.bookingCount),
    ]),
  });

  cursor = ((doc as unknown as DocWithTable).lastAutoTable?.finalY ?? cursor) + 8;

  if (report.departments.length > 0) {
    if (cursor > 250) {
      doc.addPage();
      cursor = 20;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...PDF_NAVY);
    doc.text("By department", 14, cursor);
    cursor += 4;
    autoTable(doc, {
      ...tableTheme,
      startY: cursor,
      head: [["Department", "Booked h", "Share %", "Bookings"]],
      body: report.departments.map((d) => [
        d.name,
        String(d.bookedHours),
        `${d.sharePct}%`,
        String(d.bookingCount),
      ]),
    });
    cursor =
      ((doc as unknown as DocWithTable).lastAutoTable?.finalY ?? cursor) + 8;
  }

  if (report.peakHours.some((h) => h.bookedHours > 0)) {
    if (cursor > 250) {
      doc.addPage();
      cursor = 20;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...PDF_NAVY);
    doc.text("Peak hours (booked room-hours)", 14, cursor);
    cursor += 4;
    autoTable(doc, {
      ...tableTheme,
      startY: cursor,
      head: [["Hour", "Booked h"]],
      body: report.peakHours.map((h) => [h.label, String(h.bookedHours)]),
    });
  }

  const filename = buildPdfFilename(
    "classroom-utilization",
    report.from,
    report.to,
  );
  doc.save(filename);
}
