import { REPORT_SCOPE_LABELS, type DepartmentReport } from "@/lib/di-reports";
import { buildPdfFilename } from "@/lib/pdf-filename";
import { formatLogDate, formatMinutesSpent, WORK_LOG_TYPE_LABELS } from "@/lib/work-logs";

export async function downloadDepartmentReportPdf(report: DepartmentReport) {
  const [{ jsPDF }, autoTableModule] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const autoTable = autoTableModule.default;
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const navy: [number, number, number] = [7, 27, 60];
  const gold: [number, number, number] = [244, 183, 0];
  const generated = new Date().toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const drawHeader = () => {
    doc.setFillColor(...navy);
    doc.rect(0, 0, pageWidth, 28, "F");
    doc.setFillColor(...gold);
    doc.rect(0, 28, pageWidth, 1.4, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text("SCOT Campus", 14, 12);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text("Enterprise ERP", 14, 18);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("DI Department Report", pageWidth - 14, 13, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text(`Generated ${generated}`, pageWidth - 14, 20, { align: "right" });
  };

  drawHeader();
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.text(`Range: ${formatLogDate(report.from)} – ${formatLogDate(report.to)}`, 14, 38);
  doc.text(`Type: ${REPORT_SCOPE_LABELS[report.type]}`, 14, 44);

  let cursor = 50;
  const tableTheme = {
    styles: {
      font: "helvetica",
      fontSize: 8,
      cellPadding: 2,
      textColor: [15, 23, 42] as [number, number, number],
      lineColor: [226, 232, 240] as [number, number, number],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: navy,
      textColor: [255, 255, 255] as [number, number, number],
      fontStyle: "bold" as const,
      fontSize: 8,
    },
    alternateRowStyles: { fillColor: [240, 243, 255] as [number, number, number] },
    margin: { left: 14, right: 14 },
    didDrawPage: (data: { settings: { margin: { left: number } } }) => {
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `SCOT Campus  ·  DI Department Report  ·  Page ${doc.getNumberOfPages()}`,
        data.settings.margin.left,
        doc.internal.pageSize.getHeight() - 8,
      );
    },
  };

  if (report.ticketSummary) {
    autoTable(doc, {
      ...tableTheme,
      startY: cursor,
      head: [["Opened", "Resolved", "Reopened", "Closed", "Avg resolution (h)"]],
      body: [
        [
          String(report.ticketSummary.opened),
          String(report.ticketSummary.resolved),
          String(report.ticketSummary.reopened),
          String(report.ticketSummary.closed),
          report.ticketSummary.avgResolutionHours.toFixed(1),
        ],
      ],
    });
    cursor = ((doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable?.finalY ?? cursor) + 8;
  }

  if (report.staff.length > 0) {
    autoTable(doc, {
      ...tableTheme,
      startY: cursor,
      head: [["Staff", "ID", "Solved", "Avg hours", "Reopen %", "Avg rating"]],
      body: report.staff.map((row) => [
        row.fullName,
        row.employeeId ?? "—",
        String(row.ticketsSolved),
        row.avgResolutionHours.toFixed(1),
        `${row.reopenRate.toFixed(1)}%`,
        row.avgRating == null ? "—" : row.avgRating.toFixed(1),
      ]),
    });
    cursor = ((doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable?.finalY ?? cursor) + 8;
  }

  if (report.workLogSummary) {
    autoTable(doc, {
      ...tableTheme,
      startY: cursor,
      head: [["Work logs", "Total hours"]],
      body: [[String(report.workLogSummary.totalLogs), report.workLogSummary.totalHours.toFixed(1)]],
    });
    cursor = ((doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable?.finalY ?? cursor) + 6;
    if (report.workLogSummary.byType.length > 0) {
      autoTable(doc, {
        ...tableTheme,
        startY: cursor,
        head: [["Work type", "Logs", "Hours"]],
        body: report.workLogSummary.byType.map((row) => [
          WORK_LOG_TYPE_LABELS[row.workType],
          String(row.count),
          row.hours.toFixed(1),
        ]),
      });
      cursor = ((doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable?.finalY ?? cursor) + 8;
    }
  }

  if (report.activity.length > 0) {
    autoTable(doc, {
      ...tableTheme,
      startY: cursor,
      head: [["When", "Kind", "Title", "Detail"]],
      body: report.activity.map((item) => [
        formatLogDate(item.at),
        item.kind === "WORK_LOG"
          ? "Work log"
          : item.kind === "TICKET_CLOSED"
            ? "Ticket closed"
            : "Ticket opened",
        item.title,
        item.detail,
      ]),
    });
  }

  doc.save(
    buildPdfFilename(
      "scot",
      "di",
      "department-report",
      report.from,
      "to",
      report.to,
      report.type !== "BOTH" ? REPORT_SCOPE_LABELS[report.type] : null,
    ),
  );
}
