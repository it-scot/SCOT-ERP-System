import {
  ASSET_CONDITION_LABELS,
  formatAssetDate,
  type AssetCondition,
} from "@/lib/assets";
import {
  PDF_CONTENT_START_Y_MM,
  PDF_MUTED,
  PDF_NAVY,
  PDF_TEXT,
  drawPdfFooter,
  drawPdfLetterhead,
} from "@/lib/pdf-letterhead";
import { buildPdfFilename } from "@/lib/pdf-filename";
import { formatStaffCardName } from "@/lib/users";

export type AssetDocumentPdfKind =
  | "HANDOVER"
  | "RETURN"
  | "CLEARANCE"
  | "CURRENT_ASSIGNMENT"
  | "ONBOARDING_HANDOVER";

export type AssetDocumentPdfAsset = {
  assetCode: string;
  name: string;
  type?: string | null;
  serialNumber: string;
  condition: AssetCondition;
  assignedAt?: string | null;
};

export type AssetDocumentPdfInput = {
  kind: AssetDocumentPdfKind;
  documentNo: string;
  logoUrl?: string | null;
  employee: {
    fullName: string;
    firstName?: string | null;
    lastName?: string | null;
    employeeId?: string | null;
    email?: string | null;
    departmentName?: string | null;
  };
  issuedByName: string;
  assets: AssetDocumentPdfAsset[];
  /**
   * Optional complete list of all currently assigned assets in this category
   * after the handover/return transaction — printed as Section 2 so the signed
   * physical form reflects the employee's exact full custody for offboarding checks.
   */
  currentAssignedAfter?: AssetDocumentPdfAsset[];
  /** Optional Helpdesk ticket reference (e.g. "TK-1042 — Laptop battery issue"). */
  linkedTicketLabel?: string | null;
  /** Optional joining date shown on onboarding handover sheets. */
  joiningDate?: string | null;
  notes?: string | null;
  categoryLabel: string;
};

const TITLES: Record<AssetDocumentPdfKind, string> = {
  HANDOVER: "Asset Handover & Assignment Statement",
  RETURN: "Asset Return & Updated Assignment Statement",
  CLEARANCE: "Asset Clearance Form",
  CURRENT_ASSIGNMENT: "Current Asset Assignment Statement",
  ONBOARDING_HANDOVER: "Onboarding Asset Handover Form",
};

const TRANSACTION_HEADINGS: Partial<Record<AssetDocumentPdfKind, string>> = {
  HANDOVER: "1. Assets Handed Over in This Transaction",
  RETURN: "1. Assets Returned in This Transaction",
  ONBOARDING_HANDOVER: "Assets Reserved / Prepared for Onboarding",
};

const ACK: Record<AssetDocumentPdfKind, string> = {
  HANDOVER:
    "I acknowledge receipt of the asset(s) handed over above and confirm that the Complete Current Assignment Statement accurately lists all SCOT Campus assets in my custody under this category. I am responsible for their proper use, safekeeping, and return upon request or offboarding.",
  RETURN:
    "I confirm that the asset(s) listed in Section 1 have been returned to SCOT Campus (with any damage or missing accessories noted), and that the Updated Assignment Statement reflects the remaining SCOT Campus assets still in my custody under this category.",
  CLEARANCE:
    "I confirm that all SCOT Campus asset(s) listed above have been returned / accounted for as part of my clearance. I have no further campus assets in my custody under this category.",
  CURRENT_ASSIGNMENT:
    "I verify that the asset(s) listed above represent the complete and accurate record of SCOT Campus assets currently assigned to my custody under this category as of the date signed below.",
  ONBOARDING_HANDOVER:
    "I acknowledge receipt of the onboarding asset(s) listed above in good working condition (unless otherwise noted). I understand I am responsible for their proper use, safekeeping, and prompt return when requested or upon separation from SCOT Campus.",
};

export async function downloadAssetDocumentPdf(input: AssetDocumentPdfInput) {
  const [{ jsPDF }, autoTableModule] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const autoTable = autoTableModule.default;
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const dateLine = new Date().toLocaleDateString(undefined, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  let y = await drawPdfLetterhead(doc, {
    title: TITLES[input.kind],
    documentNo: input.documentNo,
    dateLine,
    logoUrl: input.logoUrl,
  });
  y = Math.max(y, PDF_CONTENT_START_Y_MM);

  doc.setTextColor(...PDF_TEXT);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Employee details", 14, y);
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const employeeLines = [
    `Name: ${formatStaffCardName(input.employee)}`,
    `Staff ID: ${input.employee.employeeId || "—"}`,
    `Department: ${input.employee.departmentName || "—"}`,
    `Email: ${input.employee.email || "—"}`,
    ...(input.joiningDate ? [`Joining Date (Onboarding): ${input.joiningDate}`] : []),
    `Category: ${input.categoryLabel}`,
    `Prepared by: ${input.issuedByName}`,
    ...(input.linkedTicketLabel
      ? [`Linked Helpdesk Ticket: ${input.linkedTicketLabel}`]
      : []),
  ];
  for (const line of employeeLines) {
    doc.text(line, 14, y);
    y += 5;
  }

  if (input.notes?.trim()) {
    y += 2;
    doc.setFont("helvetica", "italic");
    doc.setFontSize(8);
    doc.setTextColor(...PDF_MUTED);
    const notes = doc.splitTextToSize(`Notes: ${input.notes.trim()}`, pageWidth - 28);
    doc.text(notes, 14, y);
    y += notes.length * 4 + 2;
    doc.setTextColor(...PDF_TEXT);
  }

  const sectionHeading = TRANSACTION_HEADINGS[input.kind];
  if (sectionHeading) {
    y += 3;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...PDF_TEXT);
    doc.text(sectionHeading, 14, y);
    y += 4;
  } else {
    y += 3;
  }

  const showAssignedCol = input.kind === "CURRENT_ASSIGNMENT";
  autoTable(doc, {
    startY: y,
    head: [
      showAssignedCol
        ? ["Asset code", "Type", "Name", "Serial number", "Condition", "Assigned"]
        : ["Asset code", "Type", "Name", "Serial number", "Condition"],
    ],
    body: input.assets.map((asset) =>
      showAssignedCol
        ? [
            asset.assetCode,
            asset.type || "—",
            asset.name,
            asset.serialNumber || "N/A",
            ASSET_CONDITION_LABELS[asset.condition],
            formatAssetDate(asset.assignedAt),
          ]
        : [
            asset.assetCode,
            asset.type || "—",
            asset.name,
            asset.serialNumber || "N/A",
            ASSET_CONDITION_LABELS[asset.condition],
          ],
    ),
    styles: {
      font: "helvetica",
      fontSize: 8,
      cellPadding: 2.2,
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
  });

  let tableEnd =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 40;
  y = tableEnd + 8;

  // Section 2: Complete Updated Current Assignment Statement on Handover / Return PDFs
  if (
    (input.kind === "HANDOVER" || input.kind === "RETURN") &&
    input.currentAssignedAfter
  ) {
    if (y > 235) {
      doc.addPage();
      y = 24;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...PDF_TEXT);
    doc.text(
      `2. Complete Updated ${input.categoryLabel} Assignment List (${input.currentAssignedAfter.length} active item${input.currentAssignedAfter.length === 1 ? "" : "s"})`,
      14,
      y,
    );
    y += 4;

    if (input.currentAssignedAfter.length === 0) {
      doc.setFont("helvetica", "italic");
      doc.setFontSize(8.5);
      doc.setTextColor(...PDF_MUTED);
      doc.text(
        `No remaining ${input.categoryLabel} assets assigned to this employee after this return.`,
        14,
        y + 2,
      );
      y += 10;
      doc.setTextColor(...PDF_TEXT);
    } else {
      autoTable(doc, {
        startY: y,
        head: [["Asset code", "Type", "Name", "Serial number", "Condition"]],
        body: input.currentAssignedAfter.map((asset) => [
          asset.assetCode,
          asset.type || "—",
          asset.name,
          asset.serialNumber || "N/A",
          ASSET_CONDITION_LABELS[asset.condition],
        ]),
        styles: {
          font: "helvetica",
          fontSize: 7.8,
          cellPadding: 2,
          textColor: PDF_TEXT,
          lineColor: [226, 232, 240],
          lineWidth: 0.2,
        },
        headStyles: {
          fillColor: [34, 76, 148],
          textColor: [255, 255, 255],
          fontStyle: "bold",
          fontSize: 7.8,
        },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        margin: { left: 14, right: 14 },
      });
      tableEnd =
        (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 30;
      y = tableEnd + 8;
    }
  }

  if (y > 225) {
    doc.addPage();
    y = 28;
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...PDF_TEXT);
  doc.text("Acknowledgement", 14, y);
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  const ack = doc.splitTextToSize(ACK[input.kind], pageWidth - 28);
  doc.text(ack, 14, y);
  y += ack.length * 4 + 14;

  if (y > 245) {
    doc.addPage();
    y = 30;
  }

  const colW = (pageWidth - 28) / 3;
  const labels = ["Employee", "Issued by", "Authorised by"];
  labels.forEach((label, index) => {
    const x = 14 + index * colW;
    doc.setDrawColor(...PDF_NAVY);
    doc.setLineWidth(0.3);
    doc.line(x, y, x + colW - 8, y);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(...PDF_TEXT);
    doc.text(label, x, y + 5);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...PDF_MUTED);
    doc.text("Signature / Date", x, y + 10);
    doc.setTextColor(...PDF_TEXT);
  });

  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    drawPdfFooter(doc, {
      leftText: `SCOT Campus  ·  ${TITLES[input.kind]}  ·  ${input.documentNo}`,
      page,
      pageCount,
    });
  }

  doc.save(
    buildPdfFilename(
      "scot",
      "asset",
      input.kind.toLowerCase(),
      formatStaffCardName(input.employee),
      input.documentNo,
    ),
  );
}
