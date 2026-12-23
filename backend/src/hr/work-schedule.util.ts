import { StaffType } from '@prisma/client';

export const ACADEMIC_OFF_DAYS = new Set([2, 3]); // Tuesday, Wednesday
export const NON_ACADEMIC_OFF_DAYS = new Set([6, 7]); // Saturday, Sunday

export const DEFAULT_WORK_HOURS: Record<
  StaffType,
  { startTime: string; endTime: string }
> = {
  ACADEMIC: { startTime: '08:30', endTime: '16:30' },
  NON_ACADEMIC: { startTime: '08:00', endTime: '17:00' },
};

export function weeklyOffDays(staffType: StaffType): Set<number> {
  return staffType === StaffType.ACADEMIC
    ? ACADEMIC_OFF_DAYS
    : NON_ACADEMIC_OFF_DAYS;
}

export function isWeeklyHoliday(
  staffType: StaffType,
  dayOfWeek: number,
): boolean {
  return weeklyOffDays(staffType).has(dayOfWeek);
}

export function jsDayToScheduleDay(jsDay: number): number {
  return jsDay === 0 ? 7 : jsDay;
}

export function buildDefaultWorkSchedules(
  staffType: StaffType,
  hours?: { startTime: string; endTime: string },
) {
  const { startTime, endTime } = hours ?? DEFAULT_WORK_HOURS[staffType];
  return [1, 2, 3, 4, 5, 6, 7].map((dayOfWeek) => ({
    dayOfWeek,
    startTime,
    endTime,
    isWorking: !isWeeklyHoliday(staffType, dayOfWeek),
  }));
}

/** Build Mon–Sun rows from an assigned Working Shift (hours + offDays). */
export function buildWorkSchedulesFromShift(shift: {
  startTime: string;
  endTime: string;
  offDays: number[];
}) {
  const off = new Set(shift.offDays);
  return [1, 2, 3, 4, 5, 6, 7].map((dayOfWeek) => ({
    dayOfWeek,
    startTime: shift.startTime,
    endTime: shift.endTime,
    isWorking: !off.has(dayOfWeek),
  }));
}
