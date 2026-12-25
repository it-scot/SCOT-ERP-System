import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  activityScore,
  classifyActivityPath,
  colomboToday,
  dateKey,
  dateOnly,
  dominantActivityType,
  isRecapUnlocked,
  VISIT_DAILY_CAP,
  type ActivityKind,
} from './activity-day';

const MONTH_SHORT_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

@Injectable()
export class ActivityService {
  private readonly logger = new Logger(ActivityService.name);

  constructor(private readonly prisma: PrismaService) {}

  async recordVisit(actorUserId: string) {
    await this.requireUser(actorUserId);
    const day = colomboToday();
    const existing = await this.prisma.dailyActivity.findUnique({
      where: { userId_day: { userId: actorUserId, day: dateOnly(day) } },
      select: { visits: true, actions: true },
    });
    if (existing && existing.visits >= VISIT_DAILY_CAP) {
      return this.serializeDay(day, existing.visits, existing.actions);
    }
    const row = await this.prisma.dailyActivity.upsert({
      where: { userId_day: { userId: actorUserId, day: dateOnly(day) } },
      create: {
        userId: actorUserId,
        day: dateOnly(day),
        visits: 1,
        score: activityScore(1, 0),
      },
      update: {
        visits: { increment: 1 },
        score: { increment: 1 },
      },
    });
    return this.serializeDay(day, row.visits, row.actions);
  }

  async recordAction(actorUserId: string, url: string | undefined) {
    try {
      const user = await this.prisma.user.findUnique({
        where: { id: actorUserId },
        select: { id: true },
      });
      if (!user) return;
      const day = colomboToday();
      const kind = classifyActivityPath(url);
      const field = this.actionField(kind);
      await this.prisma.dailyActivity.upsert({
        where: { userId_day: { userId: actorUserId, day: dateOnly(day) } },
        create: {
          userId: actorUserId,
          day: dateOnly(day),
          actions: 1,
          [field]: 1,
          score: activityScore(0, 1),
        },
        update: {
          actions: { increment: 1 },
          [field]: { increment: 1 },
          score: { increment: 2 },
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown error';
      this.logger.warn(`Could not record website activity: ${message}`);
    }
  }

  async yearGraph(userId: string, year: number) {
    await this.requireUser(userId);
    this.assertYear(year);
    const from = dateOnly(`${year}-01-01`);
    const to = dateOnly(`${year}-12-31`);
    const rows = await this.prisma.dailyActivity.findMany({
      where: { userId, day: { gte: from, lte: to } },
      orderBy: { day: 'asc' },
    });
    const days = rows.map((row) => ({
      date: dateKey(row.day),
      visits: row.visits,
      actions: row.actions,
      leaveActions: row.leaveActions,
      ticketActions: row.ticketActions,
      bookingActions: row.bookingActions,
      taskActions: row.taskActions,
      otherActions: row.otherActions,
      score: row.score,
      dominantType: dominantActivityType(row),
    }));
    const totals = days.reduce(
      (sum, day) => ({
        visits: sum.visits + day.visits,
        actions: sum.actions + day.actions,
        score: sum.score + day.score,
        activeDays: sum.activeDays + (day.score > 0 ? 1 : 0),
      }),
      { visits: 0, actions: 0, score: 0, activeDays: 0 },
    );
    return { year, days, totals };
  }

  async recap(userId: string, year: number) {
    if (!isRecapUnlocked(year)) {
      throw new ForbiddenException(
        `${year} Recap is only available in December ${year}`,
      );
    }
    const graph = await this.yearGraph(userId, year);
    const from = new Date(`${year}-01-01T00:00:00.000+05:30`);
    const to = new Date(`${year + 1}-01-01T00:00:00.000+05:30`);
    const [leaves, tickets, bookings, tasks] = await Promise.all([
      this.prisma.leaveRequest.count({
        where: { userId, createdAt: { gte: from, lt: to } },
      }),
      this.prisma.ticket.count({
        where: { createdById: userId, createdAt: { gte: from, lt: to } },
      }),
      this.prisma.booking.count({
        where: { userId, createdAt: { gte: from, lt: to } },
      }),
      this.prisma.task.count({
        where: {
          assignedToId: userId,
          status: { in: ['COMPLETED', 'REVIEWED'] },
          updatedAt: { gte: from, lt: to },
        },
      }),
    ]);

    const longestStreak = this.longestStreak(graph.days.map((day) => day.date));
    const busiest =
      [...graph.days].sort((a, b) => b.score - a.score)[0] ?? null;
    const monthScores = new Array(12).fill(0) as number[];
    const typeTotals = {
      visit: 0,
      leave: 0,
      ticket: 0,
      booking: 0,
      task: 0,
      other: 0,
    };
    for (const day of graph.days) {
      const month = Number(day.date.slice(5, 7)) - 1;
      monthScores[month] += day.score;
      typeTotals.visit += day.visits;
      typeTotals.leave += day.leaveActions;
      typeTotals.ticket += day.ticketActions;
      typeTotals.booking += day.bookingActions;
      typeTotals.task += day.taskActions;
      typeTotals.other += day.otherActions;
    }
    let busiestMonthIndex = 0;
    for (let i = 1; i < 12; i += 1) {
      if (monthScores[i] > monthScores[busiestMonthIndex])
        busiestMonthIndex = i;
    }
    const favorite = (
      Object.entries(typeTotals) as Array<[keyof typeof typeTotals, number]>
    ).sort((a, b) => b[1] - a[1])[0];

    const milestones: string[] = [];
    if (graph.totals.activeDays >= 30)
      milestones.push('30 active days on campus systems');
    if (graph.totals.activeDays >= 100)
      milestones.push('100 active days — a full campus season');
    if (longestStreak >= 7)
      milestones.push(`${longestStreak}-day activity streak`);
    if (graph.totals.actions >= 50)
      milestones.push('50 actions completed in the ERP');
    if (tasks >= 10) milestones.push('10 tasks finished');
    if (bookings >= 5) milestones.push('5 room or facility bookings');

    return {
      year,
      totals: graph.totals,
      longestStreak,
      busiestDay: busiest
        ? {
            date: busiest.date,
            score: busiest.score,
            visits: busiest.visits,
            actions: busiest.actions,
          }
        : null,
      busiestMonth:
        monthScores[busiestMonthIndex] > 0
          ? {
              name: MONTH_NAMES[busiestMonthIndex],
              score: monthScores[busiestMonthIndex],
            }
          : null,
      favoriteKind: favorite && favorite[1] > 0 ? favorite[0] : 'visit',
      campus: { leaves, tickets, bookings, tasks },
      milestones,
      monthlyScores: monthScores.map((score, idx) => ({
        month: MONTH_SHORT_NAMES[idx],
        score,
      })),
    };
  }

  private actionField(kind: ActivityKind) {
    if (kind === 'leave') return 'leaveActions' as const;
    if (kind === 'ticket') return 'ticketActions' as const;
    if (kind === 'booking') return 'bookingActions' as const;
    if (kind === 'task') return 'taskActions' as const;
    return 'otherActions' as const;
  }

  private longestStreak(dates: string[]) {
    if (dates.length === 0) return 0;
    const sorted = [...dates].sort();
    let best = 1;
    let current = 1;
    for (let i = 1; i < sorted.length; i += 1) {
      const prev = new Date(`${sorted[i - 1]}T12:00:00+05:30`).getTime();
      const next = new Date(`${sorted[i]}T12:00:00+05:30`).getTime();
      if (next - prev === 24 * 60 * 60 * 1000) {
        current += 1;
        best = Math.max(best, current);
      } else if (next !== prev) {
        current = 1;
      }
    }
    return best;
  }

  private serializeDay(date: string, visits: number, actions: number) {
    return { date, visits, actions, score: activityScore(visits, actions) };
  }

  private async requireUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!user) throw new NotFoundException('User not found');
  }

  private assertYear(year: number) {
    if (!Number.isInteger(year) || year < 2020 || year > 2100) {
      throw new BadRequestException('year is not valid');
    }
  }
}
