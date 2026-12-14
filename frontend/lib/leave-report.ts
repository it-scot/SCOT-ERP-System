import { formatCasualBalance, pickBalance, type LeaveOverviewRow } from "@/lib/leave";
import {
  PDF_MUTED,
  PDF_NAVY,
  PDF_TEXT,
  drawPdfFooter,
  drawPdfLetterhead,
} from "@/lib/pdf-letterhead";
import { buildPdfFilename } from "@/lib/pdf-filename";
import { formatProfileDate, formatStaffCardName } from "@/lib/users";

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
      name: formatStaffCardName(row.user),
      staffId: row.user.employeeId ?? "—",
      department: row.user.department?.name ?? "Unassigned",
      joined: formatProfileDate(row.user.joinedAt),
      annual: formatBalance(annual),
      casual: formatCasualReportBalance(casual),
      compOff: formatBalance(comp),
    };
  });
}

function formatBalance(balance?: { remaining: number; entitled: number }) {
  return `${Math.max(0, balance?.remaining ?? 0)}/${balance?.entitled ?? 0}`;
}

function formatCasualReportBalance(balance?: { remaining: number; entitled: number }) {
  const remaining = formatCasualBalance(Math.max(0, balance?.remaining ?? 0));
  const entitled = balance?.entitled ?? 0;
  return `${remaining} / ${entitled}d`;
}

export async function downloadLeaveBalancesPdf(input: {
  rows: LeaveOverviewRow[];
  year: number;
  departmentLabel: string;
  employeeLabel: string;
  logoUrl?: string | null;
}) {
  const [{ jsPDF }, autoTableModule] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const autoTable = autoTableModule.default;
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const generated = new Date().toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  const tableRows = toLeaveReportRows(input.rows);

  const contentY = await drawPdfLetterhead(doc, {
    title: "Leave Balances Report",
    dateLine: `Generated ${generated}`,
    logoUrl: input.logoUrl,
  });

  doc.setTextColor(...PDF_TEXT);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Department: ${input.departmentLabel}`, 14, contentY);
  doc.text(`Employee: ${input.employeeLabel}`, 90, contentY);
  doc.text(`Year: ${input.year}`, 180, contentY);
  doc.setFontSize(8);
  doc.setTextColor(...PDF_MUTED);
  doc.text(
    `${tableRows.length} staff shown. Annual, Casual, and Comp-off are remaining / entitled.`,
    14,
    contentY + 6,
  );

  autoTable(doc, {
    startY: contentY + 10,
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
      1: { cellWidth: 22 },
      4: { halign: "right" },
      5: { halign: "right" },
      6: { halign: "right" },
    },
    margin: { left: 14, right: 14 },
    didDrawPage: (data) => {
      drawPdfFooter(doc, {
        leftText: "SCOT Campus  ·  Leave Balances Report",
        page: doc.getNumberOfPages(),
        marginX: data.settings.margin.left,
      });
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
