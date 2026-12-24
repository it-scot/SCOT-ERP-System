import {
  HolidayAudience,
  ManagedHolidayType,
  StaffType,
} from '@prisma/client';

const COLOMBO_TZ = 'Asia/Colombo';

/**
 * Holiday audiences that apply to a staff member with the given `staffType`.
 * System admins or users without a `staffType` only match `ALL_STAFF`.
 */
export function holidayAudiencesForStaffType(
  staffType?: StaffType | null,
): HolidayAudience[] {
  if (staffType === StaffType.ACADEMIC) {
    return [HolidayAudience.ALL_STAFF, HolidayAudience.ACADEMIC];
  }
  if (staffType === StaffType.NON_ACADEMIC) {
    return [HolidayAudience.ALL_STAFF, HolidayAudience.NON_ACADEMIC];
  }
  return [HolidayAudience.ALL_STAFF];
}

export function holidayMatchesStaffType(
  audience: HolidayAudience,
  staffType?: StaffType | null,
): boolean {
  if (audience === HolidayAudience.ALL_STAFF) return true;
  if (audience === HolidayAudience.ACADEMIC) {
    return staffType === StaffType.ACADEMIC;
  }
  if (audience === HolidayAudience.NON_ACADEMIC) {
    return staffType === StaffType.NON_ACADEMIC;
  }
  return false;
}

/**
 * `EVENT` rows are informational campus events (they can disable bookings if
 * `disableBooking` is true, but they do NOT grant time off, holiday attendance,
 * double OT, or alter leave working-day calculations).
 */
export function isTimeOffHolidayType(type: ManagedHolidayType): boolean {
  return type !== ManagedHolidayType.EVENT;
}

export function colomboDateKeyForInstant(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: COLOMBO_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/**
 * Enumerates every Asia/Colombo calendar date (`YYYY-MM-DD`) touched by `[start, end)`.
 * Handles multi-day ranges so intermediate days are never skipped.
 */
export function enumerateColomboDateKeys(start: Date, end: Date): string[] {
  const startKey = colomboDateKeyForInstant(start);
  const inclusiveEnd =
    end.getTime() > start.getTime() ? new Date(end.getTime() - 1) : start;
  const endKey = colomboDateKeyForInstant(inclusiveEnd);
  if (startKey === endKey) return [startKey];

  const keys: string[] = [];
  const cursor = new Date(`${startKey}T00:00:00.000Z`);
  const limit = new Date(`${endKey}T00:00:00.000Z`);
  let guard = 0;
  while (cursor <= limit && guard < 60) {
    keys.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    guard += 1;
  }
  return keys;
}
