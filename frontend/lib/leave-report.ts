import { pickBalance, type LeaveOverviewRow } from "@/lib/leave";
import { buildPdfFilename } from "@/lib/pdf-filename";
import { formatProfileDate } from "@/lib/users";

export type LeaveReportRow = {
  id: string;
  name: string;
  staffId: string;
  department: string;
  joined: string;
  annual: string;
  casual: string;
  compOff: string;
};

export function toLeaveReportRows(rows: LeaveOverviewRow[]): LeaveReportRow[] {
  return rows.map((row) => {
    const annual = pickBalance(row.balances, "ANNUAL");
    const casual = pickBalance(row.balances, "CASUAL");
    const comp = pickBalance(row.balances, "COMP_OFF");
    return {
      id: row.user.id,
      name: row.user.fullName,
      staffId: row.user.employeeId ?? "—",
      department: row.user.department?.name ?? "Unassigned",
      joined: formatProfileDate(row.user.joinedAt),
      annual: formatBalance(annual),
      casual: formatBalance(casual),
      compOff: formatBalance(comp),
    };
  });
}

function formatBalance(balance?: { remaining: number; entitled: number }) {
  return `${Math.max(0, balance?.remaining ?? 0)}/${balance?.entitled ?? 0}`;
}

export async function downloadLeaveBalancesPdf(input: {
  rows: LeaveOverviewRow[];
  year: number;
  departmentLabel: string;
  employeeLabel: string;
}) {
  const [{ jsPDF }, autoTableModule] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const autoTable = autoTableModule.default;
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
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
  const tableRows = toLeaveReportRows(input.rows);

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
  doc.setFontSize(13);
  doc.text("Leave Balances Report", pageWidth - 14, 13, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text(`Generated ${generated}`, pageWidth - 14, 20, { align: "right" });

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.text(`Department: ${input.departmentLabel}`, 14, 38);
  doc.text(`Employee: ${input.employeeLabel}`, 90, 38);
  doc.text(`Year: ${input.year}`, 180, 38);
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`${tableRows.length} staff shown. Annual, Casual, and Comp-off are remaining / entitled.`, 14, 44);

  autoTable(doc, {
    startY: 48,
    head: [["Staff Name", "Staff ID", "Department", "Joined Date", "Annual", "Casual", "Comp-off"]],
    body: tableRows.map((row) => [
      row.name,
      row.staffId,
      row.department,
      row.joined,
      row.annual,
      row.casual,
      row.compOff,
    ]),
    styles: {
      font: "helvetica",
      fontSize: 8.5,
      cellPadding: 2.4,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: navy,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8.5,
    },
    alternateRowStyles: { fillColor: [240, 243, 255] },
    columnStyles: {
      1: { cellWidth: 22 },
      4: { halign: "right" },
      5: { halign: "right" },
      6: { halign: "right" },
    },
    margin: { left: 14, right: 14 },
    didDrawPage: (data) => {
      const page = doc.getNumberOfPages();
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `SCOT Campus  ·  Leave Balances Report  ·  Page ${page}`,
        data.settings.margin.left,
        doc.internal.pageSize.getHeight() - 8,
      );
    },
  });

  const deptContext =
    input.departmentLabel && !/^all(\s|$)/i.test(input.departmentLabel.trim())
      ? input.departmentLabel
      : null;
  const employeeContext =
    input.employeeLabel && !/^all(\s|$)/i.test(input.employeeLabel.trim())
      ? input.employeeLabel
      : null;
  doc.save(
    buildPdfFilename("scot", "leave-balances", String(input.year), deptContext, employeeContext),
  );
}
