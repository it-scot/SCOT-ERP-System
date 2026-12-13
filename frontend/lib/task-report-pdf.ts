import {
  PDF_MUTED,
  PDF_NAVY,
  PDF_TEXT,
  drawPdfFooter,
  drawPdfLetterhead,
} from "@/lib/pdf-letterhead";
import { buildPdfFilename } from "@/lib/pdf-filename";
import { monthLabel, type TaskSummary } from "@/lib/tasks";
import { formatStaffCardName } from "@/lib/users";

export async function downloadTaskSummaryPdf(input: {
  summary: TaskSummary;
  logoUrl?: string | null;
}) {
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
  const period = monthLabel(input.summary.year, input.summary.month);
  const department = input.summary.departmentName ?? "Department";
  const rows = input.summary.byEmployee;

  const contentY = await drawPdfLetterhead(doc, {
    title: "Team Tasks Summary",
    dateLine: `Generated ${generated}`,
    logoUrl: input.logoUrl,
  });

  doc.setTextColor(...PDF_TEXT);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Department: ${department}`, 14, contentY);
  doc.text(`Period: ${period}`, 100, contentY);
  doc.setFontSize(8);
  doc.setTextColor(...PDF_MUTED);
  doc.text(
    `Total ${input.summary.total} · Completed ${input.summary.completed} · Pending ${input.summary.pending} · Overdue ${input.summary.overdue}${
      input.summary.cancelled ? ` · Cancelled ${input.summary.cancelled}` : ""
    }`,
    14,
    contentY + 6,
  );

  autoTable(doc, {
    startY: contentY + 10,
    head: [["Employee", "Staff ID", "Assigned", "Completed", "Pending", "Overdue"]],
    body:
      rows.length > 0
        ? rows.map((row) => [
            formatStaffCardName(row),
            row.employeeId ?? "—",
            String(row.total),
            String(row.completed),
            String(row.pending),
            String(row.overdue),
          ])
        : [["No tasks for this month", "—", "0", "0", "0", "0"]],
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
    columnStyles: {
      1: { cellWidth: 28 },
      2: { halign: "right" },
      3: { halign: "right" },
      4: { halign: "right" },
      5: { halign: "right" },
    },
    margin: { left: 14, right: 14 },
    didDrawPage: (data) => {
      drawPdfFooter(doc, {
        leftText: "SCOT Campus  ·  Team Tasks Summary",
        page: doc.getNumberOfPages(),
        marginX: data.settings.margin.left,
      });
    },
  });

  doc.save(
    buildPdfFilename(
      "scot",
      "team-tasks",
      `${input.summary.year}-${String(input.summary.month).padStart(2, "0")}`,
      department,
    ),
  );
}
