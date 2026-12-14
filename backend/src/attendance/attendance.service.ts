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

    const [records, yearRecords] = await Promise.all([
      this.prisma.attendance.findMany({
        where: { userId, date: { gte: start, lt: end } },
        orderBy: { date: 'asc' },
      }),
      this.prisma.attendance.findMany({
        where: { userId, date: { gte: yearStart, lt: yearEnd } },
        select: {
          date: true,
          status: true,
          otHours: true,
          lateMinutes: true,
          isOffDayPunch: true,
        },
      }),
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
      yearTrend: buildYearTrend(yearRecords),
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

    const users = await this.prisma.user.findMany({
      where: {
        status: { notIn: ['RESIGNED', 'TERMINATED', 'DISMISSED'] },
        ...(userId ? { id: userId } : {}),
        ...(departmentId && !userId ? { departmentId } : {}),
      },
      select: {
        id: true,
        fullName: true,
        firstName: true,
        lastName: true,
        employeeId: true,
        department: { select: { id: true, name: true } },
      },
      orderBy: { fullName: 'asc' },
    });

    if (users.length === 0) {
      return { year, month, records: [], summary: summarize([]) };
    }

    const records = await this.prisma.attendance.findMany({
      where: {
        userId: { in: users.map((user) => user.id) },
        date: { gte: start, lt: end },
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

function buildYearTrend(
  records: Array<{
    date: Date;
    status: AttendanceStatus;
    otHours: number;
    lateMinutes: number;
    isOffDayPunch: boolean;
  }>,
) {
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

  for (const row of records) {
    const month = new Date(row.date).getUTCMonth();
    const bucket = months[month];
    if (row.status === AttendanceStatus.PRESENT) bucket.present += 1;
    if (row.status === AttendanceStatus.LATE) bucket.late += 1;
    if (row.status === AttendanceStatus.ABSENT) bucket.absent += 1;
    if (row.status === AttendanceStatus.ON_LEAVE) bucket.onLeave += 1;
    if (row.status === AttendanceStatus.HOLIDAY) bucket.holiday += 1;
    bucket.otHours = round2(bucket.otHours + row.otHours);
    if (row.isOffDayPunch) bucket.offDayPunches += 1;
  }

  return months;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
