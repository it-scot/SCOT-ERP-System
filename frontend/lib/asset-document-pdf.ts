import {
  ASSET_CONDITION_LABELS,
  type AssetCondition,
} from "@/lib/assets";
import { buildPdfFilename } from "@/lib/pdf-filename";

export type AssetDocumentPdfKind = "HANDOVER" | "RETURN" | "CLEARANCE";

export type AssetDocumentPdfAsset = {
  assetCode: string;
  name: string;
  serialNumber: string;
  condition: AssetCondition;
};

export type AssetDocumentPdfInput = {
  kind: AssetDocumentPdfKind;
  documentNo: string;
  logoUrl?: string | null;
  employee: {
    fullName: string;
    employeeId?: string | null;
    email?: string | null;
    departmentName?: string | null;
  };
  issuedByName: string;
  assets: AssetDocumentPdfAsset[];
  notes?: string | null;
  categoryLabel: string;
};

const TITLES: Record<AssetDocumentPdfKind, string> = {
  HANDOVER: "Asset Handover Form",
  RETURN: "Asset Return Form",
  CLEARANCE: "Asset Clearance Form",
};

const ACK: Record<AssetDocumentPdfKind, string> = {
  HANDOVER:
    "I acknowledge receipt of the asset(s) listed above in good working condition (unless otherwise noted). I understand I am responsible for their proper use, safekeeping, and prompt return when requested or upon separation from SCOT Campus.",
  RETURN:
    "I confirm that the asset(s) listed above have been returned to SCOT Campus. Any damage or missing accessories have been noted. SCOT Campus accepts return of these items into stock subject to inspection.",
  CLEARANCE:
    "I confirm that all SCOT Campus asset(s) listed above have been returned / accounted for as part of my clearance. I have no further campus assets in my custody under this category.",
};

export async function downloadAssetDocumentPdf(input: AssetDocumentPdfInput) {
  const [{ jsPDF }, autoTableModule] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const autoTable = autoTableModule.default;
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const navy: [number, number, number] = [7, 27, 60];
  const gold: [number, number, number] = [244, 183, 0];
  const dateLine = new Date().toLocaleDateString(undefined, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  doc.setFillColor(...navy);
  doc.rect(0, 0, pageWidth, 32, "F");
  doc.setFillColor(...gold);
  doc.rect(0, 32, pageWidth, 1.4, "F");

  let textLeft = 14;
  if (input.logoUrl) {
    try {
      const format = logoFormat(input.logoUrl);
      doc.addImage(input.logoUrl, format, 12, 5, 18, 18);
      textLeft = 34;
    } catch {
      // fall back to text-only letterhead
    }
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("SCOT Campus", textLeft, 14);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text("Enterprise ERP · Asset Management", textLeft, 21);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(TITLES[input.kind], pageWidth - 14, 13, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text(input.documentNo, pageWidth - 14, 20, { align: "right" });
  doc.text(dateLine, pageWidth - 14, 26, { align: "right" });

  let y = 42;
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Employee details", 14, y);
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const employeeLines = [
    `Name: ${input.employee.fullName}`,
    `Staff ID: ${input.employee.employeeId || "—"}`,
    `Department: ${input.employee.departmentName || "—"}`,
    `Email: ${input.employee.email || "—"}`,
    `Category: ${input.categoryLabel}`,
    `Prepared by: ${input.issuedByName}`,
  ];
  for (const line of employeeLines) {
    doc.text(line, 14, y);
    y += 5;
  }

  if (input.notes?.trim()) {
    y += 2;
    doc.setFont("helvetica", "italic");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    const notes = doc.splitTextToSize(`Notes: ${input.notes.trim()}`, pageWidth - 28);
    doc.text(notes, 14, y);
    y += notes.length * 4 + 2;
    doc.setTextColor(15, 23, 42);
  }

  y += 4;
  autoTable(doc, {
    startY: y,
    head: [["Asset code", "Name", "Serial number", "Condition"]],
    body: input.assets.map((asset) => [
      asset.assetCode,
      asset.name,
      asset.serialNumber,
      ASSET_CONDITION_LABELS[asset.condition],
    ]),
    styles: {
      font: "helvetica",
      fontSize: 8,
      cellPadding: 2.2,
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
  });

  const tableEnd =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 40;
  y = tableEnd + 10;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("Acknowledgement", 14, y);
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  const ack = doc.splitTextToSize(ACK[input.kind], pageWidth - 28);
  doc.text(ack, 14, y);
  y += ack.length * 4 + 14;

  if (y > 240) {
    doc.addPage();
    y = 30;
  }

  const colW = (pageWidth - 28) / 3;
  const labels = ["Employee", "Issued by", "Authorised by"];
  labels.forEach((label, index) => {
    const x = 14 + index * colW;
    doc.setDrawColor(...navy);
    doc.setLineWidth(0.3);
    doc.line(x, y, x + colW - 8, y);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text(label, x, y + 5);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text("Signature / Date", x, y + 10);
    doc.setTextColor(15, 23, 42);
  });

  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `SCOT Campus  ·  ${TITLES[input.kind]}  ·  ${input.documentNo}  ·  Page ${page}/${pageCount}`,
      14,
      doc.internal.pageSize.getHeight() - 8,
    );
  }

  doc.save(
    buildPdfFilename(
      "scot",
      "asset",
      input.kind.toLowerCase(),
      input.employee.fullName,
      input.documentNo,
    ),
  );
}

function logoFormat(dataUrl: string): "PNG" | "JPEG" | "WEBP" {
  if (dataUrl.includes("image/png")) return "PNG";
  if (dataUrl.includes("image/webp")) return "WEBP";
  return "JPEG";
}
