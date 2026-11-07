import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { Role, TicketStatus, WorkLogType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { dayEndExclusiveUtc, dayStartUtc } from '../work-logs/date-range';
import {
  FindDepartmentReportQueryDto,
  ReportScope,
} from './dto/find-department-report-query.dto';

const WORK_LOG_TYPES: WorkLogType[] = [
  WorkLogType.MAINTENANCE,
  WorkLogType.INSTALLATION,
  WorkLogType.MEETING,
  WorkLogType.NETWORK,
  WorkLogType.HARDWARE,
  WorkLogType.SOFTWARE,
  WorkLogType.OTHER,
];

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async department(query: FindDepartmentReportQueryDto) {
    if (query.actorRole !== Role.DI) {
      throw new ForbiddenException('Only DI can view department reports');
    }
    const actor = await this.prisma.user.findUnique({
      where: { id: query.actorUserId },
      select: { id: true },
    });
    if (!actor) {
      throw new BadRequestException('Signed-in staff member not found');
    }

    const from = dayStartUtc(query.from);
    const toExclusive = dayEndExclusiveUtc(query.to);
    if (toExclusive <= from) {
      throw new BadRequestException('End date must be on or after the start date');
    }

    const includeTickets =
      query.type === ReportScope.TICKETS || query.type === ReportScope.BOTH;
    const includeLogs =
      query.type === ReportScope.WORK_LOGS || query.type === ReportScope.BOTH;

    const ticketSummary = includeTickets
      ? await this.ticketSummary(from, toExclusive)
      : null;
    const ticketsOverTime = includeTickets
      ? await this.ticketsOverTime(from, toExclusive)
      : [];
    const staff = includeTickets
      ? await this.staffPerformance(from, toExclusive)
      : [];
    const workLogSummary = includeLogs
      ? await this.workLogSummary(from, toExclusive)
      : null;
    const activity =
      query.type === ReportScope.BOTH
        ? await this.combinedActivity(from, toExclusive)
        : [];

    return {
      from: query.from,
      to: query.to,
      type: query.type,
      ticketSummary,
      ticketsOverTime,
      staff,
      workLogSummary,
      activity,
    };
  }

  private async ticketSummary(from: Date, toExclusive: Date) {
    const [opened, closedTickets, resolvedOpen, reopenFeedback] =
      await Promise.all([
        this.prisma.ticket.count({
          where: { createdAt: { gte: from, lt: toExclusive } },
        }),
        this.prisma.ticket.findMany({
          where: { closedAt: { gte: from, lt: toExclusive } },
          select: { createdAt: true, closedAt: true },
        }),
        this.prisma.ticket.count({
          where: {
            status: TicketStatus.RESOLVED,
            updatedAt: { gte: from, lt: toExclusive },
          },
        }),
        this.prisma.ticketFeedback.count({
          where: {
            issueFixed: false,
            createdAt: { gte: from, lt: toExclusive },
          },
        }),
      ]);

    const closed = closedTickets.length;
    const resolutionHours = closedTickets
      .filter((row) => row.closedAt)
      .map(
        (row) =>
          (row.closedAt!.getTime() - row.createdAt.getTime()) /
          (1000 * 60 * 60),
      );
    const avgResolutionHours =
      resolutionHours.length === 0
        ? 0
        : round1(
            resolutionHours.reduce((sum, hours) => sum + hours, 0) /
              resolutionHours.length,
          );

    return {
      opened,
      resolved: resolvedOpen + closed,
      reopened: reopenFeedback,
      closed,
      avgResolutionHours,
    };
  }

  private async ticketsOverTime(from: Date, toExclusive: Date) {
    const [openedRows, resolvedRows] = await Promise.all([
      this.prisma.ticket.findMany({
        where: { createdAt: { gte: from, lt: toExclusive } },
        select: { createdAt: true },
      }),
      this.prisma.ticket.findMany({
        where: { closedAt: { gte: from, lt: toExclusive } },
        select: { closedAt: true },
      }),
    ]);

    const dayMs = 24 * 60 * 60 * 1000;
    const spanDays = Math.max(
      1,
      Math.ceil((toExclusive.getTime() - from.getTime()) / dayMs),
    );
    const useWeekly = spanDays > 31;
    const buckets = new Map<string, { opened: number; resolved: number }>();

    const ensure = (key: string) => {
      if (!buckets.has(key)) {
        buckets.set(key, { opened: 0, resolved: 0 });
      }
      return buckets.get(key)!;
    };

    const bucketKey = (value: Date) => {
      if (!useWeekly) return isoDateUtc(value);
      const monday = startOfWeekUtc(value);
      return isoDateUtc(monday);
    };

    for (const row of openedRows) {
      ensure(bucketKey(row.createdAt)).opened += 1;
    }
    for (const row of resolvedRows) {
      if (!row.closedAt) continue;
      ensure(bucketKey(row.closedAt)).resolved += 1;
    }

    // Fill empty buckets so the chart has a continuous axis
    const cursor = new Date(from);
    while (cursor < toExclusive) {
      const key = bucketKey(cursor);
      ensure(key);
      cursor.setUTCDate(cursor.getUTCDate() + (useWeekly ? 7 : 1));
    }

    return Array.from(buckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, counts]) => ({
        date,
        label: useWeekly ? `Week of ${formatShortDate(date)}` : formatShortDate(date),
        opened: counts.opened,
        resolved: counts.resolved,
      }));
  }

  private async staffPerformance(from: Date, toExclusive: Date) {
    const departmentId = await this.diDepartmentId();
    const staff = await this.prisma.user.findMany({
      where: {
        status: { notIn: ['RESIGNED', 'TERMINATED'] },
        OR: [
          { role: Role.DI },
          ...(departmentId ? [{ departmentId }] : []),
        ],
      },
      select: {
        id: true,
        fullName: true,
        employeeId: true,
        role: true,
      },
      orderBy: { fullName: 'asc' },
    });

    const assigned = await this.prisma.ticketAssignee.findMany({
      where: { userId: { in: staff.map((person) => person.id) } },
      select: {
        userId: true,
        ticket: {
          select: {
            id: true,
            createdAt: true,
            closedAt: true,
            feedback: {
              where: { createdAt: { gte: from, lt: toExclusive } },
              select: { issueFixed: true, rating: true },
            },
          },
        },
      },
    });

    return staff.map((person) => {
      const rows = assigned.filter((row) => row.userId === person.id);
      const solved = rows.filter(
        (row) =>
          row.ticket.closedAt &&
          row.ticket.closedAt >= from &&
          row.ticket.closedAt < toExclusive,
      );
      const hours = solved.map(
        (row) =>
          (row.ticket.closedAt!.getTime() - row.ticket.createdAt.getTime()) /
          (1000 * 60 * 60),
      );
      const feedback = rows.flatMap((row) => row.ticket.feedback);
      const reopened = feedback.filter((item) => !item.issueFixed).length;
      const ratings = feedback.map((item) => item.rating);
      return {
        userId: person.id,
        fullName: person.fullName,
        employeeId: person.employeeId,
        ticketsSolved: solved.length,
        avgResolutionHours:
          hours.length === 0
            ? 0
            : round1(hours.reduce((sum, value) => sum + value, 0) / hours.length),
        reopenRate:
          feedback.length === 0 ? 0 : round1((reopened / feedback.length) * 100),
        avgRating:
          ratings.length === 0
            ? null
            : round1(
                ratings.reduce((sum, value) => sum + value, 0) / ratings.length,
              ),
      };
    });
  }

  private async workLogSummary(from: Date, toExclusive: Date) {
    const logs = await this.prisma.workLog.findMany({
      where: { date: { gte: from, lt: toExclusive } },
      select: { workType: true, minutesSpent: true },
    });
    const byType = WORK_LOG_TYPES.map((workType) => {
      const rows = logs.filter((log) => log.workType === workType);
      const minutes = rows.reduce((sum, log) => sum + log.minutesSpent, 0);
      return {
        workType,
        count: rows.length,
        minutes,
        hours: round1(minutes / 60),
      };
    }).filter((row) => row.count > 0);

    const minutes = logs.reduce((sum, log) => sum + log.minutesSpent, 0);
    return {
      totalLogs: logs.length,
      totalMinutes: minutes,
      totalHours: round1(minutes / 60),
      byType,
    };
  }

  private async combinedActivity(from: Date, toExclusive: Date) {
    const [opened, closed, logs] = await Promise.all([
      this.prisma.ticket.findMany({
        where: { createdAt: { gte: from, lt: toExclusive } },
        select: {
          id: true,
          ticketNo: true,
          title: true,
          createdAt: true,
          createdBy: { select: { fullName: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 80,
      }),
      this.prisma.ticket.findMany({
        where: { closedAt: { gte: from, lt: toExclusive } },
        select: {
          id: true,
          ticketNo: true,
          title: true,
          closedAt: true,
        },
        orderBy: { closedAt: 'desc' },
        take: 80,
      }),
      this.prisma.workLog.findMany({
        where: { date: { gte: from, lt: toExclusive } },
        select: {
          id: true,
          date: true,
          title: true,
          workType: true,
          minutesSpent: true,
          user: { select: { fullName: true } },
        },
        orderBy: { date: 'desc' },
        take: 80,
      }),
    ]);

    const items = [
      ...opened.map((ticket) => ({
        id: `opened-${ticket.id}`,
        kind: 'TICKET_OPENED' as const,
        at: ticket.createdAt,
        title: ticket.title,
        detail: `${ticket.ticketNo} opened by ${ticket.createdBy.fullName}`,
      })),
      ...closed.map((ticket) => ({
        id: `closed-${ticket.id}`,
        kind: 'TICKET_CLOSED' as const,
        at: ticket.closedAt!,
        title: ticket.title,
        detail: `${ticket.ticketNo} closed`,
      })),
      ...logs.map((log) => ({
        id: `log-${log.id}`,
        kind: 'WORK_LOG' as const,
        at: log.date,
        title: log.title,
        detail: `${log.user.fullName} · ${log.workType.toLowerCase()} · ${formatMinutes(log.minutesSpent)}`,
      })),
    ];

    return items
      .sort((a, b) => b.at.getTime() - a.at.getTime())
      .slice(0, 60);
  }

  private async diDepartmentId() {
    const department = await this.prisma.department.findFirst({
      where: { OR: [{ code: 'DI' }, { name: 'Digital Infrastructure' }] },
      select: { id: true },
    });
    return department?.id ?? null;
  }
}

function round1(value: number) {
  return Math.round(value * 10) / 10;
}

function formatMinutes(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest}m`;
  if (rest === 0) return `${hours}h`;
  return `${hours}h ${rest}m`;
}

function isoDateUtc(value: Date) {
  const year = value.getUTCFullYear();
  const month = String(value.getUTCMonth() + 1).padStart(2, '0');
  const day = String(value.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function startOfWeekUtc(value: Date) {
  const date = new Date(
    Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()),
  );
  const weekday = date.getUTCDay();
  const mondayOffset = weekday === 0 ? -6 : 1 - weekday;
  date.setUTCDate(date.getUTCDate() + mondayOffset);
  return date;
}

function formatShortDate(iso: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return iso;
  const date = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])),
  );
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}
