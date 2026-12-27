import { Injectable, NotFoundException } from '@nestjs/common';
import { EmploymentStatus, LeaveType, Prisma } from '@prisma/client';
import {
  annualEntitlement,
  buildLeaveBalanceCreates,
  casualEntitlement,
  isEmployeeOnProbation,
  isMaternityEligible,
  isPaternityEligible,
  type LeaveBalanceEligibility,
} from '../hr/leave-entitlement';
import { PrismaService } from '../prisma/prisma.service';
import { todayInColombo, utcDateKey } from './leave-rules';

const userSelect = {
  id: true,
  fullName: true,
  firstName: true,
  lastName: true,
  employeeId: true,
  joinedAt: true,
  staffType: true,
  role: true,
  gender: true,
  maritalStatus: true,
  status: true,
  probationEndDate: true,
  department: { select: { id: true, name: true, code: true } },
} satisfies Prisma.UserSelect;

@Injectable()
export class LeaveService {
  private readonly ensuredBalancesCache = new Map<string, number>();

  constructor(private readonly prisma: PrismaService) {}

  private balanceCacheKey(
    userId: string,
    year: number,
    joinedAt: Date | null,
    eligibility: LeaveBalanceEligibility,
  ) {
    const today = utcDateKey(todayInColombo());
    return [
      userId,
      year,
      today,
      joinedAt ? joinedAt.toISOString().slice(0, 10) : '',
      eligibility.status ?? '',
      eligibility.probationEndDate
        ? eligibility.probationEndDate.toISOString().slice(0, 10)
        : '',
      eligibility.gender ?? '',
      eligibility.maritalStatus ?? '',
    ].join('|');
  }

  async getBalances(userId: string, year = todayInColombo().getUTCFullYear()) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: userSelect,
    });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    const eligibility: LeaveBalanceEligibility = {
      gender: user.gender,
      maritalStatus: user.maritalStatus,
      status: user.status,
      probationEndDate: user.probationEndDate,
    };
    const key = this.balanceCacheKey(userId, year, user.joinedAt, eligibility);
    const cachedUntil = this.ensuredBalancesCache.get(key) ?? 0;

    if (cachedUntil <= Date.now()) {
      await this.ensureBalancesFor(
        [
          {
            userId,
            joinedAt: user.joinedAt,
            eligibility,
          },
        ],
        year,
        new Date(),
      );
      if (this.ensuredBalancesCache.size >= 500) {
        const oldest = this.ensuredBalancesCache.keys().next().value;
        if (oldest) this.ensuredBalancesCache.delete(oldest);
      }
      this.ensuredBalancesCache.set(key, Date.now() + 5 * 60_000);
    }

    const rows = await this.prisma.leaveBalance.findMany({
      where: { userId, year },
      orderBy: { leaveType: 'asc' },
    });

    return {
      user,
      year,
      balances: rows.map((row) => ({
        ...row,
        remaining: round1(row.entitled - row.used),
      })),
    };
  }

  async getOverview(year = todayInColombo().getUTCFullYear()) {
    const users = await this.prisma.user.findMany({
      where: {
        isSystemAdmin: false,
        status: { notIn: ['RESIGNED', 'TERMINATED', 'DISMISSED'] },
      },
      select: userSelect,
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    });

    await this.ensureBalancesFor(
      users.map((user) => ({
        userId: user.id,
        joinedAt: user.joinedAt,
        eligibility: {
          gender: user.gender,
          maritalStatus: user.maritalStatus,
          status: user.status,
          probationEndDate: user.probationEndDate,
        },
      })),
      year,
      new Date(),
    );

    const rows = await this.prisma.leaveBalance.findMany({
      where: { year, userId: { in: users.map((user) => user.id) } },
    });

    const byUser = new Map<string, typeof rows>();
    for (const row of rows) {
      const list = byUser.get(row.userId) ?? [];
      list.push(row);
      byUser.set(row.userId, list);
    }

    return users.map((user) => ({
      user,
      year,
      balances: (byUser.get(user.id) ?? []).map((row) => ({
        ...row,
        remaining: round1(row.entitled - row.used),
      })),
    }));
  }

  async ensureBalances(
    userId: string,
    joinedAt: Date | null,
    year = todayInColombo().getUTCFullYear(),
    asOf: Date = new Date(),
    eligibility?: LeaveBalanceEligibility,
  ) {
    const resolved = eligibility ?? (await this.loadEligibility(userId));
    await this.ensureBalancesFor(
      [{ userId, joinedAt, eligibility: resolved }],
      year,
      asOf,
    );
  }

  /**
   * Inserts any missing balance rows for the year in one statement.
   * Existing rows are left untouched (`skipDuplicates`), matching the old upsert that never overwrote `used`.
   */
  private async ensureBalancesFor(
    people: Array<{
      userId: string;
      joinedAt: Date | null;
      eligibility: LeaveBalanceEligibility;
    }>,
    year: number,
    asOf: Date,
  ) {
    if (people.length === 0) return;

    const data = people.flatMap((person) =>
      buildLeaveBalanceCreates(
        person.joinedAt,
        year,
        asOf,
        person.eligibility,
      ).map((row) => ({ userId: person.userId, ...row })),
    );

    if (data.length > 0) {
      await this.prisma.leaveBalance.createMany({
        data,
        skipDuplicates: true,
      });
    }

    // Sync Annual entitlement from joining-date quarter / service year (2+ yrs -> 14 days)
    // and Casual entitlement for probation accrual / permanent reset in grouped bulk UPDATEs.
    const annualByExpected = new Map<number, string[]>();
    const probationByExpected = new Map<number, string[]>();
    const permanentResetIds: string[] = [];
    const promoteToPermanentIds: string[] = [];

    for (const person of people) {
      const join = person.joinedAt ?? asOf;
      const expectedAnnual = person.joinedAt
        ? annualEntitlement(person.joinedAt, year)
        : 0;
      const annualBucket = annualByExpected.get(expectedAnnual) ?? [];
      annualBucket.push(person.userId);
      annualByExpected.set(expectedAnnual, annualBucket);
      const probation = {
        probationEndDate: person.eligibility.probationEndDate,
        status: person.eligibility.status,
      };
      const onProbation = isEmployeeOnProbation(probation, asOf);
      const expected = casualEntitlement(join, year, asOf, probation);

      if (onProbation) {
        if (expected > 0) {
          const bucket = probationByExpected.get(expected) ?? [];
          bucket.push(person.userId);
          probationByExpected.set(expected, bucket);
        }
      } else if (expected === 7) {
        permanentResetIds.push(person.userId);
        if (
          person.eligibility.status === EmploymentStatus.PROBATION &&
          person.eligibility.probationEndDate &&
          asOf.getTime() >= person.eligibility.probationEndDate.getTime() &&
          typeof this.prisma.user?.updateMany === 'function'
        ) {
          promoteToPermanentIds.push(person.userId);
        }
      }
    }

    const casualSyncOps: Array<Promise<unknown>> = [];
    for (const [expectedAnnual, userIds] of annualByExpected) {
      casualSyncOps.push(
        this.prisma.leaveBalance.updateMany({
          where: {
            userId: { in: userIds },
            year,
            leaveType: LeaveType.ANNUAL,
            entitled: { not: expectedAnnual },
          },
          data: { entitled: expectedAnnual },
        }),
      );
    }
    for (const [expected, userIds] of probationByExpected) {
      casualSyncOps.push(
        this.prisma.leaveBalance.updateMany({
          where: {
            userId: { in: userIds },
            year,
            leaveType: LeaveType.CASUAL,
            entitled: { lt: expected },
          },
          data: { entitled: expected },
        }),
      );
    }
    if (permanentResetIds.length > 0) {
      casualSyncOps.push(
        this.prisma.leaveBalance.updateMany({
          where: {
            userId: { in: permanentResetIds },
            year,
            leaveType: LeaveType.CASUAL,
            entitled: { lt: 7 },
          },
          data: { entitled: 7, used: 0 },
        }),
      );
    }
    if (promoteToPermanentIds.length > 0) {
      casualSyncOps.push(
        this.prisma.user.updateMany({
          where: {
            id: { in: promoteToPermanentIds },
            status: EmploymentStatus.PROBATION,
          },
          data: { status: EmploymentStatus.PERMANENT },
        }),
      );
    }
    if (casualSyncOps.length > 0) {
      await Promise.all(casualSyncOps);
    }

    const dropMaternity = people
      .filter((person) => !isMaternityEligible(person.eligibility))
      .map((person) => person.userId);
    const dropPaternity = people
      .filter((person) => !isPaternityEligible(person.eligibility))
      .map((person) => person.userId);

    const removals: Array<Promise<unknown>> = [];
    if (dropMaternity.length > 0) {
      removals.push(
        this.prisma.leaveBalance.deleteMany({
          where: {
            userId: { in: dropMaternity },
            year,
            leaveType: LeaveType.MATERNITY,
            used: 0,
          },
        }),
      );
    }
    if (dropPaternity.length > 0) {
      removals.push(
        this.prisma.leaveBalance.deleteMany({
          where: {
            userId: { in: dropPaternity },
            year,
            leaveType: LeaveType.PATERNITY,
            used: 0,
          },
        }),
      );
    }
    if (removals.length > 0) {
      await Promise.all(removals);
    }
  }

  async syncEntitlements(
    userId: string,
    joinedAt: Date | null,
    year = todayInColombo().getUTCFullYear(),
    asOf: Date = new Date(),
    eligibility?: LeaveBalanceEligibility,
  ) {
    const resolved = eligibility ?? (await this.loadEligibility(userId));
    const join = joinedAt ?? asOf;
    const annual = annualEntitlement(join, year);
    const casual = casualEntitlement(join, year, asOf, {
      probationEndDate: resolved.probationEndDate,
      status: resolved.status,
    });

    await this.ensureBalances(userId, joinedAt, year, asOf, resolved);

    await this.prisma.$transaction([
      this.prisma.leaveBalance.update({
        where: {
          userId_year_leaveType: {
            userId,
            year,
            leaveType: LeaveType.ANNUAL,
          },
        },
        data: { entitled: annual },
      }),
      this.prisma.leaveBalance.update({
        where: {
          userId_year_leaveType: {
            userId,
            year,
            leaveType: LeaveType.CASUAL,
          },
        },
        data: { entitled: casual },
      }),
    ]);

    // Keep next-year balances in sync if they already exist (e.g. from early planning/submissions)
    const nextYear = year + 1;
    const hasNextYear = await this.prisma.leaveBalance.findFirst({
      where: { userId, year: nextYear },
      select: { id: true },
    });
    if (hasNextYear) {
      const nextAnnual = annualEntitlement(join, nextYear);
      const nextCasual = casualEntitlement(join, nextYear, asOf, {
        probationEndDate: resolved.probationEndDate,
        status: resolved.status,
      });
      await this.prisma.leaveBalance.updateMany({
        where: { userId, year: nextYear, leaveType: LeaveType.ANNUAL },
        data: { entitled: nextAnnual },
      });
      await this.prisma.leaveBalance.updateMany({
        where: { userId, year: nextYear, leaveType: LeaveType.CASUAL },
        data: { entitled: nextCasual },
      });
    }
  }

  async ensureCompOffBalance(
    userId: string,
    year = todayInColombo().getUTCFullYear(),
  ) {
    const existing = await this.prisma.compOffBalance.findUnique({
      where: { userId_year: { userId, year } },
    });
    if (existing) return existing;

    const leaveRow = await this.prisma.leaveBalance.findUnique({
      where: {
        userId_year_leaveType: {
          userId,
          year,
          leaveType: LeaveType.COMP_OFF,
        },
      },
    });

    return this.prisma.compOffBalance.upsert({
      where: { userId_year: { userId, year } },
      create: {
        userId,
        year,
        earnedDays: leaveRow?.entitled ?? 0,
        usedDays: leaveRow?.used ?? 0,
      },
      update: {},
    });
  }

  private async loadEligibility(
    userId: string,
  ): Promise<LeaveBalanceEligibility> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        gender: true,
        maritalStatus: true,
        status: true,
        probationEndDate: true,
      },
    });
    return {
      gender: user?.gender ?? null,
      maritalStatus: user?.maritalStatus ?? null,
      status: user?.status ?? null,
      probationEndDate: user?.probationEndDate ?? null,
    };
  }
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}
