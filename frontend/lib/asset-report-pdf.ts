import { buildPdfFilename } from "@/lib/pdf-filename";

export async function downloadAssetReportPdf(input: {
  title: string;
  /** Descriptive stem parts (e.g. scot, it, asset-register, employee). Timestamp is appended. */
  filename: string | string[];
  filters: string[];
  columns: string[];
  rows: string[][];
}) {
  const [{ jsPDF }, autoTableModule] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const autoTable = autoTableModule.default;
  const landscape = input.columns.length > 6;
  const doc = new jsPDF({
    orientation: landscape ? "landscape" : "portrait",
    unit: "mm",
    format: "a4",
  });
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
  doc.text(input.title, pageWidth - 14, 13, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text(`Generated ${generated}`, pageWidth - 14, 20, { align: "right" });

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9);
  const filterLine = input.filters.length ? input.filters.join("  ·  ") : "No filters applied";
  doc.text(`Filters: ${filterLine}`, 14, 38);
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`${input.rows.length} row${input.rows.length === 1 ? "" : "s"}`, 14, 44);

  autoTable(doc, {
    startY: 48,
    head: [input.columns],
    body: input.rows.length ? input.rows : [["No records for these filters"]],
    styles: {
      font: "helvetica",
      fontSize: 8,
      cellPadding: 2,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: navy,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8,
    },
    alternateRowStyles: { fillColor: [240, 243, 255] },
    margin: { left: 14, right: 14 },
    didDrawPage: (data) => {
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `SCOT Campus  ·  ${input.title}  ·  Page ${doc.getNumberOfPages()}`,
        data.settings.margin.left,
        doc.internal.pageSize.getHeight() - 8,
      );
    },
  });

  const filenameParts = Array.isArray(input.filename) ? input.filename : [input.filename];
  doc.save(buildPdfFilename(...filenameParts));
}
