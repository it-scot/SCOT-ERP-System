import type { LibraryRecordsResponse } from "@/lib/library";
import { sanitizeSpreadsheetCell } from "@/lib/spreadsheet-sanitize";

const STATUS_LABELS: Record<string, string> = {
  REQUESTED: "Requested",
  ISSUED: "Issued (Borrowed)",
  OVERDUE: "Overdue",
  RETURNED: "Returned (Complete)",
  REJECTED: "Declined",
  CANCELLED: "Cancelled",
};

const STATUS_STYLE: Record<string, { bg: string; fg: string }> = {
  REQUESTED: { bg: "FFE0E7FF", fg: "FF3730A3" },
  ISSUED: { bg: "FFDBEAFE", fg: "FF1D4ED8" },
  OVERDUE: { bg: "FFFEE2E2", fg: "FFB91C1C" },
  RETURNED: { bg: "FFD1FAE5", fg: "FF047857" },
  REJECTED: { bg: "FFFEF3C7", fg: "FFB45309" },
  CANCELLED: { bg: "FFF1F5F9", fg: "FF475569" },
};

function formatDateCell(iso: string | null | undefined) {
  if (!iso) return "";
  return iso.slice(0, 10);
}

/**
 * Generates and downloads a styled `.xlsx` report of SCOT Library borrow & return
 * transactions with full employee, department, and book relations.
 */
export async function downloadLibraryRecordsExcel(
  payload: LibraryRecordsResponse,
  departmentLabel?: string,
) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "SCOT Campus UMS — Library";
  wb.created = new Date();

  const sheet = wb.addWorksheet("Borrow & Return Records", {
    views: [{ state: "frozen", ySplit: 5 }],
  });

  // Title banner
  sheet.mergeCells("A1:S1");
  const titleCell = sheet.getCell("A1");
  titleCell.value = "SCOT CAMPUS LIBRARY — BORROW & RETURN TRANSACTIONS REPORT";
  titleCell.font = { name: "Calibri", size: 14, bold: true, color: { argb: "FFFFFFFF" } };
  titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF071B3C" } };
  titleCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  sheet.getRow(1).height = 30;

  // Filters subtitle
  const activeFilters: string[] = [];
  if (payload.filters.date) activeFilters.push(`Date: ${payload.filters.date}`);
  else if (payload.filters.from || payload.filters.to) {
    activeFilters.push(
      `Range: ${payload.filters.from || "Start"} to ${payload.filters.to || "Today"}`,
    );
  }
  if (departmentLabel && departmentLabel !== "All Departments") {
    activeFilters.push(`Department: ${departmentLabel}`);
  }
  if (payload.filters.employeeNo) {
    activeFilters.push(`Employee No: ${payload.filters.employeeNo}`);
  }
  if (payload.filters.status && payload.filters.status !== "ALL") {
    activeFilters.push(`Status: ${STATUS_LABELS[payload.filters.status] ?? payload.filters.status}`);
  }

  sheet.mergeCells("A2:S2");
  const subCell = sheet.getCell("A2");
  subCell.value = `Generated: ${payload.today}  |  Filters: ${activeFilters.length ? activeFilters.join("  ·  ") : "All Records"}`;
  subCell.font = { name: "Calibri", size: 10, italic: true, color: { argb: "FF334155" } };
  subCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
  subCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  sheet.getRow(2).height = 20;

  // Summary counts strip
  sheet.mergeCells("A3:S3");
  const countCell = sheet.getCell("A3");
  const s = payload.summary;
  countCell.value = `Total: ${s.total}   |   Requested: ${s.requested}   |   Issued: ${s.issued}   |   Overdue: ${s.overdue}   |   Returned: ${s.returned}   |   Declined: ${s.rejected}   |   Cancelled: ${s.cancelled}`;
  countCell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF071B3C" } };
  countCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEF3C7" } };
  countCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  sheet.getRow(3).height = 22;

  sheet.getRow(4).height = 8;

  const headers = [
    "Loan No",
    "Employee No",
    "Employee Name",
    "Department",
    "Book Code",
    "Book Title",
    "Author",
    "Category",
    "Class",
    "Subclass",
    "Status",
    "Request Date",
    "Handover Date",
    "Due Date",
    "Duration (Days)",
    "Return Date",
    "Return Condition",
    "Issued By",
    "Notes",
  ];

  const headerRow = sheet.getRow(5);
  headerRow.values = headers;
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF224C94" } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = {
      top: { style: "thin", color: { argb: "FF1E3A8A" } },
      bottom: { style: "medium", color: { argb: "FFF4B700" } },
      left: { style: "thin", color: { argb: "FF3B82F6" } },
      right: { style: "thin", color: { argb: "FF3B82F6" } },
    };
  });

  sheet.columns = [
    { width: 15 },
    { width: 13 },
    { width: 26 },
    { width: 22 },
    { width: 13 },
    { width: 32 },
    { width: 22 },
    { width: 28 },
    { width: 26 },
    { width: 22 },
    { width: 19 },
    { width: 13 },
    { width: 14 },
    { width: 13 },
    { width: 14 },
    { width: 13 },
    { width: 16 },
    { width: 22 },
    { width: 34 },
  ];

  payload.items.forEach((item, idx) => {
    const notesParts = [
      item.requestNotes ? `Request: ${item.requestNotes}` : "",
      item.handoverNotes ? `Handover: ${item.handoverNotes}` : "",
      item.returnNotes ? `Return: ${item.returnNotes}` : "",
      item.rejectionReason ? `Declined: ${item.rejectionReason}` : "",
    ].filter(Boolean);

    const row = sheet.addRow([
      sanitizeSpreadsheetCell(item.loanNo),
      sanitizeSpreadsheetCell(item.employeeNo ?? ""),
      sanitizeSpreadsheetCell(item.employeeName),
      sanitizeSpreadsheetCell(item.departmentName ?? "Unassigned"),
      sanitizeSpreadsheetCell(item.book.bookCode),
      sanitizeSpreadsheetCell(item.book.title),
      sanitizeSpreadsheetCell(item.book.author),
      sanitizeSpreadsheetCell(item.book.category),
      sanitizeSpreadsheetCell(item.book.bookClass ?? ""),
      sanitizeSpreadsheetCell(item.book.subClass ?? ""),
      STATUS_LABELS[item.effectiveStatus] ?? item.effectiveStatus,
      formatDateCell(item.requestedAt),
      formatDateCell(item.handoverDate),
      formatDateCell(item.dueDate),
      item.durationDays ?? "",
      formatDateCell(item.returnedDate),
      sanitizeSpreadsheetCell(item.returnCondition ?? ""),
      sanitizeSpreadsheetCell(item.issuedByName ?? ""),
      sanitizeSpreadsheetCell(notesParts.join(" | ")),
    ]);

    const zebraBg = idx % 2 === 1 ? "FFF8FAFC" : "FFFFFFFF";
    row.eachCell((cell, colNumber) => {
      cell.font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: zebraBg } };
      cell.alignment = {
        vertical: "middle",
        horizontal:
          colNumber === 2 || colNumber === 11 || colNumber === 15 ? "center" : "left",
        wrapText: colNumber === 6 || colNumber === 19,
      };
      cell.border = {
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
        left: { style: "thin", color: { argb: "FFF1F5F9" } },
        right: { style: "thin", color: { argb: "FFF1F5F9" } },
      };
    });

    const statusCell = row.getCell(11);
    const st = STATUS_STYLE[item.effectiveStatus];
    if (st) {
      statusCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: st.bg } };
      statusCell.font = { name: "Calibri", size: 10, bold: true, color: { argb: st.fg } };
    }
  });

  sheet.autoFilter = {
    from: "A5",
    to: `S${Math.max(5, 5 + payload.items.length)}`,
  };

  // Sheet 2: Department Summary
  const summarySheet = wb.addWorksheet("Summary");
  summarySheet.mergeCells("A1:H1");
  const sTitle = summarySheet.getCell("A1");
  sTitle.value = "SCOT LIBRARY — TRANSACTIONS BY DEPARTMENT";
  sTitle.font = { name: "Calibri", size: 13, bold: true, color: { argb: "FFFFFFFF" } };
  sTitle.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF071B3C" } };
  sTitle.alignment = { vertical: "middle", indent: 1 };
  summarySheet.getRow(1).height = 28;

  const sHeader = summarySheet.getRow(3);
  sHeader.values = [
    "Department",
    "Requested",
    "Issued",
    "Overdue",
    "Returned",
    "Declined",
    "Cancelled",
    "Total",
  ];
  sHeader.height = 22;
  sHeader.eachCell((cell) => {
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF224C94" } };
    cell.alignment = { vertical: "middle", horizontal: "center" };
  });

  const byDept = new Map<
    string,
    {
      requested: number;
      issued: number;
      overdue: number;
      returned: number;
      rejected: number;
      cancelled: number;
      total: number;
    }
  >();
  for (const item of payload.items) {
    const dept = item.departmentName || "Unassigned";
    const bucket = byDept.get(dept) ?? {
      requested: 0,
      issued: 0,
      overdue: 0,
      returned: 0,
      rejected: 0,
      cancelled: 0,
      total: 0,
    };
    bucket.total += 1;
    if (item.effectiveStatus === "REQUESTED") bucket.requested += 1;
    else if (item.effectiveStatus === "OVERDUE") bucket.overdue += 1;
    else if (item.effectiveStatus === "ISSUED") bucket.issued += 1;
    else if (item.effectiveStatus === "RETURNED") bucket.returned += 1;
    else if (item.effectiveStatus === "REJECTED") bucket.rejected += 1;
    else if (item.effectiveStatus === "CANCELLED") bucket.cancelled += 1;
    byDept.set(dept, bucket);
  }

  for (const [dept, counts] of [...byDept.entries()].sort((a, b) =>
    a[0].localeCompare(b[0]),
  )) {
    const r = summarySheet.addRow([
      dept,
      counts.requested,
      counts.issued,
      counts.overdue,
      counts.returned,
      counts.rejected,
      counts.cancelled,
      counts.total,
    ]);
    r.eachCell((cell, col) => {
      cell.font = { name: "Calibri", size: 10, bold: col === 8 };
      cell.alignment = { horizontal: col === 1 ? "left" : "center", vertical: "middle" };
      cell.border = { bottom: { style: "thin", color: { argb: "FFE2E8F0" } } };
    });
  }
  summarySheet.columns = [
    { width: 28 },
    { width: 13 },
    { width: 13 },
    { width: 13 },
    { width: 13 },
    { width: 13 },
    { width: 13 },
    { width: 13 },
  ];

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `SCOT-Library-Records-${payload.today}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
