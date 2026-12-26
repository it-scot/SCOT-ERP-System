import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Role, TicketStatus, WorkLogType } from '@prisma/client';
import { formatPersonName } from '../common/person-name';
import { PrismaService } from '../prisma/prisma.service';
import {
  dayEndExclusiveColombo,
  dayEndExclusiveUtc,
  dayStartColombo,
  dayStartUtc,
  isoDateInColombo,
} from '../work-logs/date-range';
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

    const ticketFrom = dayStartColombo(query.from);
    const ticketToExclusive = dayEndExclusiveColombo(query.to);
    const logFrom = dayStartUtc(query.from);
    const logToExclusive = dayEndExclusiveUtc(query.to);

    if (ticketToExclusive <= ticketFrom) {
      throw new BadRequestException(
        'End date must be on or after the start date',
      );
    }
    const maxRangeMs = 366 * 24 * 60 * 60 * 1000;
    if (ticketToExclusive.getTime() - ticketFrom.getTime() > maxRangeMs) {
      throw new BadRequestException(
        'Report date range cannot exceed 366 days',
      );
    }

    const includeTickets =
      query.type === ReportScope.TICKETS || query.type === ReportScope.BOTH;
    const includeLogs =
      query.type === ReportScope.WORK_LOGS || query.type === ReportScope.BOTH;

    const [
      liveStatus,
      ticketSummary,
      ticketsOverTime,
      staff,
      workLogSummary,
      activity,
    ] = await Promise.all([
      includeTickets ? this.liveTicketStatus() : Promise.resolve(null),
      includeTickets
        ? this.ticketSummary(ticketFrom, ticketToExclusive)
        : Promise.resolve(null),
      includeTickets
        ? this.ticketsOverTime(ticketFrom, ticketToExclusive)
        : Promise.resolve([]),
      includeTickets
        ? this.staffPerformance(ticketFrom, ticketToExclusive)
        : Promise.resolve([]),
      includeLogs
        ? this.workLogSummary(logFrom, logToExclusive)
        : Promise.resolve(null),
      query.type === ReportScope.BOTH
        ? this.combinedActivity(
            ticketFrom,
            ticketToExclusive,
            logFrom,
            logToExclusive,
          )
        : Promise.resolve([]),
    ]);

    return {
      from: query.from,
      to: query.to,
      type: query.type,
      liveStatus,
      ticketSummary,
      ticketsOverTime,
      staff,
      workLogSummary,
      activity,
    };
  }

  /** Current helpdesk queue counts — same source as DI ticket queue summary. */
  private async liveTicketStatus() {
    const grouped = await this.prisma.ticket.groupBy({
      by: ['status'],
      _count: { _all: true },
    });
    const countFor = (status: TicketStatus) =>
      grouped.find((row) => row.status === status)?._count._all ?? 0;
    const open = countFor(TicketStatus.OPEN);
    const inProgress = countFor(TicketStatus.IN_PROGRESS);
    const resolved = countFor(TicketStatus.RESOLVED);
    const reopened = countFor(TicketStatus.REOPENED);
    const closed = countFor(TicketStatus.CLOSED);
    return {
      open,
      inProgress,
      resolved,
      reopened,
      closed,
      total: open + inProgress + resolved + reopened + closed,
    };
  }

  /**
   * Period activity from the real `tickets` / `ticket_feedback` tables.
   * Counts are separate events (not a partition of one ticket set):
   * - opened: createdAt in range (Asia/Colombo day)
   * - resolved: currently RESOLVED with updatedAt in range (awaiting opener feedback)
   * - closed: closedAt in range
   * - reopened: feedback with issueFixed=false created in range
   */
  private async ticketSummary(from: Date, toExclusive: Date) {
    const [opened, resolved, closedTickets, reopenFeedback] = await Promise.all(
      [
        this.prisma.ticket.count({
          where: { createdAt: { gte: from, lt: toExclusive } },
        }),
        this.prisma.ticket.count({
          where: {
            status: TicketStatus.RESOLVED,
            updatedAt: { gte: from, lt: toExclusive },
          },
        }),
        this.prisma.$queryRaw<Array<{ closed: number; avgHours: number }>>`
          SELECT
            COUNT(*)::int AS closed,
            COALESCE(
              AVG(EXTRACT(EPOCH FROM ("closedAt" - "createdAt")) / 3600),
              0
            )::float AS "avgHours"
          FROM tickets
          WHERE "closedAt" IS NOT NULL
            AND "closedAt" >= ${from}
            AND "closedAt" < ${toExclusive}
        `,
        this.prisma.ticketFeedback.count({
          where: {
            issueFixed: false,
            createdAt: { gte: from, lt: toExclusive },
          },
        }),
      ],
    );

    const closedRow = closedTickets[0];
    const closed = Number(closedRow?.closed ?? 0);
    const avgResolutionHours = round1(Number(closedRow?.avgHours ?? 0));

    return {
      opened,
      resolved,
      reopened: reopenFeedback,
      closed,
      avgResolutionHours,
    };
  }

  private async ticketsOverTime(from: Date, toExclusive: Date) {
    const [openedRows, closedRows, resolvedRows] = await Promise.all([
      this.prisma.ticket.findMany({
        where: { createdAt: { gte: from, lt: toExclusive } },
        select: { createdAt: true },
      }),
      this.prisma.ticket.findMany({
        where: { closedAt: { gte: from, lt: toExclusive } },
        select: { closedAt: true },
      }),
      this.prisma.ticket.findMany({
        where: {
          status: TicketStatus.RESOLVED,
          updatedAt: { gte: from, lt: toExclusive },
        },
        select: { updatedAt: true },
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
      const day = isoDateInColombo(value);
      if (!useWeekly) return day;
      return isoDateInColombo(startOfWeekColombo(value));
    };

    for (const row of openedRows) {
      ensure(bucketKey(row.createdAt)).opened += 1;
    }
    for (const row of closedRows) {
      if (!row.closedAt) continue;
      ensure(bucketKey(row.closedAt)).resolved += 1;
    }
    for (const row of resolvedRows) {
      ensure(bucketKey(row.updatedAt)).resolved += 1;
    }

    const cursor = new Date(from);
    while (cursor < toExclusive) {
      ensure(bucketKey(cursor));
      cursor.setUTCDate(cursor.getUTCDate() + (useWeekly ? 7 : 1));
    }

    return Array.from(buckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, counts]) => ({
        date,
        label: useWeekly
          ? `Week of ${formatShortDate(date)}`
          : formatShortDate(date),
        opened: counts.opened,
        resolved: counts.resolved,
      }));
  }

  private async staffPerformance(from: Date, toExclusive: Date) {
    // Include DI-role admins AND active technicians in the Digital Infrastructure department
    const staff = await this.prisma.user.findMany({
      where: {
        status: { notIn: ['RESIGNED', 'TERMINATED', 'DISMISSED'] },
        OR: [
          { role: Role.DI },
          {
            department: {
              OR: [
                { code: 'DI' },
                {
                  name: {
                    contains: 'Digital Infrastructure',
                    mode: 'insensitive',
                  },
                },
              ],
            },
          },
        ],
      },
      select: {
        id: true,
        fullName: true,
        firstName: true,
        lastName: true,
        employeeId: true,
      },
      orderBy: { fullName: 'asc' },
    });

    if (staff.length === 0) return [];

    const assigned = await this.prisma.ticketAssignee.findMany({
      where: {
        userId: { in: staff.map((person) => person.id) },
        ticket: {
          OR: [
            { createdAt: { gte: from, lt: toExclusive } },
            { closedAt: { gte: from, lt: toExclusive } },
            { updatedAt: { gte: from, lt: toExclusive } },
            {
              feedback: { some: { createdAt: { gte: from, lt: toExclusive } } },
            },
          ],
        },
      },
      select: {
        userId: true,
        ticket: {
          select: {
            id: true,
            status: true,
            createdAt: true,
            closedAt: true,
            updatedAt: true,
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
      const solved = rows.filter((row) => {
        const ticket = row.ticket;
        if (
          ticket.closedAt &&
          ticket.closedAt >= from &&
          ticket.closedAt < toExclusive
        ) {
          return true;
        }
        return (
          ticket.status === TicketStatus.RESOLVED &&
          ticket.updatedAt >= from &&
          ticket.updatedAt < toExclusive
        );
      });
      // Deduplicate by ticket id (multiple assignee rows shouldn't happen per user)
      const uniqueSolved = Array.from(
        new Map(solved.map((row) => [row.ticket.id, row])).values(),
      );
      const hours = uniqueSolved
        .filter((row) => row.ticket.closedAt)
        .map(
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
        firstName: person.firstName,
        lastName: person.lastName,
        employeeId: person.employeeId,
        ticketsSolved: uniqueSolved.length,
        avgResolutionHours:
          hours.length === 0
            ? 0
            : round1(
                hours.reduce((sum, value) => sum + value, 0) / hours.length,
              ),
        reopenRate:
          feedback.length === 0
            ? 0
            : round1((reopened / feedback.length) * 100),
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
    // All work logs owned by DI-role staff (same table as /work-logs)
    const diUsers = await this.prisma.user.findMany({
      where: { role: Role.DI },
      select: { id: true },
    });
    const diIds = diUsers.map((user) => user.id);

    const logs = await this.prisma.workLog.findMany({
      where: {
        userId: { in: diIds },
        date: { gte: from, lt: toExclusive },
      },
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

  private async combinedActivity(
    ticketFrom: Date,
    ticketToExclusive: Date,
    logFrom: Date,
    logToExclusive: Date,
  ) {
    const diUsers = await this.prisma.user.findMany({
      where: { role: Role.DI },
      select: { id: true },
    });
    const diIds = diUsers.map((user) => user.id);

    const [opened, closed, logs] = await Promise.all([
      this.prisma.ticket.findMany({
        where: { createdAt: { gte: ticketFrom, lt: ticketToExclusive } },
        select: {
          id: true,
          ticketNo: true,
          title: true,
          createdAt: true,
          createdBy: {
            select: { fullName: true, firstName: true, lastName: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 80,
      }),
      this.prisma.ticket.findMany({
        where: { closedAt: { gte: ticketFrom, lt: ticketToExclusive } },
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
        where: {
          userId: { in: diIds },
          date: { gte: logFrom, lt: logToExclusive },
        },
        select: {
          id: true,
          date: true,
          title: true,
          workType: true,
          minutesSpent: true,
          user: {
            select: { fullName: true, firstName: true, lastName: true },
          },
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
        detail: `${ticket.ticketNo} opened by ${formatPersonName(ticket.createdBy)}`,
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
        detail: `${formatPersonName(log.user)} · ${log.workType.toLowerCase()} · ${formatMinutes(log.minutesSpent)}`,
      })),
    ];

    return items.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, 60);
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

function startOfWeekColombo(value: Date) {
  const day = isoDateInColombo(value);
  const [year, month, date] = day.split('-').map(Number);
  // Build Colombo midnight for that calendar day, then find Monday
  const colomboMidnightUtc = dayStartColombo(
    `${year}-${String(month).padStart(2, '0')}-${String(date).padStart(2, '0')}`,
  );
  const shifted = new Date(colomboMidnightUtc.getTime() + COLOMBO_OFFSET_MS);
  const weekday = shifted.getUTCDay();
  const mondayOffset = weekday === 0 ? -6 : 1 - weekday;
  return new Date(
    colomboMidnightUtc.getTime() + mondayOffset * 24 * 60 * 60 * 1000,
  );
}

const COLOMBO_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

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
