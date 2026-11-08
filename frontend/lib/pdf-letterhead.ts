import type { jsPDF } from "jspdf";

/** SCOT brand navy — table headers / accents (not letterhead fill). */
export const PDF_NAVY: [number, number, number] = [7, 27, 60];
/** Brand gold accent (#f4b700). */
export const PDF_GOLD: [number, number, number] = [244, 183, 0];
export const PDF_TEXT: [number, number, number] = [15, 23, 42];
export const PDF_MUTED: [number, number, number] = [100, 116, 139];

/** Compact letterhead height including the gold rule (mm). */
export const PDF_LETTERHEAD_HEIGHT_MM = 22;
/** Recommended Y for body content after the shared letterhead (mm). */
export const PDF_CONTENT_START_Y_MM = 28;

export type PdfLetterheadOptions = {
  title: string;
  /** Optional document number shown under the title (right-aligned). */
  documentNo?: string | null;
  /**
   * Optional date / meta line under the title (right-aligned).
   * Defaults to today's long date when omitted. Pass `null` to hide.
   */
  dateLine?: string | null;
  /** Wide campus logo from Settings (`campusLogoUrl`). */
  logoUrl?: string | null;
};

/**
 * Draws the unified SCOT Campus PDF letterhead:
 * white background, wide logo (or text fallback) on the left,
 * title + document no + date on the right, thin gold rule below.
 * Returns the Y position where document body content should start.
 */
export async function drawPdfLetterhead(
  doc: jsPDF,
  options: PdfLetterheadOptions,
): Promise<number> {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const headerBottom = PDF_LETTERHEAD_HEIGHT_MM;
  const logoMaxHeight = 14;
  const logoMaxWidth = Math.min(pageWidth * 0.45, 95);
  const rightX = pageWidth - marginX;

  let logoDrawn = false;
  if (options.logoUrl) {
    try {
      const size = await measureLogoMm(options.logoUrl, logoMaxHeight, logoMaxWidth);
      const format = logoFormat(options.logoUrl);
      const logoY = (headerBottom - 1.2 - size.height) / 2;
      doc.addImage(options.logoUrl, format, marginX, Math.max(3, logoY), size.width, size.height);
      logoDrawn = true;
    } catch {
      logoDrawn = false;
    }
  }

  if (!logoDrawn) {
    doc.setTextColor(...PDF_NAVY);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text("SCOT Campus", marginX, 12);
  }

  const hasDocNo = Boolean(options.documentNo?.trim());
  const dateLine =
    options.dateLine === null
      ? null
      : options.dateLine !== undefined
        ? options.dateLine
        : new Date().toLocaleDateString(undefined, {
            day: "numeric",
            month: "long",
            year: "numeric",
          });
  const hasDate = Boolean(dateLine?.trim());

  // Right stack: title, then optional document no + date.
  let titleY = 9;
  if (hasDocNo && hasDate) titleY = 8;
  else if (hasDocNo || hasDate) titleY = 9;
  else titleY = 12;

  doc.setTextColor(...PDF_NAVY);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  const titleLines = doc.splitTextToSize(options.title, pageWidth * 0.48);
  doc.text(titleLines, rightX, titleY, { align: "right" });

  let metaY = titleY + titleLines.length * 4.2 + 1.5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...PDF_MUTED);

  if (hasDocNo) {
    doc.text(options.documentNo!.trim(), rightX, metaY, { align: "right" });
    metaY += 4;
  }
  if (hasDate) {
    doc.text(dateLine!.trim(), rightX, metaY, { align: "right" });
  }

  doc.setDrawColor(...PDF_GOLD);
  doc.setLineWidth(0.6);
  doc.line(marginX, headerBottom - 0.6, pageWidth - marginX, headerBottom - 0.6);

  return PDF_CONTENT_START_Y_MM;
}

export type PdfFooterOptions = {
  /** Left-side footer label (e.g. "SCOT Campus · Asset Handover Form"). */
  leftText: string;
  /** Current page number. Defaults to `doc.getNumberOfPages()`. */
  page?: number;
  /** Optional total pages → renders `Page 1/3`. */
  pageCount?: number;
  marginX?: number;
};

/**
 * Shared PDF footer: campus/document text on the left, page number right-aligned.
 */
export function drawPdfFooter(doc: jsPDF, options: PdfFooterOptions) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = options.marginX ?? 14;
  const y = doc.internal.pageSize.getHeight() - 8;
  const page = options.page ?? doc.getNumberOfPages();
  const pageLabel =
    options.pageCount != null ? `Page ${page}/${options.pageCount}` : `Page ${page}`;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...PDF_MUTED);
  doc.text(options.leftText, marginX, y, { align: "left" });
  doc.text(pageLabel, pageWidth - marginX, y, { align: "right" });
}

function logoFormat(dataUrl: string): "PNG" | "JPEG" | "WEBP" {
  if (dataUrl.includes("image/png")) return "PNG";
  if (dataUrl.includes("image/webp")) return "WEBP";
  return "JPEG";
}

async function measureLogoMm(
  dataUrl: string,
  maxHeightMm: number,
  maxWidthMm: number,
): Promise<{ width: number; height: number }> {
  const { width: pxW, height: pxH } = await loadImageSize(dataUrl);
  if (!pxW || !pxH) {
    return { width: maxWidthMm * 0.6, height: maxHeightMm };
  }

  // Constrain height; let width scale with aspect ratio, then cap width.
  let height = maxHeightMm;
  let width = (pxW / pxH) * height;
  if (width > maxWidthMm) {
    width = maxWidthMm;
    height = (pxH / pxW) * width;
  }
  return { width, height };
}

function loadImageSize(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error("Could not load campus logo"));
    img.src = dataUrl;
  });
}
