import { Injectable, NotFoundException } from '@nestjs/common';
import { AttendanceStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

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

@Injectable()
export class AttendanceService {
  constructor(private readonly prisma: PrismaService) {}

  async getMonth(userId: string, year: number, month: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: userSelect,
    });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    const start = new Date(Date.UTC(year, month - 1, 1));
    const end = new Date(Date.UTC(year, month, 1));
    const yearStart = new Date(Date.UTC(year, 0, 1));
    const yearEnd = new Date(Date.UTC(year + 1, 0, 1));

    const [records, yearBuckets] = await Promise.all([
      this.prisma.attendance.findMany({
        where: { userId, date: { gte: start, lt: end } },
        orderBy: { date: 'asc' },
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

    return {
      user,
      year,
      month,
      records,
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
      yearTrend: buildYearTrend(yearBuckets),
    };
  }

  async getRegister(input: {
    year: number;
    month: number;
    userId?: string;
    departmentId?: string;
  }) {
    const { year, month, userId, departmentId } = input;
    const start = new Date(Date.UTC(year, month - 1, 1));
    const end = new Date(Date.UTC(year, month, 1));

    const records = await this.prisma.attendance.findMany({
      where: {
        date: { gte: start, lt: end },
        user: {
          status: { notIn: ['RESIGNED', 'TERMINATED', 'DISMISSED'] },
          ...(userId ? { id: userId } : {}),
          ...(departmentId && !userId ? { departmentId } : {}),
        },
      },
      orderBy: [{ date: 'asc' }, { user: { fullName: 'asc' } }],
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
    });

    return {
      year,
      month,
      records,
      summary: summarize(records),
    };
  }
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
