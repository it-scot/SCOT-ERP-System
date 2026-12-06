import {
  PDF_MUTED,
  PDF_NAVY,
  PDF_TEXT,
  drawPdfFooter,
  drawPdfLetterhead,
} from "@/lib/pdf-letterhead";
import { buildPdfFilename } from "@/lib/pdf-filename";

export async function downloadAssetReportPdf(input: {
  title: string;
  /** Descriptive stem parts (e.g. scot, it, asset-register, employee). Timestamp is appended. */
  filename: string | Array<string | null | undefined>;
  filters: string[];
  columns: string[];
  rows: string[][];
  logoUrl?: string | null;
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
  const generated = new Date().toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const contentY = await drawPdfLetterhead(doc, {
    title: input.title,
    dateLine: `Generated ${generated}`,
    logoUrl: input.logoUrl,
  });

  doc.setTextColor(...PDF_TEXT);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const filterLine = input.filters.length ? input.filters.join("  ·  ") : "No filters applied";
  doc.text(`Filters: ${filterLine}`, 14, contentY);
  doc.setFontSize(8);
  doc.setTextColor(...PDF_MUTED);
  doc.text(`${input.rows.length} row${input.rows.length === 1 ? "" : "s"}`, 14, contentY + 6);

  autoTable(doc, {
    startY: contentY + 10,
    head: [input.columns],
    body: input.rows.length ? input.rows : [["No records for these filters"]],
    styles: {
      font: "helvetica",
      fontSize: 8,
      cellPadding: 2,
      textColor: PDF_TEXT,
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: PDF_NAVY,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8,
    },
    alternateRowStyles: { fillColor: [240, 243, 255] },
    margin: { left: 14, right: 14 },
    didDrawPage: (data) => {
      drawPdfFooter(doc, {
        leftText: `SCOT Campus  ·  ${input.title}`,
        page: doc.getNumberOfPages(),
        marginX: data.settings.margin.left,
      });
    },
  });

  const filenameParts = Array.isArray(input.filename) ? input.filename : [input.filename];
  doc.save(buildPdfFilename(...filenameParts));
}
