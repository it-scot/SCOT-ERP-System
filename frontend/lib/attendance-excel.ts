import {
  MONTH_LABELS,
  formatClock,
  type AttendanceRegisterRecord,
  type AttendanceRegisterStaff,
} from "@/lib/attendance";
import { buildPdfFilename } from "@/lib/pdf-filename";
import { sanitizeSpreadsheetCell } from "@/lib/spreadsheet-sanitize";
import { formatStaffCardName } from "@/lib/users";

const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function formatHhMm(totalMinutes: number): string {
  if (!totalMinutes || totalMinutes <= 0) return "";
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function isoDayOfWeek(year: number, month: number, day: number): number {
  const utcDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return utcDay === 0 ? 7 : utcDay; // 1 = Mon ... 7 = Sun
}

function formatExcelDate(year: number, month: number, day: number): string {
  const yyyy = String(year);
  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  const weekday = WEEKDAY_SHORT[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  return `${yyyy}-${mm}-${dd} (${weekday})`;
}

function resolveException(input: {
  isWorkingDay: boolean;
  record?: AttendanceRegisterRecord;
}): string {
  const { isWorkingDay, record } = input;
  if (record?.status === "HOLIDAY") return "Holiday";
  if (record?.status === "ON_LEAVE") return "On Leave";
  if (!isWorkingDay) {
    return record?.checkIn || record?.isOffDayPunch
      ? "Off-Day Punch"
      : "Non-Working Day";
  }
  if (record?.checkIn && !record.checkOut) return "Missing Clock-Out";
  return "";
}

export async function downloadAttendanceExcel(input: {
  staff: AttendanceRegisterStaff[];
  rows: AttendanceRegisterRecord[];
  year: number;
  month: number;
  departmentLabel: string;
  employeeLabel: string;
}) {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "SCOT Campus ERP";
  workbook.created = new Date();

  const monthName = MONTH_LABELS[input.month - 1] ?? String(input.month);
  const sheetTitle = `${monthName} ${input.year}`.slice(0, 31);
  const sheet = workbook.addWorksheet(sheetTitle, {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  sheet.columns = [
    { header: "EmpID", key: "empId", width: 11 },
    { header: "Name", key: "name", width: 26 },
    { header: "Date", key: "date", width: 18 },
    { header: "On duty", key: "onDuty", width: 11 },
    { header: "Off duty", key: "offDuty", width: 11 },
    { header: "Clock in", key: "clockIn", width: 11 },
    { header: "Clock out", key: "clockOut", width: 11 },
    { header: "Late", key: "late", width: 10 },
    { header: "Early", key: "early", width: 10 },
    { header: "Absent", key: "absent", width: 10 },
    { header: "OT Time", key: "otTime", width: 11 },
    { header: "Work Time", key: "workTime", width: 12 },
    { header: "Exception", key: "exception", width: 19 },
    { header: "Department", key: "department", width: 24 },
  ];

  // Header styling (SCOT Deep Navy)
  const headerRow = sheet.getRow(1);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF071B3C" },
    };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.border = {
      top: { style: "thin", color: { argb: "FF071B3C" } },
      bottom: { style: "medium", color: { argb: "FFF4B700" } },
      left: { style: "thin", color: { argb: "FF1E3A5F" } },
      right: { style: "thin", color: { argb: "FF1E3A5F" } },
    };
  });

  // Index records by `${userId}|YYYY-MM-DD`
  const recordMap = new Map<string, AttendanceRegisterRecord>();
  for (const row of input.rows) {
    const key = `${row.userId}|${row.date.slice(0, 10)}`;
    recordMap.set(key, row);
  }

  const daysInMonth = new Date(Date.UTC(input.year, input.month, 0)).getUTCDate();
  const sortedStaff = [...input.staff].sort((a, b) =>
    formatStaffCardName(a).localeCompare(formatStaffCardName(b)),
  );

  for (const person of sortedStaff) {
    const empId = person.employeeId ?? "";
    const name = formatStaffCardName(person);
    const dept = person.department?.name ?? "Unassigned";

    for (let day = 1; day <= daysInMonth; day += 1) {
      const dateKey = `${input.year}-${String(input.month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const dow = isoDayOfWeek(input.year, input.month, day);
      const schedule = person.workSchedules?.find((s) => s.dayOfWeek === dow) ?? {
        dayOfWeek: dow,
        startTime: "08:00",
        endTime: "17:00",
        isWorking: dow >= 1 && dow <= 5,
      };
      const record = recordMap.get(`${person.id}|${dateKey}`);
      const isHoliday = record?.status === "HOLIDAY";
      const isNonWorking = !schedule.isWorking || isHoliday;
      const isOffDayPunch = isNonWorking && Boolean(record?.checkIn || record?.isOffDayPunch);
      const exception = resolveException({ isWorkingDay: schedule.isWorking, record });

      const added = sheet.addRow({
        empId: sanitizeSpreadsheetCell(empId),
        name: sanitizeSpreadsheetCell(name),
        date: formatExcelDate(input.year, input.month, day),
        onDuty: schedule.isWorking ? schedule.startTime : "",
        offDuty: schedule.isWorking ? schedule.endTime : "",
        clockIn: record?.checkIn ? formatClock(record.checkIn) : "",
        clockOut: record?.checkOut ? formatClock(record.checkOut) : "",
        late: record && record.lateMinutes > 0 ? formatHhMm(record.lateMinutes) : "",
        early:
          record && record.earlyLeaveMinutes > 0
            ? formatHhMm(record.earlyLeaveMinutes)
            : "",
        absent: record?.status === "ABSENT" ? "True" : "",
        otTime:
          record && record.otHours > 0
            ? formatHhMm(Math.round(record.otHours * 60))
            : "",
        workTime:
          record && (record.workedMinutes ?? 0) > 0
            ? formatHhMm(record.workedMinutes!)
            : "",
        exception: sanitizeSpreadsheetCell(exception),
        department: sanitizeSpreadsheetCell(dept),
      });

      added.height = 19;
      added.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        cell.font = { size: 10, color: { argb: "FF0F172A" } };
        cell.alignment = {
          vertical: "middle",
          horizontal:
            colNumber === 2 || colNumber === 13 || colNumber === 14
              ? "left"
              : "center",
        };
        cell.border = {
          top: { style: "thin", color: { argb: "FFE2E8F0" } },
          bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
          left: { style: "thin", color: { argb: "FFE2E8F0" } },
          right: { style: "thin", color: { argb: "FFE2E8F0" } },
        };

        // Highlight non-working days (weekends, shift off-days, holidays)
        if (isNonWorking) {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: isOffDayPunch ? "FFFDE68A" : "FFFEF3C7" },
          };
          if (colNumber === 3 || colNumber === 13) {
            cell.font = { size: 10, bold: true, color: { argb: "FF92400E" } };
          }
        } else if (record?.status === "ABSENT" && colNumber === 10) {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFFFE4E6" },
          };
          cell.font = { size: 10, bold: true, color: { argb: "FFBE123C" } };
        } else if (record?.status === "ON_LEAVE" && colNumber === 13) {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFE0F2FE" },
          };
          cell.font = { size: 10, bold: true, color: { argb: "FF0369A1" } };
        }
      });
    }
  }

  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(1, sheet.rowCount), column: 14 },
  };

  const monthPad = String(input.month).padStart(2, "0");
  const deptContext =
    input.departmentLabel && !/^all(\s|$)/i.test(input.departmentLabel.trim())
      ? input.departmentLabel
      : null;
  const employeeContext =
    input.employeeLabel && !/^all(\s|$)/i.test(input.employeeLabel.trim())
      ? input.employeeLabel
      : null;

  const baseName = buildPdfFilename(
    "scot",
    "staff-attendance",
    `${input.year}-${monthPad}`,
    deptContext,
    employeeContext,
  ).replace(/\.pdf$/i, ".xlsx");

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = baseName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
