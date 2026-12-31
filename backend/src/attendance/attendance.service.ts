import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AnnualLeaveSubmissionStatus,
  AttendanceStatus,
  HalfDayPeriod,
  LeaveStatus,
  LeaveType,
  ManagedHolidayType,
  Prisma,
  Role,
  ShortLeaveDuration,
} from '@prisma/client';
import {
  holidayAudiencesForStaffType,
  holidayMatchesStaffType,
} from '../common/holiday-audience';
import { isStatutoryHoliday } from '../hr/holidays';
import { PrismaService } from '../prisma/prisma.service';
import { AttendanceNotesService } from './attendance-notes.service';
import {
  ComputedAttendanceRecord,
  DEFAULT_OT_CONFIRMATION_MINUTES,
  DailyLeaveInfo,
  LeaveAttendanceDiscrepancy,
  ScheduleEntry,
  colomboDayOfWeek,
  computeDailyAttendance,
  resolveTimeBasedLeaveAdjustment,
  toColomboDateKey,
  toColomboMinutes,
} from './attendance-calculator';
import {
  BiometricDbService,
  RawBiometricPunch,
  normalizePin,
} from './biometric-db.service';

const COLOMBO_OFFSET_MS = 5.5 * 60 * 60 * 1000;

const ACTIVE_LEAVE_STATUSES: LeaveStatus[] = [
  LeaveStatus.APPROVED,
  LeaveStatus.PENDING_SUPERVISOR,
  LeaveStatus.PENDING_HOD,
  LeaveStatus.PENDING_HR,
];

const leaveQuerySelect = {
  id: true,
  userId: true,
  type: true,
  status: true,
  startDate: true,
  endDate: true,
  isHalfDay: true,
  halfDayPeriod: true,
  shortLeaveDuration: true,
  startTime: true,
  endTime: true,
  durationHours: true,
} satisfies Prisma.LeaveRequestSelect;

type LeaveQueryRow = Prisma.LeaveRequestGetPayload<{
  select: typeof leaveQuerySelect;
}>;

const userSelect = {
  id: true,
  fullName: true,
  firstName: true,
  lastName: true,
  employeeId: true,
  joinedAt: true,
  staffType: true,
  role: true,
  department: { select: { id: true, name: true, code: true } },
  workSchedules: {
    select: {
      dayOfWeek: true,
      startTime: true,
      endTime: true,
      isWorking: true,
    },
    orderBy: { dayOfWeek: 'asc' },
  },
} satisfies Prisma.UserSelect;

type AttendanceSource = 'BIOMETRIC' | 'ERP';

/** Start/end UTC instants covering a Colombo calendar range `[startKey, endKey]`. */
function colomboRangeToUtc(
  startYear: number,
  startMonth: number,
  startDay: number,
  endYear: number,
  endMonth: number,
  endDay: number,
): { start: Date; end: Date } {
  const start = new Date(
    Date.UTC(startYear, startMonth - 1, startDay) - COLOMBO_OFFSET_MS,
  );
  const end = new Date(
    Date.UTC(endYear, endMonth - 1, endDay) - COLOMBO_OFFSET_MS,
  );
  return { start, end };
}

function enumerateDateKeys(
  year: number,
  month: number,
  maxKey: string,
): string[] {
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const keys: string[] = [];
  for (let day = 1; day <= daysInMonth; day += 1) {
    const key = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    if (key <= maxKey) keys.push(key);
  }
  return keys;
}

function dateToUtcKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

@Injectable()
export class AttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly biometricDb: BiometricDbService,
    private readonly notes: AttendanceNotesService,
  ) {}

  async getMonth(userId: string, year: number, month: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: userSelect,
    });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    const pin = normalizePin(user.employeeId);
    const now = new Date();
    const todayKey = toColomboDateKey(now);

    if (pin && this.biometricDb.isConfigured()) {
      const yearBounds = this.yearPunchBounds(year, todayKey);
      const bio = await this.biometricDb.fetchPunches({
        start: yearBounds.start,
        end: yearBounds.end,
        pins: [pin],
      });

      if (bio.available) {
        const [leaves, annualPlans, holidays] = await Promise.all([
          this.prisma.leaveRequest.findMany({
            where: {
              userId,
              status: { in: ACTIVE_LEAVE_STATUSES },
              startDate: { lt: new Date(Date.UTC(year + 1, 0, 1)) },
              endDate: { gte: new Date(Date.UTC(year, 0, 1)) },
            },
            select: leaveQuerySelect,
          }),
          this.prisma.annualLeaveSubmission.findMany({
            where: {
              userId,
              targetYear: year,
              status: AnnualLeaveSubmissionStatus.APPROVED,
            },
            select: { id: true, userId: true, dates: true },
          }),
          this.prisma.managedHoliday.findMany({
            where: {
              type: { not: ManagedHolidayType.EVENT },
              audience: { in: holidayAudiencesForStaffType(user.staffType) },
              date: {
                gte: new Date(Date.UTC(year, 0, 1)),
                lt: new Date(Date.UTC(year + 1, 0, 1)),
              },
            },
            select: { date: true },
          }),
        ]);

        const holidaySet = new Set(holidays.map((h) => dateToUtcKey(h.date)));
        const leaveMap = buildLeaveMapByDate(leaves, year);
        mergeAnnualPlansIntoDateMap(leaveMap, annualPlans, year);
        const punchesByDay = groupPunchesByDay(bio.rows);
        const [approvedOffDays, otConfirmationMinutes] = await Promise.all([
          this.notes.approvedOffDayKeys(
            [userId],
            new Date(Date.UTC(year, 0, 1)),
            new Date(Date.UTC(year, 11, 31)),
          ),
          this.getOtConfirmationMinutes(),
        ]);

        const joinedAtDateKey = user.joinedAt
          ? dateToUtcKey(user.joinedAt)
          : null;
        const monthKeys = enumerateDateKeys(year, month, todayKey);
        const records: ComputedAttendanceRecord[] = [];
        for (const dateKey of monthKeys) {
          const dayLeave = leaveMap.get(dateKey) ?? null;
          const computed = computeDailyAttendance({
            userId,
            dateKey,
            rawPunches: punchesByDay.get(dateKey) ?? [],
            schedules: user.workSchedules,
            isOnApprovedLeave: Boolean(
              dayLeave?.isFullDay && dayLeave.isApproved,
            ),
            dayLeave,
            isHoliday:
              holidaySet.has(dateKey) ||
              isStatutoryHoliday(new Date(`${dateKey}T00:00:00.000Z`)),
            isOffDayWorkApproved: approvedOffDays.has(`${userId}|${dateKey}`),
            otConfirmationMinutes,
            joinedAtDateKey,
            now,
          });
          if (computed) records.push(computed);
        }

        const yearTrend = computeYearTrendFromBiometric({
          userId,
          year,
          todayKey,
          punchesByDay,
          schedules: user.workSchedules,
          leaveMap,
          holidaySet,
          approvedOffDays,
          otConfirmationMinutes,
          joinedAtDateKey,
          now,
        });

        const withMeta = await this.notes.attachMeta(records);
        const latestFirst = [...withMeta].sort(
          (a, b) => b.date.getTime() - a.date.getTime(),
        );

        return {
          source: 'BIOMETRIC' as AttendanceSource,
          lastSyncedAt: now.toISOString(),
          user,
          year,
          month,
          records: latestFirst,
          summary: summarize(records),
          dailyTrend: records.map((row) => ({
            date: row.date,
            status: row.status,
            late: row.status === AttendanceStatus.LATE ? 1 : 0,
            present:
              row.status === AttendanceStatus.PRESENT ||
              row.status === AttendanceStatus.LATE
                ? 1
                : 0,
            otHours: row.otHours,
            isOffDayPunch: row.isOffDayPunch,
          })),
          yearTrend,
        };
      }
    }

    // Fallback to Prisma attendance table
    const start = new Date(Date.UTC(year, month - 1, 1));
    const end = new Date(Date.UTC(year, month, 1));
    const yearStart = new Date(Date.UTC(year, 0, 1));
    const yearEnd = new Date(Date.UTC(year + 1, 0, 1));

    const [records, monthLeaves, monthAnnualPlans, yearBuckets] =
      await Promise.all([
        this.prisma.attendance.findMany({
          where: { userId, date: { gte: start, lt: end } },
          orderBy: { date: 'desc' },
        }),
        this.prisma.leaveRequest.findMany({
          where: {
            userId,
            status: { in: ACTIVE_LEAVE_STATUSES },
            startDate: { lt: end },
            endDate: { gte: start },
          },
          select: leaveQuerySelect,
        }),
        this.prisma.annualLeaveSubmission.findMany({
          where: {
            userId,
            targetYear: year,
            status: AnnualLeaveSubmissionStatus.APPROVED,
          },
          select: { id: true, userId: true, dates: true },
        }),
        this.prisma.$queryRaw<YearAttendanceBucket[]>`
        SELECT
          EXTRACT(MONTH FROM date)::int AS month,
          COUNT(*) FILTER (WHERE status = 'PRESENT')::int AS present,
          COUNT(*) FILTER (WHERE status = 'LATE')::int AS late,
          COUNT(*) FILTER (WHERE status = 'ABSENT')::int AS absent,
          COUNT(*) FILTER (WHERE status = 'ON_LEAVE')::int AS "onLeave",
          COUNT(*) FILTER (WHERE status = 'HOLIDAY')::int AS holiday,
          COALESCE(SUM("otHours"), 0)::float AS "otHours",
          COUNT(*) FILTER (WHERE "isOffDayPunch")::int AS "offDayPunches"
        FROM attendance
        WHERE "userId" = ${userId}
          AND date >= ${yearStart}
          AND date < ${yearEnd}
        GROUP BY 1
      `,
      ]);

    const monthLeaveMap = buildLeaveMapByDate(monthLeaves, year);
    mergeAnnualPlansIntoDateMap(monthLeaveMap, monthAnnualPlans, year);
    const enriched = await this.notes.attachMeta(
      records.map((row) =>
        enrichPrismaRecord(
          row,
          user.workSchedules,
          monthLeaveMap.get(dateToUtcKey(row.date)) ?? null,
        ),
      ),
    );

    return {
      source: 'ERP' as AttendanceSource,
      lastSyncedAt: now.toISOString(),
      user,
      year,
      month,
      records: enriched,
      summary: summarize(enriched),
      dailyTrend: [...enriched].reverse().map((row) => ({
        date: row.date,
        status: row.status,
        late: row.status === AttendanceStatus.LATE ? 1 : 0,
        present:
          row.status === AttendanceStatus.PRESENT ||
          row.status === AttendanceStatus.LATE
            ? 1
            : 0,
        otHours: row.otHours,
        isOffDayPunch: row.isOffDayPunch,
      })),
      yearTrend: buildYearTrend(yearBuckets),
    };
  }

  async getCoworkerRegister(input: {
    actorUserId: string;
    actorRole: Role;
    year: number;
    month: number;
    userId?: string;
  }) {
    const actor = await this.prisma.user.findUnique({
      where: { id: input.actorUserId },
      select: {
        id: true,
        role: true,
        isSystemAdmin: true,
        departmentId: true,
      },
    });
    if (!actor || actor.role !== input.actorRole) {
      throw new ForbiddenException('Actor does not match this dashboard');
    }
    if (actor.isSystemAdmin) {
      throw new ForbiddenException('Use Staff Attendance for campus reports');
    }

    const coworkerIds = await this.coworkerIds(actor);
    if (input.userId && !coworkerIds.includes(input.userId)) {
      throw new ForbiddenException(
        'You can only view attendance for your coworkers',
      );
    }

    const scopedIds = input.userId ? [input.userId] : coworkerIds;
    const register = await this.getRegister({
      year: input.year,
      month: input.month,
      userIds: scopedIds,
    });

    return {
      ...register,
      canView: coworkerIds.length > 0,
    };
  }

  async getRegister(input: {
    year: number;
    month: number;
    userId?: string;
    departmentId?: string;
    userIds?: string[];
  }) {
    const { year, month, userId, departmentId, userIds } = input;
    const now = new Date();
    const todayKey = toColomboDateKey(now);

    if (this.biometricDb.isConfigured()) {
      // Short-circuit immediately when scoped userIds is empty (e.g. employee with no subordinates)
      // so we never run an unfiltered 10,000-row campus-wide biometric query.
      if (userIds && userIds.length === 0) {
        return {
          source: 'BIOMETRIC' as AttendanceSource,
          lastSyncedAt: now.toISOString(),
          year,
          month,
          staff: [],
          records: [],
          summary: summarize([]),
        };
      }

      const staff = await this.prisma.user.findMany({
        where: this.registerStaffWhere({ userId, departmentId, userIds }),
        orderBy: { fullName: 'asc' },
        select: {
          id: true,
          fullName: true,
          firstName: true,
          lastName: true,
          employeeId: true,
          joinedAt: true,
          staffType: true,
          department: { select: { id: true, name: true } },
          workSchedules: {
            select: {
              dayOfWeek: true,
              startTime: true,
              endTime: true,
              isWorking: true,
            },
          },
        },
      });

      if (staff.length === 0) {
        return {
          source: 'BIOMETRIC' as AttendanceSource,
          lastSyncedAt: now.toISOString(),
          year,
          month,
          staff: [],
          records: [],
          summary: summarize([]),
        };
      }

      const pins = staff.map((u) => normalizePin(u.employeeId)).filter(Boolean);

      const nextMonthYear = month === 12 ? year + 1 : year;
      const nextMonth = month === 12 ? 1 : month + 1;
      const monthBounds = colomboRangeToUtc(
        year,
        month,
        1,
        nextMonthYear,
        nextMonth,
        1,
      );

      // Batch biometric PIN queries (50 staff per chunk) so large campuses
      // never hit the 10,000-row per-query ceiling and silently lose month-end punches.
      const PIN_CHUNK = 50;
      let bioAvailable = false;
      const bioRows: RawBiometricPunch[] = [];
      if (pins.length === 0) {
        const single = await this.biometricDb.fetchPunches({
          start: monthBounds.start,
          end: monthBounds.end,
        });
        bioAvailable = single.available;
        bioRows.push(...single.rows);
      } else {
        const chunks: string[][] = [];
        for (let i = 0; i < pins.length; i += PIN_CHUNK) {
          chunks.push(pins.slice(i, i + PIN_CHUNK));
        }
        const results = await Promise.all(
          chunks.map((chunk) =>
            this.biometricDb.fetchPunches({
              start: monthBounds.start,
              end: monthBounds.end,
              pins: chunk,
            }),
          ),
        );
        bioAvailable = results.every((r) => r.available);
        for (const r of results) {
          bioRows.push(...r.rows);
        }
      }
      const bio = { available: bioAvailable, rows: bioRows };

      if (bio.available) {
        const startDate = new Date(Date.UTC(year, month - 1, 1));
        const endDate = new Date(Date.UTC(year, month, 1));
        const staffIds = staff.map((s) => s.id);

        const [leaves, annualPlans, holidays] = await Promise.all([
          staffIds.length
            ? this.prisma.leaveRequest.findMany({
                where: {
                  userId: { in: staffIds },
                  status: { in: ACTIVE_LEAVE_STATUSES },
                  startDate: { lt: endDate },
                  endDate: { gte: startDate },
                },
                select: leaveQuerySelect,
              })
            : Promise.resolve([]),
          staffIds.length
            ? this.prisma.annualLeaveSubmission.findMany({
                where: {
                  userId: { in: staffIds },
                  targetYear: year,
                  status: AnnualLeaveSubmissionStatus.APPROVED,
                },
                select: { id: true, userId: true, dates: true },
              })
            : Promise.resolve([]),
          this.prisma.managedHoliday.findMany({
            where: {
              type: { not: ManagedHolidayType.EVENT },
              date: { gte: startDate, lt: endDate },
            },
            select: { date: true, audience: true },
          }),
        ]);

        const holidayAudiencesByDate = new Map<string, Set<string>>();
        for (const h of holidays) {
          const k = dateToUtcKey(h.date);
          const set = holidayAudiencesByDate.get(k) ?? new Set<string>();
          set.add(h.audience);
          holidayAudiencesByDate.set(k, set);
        }
        const leavesByUser = buildLeaveMapByUserDate(leaves, year);
        mergeAnnualPlansIntoUserDateMap(leavesByUser, annualPlans, year);

        const punchesByPinDay = new Map<
          string,
          Map<string, RawBiometricPunch[]>
        >();
        for (const punch of bio.rows) {
          const dayKey = toColomboDateKey(punch.eventTime);
          let dayMap = punchesByPinDay.get(punch.pin);
          if (!dayMap) {
            dayMap = new Map();
            punchesByPinDay.set(punch.pin, dayMap);
          }
          const list = dayMap.get(dayKey) ?? [];
          list.push(punch);
          dayMap.set(dayKey, list);
        }

        const approvedOffDays = await this.notes.approvedOffDayKeys(
          staffIds,
          startDate,
          new Date(Date.UTC(year, month, 0)),
        );

        const monthKeys = enumerateDateKeys(year, month, todayKey);
        const records: Array<
          ComputedAttendanceRecord & {
            user: {
              id: string;
              fullName: string;
              firstName: string | null;
              lastName: string | null;
              employeeId: string | null;
              department: { id: string; name: string } | null;
            };
          }
        > = [];

        const otConfirmationMinutes = await this.getOtConfirmationMinutes();

        for (const dateKey of monthKeys) {
          for (const person of staff) {
            const pin = normalizePin(person.employeeId);
            const rawPunches = pin
              ? (punchesByPinDay.get(pin)?.get(dateKey) ?? [])
              : [];
            const dayLeave = leavesByUser.get(person.id)?.get(dateKey) ?? null;
            const computed = computeDailyAttendance({
              userId: person.id,
              dateKey,
              rawPunches,
              schedules: person.workSchedules,
              isOnApprovedLeave: Boolean(
                dayLeave?.isFullDay && dayLeave.isApproved,
              ),
              dayLeave,
              isHoliday:
                [...(holidayAudiencesByDate.get(dateKey) ?? [])].some((aud) =>
                  holidayMatchesStaffType(
                    aud as Parameters<typeof holidayMatchesStaffType>[0],
                    person.staffType,
                  ),
                ) || isStatutoryHoliday(new Date(`${dateKey}T00:00:00.000Z`)),
              isOffDayWorkApproved: approvedOffDays.has(
                `${person.id}|${dateKey}`,
              ),
              otConfirmationMinutes,
              joinedAtDateKey: person.joinedAt
                ? dateToUtcKey(person.joinedAt)
                : null,
              now,
            });
            if (computed) {
              records.push({
                ...computed,
                user: {
                  id: person.id,
                  fullName: person.fullName,
                  firstName: person.firstName,
                  lastName: person.lastName,
                  employeeId: person.employeeId,
                  department: person.department,
                },
              });
            }
          }
        }

        const withMeta = await this.notes.attachMeta(records);
        const latestFirst = [...withMeta].sort((a, b) => {
          const cmp = b.date.getTime() - a.date.getTime();
          if (cmp !== 0) return cmp;
          return a.user.fullName.localeCompare(b.user.fullName);
        });

        return {
          source: 'BIOMETRIC' as AttendanceSource,
          lastSyncedAt: now.toISOString(),
          year,
          month,
          staff,
          records: latestFirst,
          summary: summarize(records),
        };
      }
    }

    // Fallback to Prisma attendance table
    const start = new Date(Date.UTC(year, month - 1, 1));
    const end = new Date(Date.UTC(year, month, 1));

    const [staff, records] = await Promise.all([
      this.prisma.user.findMany({
        where: this.registerStaffWhere({ userId, departmentId, userIds }),
        orderBy: { fullName: 'asc' },
        select: {
          id: true,
          fullName: true,
          firstName: true,
          lastName: true,
          employeeId: true,
          joinedAt: true,
          staffType: true,
          department: { select: { id: true, name: true } },
          workSchedules: {
            select: {
              dayOfWeek: true,
              startTime: true,
              endTime: true,
              isWorking: true,
            },
            orderBy: { dayOfWeek: 'asc' },
          },
        },
      }),
      this.prisma.attendance.findMany({
        where: {
          date: { gte: start, lt: end },
          user: this.registerStaffWhere({ userId, departmentId, userIds }),
        },
        orderBy: [{ date: 'desc' }, { user: { fullName: 'asc' } }],
        select: {
          id: true,
          userId: true,
          date: true,
          checkIn: true,
          checkOut: true,
          lateMinutes: true,
          earlyLeaveMinutes: true,
          otHours: true,
          otPay: true,
          isDoubleOt: true,
          status: true,
          isOffDayPunch: true,
          user: {
            select: {
              id: true,
              fullName: true,
              firstName: true,
              lastName: true,
              employeeId: true,
              department: { select: { id: true, name: true } },
            },
          },
        },
      }),
    ]);

    const staffIds = staff.map((s) => s.id);
    const [erpLeaves, erpAnnualPlans] = staffIds.length
      ? await Promise.all([
          this.prisma.leaveRequest.findMany({
            where: {
              userId: { in: staffIds },
              status: { in: ACTIVE_LEAVE_STATUSES },
              startDate: { lt: end },
              endDate: { gte: start },
            },
            select: leaveQuerySelect,
          }),
          this.prisma.annualLeaveSubmission.findMany({
            where: {
              userId: { in: staffIds },
              targetYear: year,
              status: AnnualLeaveSubmissionStatus.APPROVED,
            },
            select: { id: true, userId: true, dates: true },
          }),
        ])
      : [[], []];
    const erpLeavesByUser = buildLeaveMapByUserDate(erpLeaves, year);
    mergeAnnualPlansIntoUserDateMap(erpLeavesByUser, erpAnnualPlans, year);
    const schedulesByUser = new Map(
      staff.map((person) => [person.id, person.workSchedules]),
    );

    const enriched = await this.notes.attachMeta(
      records.map((row) => ({
        ...enrichPrismaRecord(
          row,
          schedulesByUser.get(row.userId) ?? [],
          erpLeavesByUser.get(row.userId)?.get(dateToUtcKey(row.date)) ?? null,
        ),
        user: row.user,
      })),
    );

    return {
      source: 'ERP' as AttendanceSource,
      lastSyncedAt: now.toISOString(),
      year,
      month,
      staff,
      records: enriched,
      summary: summarize(enriched),
    };
  }

  private registerStaffWhere(input: {
    userId?: string;
    departmentId?: string;
    userIds?: string[];
  }): Prisma.UserWhereInput {
    const inactive = ['RESIGNED', 'TERMINATED', 'DISMISSED'] as const;
    return {
      isSystemAdmin: false,
      status: { notIn: [...inactive] },
      ...(input.userIds ? { id: { in: input.userIds } } : {}),
      ...(input.userId ? { id: input.userId } : {}),
      ...(input.departmentId && !input.userId && !input.userIds
        ? { departmentId: input.departmentId }
        : {}),
    };
  }

  /** People this staff member can review: direct reports, department for HOD, HODs for COO. */
  private async coworkerIds(actor: {
    id: string;
    role: Role;
    departmentId: string | null;
  }) {
    const leadsDepartment =
      actor.role === Role.HOD || actor.role === Role.DEPUTY_HOD;
    const rows = await this.prisma.user.findMany({
      where: {
        id: { not: actor.id },
        isSystemAdmin: false,
        status: { notIn: ['RESIGNED', 'TERMINATED', 'DISMISSED'] },
        OR: [
          { supervisorId: actor.id },
          ...(leadsDepartment && actor.departmentId
            ? [{ departmentId: actor.departmentId }]
            : []),
          ...(actor.role === Role.COO
            ? [
                { role: { in: [Role.HOD, Role.DEPUTY_HOD] } },
                { supervisorId: null },
              ]
            : []),
        ],
      },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  }

  /**
   * Real-time today's attendance for a single employee (Overview card).
   * Returns first IN, last OUT, intermediate IN/OUT punches & sessions,
   * worked minutes, break minutes, and live checked-in status.
   */
  async getToday(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: userSelect,
    });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    const now = new Date();
    const todayKey = toColomboDateKey(now);
    const [y, m, d] = todayKey.split('-').map(Number);
    const todayUtc = new Date(Date.UTC(y, m - 1, d));
    const tomorrowUtc = new Date(Date.UTC(y, m - 1, d + 1));

    const pin = normalizePin(user.employeeId);
    if (pin && this.biometricDb.isConfigured()) {
      const bounds = colomboRangeToUtc(y, m, d, y, m, d + 1);
      const bio = await this.biometricDb.fetchPunches({
        start: bounds.start,
        end: bounds.end,
        pins: [pin],
      });

      if (bio.available) {
        const [leaves, annualPlans, holiday] = await Promise.all([
          this.prisma.leaveRequest.findMany({
            where: {
              userId,
              status: { in: ACTIVE_LEAVE_STATUSES },
              startDate: { lte: todayUtc },
              endDate: { gte: todayUtc },
            },
            select: leaveQuerySelect,
          }),
          this.prisma.annualLeaveSubmission.findMany({
            where: {
              userId,
              targetYear: y,
              status: AnnualLeaveSubmissionStatus.APPROVED,
            },
            select: { id: true, userId: true, dates: true },
          }),
          this.prisma.managedHoliday.findFirst({
            where: {
              date: todayUtc,
              type: { not: ManagedHolidayType.EVENT },
              audience: { in: holidayAudiencesForStaffType(user.staffType) },
            },
            select: { id: true },
          }),
        ]);

        const todayLeaveMap = buildLeaveMapByDate(leaves, y);
        mergeAnnualPlansIntoDateMap(todayLeaveMap, annualPlans, y);
        const dayLeave = todayLeaveMap.get(todayKey) ?? null;
        const [flags, otConfirmationMinutes] = await Promise.all([
          this.notes.todayFlags(userId, todayKey),
          this.getOtConfirmationMinutes(),
        ]);
        const record = computeDailyAttendance({
          userId,
          dateKey: todayKey,
          rawPunches: bio.rows,
          schedules: user.workSchedules,
          isOnApprovedLeave: Boolean(
            dayLeave?.isFullDay && dayLeave.isApproved,
          ),
          dayLeave,
          isHoliday:
            Boolean(holiday) ||
            isStatutoryHoliday(new Date(`${todayKey}T00:00:00.000Z`)),
          isOffDayWorkApproved: flags.offDayWorkApproved,
          otConfirmationMinutes,
          now,
        });
        const [withMeta] = record
          ? await this.notes.attachMeta([record])
          : [null];

        return {
          source: 'BIOMETRIC' as AttendanceSource,
          date: todayKey,
          lastSyncedAt: now.toISOString(),
          employeeId: user.employeeId,
          record: withMeta,
          ...flags,
        };
      }
    }

    // Fallback to Prisma attendance table
    const [row, todayLeaves, todayAnnualPlans] = await Promise.all([
      this.prisma.attendance.findFirst({
        where: {
          userId,
          date: { gte: todayUtc, lt: tomorrowUtc },
        },
      }),
      this.prisma.leaveRequest.findMany({
        where: {
          userId,
          status: { in: ACTIVE_LEAVE_STATUSES },
          startDate: { lte: todayUtc },
          endDate: { gte: todayUtc },
        },
        select: leaveQuerySelect,
      }),
      this.prisma.annualLeaveSubmission.findMany({
        where: {
          userId,
          targetYear: y,
          status: AnnualLeaveSubmissionStatus.APPROVED,
        },
        select: { id: true, userId: true, dates: true },
      }),
    ]);

    const todayLeaveMap = buildLeaveMapByDate(todayLeaves, y);
    mergeAnnualPlansIntoDateMap(todayLeaveMap, todayAnnualPlans, y);
    const todayLeave = todayLeaveMap.get(todayKey) ?? null;
    const flags = await this.notes.todayFlags(userId, todayKey);
    const [withMeta] = row
      ? await this.notes.attachMeta([
          enrichPrismaRecord(row, user.workSchedules, todayLeave),
        ])
      : todayLeave?.isFullDay && todayLeave.isApproved && !flags.isOffDay
        ? await this.notes.attachMeta([
            enrichPrismaRecord(
              {
                id: `erp-leave-${userId}-${todayKey}`,
                userId,
                date: todayUtc,
                checkIn: null,
                checkOut: null,
                lateMinutes: 0,
                earlyLeaveMinutes: 0,
                otHours: 0,
                otPay: 0,
                isDoubleOt: false,
                status: AttendanceStatus.ON_LEAVE,
                isOffDayPunch: false,
              },
              user.workSchedules,
              todayLeave,
            ),
          ])
        : [null];

    return {
      source: 'ERP' as AttendanceSource,
      date: todayKey,
      lastSyncedAt: now.toISOString(),
      employeeId: user.employeeId,
      record: withMeta,
      ...flags,
    };
  }

  /**
   * Real-time campus-wide attendance snapshot for today (HR / DI Overview).
   */
  async getCampusToday() {
    const now = new Date();
    const todayKey = toColomboDateKey(now);
    const [y, m, d] = todayKey.split('-').map(Number);
    const todayUtc = new Date(Date.UTC(y, m - 1, d));
    const tomorrowUtc = new Date(Date.UTC(y, m - 1, d + 1));

    const activeStaff = await this.prisma.user.findMany({
      where: {
        isSystemAdmin: false,
        status: { notIn: ['RESIGNED', 'TERMINATED', 'DISMISSED'] },
      },
      select: {
        id: true,
        fullName: true,
        firstName: true,
        lastName: true,
        employeeId: true,
        staffType: true,
        department: { select: { id: true, name: true } },
        workSchedules: {
          select: {
            dayOfWeek: true,
            startTime: true,
            endTime: true,
            isWorking: true,
          },
        },
      },
    });

    const staffByPin = new Map<string, (typeof activeStaff)[number]>();
    for (const person of activeStaff) {
      const pin = normalizePin(person.employeeId);
      if (pin) staffByPin.set(pin, person);
    }

    if (this.biometricDb.isConfigured()) {
      const bounds = colomboRangeToUtc(y, m, d, y, m, d + 1);
      const bio = await this.biometricDb.fetchPunches({
        start: bounds.start,
        end: bounds.end,
        pins: [...staffByPin.keys()],
      });

      if (bio.available) {
        const [leaves, annualPlans, holidays] = await Promise.all([
          this.prisma.leaveRequest.findMany({
            where: {
              status: { in: ACTIVE_LEAVE_STATUSES },
              startDate: { lte: todayUtc },
              endDate: { gte: todayUtc },
            },
            select: leaveQuerySelect,
          }),
          this.prisma.annualLeaveSubmission.findMany({
            where: {
              targetYear: y,
              status: AnnualLeaveSubmissionStatus.APPROVED,
            },
            select: { id: true, userId: true, dates: true },
          }),
          this.prisma.managedHoliday.findMany({
            where: {
              date: todayUtc,
              type: { not: ManagedHolidayType.EVENT },
            },
            select: { audience: true },
          }),
        ]);

        const leavesByUser = buildLeaveMapByUserDate(leaves, y);
        mergeAnnualPlansIntoUserDateMap(leavesByUser, annualPlans, y);
        const punchesByPin = new Map<string, RawBiometricPunch[]>();
        for (const punch of bio.rows) {
          const list = punchesByPin.get(punch.pin) ?? [];
          list.push(punch);
          punchesByPin.set(punch.pin, list);
        }

        let present = 0;
        let late = 0;
        let currentlyIn = 0;
        let onLeave = 0;
        let notPunchedYet = 0;
        const [approvedOffDays, otConfirmationMinutes] = await Promise.all([
          this.notes.approvedOffDayKeys(
            activeStaff.map((person) => person.id),
            todayUtc,
            todayUtc,
          ),
          this.getOtConfirmationMinutes(),
        ]);

        for (const person of activeStaff) {
          const pin = normalizePin(person.employeeId);
          const rawPunches = pin ? (punchesByPin.get(pin) ?? []) : [];
          const dayLeave = leavesByUser.get(person.id)?.get(todayKey) ?? null;
          const computed = computeDailyAttendance({
            userId: person.id,
            dateKey: todayKey,
            rawPunches,
            schedules: person.workSchedules,
            isOnApprovedLeave: Boolean(
              dayLeave?.isFullDay && dayLeave.isApproved,
            ),
            dayLeave,
            isHoliday:
              holidays.some((h) =>
                holidayMatchesStaffType(h.audience, person.staffType),
              ) || isStatutoryHoliday(new Date(`${todayKey}T00:00:00.000Z`)),
            isOffDayWorkApproved: approvedOffDays.has(
              `${person.id}|${todayKey}`,
            ),
            otConfirmationMinutes,
            now,
          });
          if (!computed) {
            notPunchedYet += 1;
            continue;
          }
          if (computed.status === AttendanceStatus.PRESENT) present += 1;
          else if (computed.status === AttendanceStatus.LATE) late += 1;
          else if (computed.status === AttendanceStatus.ON_LEAVE) onLeave += 1;
          else notPunchedYet += 1;

          if (computed.isCurrentlyIn) currentlyIn += 1;
        }

        const seenPins = new Set<string>();
        const recentPunches = [...bio.rows]
          .sort((a, b) => b.eventTime.getTime() - a.eventTime.getTime())
          .filter((punch) => {
            if (seenPins.has(punch.pin)) return false;
            seenPins.add(punch.pin);
            return true;
          })
          .slice(0, 8)
          .map((punch) => {
            const person = staffByPin.get(punch.pin);
            return {
              id: punch.id,
              pin: punch.pin,
              time: punch.eventTime.toISOString(),
              readerName: null,
              deviceName: null,
              user: person
                ? {
                    id: person.id,
                    fullName: person.fullName,
                    firstName: person.firstName,
                    lastName: person.lastName,
                    employeeId: person.employeeId,
                    department: person.department,
                  }
                : null,
            };
          });

        return {
          source: 'BIOMETRIC' as AttendanceSource,
          date: todayKey,
          lastSyncedAt: now.toISOString(),
          totalActiveStaff: activeStaff.length,
          present: present + late,
          onTime: present,
          late,
          currentlyIn,
          onLeave,
          notPunchedYet,
          totalPunchesToday: bio.rows.length,
          recentPunches,
        };
      }
    }

    // Fallback to Prisma attendance table
    const activeIds = activeStaff.map((s) => s.id);
    const [rows, fullDayLeaves, annualPlans] = await Promise.all([
      this.prisma.attendance.findMany({
        where: {
          date: { gte: todayUtc, lt: tomorrowUtc },
          userId: { in: activeIds },
        },
        select: {
          id: true,
          userId: true,
          checkIn: true,
          checkOut: true,
          status: true,
          user: {
            select: {
              id: true,
              fullName: true,
              firstName: true,
              lastName: true,
              employeeId: true,
              department: { select: { id: true, name: true } },
            },
          },
        },
      }),
      this.prisma.leaveRequest.findMany({
        where: {
          userId: { in: activeIds },
          status: LeaveStatus.APPROVED,
          isHalfDay: false,
          shortLeaveDuration: null,
          startDate: { lte: todayUtc },
          endDate: { gte: todayUtc },
        },
        select: { userId: true },
      }),
      this.prisma.annualLeaveSubmission.findMany({
        where: {
          userId: { in: activeIds },
          targetYear: y,
          status: AnnualLeaveSubmissionStatus.APPROVED,
        },
        select: { userId: true, dates: true },
      }),
    ]);

    const presentUserIds = new Set(
      rows
        .filter(
          (r) =>
            r.status === AttendanceStatus.PRESENT ||
            r.status === AttendanceStatus.LATE ||
            Boolean(r.checkIn),
        )
        .map((r) => r.userId),
    );
    const onLeaveUserIds = new Set<string>();
    for (const l of fullDayLeaves) {
      if (!presentUserIds.has(l.userId)) onLeaveUserIds.add(l.userId);
    }
    for (const plan of annualPlans) {
      if (
        (plan.dates ?? []).includes(todayKey) &&
        !presentUserIds.has(plan.userId)
      ) {
        onLeaveUserIds.add(plan.userId);
      }
    }

    const onTime = rows.filter(
      (r) => r.status === AttendanceStatus.PRESENT,
    ).length;
    const late = rows.filter((r) => r.status === AttendanceStatus.LATE).length;
    const currentlyIn = rows.filter((r) => r.checkIn && !r.checkOut).length;
    const present = onTime + late;
    const leaves = onLeaveUserIds.size;
    const notPunchedYet = Math.max(0, activeStaff.length - present - leaves);

    const recentPunches = rows
      .filter((r) => r.checkIn || r.checkOut)
      .sort(
        (a, b) =>
          (b.checkOut ?? b.checkIn)!.getTime() -
          (a.checkOut ?? a.checkIn)!.getTime(),
      )
      .slice(0, 8)
      .map((r) => ({
        id: r.id,
        pin: r.user.employeeId ?? '',
        time: (r.checkOut ?? r.checkIn)!.toISOString(),
        readerName: r.checkOut ? 'Check-Out' : 'Check-In',
        deviceName: null,
        user: r.user,
      }));

    return {
      source: 'ERP' as AttendanceSource,
      date: todayKey,
      lastSyncedAt: now.toISOString(),
      totalActiveStaff: activeStaff.length,
      present,
      onTime,
      late,
      currentlyIn,
      onLeave: leaves,
      notPunchedYet,
      totalPunchesToday: rows.reduce(
        (sum, r) => sum + (r.checkIn ? 1 : 0) + (r.checkOut ? 1 : 0),
        0,
      ),
      recentPunches,
    };
  }

  /** Read configured OT confirmation interval (minutes) from SystemSettings. */
  private async getOtConfirmationMinutes(): Promise<number> {
    try {
      const settings = await this.prisma.systemSettings.findUnique({
        where: { id: 'default' },
        select: { otConfirmationMinutes: true },
      });
      const mins = settings?.otConfirmationMinutes;
      return Number.isFinite(mins) && (mins ?? 0) >= 1
        ? Math.round(mins!)
        : DEFAULT_OT_CONFIRMATION_MINUTES;
    } catch {
      return DEFAULT_OT_CONFIRMATION_MINUTES;
    }
  }

  /** Year-to-date punch window so current-year polls skip unused future days. */
  private yearPunchBounds(year: number, todayKey: string) {
    const [todayYear, todayMonth, todayDay] = todayKey.split('-').map(Number);
    if (year < todayYear) {
      return colomboRangeToUtc(year, 1, 1, year + 1, 1, 1);
    }
    if (year > todayYear) {
      return colomboRangeToUtc(year, 1, 1, year, 1, 1);
    }
    return colomboRangeToUtc(year, 1, 1, todayYear, todayMonth, todayDay + 1);
  }
}

function enrichPrismaRecord(
  row: {
    id: string;
    userId: string;
    date: Date;
    checkIn: Date | null;
    checkOut: Date | null;
    lateMinutes: number;
    earlyLeaveMinutes: number;
    otHours: number;
    otPay: number;
    isDoubleOt: boolean;
    status: AttendanceStatus;
    isOffDayPunch: boolean;
  },
  schedules: ScheduleEntry[] = [],
  dayLeave: DailyLeaveInfo | null = null,
): ComputedAttendanceRecord {
  const punches: ComputedAttendanceRecord['punches'] = [];
  if (row.checkIn) {
    punches.push({
      id: `${row.id}-in`,
      time: row.checkIn.toISOString(),
      direction: 'IN',
      readerName: null,
      deviceName: null,
      verifyMode: null,
    });
  }
  if (row.checkOut) {
    punches.push({
      id: `${row.id}-out`,
      time: row.checkOut.toISOString(),
      direction: 'OUT',
      readerName: null,
      deviceName: null,
      verifyMode: null,
    });
  }
  const workedMinutes =
    row.checkIn && row.checkOut
      ? Math.max(
          0,
          Math.round((row.checkOut.getTime() - row.checkIn.getTime()) / 60_000),
        )
      : 0;
  const sessions: ComputedAttendanceRecord['sessions'] = row.checkIn
    ? [
        {
          inTime: row.checkIn.toISOString(),
          outTime: row.checkOut ? row.checkOut.toISOString() : null,
          durationMinutes: workedMinutes,
          isOpen: !row.checkOut,
        },
      ]
    : [];

  const dateKey = dateToUtcKey(row.date);
  const dow = colomboDayOfWeek(dateKey);
  const schedule = schedules.find((s) => s.dayOfWeek === dow) ?? {
    dayOfWeek: dow,
    startTime: '08:00',
    endTime: '17:00',
    isWorking: dow >= 1 && dow <= 5,
  };
  const scheduledStartTime = schedule.isWorking ? schedule.startTime : null;
  const scheduledEndTime = schedule.isWorking ? schedule.endTime : null;

  const hasAttendance = Boolean(row.checkIn || row.checkOut);
  const hasFullDayLeave = Boolean(schedule.isWorking && dayLeave?.isFullDay);
  const hasTimeBasedLeave = Boolean(
    schedule.isWorking && dayLeave && !dayLeave.isFullDay,
  );

  let adjustedStartTime: string | null = null;
  let adjustedEndTime: string | null = null;
  let lateMinutes = row.lateMinutes;
  let earlyLeaveMinutes = row.earlyLeaveMinutes;
  let status = row.status;
  let leaveInfo = dayLeave;
  let leaveDiscrepancy: LeaveAttendanceDiscrepancy | null = null;

  if (hasTimeBasedLeave && dayLeave && schedule.isWorking) {
    const [sh, sm] = schedule.startTime.split(':').map(Number);
    const [eh, em] = schedule.endTime.split(':').map(Number);
    const shiftStartMins = (sh || 0) * 60 + (sm || 0);
    const shiftEndMins = (eh || 0) * 60 + (em || 0);
    const adj = resolveTimeBasedLeaveAdjustment(
      dayLeave,
      shiftStartMins,
      shiftEndMins,
    );
    adjustedStartTime = adj.adjustedStartTime;
    adjustedEndTime = adj.adjustedEndTime;
    leaveInfo = {
      ...dayLeave,
      startTime: adj.resolvedStartTime ?? dayLeave.startTime,
      endTime: adj.resolvedEndTime ?? dayLeave.endTime,
      durationMinutes: adj.resolvedDurationMinutes ?? dayLeave.durationMinutes,
    };
    if (hasAttendance && !row.isOffDayPunch && row.checkIn) {
      const checkInMins = toColomboMinutes(row.checkIn);
      lateMinutes =
        checkInMins > adj.effectiveStartMins
          ? checkInMins - adj.effectiveStartMins
          : 0;
      if (row.checkOut) {
        const checkOutMins = toColomboMinutes(row.checkOut);
        earlyLeaveMinutes =
          checkOutMins < adj.effectiveEndMins
            ? adj.effectiveEndMins - checkOutMins
            : 0;
      }
      status =
        lateMinutes > 0 ? AttendanceStatus.LATE : AttendanceStatus.PRESENT;
      if (adj.adjustedStartTime && lateMinutes > 0) {
        leaveDiscrepancy = dayLeave.isApproved
          ? 'LATE_AFTER_APPROVED_LEAVE'
          : 'LATE_AFTER_PENDING_LEAVE';
      } else if (
        (adj.adjustedStartTime && lateMinutes === 0) ||
        (adj.adjustedEndTime && lateMinutes === 0 && earlyLeaveMinutes === 0)
      ) {
        leaveDiscrepancy = 'ON_TIME_ADJUSTED_SCHEDULE';
      }
    }
  } else if (hasFullDayLeave && hasAttendance && dayLeave) {
    if (status === AttendanceStatus.ON_LEAVE) {
      status =
        lateMinutes > 0 ? AttendanceStatus.LATE : AttendanceStatus.PRESENT;
    }
    leaveDiscrepancy = dayLeave.isApproved
      ? 'PRESENT_DURING_APPROVED_LEAVE'
      : 'PRESENT_DURING_PENDING_LEAVE';
  } else if (
    hasFullDayLeave &&
    !hasAttendance &&
    dayLeave?.isApproved &&
    status === AttendanceStatus.ABSENT
  ) {
    status = AttendanceStatus.ON_LEAVE;
  }

  return {
    ...row,
    lateMinutes,
    earlyLeaveMinutes,
    status,
    isLeavePunch: hasFullDayLeave && hasAttendance,
    leaveInfo,
    scheduledStartTime,
    scheduledEndTime,
    adjustedStartTime,
    adjustedEndTime,
    leaveDiscrepancy,
    punches,
    sessions,
    intermediateCount: 0,
    workedMinutes,
    breakMinutes: 0,
    intermediateMinutes: 0,
    isCurrentlyIn: Boolean(row.checkIn && !row.checkOut),
    offDayWorkApproved: false,
    otStatus: row.checkOut ? 'CONFIRMED_OUT' : 'NONE',
    confirmedOutAt: row.checkOut ?? null,
    tentativeOutAt: null,
    otConfirmationMinutes: DEFAULT_OT_CONFIRMATION_MINUTES,
  };
}

function groupPunchesByDay(
  rows: RawBiometricPunch[],
): Map<string, RawBiometricPunch[]> {
  const map = new Map<string, RawBiometricPunch[]>();
  for (const row of rows) {
    const key = toColomboDateKey(row.eventTime);
    const list = map.get(key) ?? [];
    list.push(row);
    map.set(key, list);
  }
  return map;
}

function formatLeaveDurationLabel(
  isFullDay: boolean,
  isHalfDay: boolean,
  halfDayPeriod: HalfDayPeriod | null,
  shortLeaveDuration: ShortLeaveDuration | null,
  durationMinutes: number | null,
): string {
  if (isFullDay) return 'Full Day';
  if (isHalfDay) {
    if (halfDayPeriod === HalfDayPeriod.MORNING) return 'Half Day (Morning)';
    if (halfDayPeriod === HalfDayPeriod.AFTERNOON)
      return 'Half Day (Afternoon)';
    return 'Half Day';
  }
  if (shortLeaveDuration === ShortLeaveDuration.MIN_30) return '30 min';
  if (shortLeaveDuration === ShortLeaveDuration.HOUR_1) return '1 hour';
  if (shortLeaveDuration === ShortLeaveDuration.HOUR_1_5) return '1.5 hours';
  if (durationMinutes && durationMinutes > 0) {
    const h = Math.floor(durationMinutes / 60);
    const m = durationMinutes % 60;
    if (h === 0) return `${m} min`;
    if (m === 0) return `${h} ${h === 1 ? 'hour' : 'hours'}`;
    return `${h}h ${m}m`;
  }
  return 'Partial Day';
}

function toDailyLeaveInfo(leave: LeaveQueryRow): DailyLeaveInfo {
  const isHalfDay =
    Boolean(leave.isHalfDay) || leave.type === LeaveType.HALF_DAY;
  const isShort =
    Boolean(leave.shortLeaveDuration) || leave.type === LeaveType.SHORT_LEAVE;
  const hasExplicitPartialHours =
    Boolean(leave.startTime && leave.endTime) ||
    (leave.durationHours > 0 && leave.durationHours < 8);
  const isFullDay = !isHalfDay && !isShort && !hasExplicitPartialHours;

  let durationMinutes: number | null = null;
  if (leave.startTime && leave.endTime) {
    const [sh, sm] = leave.startTime.split(':').map(Number);
    const [eh, em] = leave.endTime.split(':').map(Number);
    if (
      Number.isFinite(sh) &&
      Number.isFinite(sm) &&
      Number.isFinite(eh) &&
      Number.isFinite(em)
    ) {
      const diff = eh * 60 + em - (sh * 60 + sm);
      if (diff > 0) durationMinutes = diff;
    }
  }
  if (durationMinutes === null) {
    if (leave.shortLeaveDuration === ShortLeaveDuration.MIN_30) {
      durationMinutes = 30;
    } else if (leave.shortLeaveDuration === ShortLeaveDuration.HOUR_1) {
      durationMinutes = 60;
    } else if (leave.shortLeaveDuration === ShortLeaveDuration.HOUR_1_5) {
      durationMinutes = 90;
    } else if (isHalfDay) {
      durationMinutes = 270;
    } else if (!isFullDay && leave.durationHours > 0) {
      durationMinutes = Math.round(leave.durationHours * 60);
    }
  }

  return {
    id: leave.id,
    type: leave.type,
    status: leave.status,
    isApproved: leave.status === LeaveStatus.APPROVED,
    isFullDay,
    isHalfDay,
    halfDayPeriod: leave.halfDayPeriod ?? null,
    shortLeaveDuration: leave.shortLeaveDuration ?? null,
    startTime: leave.startTime ?? null,
    endTime: leave.endTime ?? null,
    durationMinutes,
    durationLabel: formatLeaveDurationLabel(
      isFullDay,
      isHalfDay,
      leave.halfDayPeriod ?? null,
      leave.shortLeaveDuration ?? null,
      durationMinutes,
    ),
  };
}

function mergeDayLeave(
  existing: DailyLeaveInfo | undefined,
  candidate: DailyLeaveInfo,
): DailyLeaveInfo {
  if (!existing) return candidate;
  // Combine two contiguous same-day short leaves (e.g. 08:00-08:30 + 08:30-09:00 -> 08:00-09:00)
  if (
    !existing.isFullDay &&
    !candidate.isFullDay &&
    existing.startTime &&
    existing.endTime &&
    candidate.startTime &&
    candidate.endTime
  ) {
    if (existing.endTime === candidate.startTime) {
      const totalMins =
        (existing.durationMinutes ?? 0) + (candidate.durationMinutes ?? 0);
      return {
        ...existing,
        isApproved: existing.isApproved && candidate.isApproved,
        endTime: candidate.endTime,
        durationMinutes: totalMins || existing.durationMinutes,
        durationLabel: formatLeaveDurationLabel(
          false,
          false,
          null,
          null,
          totalMins || null,
        ),
      };
    }
    if (candidate.endTime === existing.startTime) {
      const totalMins =
        (existing.durationMinutes ?? 0) + (candidate.durationMinutes ?? 0);
      return {
        ...candidate,
        isApproved: existing.isApproved && candidate.isApproved,
        endTime: existing.endTime,
        durationMinutes: totalMins || candidate.durationMinutes,
        durationLabel: formatLeaveDurationLabel(
          false,
          false,
          null,
          null,
          totalMins || null,
        ),
      };
    }
  }
  if (candidate.isApproved !== existing.isApproved) {
    return candidate.isApproved ? candidate : existing;
  }
  if (candidate.isFullDay !== existing.isFullDay) {
    return candidate.isFullDay ? candidate : existing;
  }
  return existing;
}

function buildLeaveMapByDate(
  leaves: LeaveQueryRow[],
  year: number,
): Map<string, DailyLeaveInfo> {
  const map = new Map<string, DailyLeaveInfo>();
  const minKey = `${year}-01-01`;
  const maxKey = `${year}-12-31`;
  for (const leave of leaves) {
    const info = toDailyLeaveInfo(leave);
    const cursor = new Date(leave.startDate);
    const end = new Date(leave.endDate);
    while (cursor <= end) {
      const key = dateToUtcKey(cursor);
      if (key >= minKey && key <= maxKey) {
        map.set(key, mergeDayLeave(map.get(key), info));
      }
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
  }
  return map;
}

function buildLeaveMapByUserDate(
  leaves: LeaveQueryRow[],
  year: number,
): Map<string, Map<string, DailyLeaveInfo>> {
  const byUser = new Map<string, Map<string, DailyLeaveInfo>>();
  const minKey = `${year}-01-01`;
  const maxKey = `${year}-12-31`;
  for (const leave of leaves) {
    const info = toDailyLeaveInfo(leave);
    let userMap = byUser.get(leave.userId);
    if (!userMap) {
      userMap = new Map();
      byUser.set(leave.userId, userMap);
    }
    const cursor = new Date(leave.startDate);
    const end = new Date(leave.endDate);
    while (cursor <= end) {
      const key = dateToUtcKey(cursor);
      if (key >= minKey && key <= maxKey) {
        userMap.set(key, mergeDayLeave(userMap.get(key), info));
      }
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
  }
  return byUser;
}

function makeAnnualPlanLeaveInfo(planId: string): DailyLeaveInfo {
  return {
    id: `annual-plan-${planId}`,
    type: LeaveType.ANNUAL,
    status: LeaveStatus.APPROVED,
    isApproved: true,
    isFullDay: true,
    isHalfDay: false,
    halfDayPeriod: null,
    shortLeaveDuration: null,
    startTime: null,
    endTime: null,
    durationMinutes: null,
    durationLabel: 'Full Day',
  };
}

function mergeAnnualPlansIntoDateMap(
  map: Map<string, DailyLeaveInfo>,
  plans: Array<{ id: string; userId: string; dates: string[] }>,
  year: number,
) {
  const prefix = `${year}-`;
  for (const plan of plans) {
    const info = makeAnnualPlanLeaveInfo(plan.id);
    for (const dateKey of plan.dates ?? []) {
      if (!dateKey.startsWith(prefix)) continue;
      map.set(dateKey, mergeDayLeave(map.get(dateKey), info));
    }
  }
}

function mergeAnnualPlansIntoUserDateMap(
  byUser: Map<string, Map<string, DailyLeaveInfo>>,
  plans: Array<{ id: string; userId: string; dates: string[] }>,
  year: number,
) {
  const prefix = `${year}-`;
  for (const plan of plans) {
    const info = makeAnnualPlanLeaveInfo(plan.id);
    let userMap = byUser.get(plan.userId);
    if (!userMap) {
      userMap = new Map();
      byUser.set(plan.userId, userMap);
    }
    for (const dateKey of plan.dates ?? []) {
      if (!dateKey.startsWith(prefix)) continue;
      userMap.set(dateKey, mergeDayLeave(userMap.get(dateKey), info));
    }
  }
}

function computeYearTrendFromBiometric(input: {
  userId: string;
  year: number;
  todayKey: string;
  punchesByDay: Map<string, RawBiometricPunch[]>;
  schedules: ScheduleEntry[];
  leaveMap: Map<string, DailyLeaveInfo>;
  holidaySet: Set<string>;
  approvedOffDays: Set<string>;
  otConfirmationMinutes: number;
  joinedAtDateKey?: string | null;
  now: Date;
}) {
  const months = Array.from({ length: 12 }, (_, index) => ({
    month: index + 1,
    present: 0,
    late: 0,
    absent: 0,
    onLeave: 0,
    holiday: 0,
    otHours: 0,
    offDayPunches: 0,
  }));

  for (let month = 1; month <= 12; month += 1) {
    const keys = enumerateDateKeys(input.year, month, input.todayKey);
    const bucket = months[month - 1];
    for (const dateKey of keys) {
      const dayLeave = input.leaveMap.get(dateKey) ?? null;
      const computed = computeDailyAttendance({
        userId: input.userId,
        dateKey,
        rawPunches: input.punchesByDay.get(dateKey) ?? [],
        schedules: input.schedules,
        isOnApprovedLeave: Boolean(dayLeave?.isFullDay && dayLeave.isApproved),
        dayLeave,
        isHoliday:
          input.holidaySet.has(dateKey) ||
          isStatutoryHoliday(new Date(`${dateKey}T00:00:00.000Z`)),
        isOffDayWorkApproved: input.approvedOffDays.has(
          `${input.userId}|${dateKey}`,
        ),
        otConfirmationMinutes: input.otConfirmationMinutes,
        joinedAtDateKey: input.joinedAtDateKey,
        now: input.now,
      });
      if (!computed) continue;
      if (computed.status === AttendanceStatus.PRESENT) bucket.present += 1;
      else if (computed.status === AttendanceStatus.LATE) bucket.late += 1;
      else if (computed.status === AttendanceStatus.ABSENT) bucket.absent += 1;
      else if (computed.status === AttendanceStatus.ON_LEAVE)
        bucket.onLeave += 1;
      else if (computed.status === AttendanceStatus.HOLIDAY)
        bucket.holiday += 1;
      bucket.otHours = round2(bucket.otHours + computed.otHours);
      if (computed.isOffDayPunch) bucket.offDayPunches += 1;
    }
  }

  return months;
}

function summarize(
  records: Array<{
    status: AttendanceStatus;
    otHours: number;
    lateMinutes: number;
    earlyLeaveMinutes: number;
    isOffDayPunch: boolean;
    otPay: number;
  }>,
) {
  const count = (status: AttendanceStatus) =>
    records.filter((row) => row.status === status).length;

  return {
    present: count(AttendanceStatus.PRESENT),
    late: count(AttendanceStatus.LATE),
    absent: count(AttendanceStatus.ABSENT),
    onLeave: count(AttendanceStatus.ON_LEAVE),
    holiday: count(AttendanceStatus.HOLIDAY),
    offDayPunches: records.filter((row) => row.isOffDayPunch).length,
    totalOtHours: round2(records.reduce((sum, row) => sum + row.otHours, 0)),
    totalOtPay: round2(records.reduce((sum, row) => sum + row.otPay, 0)),
    totalLateMinutes: records.reduce((sum, row) => sum + row.lateMinutes, 0),
    totalEarlyLeaveMinutes: records.reduce(
      (sum, row) => sum + row.earlyLeaveMinutes,
      0,
    ),
    daysRecorded: records.length,
  };
}

type YearAttendanceBucket = {
  month: number;
  present: number;
  late: number;
  absent: number;
  onLeave: number;
  holiday: number;
  otHours: number;
  offDayPunches: number;
};

function buildYearTrend(rows: YearAttendanceBucket[]) {
  const months = Array.from({ length: 12 }, (_, index) => ({
    month: index + 1,
    present: 0,
    late: 0,
    absent: 0,
    onLeave: 0,
    holiday: 0,
    otHours: 0,
    offDayPunches: 0,
  }));

  for (const row of rows) {
    const bucket = months[Number(row.month) - 1];
    if (!bucket) continue;
    bucket.present = Number(row.present);
    bucket.late = Number(row.late);
    bucket.absent = Number(row.absent);
    bucket.onLeave = Number(row.onLeave);
    bucket.holiday = Number(row.holiday);
    bucket.otHours = round2(Number(row.otHours));
    bucket.offDayPunches = Number(row.offDayPunches);
  }

  return months;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
