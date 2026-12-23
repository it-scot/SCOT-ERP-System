import {
  AttendanceStatus,
  LeaveType,
  PrismaClient,
  StaffType,
} from '@prisma/client';
import { isStatutoryHoliday, utcDateOnly } from '../src/hr/holidays';
import {
  annualEntitlement,
  casualEntitlement,
  buildLeaveBalanceCreates,
} from '../src/hr/leave-entitlement';
import {
  LATE_GRACE_MINUTES,
  minutesBetween,
  overtimePay,
  parseTimeOnDate,
  roundHours,
} from '../src/hr/overtime';
import {
  isWeeklyHoliday,
  jsDayToScheduleDay,
} from '../src/hr/work-schedule.util';

type SeedUser = {
  email: string;
  staffType: StaffType;
  joinedAt: Date;
  workStart: string;
  workEnd: string;
};

/** Through today so Staff Attendance & My Attendance always have current-month sample data. */
const TODAY = new Date();
const SEED_END = new Date(TODAY.getFullYear(), TODAY.getMonth(), TODAY.getDate());
const SEED_START = new Date(2025, 0, 1);

/** Curated Nov 2026 outcomes so the status donut / trend charts look realistic. */
type ShowcaseKind =
  | 'PRESENT'
  | 'LATE'
  | 'ABSENT'
  | 'ON_LEAVE'
  | 'PRESENT_OT'
  | 'OFF_DAY';

function novemberShowcaseKind(
  email: string,
  day: Date,
  staffType: StaffType,
  workingDay: boolean,
): ShowcaseKind | null {
  if (day.getFullYear() !== 2026 || day.getMonth() !== 10) return null;
  const d = day.getDate();
  if (d > 7) return null;

  // Off-day punches on academic Tue/Wed and non-academic Sat/Sun in the first week.
  if (!workingDay) {
    if (staffType === StaffType.ACADEMIC && (d === 3 || d === 4)) {
      // Tue 3 / Wed 4 — a few academics punch for OT / lab cover
      if (
        email === 'kasun.rathnayake@scot.lk' ||
        email === 'hod.test@scot.lk' ||
        email === 'sanduni.wijesinghe@scot.lk'
      ) {
        return 'OFF_DAY';
      }
    }
    if (staffType === StaffType.NON_ACADEMIC && (d === 1 || d === 7)) {
      if (
        email === 'it@scot.lk' ||
        email === 'hasitha.perera@scot.lk' ||
        email === 'admin@scot.lk'
      ) {
        return 'OFF_DAY';
      }
    }
    return null;
  }

  // Rotate statuses across staff + day so cards/charts are non-empty.
  const roster: Record<string, ShowcaseKind[]> = {
    'hr@scot.lk': ['PRESENT', 'LATE', 'PRESENT_OT', 'PRESENT', 'PRESENT', 'LATE', 'PRESENT'],
    'it@scot.lk': ['PRESENT_OT', 'PRESENT', 'LATE', 'PRESENT', 'ABSENT', 'PRESENT_OT', 'OFF_DAY'],
    'admin@scot.lk': ['PRESENT', 'PRESENT', 'PRESENT_OT', 'LATE', 'PRESENT', 'ON_LEAVE', 'OFF_DAY'],
    'hod.test@scot.lk': ['LATE', 'PRESENT', 'OFF_DAY', 'OFF_DAY', 'PRESENT_OT', 'PRESENT', 'LATE'],
    'sanduni.wijesinghe@scot.lk': [
      'PRESENT',
      'ON_LEAVE',
      'OFF_DAY',
      'OFF_DAY',
      'LATE',
      'PRESENT',
      'PRESENT_OT',
    ],
    'kasun.rathnayake@scot.lk': [
      'PRESENT_OT',
      'LATE',
      'OFF_DAY',
      'OFF_DAY',
      'PRESENT',
      'ABSENT',
      'PRESENT',
    ],
    'tharushi.gunasekara@scot.lk': [
      'ON_LEAVE',
      'PRESENT',
      'OFF_DAY',
      'OFF_DAY',
      'LATE',
      'PRESENT_OT',
      'PRESENT',
    ],
    'isuru.bandara@scot.lk': [
      'PRESENT',
      'ABSENT',
      'LATE',
      'PRESENT_OT',
      'PRESENT',
      'LATE',
      'PRESENT',
    ],
    'hasitha.perera@scot.lk': [
      'LATE',
      'PRESENT_OT',
      'PRESENT',
      'ON_LEAVE',
      'PRESENT',
      'LATE',
      'OFF_DAY',
    ],
    'malsha.fernando@scot.lk': [
      'PRESENT',
      'PRESENT',
      'ABSENT',
      'LATE',
      'PRESENT_OT',
      'PRESENT',
      'PRESENT',
    ],
    'ravindu.silva@scot.lk': [
      'PRESENT_OT',
      'LATE',
      'PRESENT',
      'PRESENT',
      'ON_LEAVE',
      'PRESENT',
      'PRESENT',
    ],
  };

  const week = roster[email];
  if (!week) {
    // Fallback rotation for any extra seed users
    const kinds: ShowcaseKind[] = [
      'PRESENT',
      'LATE',
      'PRESENT_OT',
      'ABSENT',
      'ON_LEAVE',
      'PRESENT',
      'LATE',
    ];
    return kinds[(d - 1) % kinds.length];
  }
  return week[d - 1] ?? 'PRESENT';
}

function mulberry32(seed: number) {
  return () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function eachDay(from: Date, to: Date): Date[] {
  const days: Date[] = [];
  const cursor = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate());
  while (cursor <= end) {
    days.push(new Date(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60_000);
}

function weekOfMonth(date: Date): number {
  return Math.ceil(date.getDate() / 7);
}

function isForcedOffDayPunch(date: Date, staffType: StaffType): boolean {
  const day = jsDayToScheduleDay(date.getDay());
  const week = weekOfMonth(date);
  if (staffType === StaffType.ACADEMIC) {
    return (day === 2 && week === 2) || (day === 3 && week === 3);
  }
  return (day === 6 && week === 1) || (day === 7 && week === 3);
}

function punchRow(input: {
  userId: string;
  date: Date;
  checkIn: Date | null;
  checkOut: Date | null;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  otHours: number;
  isDoubleOt: boolean;
  status: AttendanceStatus;
  isOffDayPunch: boolean;
}) {
  return {
    userId: input.userId,
    date: utcDateOnly(input.date.getFullYear(), input.date.getMonth(), input.date.getDate()),
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    lateMinutes: input.lateMinutes,
    earlyLeaveMinutes: input.earlyLeaveMinutes,
    otHours: input.otHours,
    otPay: overtimePay(input.otHours, input.isDoubleOt),
    isDoubleOt: input.isDoubleOt,
    status: input.status,
    isOffDayPunch: input.isOffDayPunch,
  };
}

export async function seedAttendanceAndLeave(
  prisma: PrismaClient,
  users: SeedUser[],
  userIdByEmail: Record<string, string>,
): Promise<void> {
  const userIds = users
    .map((user) => userIdByEmail[user.email])
    .filter((id): id is string => Boolean(id));

  await prisma.attendance.deleteMany({ where: { userId: { in: userIds } } });

  const attendanceRows: ReturnType<typeof punchRow>[] = [];
  const leaveUsed = new Map<
    string,
    Record<number, { annual: number; casual: number; noPay: number; compOff: number }>
  >();

  const bump = (
    userId: string,
    year: number,
    field: 'annual' | 'casual' | 'noPay' | 'compOff',
    amount = 1,
  ) => {
    const byYear = leaveUsed.get(userId) ?? {};
    const current = byYear[year] ?? { annual: 0, casual: 0, noPay: 0, compOff: 0 };
    current[field] += amount;
    byYear[year] = current;
    leaveUsed.set(userId, byYear);
  };

  for (const user of users) {
    const userId = userIdByEmail[user.email];
    if (!userId) continue;

    const start =
      user.joinedAt > SEED_START ? new Date(user.joinedAt) : new Date(SEED_START);
    const rng = mulberry32(hashSeed(userId));

    for (const day of eachDay(start, SEED_END)) {
      const year = day.getFullYear();
      const dayOfWeek = jsDayToScheduleDay(day.getDay());
      const workingDay = !isWeeklyHoliday(user.staffType, dayOfWeek);
      const holiday = isStatutoryHoliday(day);
      const startAt = parseTimeOnDate(day, user.workStart);
      const endAt = parseTimeOnDate(day, user.workEnd);

      if (holiday) {
        if (rng() < 0.08) {
          const checkIn = addMinutes(startAt, Math.floor(rng() * 20));
          const checkOut = addMinutes(endAt, 30 + Math.floor(rng() * 90));
          const otHours = roundHours(minutesBetween(checkIn, checkOut) / 60);
          attendanceRows.push(
            punchRow({
              userId,
              date: day,
              checkIn,
              checkOut,
              lateMinutes: 0,
              earlyLeaveMinutes: 0,
              otHours,
              isDoubleOt: true,
              status: AttendanceStatus.PRESENT,
              isOffDayPunch: !workingDay,
            }),
          );
          if (!workingDay) bump(userId, year, 'compOff', 1);
        } else {
          attendanceRows.push(
            punchRow({
              userId,
              date: day,
              checkIn: null,
              checkOut: null,
              lateMinutes: 0,
              earlyLeaveMinutes: 0,
              otHours: 0,
              isDoubleOt: false,
              status: AttendanceStatus.HOLIDAY,
              isOffDayPunch: false,
            }),
          );
        }
        continue;
      }

      const showcase = novemberShowcaseKind(
        user.email,
        day,
        user.staffType,
        workingDay,
      );

      if (!workingDay) {
        const forceOffDay =
          showcase === 'OFF_DAY' ||
          isForcedOffDayPunch(day, user.staffType) ||
          rng() < 0.04;
        if (forceOffDay) {
          const checkIn = addMinutes(startAt, 15 + Math.floor(rng() * 40));
          const checkOut = addMinutes(checkIn, 240 + Math.floor(rng() * 180));
          const otHours = roundHours(minutesBetween(checkIn, checkOut) / 60);
          attendanceRows.push(
            punchRow({
              userId,
              date: day,
              checkIn,
              checkOut,
              lateMinutes: 0,
              earlyLeaveMinutes: 0,
              otHours,
              isDoubleOt: false,
              status: AttendanceStatus.PRESENT,
              isOffDayPunch: true,
            }),
          );
          bump(userId, year, 'compOff', 1);
        }
        continue;
      }

      // Curated first week of Nov 2026 for Staff Attendance charts / cards.
      if (showcase) {
        if (showcase === 'ON_LEAVE') {
          attendanceRows.push(
            punchRow({
              userId,
              date: day,
              checkIn: null,
              checkOut: null,
              lateMinutes: 0,
              earlyLeaveMinutes: 0,
              otHours: 0,
              isDoubleOt: false,
              status: AttendanceStatus.ON_LEAVE,
              isOffDayPunch: false,
            }),
          );
          bump(userId, year, 'casual', 1);
          continue;
        }
        if (showcase === 'ABSENT') {
          attendanceRows.push(
            punchRow({
              userId,
              date: day,
              checkIn: null,
              checkOut: null,
              lateMinutes: 0,
              earlyLeaveMinutes: 0,
              otHours: 0,
              isDoubleOt: false,
              status: AttendanceStatus.ABSENT,
              isOffDayPunch: false,
            }),
          );
          continue;
        }
        if (showcase === 'LATE') {
          const lateMinutes = 18 + Math.floor(rng() * 35);
          const checkIn = addMinutes(startAt, lateMinutes);
          const checkOut = addMinutes(endAt, Math.floor(rng() * 20));
          attendanceRows.push(
            punchRow({
              userId,
              date: day,
              checkIn,
              checkOut,
              lateMinutes: Math.max(0, lateMinutes - LATE_GRACE_MINUTES),
              earlyLeaveMinutes: 0,
              otHours: 0,
              isDoubleOt: false,
              status: AttendanceStatus.LATE,
              isOffDayPunch: false,
            }),
          );
          continue;
        }
        if (showcase === 'PRESENT_OT' || showcase === 'PRESENT' || showcase === 'OFF_DAY') {
          const overtimeMinutes =
            showcase === 'PRESENT_OT' ? 45 + Math.floor(rng() * 90) : Math.floor(rng() * 15);
          const checkIn = addMinutes(startAt, Math.floor(rng() * 6));
          const checkOut = addMinutes(endAt, overtimeMinutes);
          const otMinutes = Math.max(0, minutesBetween(endAt, checkOut));
          attendanceRows.push(
            punchRow({
              userId,
              date: day,
              checkIn,
              checkOut,
              lateMinutes: 0,
              earlyLeaveMinutes: 0,
              otHours: roundHours(otMinutes / 60),
              isDoubleOt: false,
              status: AttendanceStatus.PRESENT,
              isOffDayPunch: false,
            }),
          );
          continue;
        }
      }

      const roll = rng();
      const annualCap = annualEntitlement(user.joinedAt, year);
      const casualCap = casualEntitlement(user.joinedAt, year, SEED_END);
      const used = leaveUsed.get(userId)?.[year] ?? {
        annual: 0,
        casual: 0,
        noPay: 0,
        compOff: 0,
      };

      if (roll < 0.045 && used.annual < annualCap) {
        attendanceRows.push(
          punchRow({
            userId,
            date: day,
            checkIn: null,
            checkOut: null,
            lateMinutes: 0,
            earlyLeaveMinutes: 0,
            otHours: 0,
            isDoubleOt: false,
            status: AttendanceStatus.ON_LEAVE,
            isOffDayPunch: false,
          }),
        );
        bump(userId, year, 'annual', 1);
        continue;
      }

      if (roll < 0.08 && used.casual < casualCap) {
        attendanceRows.push(
          punchRow({
            userId,
            date: day,
            checkIn: null,
            checkOut: null,
            lateMinutes: 0,
            earlyLeaveMinutes: 0,
            otHours: 0,
            isDoubleOt: false,
            status: AttendanceStatus.ON_LEAVE,
            isOffDayPunch: false,
          }),
        );
        bump(userId, year, 'casual', 1);
        continue;
      }

      if (roll < 0.1 && used.annual >= annualCap && used.casual >= casualCap) {
        attendanceRows.push(
          punchRow({
            userId,
            date: day,
            checkIn: null,
            checkOut: null,
            lateMinutes: 0,
            earlyLeaveMinutes: 0,
            otHours: 0,
            isDoubleOt: false,
            status: AttendanceStatus.ABSENT,
            isOffDayPunch: false,
          }),
        );
        bump(userId, year, 'noPay', 1);
        continue;
      }

      if (roll < 0.12) {
        attendanceRows.push(
          punchRow({
            userId,
            date: day,
            checkIn: null,
            checkOut: null,
            lateMinutes: 0,
            earlyLeaveMinutes: 0,
            otHours: 0,
            isDoubleOt: false,
            status: AttendanceStatus.ABSENT,
            isOffDayPunch: false,
          }),
        );
        continue;
      }

      const late = roll < 0.32;
      const lateMinutes = late ? 12 + Math.floor(rng() * 48) : Math.floor(rng() * 8);
      const checkIn = addMinutes(startAt, lateMinutes);
      const early = rng() < 0.12;
      const earlyLeaveMinutes = early ? 15 + Math.floor(rng() * 45) : 0;
      const overtimeMinutes =
        !early && rng() < 0.22 ? 30 + Math.floor(rng() * 120) : 0;
      const checkOut = addMinutes(endAt, overtimeMinutes - earlyLeaveMinutes);
      const scheduledEndWithGrace = addMinutes(endAt, 0);
      const otMinutes = Math.max(
        0,
        minutesBetween(scheduledEndWithGrace, checkOut),
      );
      const arrivedLate =
        lateMinutes > LATE_GRACE_MINUTES
          ? lateMinutes - LATE_GRACE_MINUTES
          : 0;

      attendanceRows.push(
        punchRow({
          userId,
          date: day,
          checkIn,
          checkOut,
          lateMinutes: arrivedLate,
          earlyLeaveMinutes,
          otHours: roundHours(otMinutes / 60),
          isDoubleOt: false,
          status: arrivedLate > 0 ? AttendanceStatus.LATE : AttendanceStatus.PRESENT,
          isOffDayPunch: false,
        }),
      );
    }
  }

  for (let i = 0; i < attendanceRows.length; i += 500) {
    await prisma.attendance.createMany({
      data: attendanceRows.slice(i, i + 500),
    });
  }

  const profileById = Object.fromEntries(
    (
      await prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true, gender: true, maritalStatus: true },
      })
    ).map((row) => [row.id, row]),
  );

  const years = [2025, 2026];
  for (const user of users) {
    const userId = userIdByEmail[user.email];
    if (!userId) continue;
    const profile = profileById[userId];

    for (const year of years) {
      if (year < user.joinedAt.getFullYear()) continue;
      const creates = buildLeaveBalanceCreates(user.joinedAt, year, SEED_END, {
        gender: profile?.gender,
        maritalStatus: profile?.maritalStatus,
      });
      const used = leaveUsed.get(userId)?.[year] ?? {
        annual: 0,
        casual: 0,
        noPay: 0,
        compOff: 0,
      };

      for (const row of creates) {
        let usedDays = row.used;
        let entitled = row.entitled;
        if (row.leaveType === LeaveType.ANNUAL) usedDays = used.annual;
        if (row.leaveType === LeaveType.CASUAL) usedDays = used.casual;
        if (row.leaveType === LeaveType.NO_PAY) usedDays = used.noPay;
        if (row.leaveType === LeaveType.COMP_OFF) {
          usedDays = 0;
          entitled = used.compOff;
        }

        await prisma.leaveBalance.upsert({
          where: {
            userId_year_leaveType: {
              userId,
              year,
              leaveType: row.leaveType,
            },
          },
          create: { userId, ...row, entitled, used: usedDays },
          update: { entitled, used: usedDays },
        });
      }
    }
  }

  console.log(`Seeded attendance rows: ${attendanceRows.length}`);
}
