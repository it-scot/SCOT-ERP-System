import {
  ATTENDANCE_STATUS_LABELS,
  MONTH_LABELS,
  formatAttendanceDate,
  formatClock,
  formatHours,
  formatMinutes,
  type AttendanceRegisterRecord,
} from "@/lib/attendance";
import { buildPdfFilename } from "@/lib/pdf-filename";

export async function downloadAttendancePdf(input: {
  rows: AttendanceRegisterRecord[];
  year: number;
  month: number;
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
  const monthLabel = MONTH_LABELS[input.month - 1] ?? String(input.month);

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
  doc.text("Staff Attendance Report", pageWidth - 14, 13, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text(`Generated ${generated}`, pageWidth - 14, 20, { align: "right" });

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.text(`Department: ${input.departmentLabel}`, 14, 38);
  doc.text(`Employee: ${input.employeeLabel}`, 90, 38);
  doc.text(`Year: ${input.year}`, 180, 38);
  doc.text(`Month: ${monthLabel}`, 220, 38);
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`${input.rows.length} attendance rows shown.`, 14, 44);

  autoTable(doc, {
    startY: 48,
    head: [
      [
        "Staff Name",
        "Staff ID",
        "Department",
        "Date",
        "Check-In",
        "Check-Out",
        "Late Arrival",
        "Early Leave",
        "OT Hours",
        "Status",
      ],
    ],
    body: input.rows.map((row) => [
      row.user.fullName,
      row.user.employeeId ?? "—",
      row.user.department?.name ?? "Unassigned",
      formatAttendanceDate(row.date),
      formatClock(row.checkIn),
      formatClock(row.checkOut),
      formatMinutes(row.lateMinutes),
      formatMinutes(row.earlyLeaveMinutes),
      row.otHours ? `${formatHours(row.otHours)}${row.isDoubleOt ? " 2×" : ""}` : "—",
      ATTENDANCE_STATUS_LABELS[row.status],
    ]),
    styles: {
      font: "helvetica",
      fontSize: 7.5,
      cellPadding: 2,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: navy,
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
      const page = doc.getNumberOfPages();
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `SCOT Campus  ·  Staff Attendance Report  ·  Page ${page}`,
        data.settings.margin.left,
        doc.internal.pageSize.getHeight() - 8,
      );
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
