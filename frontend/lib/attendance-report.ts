import {
  ATTENDANCE_STATUS_LABELS,
  MONTH_LABELS,
  formatAttendanceDate,
  formatClock,
  formatDurationMinutes,
  formatHours,
  formatLeaveDiscrepancyTag,
  formatMinutes,
  type AttendanceRegisterRecord,
} from "@/lib/attendance";
import {
  PDF_MUTED,
  PDF_NAVY,
  PDF_TEXT,
  drawPdfFooter,
  drawPdfLetterhead,
} from "@/lib/pdf-letterhead";
import { buildPdfFilename } from "@/lib/pdf-filename";
import { formatStaffCardName } from "@/lib/users";

export async function downloadAttendancePdf(input: {
  rows: AttendanceRegisterRecord[];
  year: number;
  month: number;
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
  const monthLabel = MONTH_LABELS[input.month - 1] ?? String(input.month);

  const contentY = await drawPdfLetterhead(doc, {
    title: "Staff Attendance Report",
    dateLine: `Generated ${generated}`,
    logoUrl: input.logoUrl,
  });

  doc.setTextColor(...PDF_TEXT);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Department: ${input.departmentLabel}`, 14, contentY);
  doc.text(`Employee: ${input.employeeLabel}`, 90, contentY);
  doc.text(`Year: ${input.year}`, 180, contentY);
  doc.text(`Month: ${monthLabel}`, 220, contentY);
  doc.setFontSize(8);
  doc.setTextColor(...PDF_MUTED);
  doc.text(`${input.rows.length} attendance rows shown.`, 14, contentY + 6);

  autoTable(doc, {
    startY: contentY + 10,
    head: [
      [
        "Staff Name",
        "Staff ID",
        "Department",
        "Date",
        "First IN",
        "Last OUT",
        "Worked",
        "Late",
        "Early",
        "OT",
        "Status",
        "Leave / Remarks",
      ],
    ],
    body: input.rows.map((row) => {
      const statusText =
        row.status === "ON_LEAVE" && row.leaveInfo?.type === "ANNUAL"
          ? "On Annual Leave"
          : ATTENDANCE_STATUS_LABELS[row.status];
      const remarkParts: string[] = [];
      if (row.leaveDiscrepancy) {
        remarkParts.push(formatLeaveDiscrepancyTag(row.leaveDiscrepancy));
      } else if (row.isLeavePunch) {
        remarkParts.push("Present During Approved Leave");
      } else if (row.isOffDayPunch) {
        remarkParts.push("Off-Day Punch");
      }
      if (row.adjustedStartTime) {
        remarkParts.push(`Expected ${row.adjustedStartTime}`);
      }
      if (row.adjustedEndTime) {
        remarkParts.push(`Out ${row.adjustedEndTime}`);
      }
      return [
        formatStaffCardName(row.user),
        row.user.employeeId ?? "—",
        row.user.department?.name ?? "Unassigned",
        formatAttendanceDate(row.date),
        formatClock(row.checkIn),
        formatClock(row.checkOut),
        formatDurationMinutes(row.workedMinutes),
        formatMinutes(row.lateMinutes),
        formatMinutes(row.earlyLeaveMinutes),
        row.otHours ? `${formatHours(row.otHours)}${row.isDoubleOt ? " 2×" : ""}` : "—",
        statusText,
        remarkParts.length > 0 ? remarkParts.join(" · ") : "—",
      ];
    }),
    styles: {
      font: "helvetica",
      fontSize: 7.5,
      cellPadding: 2,
      textColor: PDF_TEXT,
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: PDF_NAVY,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 7.5,
    },
    alternateRowStyles: { fillColor: [240, 243, 255] },
    columnStyles: {
      1: { cellWidth: 18 },
      4: { cellWidth: 20 },
      5: { cellWidth: 20 },
      8: { halign: "right", cellWidth: 20 },
    },
    margin: { left: 10, right: 10 },
    didDrawPage: (data) => {
      drawPdfFooter(doc, {
        leftText: "SCOT Campus  ·  Staff Attendance Report",
        page: doc.getNumberOfPages(),
        marginX: data.settings.margin.left,
      });
    },
  });

  const monthPad = String(input.month).padStart(2, "0");
  const deptContext =
    input.departmentLabel && !/^all(\s|$)/i.test(input.departmentLabel.trim())
      ? input.departmentLabel
      : null;
  const employeeContext =
    input.employeeLabel && !/^all(\s|$)/i.test(input.employeeLabel.trim())
      ? input.employeeLabel
      : null;
  doc.save(
    buildPdfFilename(
      "scot",
      "staff-attendance",
      `${input.year}-${monthPad}`,
      deptContext,
      employeeContext,
    ),
  );
}
