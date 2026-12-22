import { Injectable, NotFoundException } from '@nestjs/common';
import { LeaveType, Prisma } from '@prisma/client';
import {
  annualEntitlement,
  buildLeaveBalanceCreates,
  casualEntitlement,
  isMaternityEligible,
  isPaternityEligible,
  type LeaveBalanceEligibility,
} from '../hr/leave-entitlement';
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
  gender: true,
  maritalStatus: true,
  department: { select: { id: true, name: true, code: true } },
} satisfies Prisma.UserSelect;

@Injectable()
export class LeaveService {
  constructor(private readonly prisma: PrismaService) {}

  async getBalances(userId: string, year = new Date().getFullYear()) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: userSelect,
    });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    await this.ensureBalancesFor(
      [
        {
          userId,
          joinedAt: user.joinedAt,
          eligibility: {
            gender: user.gender,
            maritalStatus: user.maritalStatus,
          },
        },
      ],
      year,
      new Date(),
    );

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

  async getOverview(year = new Date().getFullYear()) {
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
    year = new Date().getFullYear(),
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
    year = new Date().getFullYear(),
    asOf: Date = new Date(),
    eligibility?: LeaveBalanceEligibility,
  ) {
    const join = joinedAt ?? asOf;
    const annual = annualEntitlement(join, year);
    const casual = casualEntitlement(join, year, asOf);

    await this.ensureBalances(userId, joinedAt, year, asOf, eligibility);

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
  }

  async ensureCompOffBalance(userId: string, year = new Date().getFullYear()) {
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

  private async loadEligibility(userId: string): Promise<LeaveBalanceEligibility> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { gender: true, maritalStatus: true },
    });
    return {
      gender: user?.gender ?? null,
      maritalStatus: user?.maritalStatus ?? null,
    };
  }

}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}
