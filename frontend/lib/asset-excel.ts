import {
  ASSET_CONDITION_LABELS,
  type AssetExportPayload,
} from "@/lib/assets";
import { buildPdfFilename } from "@/lib/pdf-filename";
import { sanitizeSpreadsheetCell } from "@/lib/spreadsheet-sanitize";

const STATE_FILL: Record<string, { bg: string; fg: string }> = {
  Assigned: { bg: "FFDBEAFE", fg: "FF1D4ED8" },
  "Assigned (Temp)": { bg: "FFE0E7FF", fg: "FF4338CA" },
  "Assigned (Damaged)": { bg: "FFFEE2E2", fg: "FFB91C1C" },
  Available: { bg: "FFD1FAE5", fg: "FF047857" },
  "Under Repair": { bg: "FFFEF3C7", fg: "FFB45309" },
  Damaged: { bg: "FFFEE2E2", fg: "FFB91C1C" },
  Retired: { bg: "FFE2E8F0", fg: "FF475569" },
};

function sanitizeSheetName(raw: string): string {
  const cleaned = raw.replace(/[\\/*?:[\]]/g, " ").replace(/\s+/g, " ").trim();
  return (cleaned || "Assets").slice(0, 31);
}

export async function downloadAssetsExcel(payload: AssetExportPayload) {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "SCOT Campus ERP";
  workbook.created = new Date();

  const scopeLabel = payload.category === "IT" ? "IT Assets" : "Non-IT Assets";
  const typeLabel = payload.type === "ALL" ? "All Types" : payload.type;
  const sheetName = sanitizeSheetName(
    payload.type === "ALL" ? scopeLabel : `${payload.type} Assets`,
  );

  const sheet = workbook.addWorksheet(sheetName, {
    views: [{ state: "frozen", ySplit: 4 }],
  });

  // Columns definition (headers written on row 4 so rows 1-3 carry branded title + summary)
  sheet.columns = [
    { key: "employeeNo", width: 14 },
    { key: "employeeName", width: 26 },
    { key: "department", width: 24 },
    { key: "assetType", width: 22 },
    { key: "assetCode", width: 18 },
    { key: "assetName", width: 28 },
    { key: "serialNumber", width: 22 },
    { key: "stateLabel", width: 18 },
    { key: "condition", width: 13 },
    { key: "sealNo", width: 18 },
    { key: "history", width: 56 },
  ];

  // Row 1: Branded Title Banner
  sheet.mergeCells("A1:K1");
  const titleCell = sheet.getCell("A1");
  titleCell.value = `SCOT Campus — ${scopeLabel} Export (${typeLabel})`;
  titleCell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 13 };
  titleCell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF071B3C" },
  };
  titleCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  sheet.getRow(1).height = 28;

  // Row 2: Export Metadata & All-States Breakdown
  const dateText = new Date(payload.exportedAt).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  const s = payload.summary;
  sheet.mergeCells("A2:K2");
  const metaCell = sheet.getCell("A2");
  metaCell.value = `Exported: ${dateText}   |   Total: ${s.total}   |   Assigned: ${s.assigned}   |   Available: ${s.available}   |   Under Repair: ${s.underRepair}   |   Damaged: ${s.damaged}   |   Retired: ${s.retired}   |   Sorted by Employee No (Ascending)`;
  metaCell.font = { size: 9.5, color: { argb: "FF1E293B" }, italic: true };
  metaCell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFF1F5F9" },
  };
  metaCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  sheet.getRow(2).height = 20;

  // Row 3: spacer
  sheet.getRow(3).height = 6;

  // Row 4: Table Header
  const headers = [
    "Employee No",
    "Employee Name",
    "Department",
    "Asset Type",
    "Asset Code",
    "Asset Name",
    "Asset Serial Number",
    "Status",
    "Condition",
    "Seal No",
    "History",
  ];
  const headerRow = sheet.getRow(4);
  headerRow.values = headers;
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF071B3C" },
    };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = {
      top: { style: "thin", color: { argb: "FF071B3C" } },
      bottom: { style: "medium", color: { argb: "FFF4B700" } },
      left: { style: "thin", color: { argb: "FF1E3A5F" } },
      right: { style: "thin", color: { argb: "FF1E3A5F" } },
    };
  });

  // Data Rows (starting at row 5)
  payload.rows.forEach((row, index) => {
    const excelRow = sheet.addRow({
      employeeNo: sanitizeSpreadsheetCell(row.employeeNo ?? "—"),
      employeeName: sanitizeSpreadsheetCell(row.employeeName ?? "Unassigned / Stock"),
      department: sanitizeSpreadsheetCell(row.department),
      assetType: sanitizeSpreadsheetCell(row.assetType),
      assetCode: sanitizeSpreadsheetCell(row.assetCode),
      assetName: sanitizeSpreadsheetCell(row.assetName),
      serialNumber: sanitizeSpreadsheetCell(row.serialNumber || "N/A"),
      stateLabel: sanitizeSpreadsheetCell(row.stateLabel),
      condition: ASSET_CONDITION_LABELS[row.condition] ?? row.condition,
      sealNo: sanitizeSpreadsheetCell(row.sealNo || "—"),
      history: sanitizeSpreadsheetCell(row.history || "—"),
    });

    const lineCount = Math.min(
      8,
      Math.max(1, (row.history || "").split("\n").length),
    );
    excelRow.height = Math.max(20, lineCount * 14 + 6);

    const isZebra = index % 2 === 1;
    excelRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      cell.font = { size: 9.5, color: { argb: "FF0F172A" } };
      cell.alignment = {
        vertical: "top",
        horizontal:
          colNumber === 1 || colNumber === 8 || colNumber === 9 || colNumber === 10
            ? "center"
            : "left",
        wrapText: colNumber === 6 || colNumber === 11,
      };
      if (isZebra) {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF8FAFC" },
        };
      }
      cell.border = {
        top: { style: "hair", color: { argb: "FFE2E8F0" } },
        bottom: { style: "hair", color: { argb: "FFE2E8F0" } },
        left: { style: "hair", color: { argb: "FFE2E8F0" } },
        right: { style: "hair", color: { argb: "FFE2E8F0" } },
      };
    });

    // Style Employee No & Asset Code as bold/monospace-feel
    excelRow.getCell(1).font = {
      size: 9.5,
      bold: Boolean(row.employeeNo),
      color: { argb: row.employeeNo ? "FF071B3C" : "FF94A3B8" },
    };
    excelRow.getCell(5).font = {
      size: 9.5,
      bold: true,
      color: { argb: "FF071B3C" },
    };

    // Color-code Status cell
    const stateTone = STATE_FILL[row.stateLabel];
    if (stateTone) {
      const statusCell = excelRow.getCell(8);
      statusCell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: stateTone.bg },
      };
      statusCell.font = {
        size: 9.5,
        bold: true,
        color: { argb: stateTone.fg },
      };
    }

    // Highlight Damaged condition cell
    if (row.condition === "DAMAGED") {
      const condCell = excelRow.getCell(9);
      condCell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFFEE2E2" },
      };
      condCell.font = { size: 9.5, bold: true, color: { argb: "FFB91C1C" } };
    }
  });

  // Enable Excel AutoFilter across header + data
  const lastRowNum = Math.max(4, 4 + payload.rows.length);
  sheet.autoFilter = `A4:K${lastRowNum}`;

  // Sheet 2: Summary Breakdown (by Status & by Asset Type)
  const summarySheet = workbook.addWorksheet("Summary");
  summarySheet.columns = [
    { key: "label", width: 32 },
    { key: "total", width: 14 },
    { key: "assigned", width: 14 },
    { key: "available", width: 14 },
    { key: "underRepair", width: 15 },
    { key: "damaged", width: 14 },
    { key: "retired", width: 14 },
  ];

  summarySheet.mergeCells("A1:G1");
  const sumTitle = summarySheet.getCell("A1");
  sumTitle.value = `SCOT Campus — ${scopeLabel} Summary (${typeLabel})`;
  sumTitle.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 12 };
  sumTitle.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF071B3C" },
  };
  sumTitle.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  summarySheet.getRow(1).height = 26;

  const sumHeader = summarySheet.getRow(3);
  sumHeader.values = [
    "Asset Type",
    "Total",
    "Assigned",
    "Available",
    "Under Repair",
    "Damaged",
    "Retired",
  ];
  sumHeader.height = 22;
  sumHeader.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF224C94" },
    };
    cell.alignment = { vertical: "middle", horizontal: "center" };
  });

  const byType = new Map<
    string,
    {
      total: number;
      assigned: number;
      available: number;
      underRepair: number;
      damaged: number;
      retired: number;
    }
  >();
  for (const row of payload.rows) {
    const bucket = byType.get(row.assetType) ?? {
      total: 0,
      assigned: 0,
      available: 0,
      underRepair: 0,
      damaged: 0,
      retired: 0,
    };
    bucket.total += 1;
    if (row.status === "RETIRED") bucket.retired += 1;
    else if (row.status === "UNDER_REPAIR") bucket.underRepair += 1;
    else if (row.condition === "DAMAGED") {
      bucket.damaged += 1;
      if (row.status === "ASSIGNED") bucket.assigned += 1;
    } else if (row.status === "ASSIGNED") bucket.assigned += 1;
    else bucket.available += 1;
    byType.set(row.assetType, bucket);
  }

  for (const [assetType, counts] of [...byType.entries()].sort((a, b) =>
    a[0].localeCompare(b[0]),
  )) {
    const r = summarySheet.addRow({ label: assetType, ...counts });
    r.eachCell((cell, col) => {
      cell.alignment = { horizontal: col === 1 ? "left" : "center", vertical: "middle" };
      cell.border = {
        bottom: { style: "hair", color: { argb: "FFE2E8F0" } },
      };
    });
  }

  const totalRow = summarySheet.addRow({
    label: "Grand Total",
    total: s.total,
    assigned: s.assigned,
    available: s.available,
    underRepair: s.underRepair,
    damaged: s.damaged,
    retired: s.retired,
  });
  totalRow.height = 22;
  totalRow.eachCell((cell, col) => {
    cell.font = { bold: true, color: { argb: "FF071B3C" }, size: 10 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFE2E8F0" },
    };
    cell.alignment = { horizontal: col === 1 ? "left" : "center", vertical: "middle" };
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  const stamp = new Date().toISOString().slice(0, 10);
  const baseName = buildPdfFilename(
    "scot",
    payload.category === "IT" ? "it-assets" : "non-it-assets",
    payload.type === "ALL" ? "all-types" : payload.type,
    stamp,
  ).replace(/\.pdf$/i, "");
  anchor.href = url;
  anchor.download = `${baseName}.xlsx`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
