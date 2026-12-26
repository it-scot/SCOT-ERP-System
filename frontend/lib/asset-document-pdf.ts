import type { jsPDF } from "jspdf";
import {
  ASSET_CONDITION_LABELS,
  formatAssetDate,
  type AssetCondition,
} from "@/lib/assets";
import {
  PDF_CONTENT_START_Y_MM,
  PDF_GOLD,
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
  brand?: string | null;
  model?: string | null;
  serialNumber: string;
  sealNo?: string | null;
  condition: AssetCondition;
  assignedAt?: string | null;
  isTemporary?: boolean;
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
   * Complete list of all currently assigned assets in this category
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

type RGB = [number, number, number];

const STEEL: RGB = [34, 76, 148];
const SLATE_BG: RGB = [248, 250, 252];
const SLATE_ALT: RGB = [244, 247, 252];
const BORDER: RGB = [216, 224, 236];
const LABEL_MUTED: RGB = [100, 116, 139];

const CONDITION_STYLE: Record<
  AssetCondition,
  { bg: RGB; text: RGB; border: RGB }
> = {
  EXCELLENT: {
    bg: [236, 253, 245],
    text: [4, 120, 87],
    border: [167, 243, 208],
  },
  GOOD: {
    bg: [239, 246, 255],
    text: [29, 78, 216],
    border: [191, 219, 254],
  },
  FAIR: {
    bg: [255, 251, 235],
    text: [180, 83, 9],
    border: [253, 230, 138],
  },
  DAMAGED: {
    bg: [255, 241, 242],
    text: [190, 18, 60],
    border: [254, 205, 211],
  },
};

const TITLES: Record<AssetDocumentPdfKind, string> = {
  HANDOVER: "Asset Handover & Assignment Statement",
  RETURN: "Asset Return & Updated Assignment Statement",
  CLEARANCE: "Asset Clearance Certificate",
  CURRENT_ASSIGNMENT: "Current Asset Assignment Statement",
  ONBOARDING_HANDOVER: "Onboarding Asset Handover Form",
};

const KIND_BADGE: Record<AssetDocumentPdfKind, { label: string; bg: RGB; text: RGB }> = {
  HANDOVER: { label: "HANDOVER STATEMENT", bg: [239, 246, 255], text: [29, 78, 216] },
  RETURN: { label: "RETURN & UPDATED CUSTODY", bg: [245, 243, 255], text: [109, 40, 217] },
  CLEARANCE: { label: "CLEARANCE RECORD", bg: [236, 253, 245], text: [4, 120, 87] },
  CURRENT_ASSIGNMENT: { label: "ACTIVE CUSTODY RECORD", bg: [239, 246, 255], text: [7, 27, 60] },
  ONBOARDING_HANDOVER: { label: "ONBOARDING PREPARATION", bg: [255, 251, 235], text: [180, 83, 9] },
};

const TRANSACTION_HEADINGS: Record<AssetDocumentPdfKind, string> = {
  HANDOVER: "Assets Handed Over in This Transaction",
  RETURN: "Assets Returned in This Transaction",
  CLEARANCE: "Assets Cleared / Accounted For",
  CURRENT_ASSIGNMENT: "Currently Assigned Assets in Employee Custody",
  ONBOARDING_HANDOVER: "Assets Reserved / Prepared for Onboarding",
};

const ACK: Record<AssetDocumentPdfKind, string> = {
  HANDOVER:
    "I acknowledge receipt of the asset(s) handed over above and confirm that the Complete Current Assignment Statement accurately lists all SCOT Campus assets in my custody under this category. I am responsible for their proper use, safekeeping, and return upon request or offboarding.",
  RETURN:
    "I confirm that the asset(s) listed in Section 01 have been returned to SCOT Campus (with any damage or missing accessories noted), and that Section 02 accurately reflects the remaining SCOT Campus assets still in my custody under this category.",
  CLEARANCE:
    "I confirm that all SCOT Campus asset(s) listed above have been returned / accounted for as part of my clearance. I hold no further campus assets in my custody under this category.",
  CURRENT_ASSIGNMENT:
    "I verify that the asset(s) listed above represent the complete and accurate record of SCOT Campus assets currently assigned to my custody under this category as of the date signed below.",
  ONBOARDING_HANDOVER:
    "I acknowledge receipt of the onboarding asset(s) listed above in good working condition (unless otherwise noted). I understand I am responsible for their proper use, safekeeping, and prompt return when requested or upon separation from SCOT Campus.",
};

function cleanValue(value?: string | null): string {
  const trimmed = value?.trim() ?? "";
  if (!trimmed || trimmed.toLowerCase() === "unknown") return "";
  return trimmed;
}

function buildItemDetailsCell(asset: AssetDocumentPdfAsset): string {
  const parts: string[] = [asset.name || "Asset"];
  const metaParts: string[] = [];
  const type = cleanValue(asset.type);
  const brandModel = [cleanValue(asset.brand), cleanValue(asset.model)]
    .filter(Boolean)
    .join(" ");
  if (type) metaParts.push(type);
  if (brandModel && !asset.name.toLowerCase().includes(brandModel.toLowerCase())) {
    metaParts.push(brandModel);
  }
  if (asset.isTemporary) {
    metaParts.push("Temporary Loan");
  }
  if (metaParts.length > 0) {
    parts.push(metaParts.join(" · "));
  }
  return parts.join("\n");
}

function buildSerialSealCell(asset: AssetDocumentPdfAsset): string {
  const serial = cleanValue(asset.serialNumber) || "N/A";
  const seal = cleanValue(asset.sealNo);
  return seal ? `${serial}\nSeal: ${seal}` : serial;
}

function drawSectionHeading(
  doc: jsPDF,
  opts: {
    stepNumber: string;
    title: string;
    countLabel: string;
    accentColor: RGB;
    y: number;
    marginX: number;
    contentW: number;
  },
): number {
  const { stepNumber, title, countLabel, accentColor, y, marginX, contentW } = opts;

  // Step pill
  doc.setFillColor(...accentColor);
  doc.roundedRect(marginX, y - 4.3, 8.5, 5.8, 1.4, 1.4, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(255, 255, 255);
  doc.text(stepNumber, marginX + 4.25, y - 0.3, { align: "center" });

  // Title
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.8);
  doc.setTextColor(...PDF_NAVY);
  doc.text(title, marginX + 11, y);

  // Right count pill
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.4);
  const pillW = Math.max(18, doc.getTextWidth(countLabel) + 6);
  const pillX = marginX + contentW - pillW;
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.2);
  doc.roundedRect(pillX, y - 4.1, pillW, 5.4, 2.5, 2.5, "FD");
  doc.setTextColor(...STEEL);
  doc.text(countLabel, pillX + pillW / 2, y - 0.4, { align: "center" });

  // Subtle divider line
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.25);
  doc.line(marginX, y + 2.4, marginX + contentW, y + 2.4);

  return y + 5.2;
}

export async function downloadAssetDocumentPdf(input: AssetDocumentPdfInput) {
  const [{ jsPDF }, autoTableModule] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const autoTable = autoTableModule.default;
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentW = pageWidth - marginX * 2;
  const employeeDisplayName = formatStaffCardName(input.employee);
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

  // ── 1. Summary Header Strip (Document Badge + Category + KPI Counters) ──
  const primaryAssets =
    (input.kind === "HANDOVER" || input.kind === "RETURN") && input.currentAssignedAfter
      ? input.currentAssignedAfter
      : input.assets;
  const conditionCounts = {
    goodOrBetter: primaryAssets.filter(
      (a) => a.condition === "EXCELLENT" || a.condition === "GOOD",
    ).length,
    attention: primaryAssets.filter(
      (a) => a.condition === "FAIR" || a.condition === "DAMAGED",
    ).length,
  };

  const badge = KIND_BADGE[input.kind];
  doc.setFillColor(...badge.bg);
  const badgeTextW = (() => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    return doc.getTextWidth(badge.label) + 7;
  })();
  doc.roundedRect(marginX, y - 3.6, badgeTextW, 5.4, 2.5, 2.5, "F");
  doc.setTextColor(...badge.text);
  doc.text(badge.label, marginX + badgeTextW / 2, y - 0.1, { align: "center" });

  // Category pill beside badge
  const catLabel = `${input.categoryLabel.toUpperCase()} ASSETS`;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  const catW = doc.getTextWidth(catLabel) + 7;
  const catX = marginX + badgeTextW + 2.5;
  doc.setFillColor(...PDF_NAVY);
  doc.roundedRect(catX, y - 3.6, catW, 5.4, 2.5, 2.5, "F");
  doc.setTextColor(255, 255, 255);
  doc.text(catLabel, catX + catW / 2, y - 0.1, { align: "center" });

  // Right-aligned compact stat pills
  const stats = [
    {
      label:
        input.kind === "HANDOVER" || input.kind === "RETURN"
          ? "This Action"
          : "Total Items",
      value: String(input.assets.length),
      tone: PDF_NAVY,
    },
    ...(input.currentAssignedAfter
      ? [
          {
            label: "Active After",
            value: String(input.currentAssignedAfter.length),
            tone: STEEL,
          },
        ]
      : [
          {
            label: "Good / Exc",
            value: String(conditionCounts.goodOrBetter),
            tone: [4, 120, 87] as RGB,
          },
        ]),
    ...(conditionCounts.attention > 0
      ? [
          {
            label: "Fair / Damaged",
            value: String(conditionCounts.attention),
            tone: [190, 18, 60] as RGB,
          },
        ]
      : []),
  ];

  let statRight = marginX + contentW;
  for (let i = stats.length - 1; i >= 0; i -= 1) {
    const s = stats[i];
    const pillText = `${s.label}: ${s.value}`;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.2);
    const pw = doc.getTextWidth(pillText) + 6;
    const px = statRight - pw;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.2);
    doc.roundedRect(px, y - 3.6, pw, 5.4, 2.5, 2.5, "FD");
    doc.setTextColor(...s.tone);
    doc.text(pillText, px + pw / 2, y - 0.1, { align: "center" });
    statRight = px - 2;
  }

  y += 5;

  // ── 2. Structured 2-Column Employee & Custody Information Card ──
  const leftFields: Array<{ label: string; value: string }> = [
    { label: "EMPLOYEE NAME", value: employeeDisplayName },
    { label: "STAFF ID", value: input.employee.employeeId || "—" },
    { label: "DEPARTMENT", value: input.employee.departmentName || "—" },
    { label: "EMAIL ADDRESS", value: input.employee.email || "—" },
  ];
  const rightFields: Array<{ label: string; value: string }> = [
    { label: "DOCUMENT NO", value: input.documentNo },
    { label: "ASSET CATEGORY", value: `${input.categoryLabel} Assets` },
    { label: "PREPARED BY", value: input.issuedByName },
    ...(input.joiningDate
      ? [{ label: "JOINING DATE (ONBOARDING)", value: input.joiningDate }]
      : input.linkedTicketLabel
        ? [{ label: "LINKED HELPDESK TICKET", value: input.linkedTicketLabel }]
        : [{ label: "STATEMENT DATE", value: dateLine }]),
  ];
  if (input.joiningDate && input.linkedTicketLabel) {
    rightFields.push({ label: "LINKED TICKET", value: input.linkedTicketLabel });
  }

  const rowCount = Math.max(leftFields.length, rightFields.length);
  const rowStep = 9.2;
  const cardPadTop = 5.5;
  const cardPadBottom = 3.2;
  const cardH = cardPadTop + rowCount * rowStep + cardPadBottom;
  const colMid = marginX + contentW * 0.52;
  const colLeftW = contentW * 0.48 - 6;
  const colRightW = contentW * 0.46 - 4;

  // Card background + border + left navy stripe
  doc.setFillColor(...SLATE_BG);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.3);
  doc.roundedRect(marginX, y, contentW, cardH, 2.4, 2.4, "FD");
  doc.setFillColor(...PDF_NAVY);
  doc.roundedRect(marginX, y, 2.2, cardH, 1.2, 1.2, "F");

  // Vertical subtle divider between left & right columns
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.2);
  doc.line(colMid - 3.5, y + 4, colMid - 3.5, y + cardH - 4);

  const drawField = (
    x: number,
    rowY: number,
    maxW: number,
    item: { label: string; value: string },
    emphasize = false,
  ) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.4);
    doc.setTextColor(...LABEL_MUTED);
    doc.text(item.label, x, rowY);

    doc.setFont("helvetica", emphasize ? "bold" : "normal");
    doc.setFontSize(emphasize ? 9.2 : 8.5);
    doc.setTextColor(...PDF_TEXT);
    const valLines = doc.splitTextToSize(item.value, maxW);
    doc.text(valLines[0] ?? "—", x, rowY + 3.9);
  };

  for (let i = 0; i < rowCount; i += 1) {
    const rowY = y + cardPadTop + i * rowStep;
    if (leftFields[i]) {
      drawField(marginX + 6, rowY, colLeftW, leftFields[i], i === 0);
    }
    if (rightFields[i]) {
      drawField(colMid, rowY, colRightW, rightFields[i], i === 0);
    }
  }

  y += cardH + 4.5;

  // Optional Remarks / Notes Callout
  if (input.notes?.trim()) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    const noteLines = doc.splitTextToSize(input.notes.trim(), contentW - 12);
    const noteBoxH = Math.max(11, noteLines.length * 3.8 + 6.5);
    doc.setFillColor(255, 251, 235);
    doc.setDrawColor(253, 230, 138);
    doc.setLineWidth(0.25);
    doc.roundedRect(marginX, y, contentW, noteBoxH, 2, 2, "FD");
    doc.setFillColor(...PDF_GOLD);
    doc.roundedRect(marginX, y, 2, noteBoxH, 1, 1, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.6);
    doc.setTextColor(146, 64, 14);
    doc.text("REMARKS / EXCEPTION NOTES", marginX + 5.5, y + 4.2);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...PDF_TEXT);
    doc.text(noteLines, marginX + 5.5, y + 8.3);
    y += noteBoxH + 5;
  }

  // ── 3. Section 01: Primary Asset Inventory Table ──
  const showAssignedCol = input.kind === "CURRENT_ASSIGNMENT";
  y = drawSectionHeading(doc, {
    stepNumber: "01",
    title: TRANSACTION_HEADINGS[input.kind],
    countLabel: `${input.assets.length} item${input.assets.length === 1 ? "" : "s"}`,
    accentColor: PDF_NAVY,
    y: y + 3,
    marginX,
    contentW,
  });

  const conditionColIdx = 4;

  const renderAssetTable = (
    rows: AssetDocumentPdfAsset[],
    startY: number,
    includeAssigned: boolean,
    headFill: RGB,
  ) => {
    autoTable(doc, {
      startY,
      head: [
        includeAssigned
          ? ["#", "Asset Code", "Item & Details", "Serial / Seal", "Condition", "Assigned"]
          : ["#", "Asset Code", "Item & Details", "Serial / Seal", "Condition"],
      ],
      body: rows.map((asset, idx) =>
        includeAssigned
          ? [
              String(idx + 1),
              asset.assetCode,
              buildItemDetailsCell(asset),
              buildSerialSealCell(asset),
              asset.condition,
              formatAssetDate(asset.assignedAt),
            ]
          : [
              String(idx + 1),
              asset.assetCode,
              buildItemDetailsCell(asset),
              buildSerialSealCell(asset),
              asset.condition,
            ],
      ),
      styles: {
        font: "helvetica",
        fontSize: 8,
        cellPadding: { top: 2.6, right: 2.4, bottom: 2.6, left: 2.4 },
        textColor: PDF_TEXT,
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
        valign: "middle",
        overflow: "linebreak",
      },
      headStyles: {
        fillColor: headFill,
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 7.6,
        cellPadding: { top: 2.8, right: 2.4, bottom: 2.8, left: 2.4 },
      },
      alternateRowStyles: { fillColor: SLATE_ALT },
      columnStyles: includeAssigned
        ? {
            0: { cellWidth: 9, halign: "center", fontStyle: "bold", textColor: LABEL_MUTED },
            1: { cellWidth: 28, fontStyle: "bold", textColor: PDF_NAVY },
            2: { cellWidth: 59 },
            3: { cellWidth: 38, fontSize: 7.5 },
            4: { cellWidth: 24, halign: "center" },
            5: { cellWidth: 24, halign: "right", fontSize: 7.5, textColor: LABEL_MUTED },
          }
        : {
            0: { cellWidth: 9, halign: "center", fontStyle: "bold", textColor: LABEL_MUTED },
            1: { cellWidth: 30, fontStyle: "bold", textColor: PDF_NAVY },
            2: { cellWidth: 71 },
            3: { cellWidth: 46, fontSize: 7.6 },
            4: { cellWidth: 26, halign: "center" },
          },
      didParseCell: (data) => {
        if (data.section === "body" && data.column.index === conditionColIdx) {
          // Draw pill manually in didDrawCell; suppress raw enum text
          data.cell.text = [];
        }
      },
      didDrawCell: (data) => {
        if (data.section === "body" && data.column.index === conditionColIdx) {
          const cond = String(data.cell.raw ?? "GOOD") as AssetCondition;
          const palette = CONDITION_STYLE[cond] ?? CONDITION_STYLE.GOOD;
          const label = ASSET_CONDITION_LABELS[cond] ?? cond;
          const cell = data.cell;
          const pillW = Math.min(cell.width - 3, 21);
          const pillH = 4.9;
          const px = cell.x + (cell.width - pillW) / 2;
          const py = cell.y + (cell.height - pillH) / 2;

          doc.setFillColor(...palette.bg);
          doc.setDrawColor(...palette.border);
          doc.setLineWidth(0.2);
          doc.roundedRect(px, py, pillW, pillH, 2.2, 2.2, "FD");
          doc.setFont("helvetica", "bold");
          doc.setFontSize(6.8);
          doc.setTextColor(...palette.text);
          doc.text(label, px + pillW / 2, py + 3.45, { align: "center" });
        }
      },
      margin: { left: marginX, right: marginX, bottom: 16 },
    });

    return (
      (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ??
      startY + 36
    );
  };

  y = renderAssetTable(input.assets, y, showAssignedCol, PDF_NAVY) + 7;

  // ── 4. Section 02: Complete Updated Custody Statement (Handover / Return) ──
  if (
    (input.kind === "HANDOVER" || input.kind === "RETURN") &&
    input.currentAssignedAfter
  ) {
    if (y > pageHeight - 62) {
      doc.addPage();
      y = 22;
    }
    const activeCount = input.currentAssignedAfter.length;
    y = drawSectionHeading(doc, {
      stepNumber: "02",
      title: `Complete Updated ${input.categoryLabel} Custody Statement`,
      countLabel: `${activeCount} active item${activeCount === 1 ? "" : "s"}`,
      accentColor: STEEL,
      y: y + 2,
      marginX,
      contentW,
    });

    if (activeCount === 0) {
      doc.setFillColor(236, 253, 245);
      doc.setDrawColor(167, 243, 208);
      doc.setLineWidth(0.25);
      doc.roundedRect(marginX, y, contentW, 11.5, 2, 2, "FD");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.2);
      doc.setTextColor(4, 120, 87);
      doc.text(
        `All clear — no remaining ${input.categoryLabel} assets assigned to ${employeeDisplayName} after this return.`,
        marginX + 4.5,
        y + 7,
      );
      y += 16.5;
    } else {
      y = renderAssetTable(input.currentAssignedAfter, y, false, STEEL) + 7;
    }
  }

  // ── 5. Acknowledgement Box + 3-Column Sign-Off Cards (kept together cleanly) ──
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  const ackLines = doc.splitTextToSize(ACK[input.kind], contentW - 12);
  const ackBoxH = ackLines.length * 3.9 + 9.5;
  const sigBoxH = 30;
  const neededFooterBlockH = ackBoxH + 6 + sigBoxH + 10;

  if (y + neededFooterBlockH > pageHeight - 14) {
    doc.addPage();
    y = 22;
  }

  // Acknowledgement box
  doc.setFillColor(...SLATE_BG);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.25);
  doc.roundedRect(marginX, y, contentW, ackBoxH, 2.2, 2.2, "FD");
  doc.setFillColor(...STEEL);
  doc.roundedRect(marginX, y, 2, ackBoxH, 1, 1, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.2);
  doc.setTextColor(...PDF_NAVY);
  doc.text("CUSTODY ACKNOWLEDGEMENT & VERIFICATION", marginX + 5.5, y + 4.8);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...PDF_TEXT);
  doc.text(ackLines, marginX + 5.5, y + 9.2);

  y += ackBoxH + 6;

  // 3 Structured Signature Cards
  const gap = 4;
  const boxW = (contentW - gap * 2) / 3;
  const signers = [
    {
      role: "EMPLOYEE / CUSTODIAN",
      name: employeeDisplayName,
    },
    {
      role: "ISSUED / VERIFIED BY",
      name: input.issuedByName,
    },
    {
      role: "AUTHORISED BY",
      name: "Head of Department / HR",
    },
  ];

  signers.forEach((signer, idx) => {
    const bx = marginX + idx * (boxW + gap);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.28);
    doc.roundedRect(bx, y, boxW, sigBoxH, 2, 2, "FD");

    // Top subtle header strip inside signature card
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(bx, y, boxW, 6.4, 2, 2, "F");
    doc.setFillColor(241, 245, 249);
    doc.rect(bx, y + 3.2, boxW, 3.2, "F");
    doc.setDrawColor(...BORDER);
    doc.line(bx, y + 6.4, bx + boxW, y + 6.4);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.5);
    doc.setTextColor(...PDF_NAVY);
    doc.text(signer.role, bx + 3, y + 4.3);

    // Printed name
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.4);
    doc.setTextColor(...LABEL_MUTED);
    const nameLines = doc.splitTextToSize(signer.name, boxW - 6);
    doc.text(nameLines[0] ?? "", bx + 3, y + 10.6);

    // Signature line + caption
    const sigLineY = y + sigBoxH - 7.8;
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.25);
    doc.line(bx + 3, sigLineY, bx + boxW - 3, sigLineY);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.6);
    doc.setTextColor(...PDF_MUTED);
    doc.text("Signature", bx + 3, sigLineY + 3.6);
    doc.text("Date: ____/____/______", bx + boxW - 3, sigLineY + 3.6, { align: "right" });
  });

  // ── 6. Unified Branded Footer on Every Page ──
  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.2);
    doc.line(marginX, pageHeight - 12.5, pageWidth - marginX, pageHeight - 12.5);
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
      employeeDisplayName,
      input.documentNo,
    ),
  );
}
