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

    await this.ensureBalances(userId, user.joinedAt, year, new Date(), {
      gender: user.gender,
      maritalStatus: user.maritalStatus,
    });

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
        status: { notIn: ['RESIGNED', 'TERMINATED', 'DISMISSED'] },
      },
      select: userSelect,
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    });

    for (const user of users) {
      await this.ensureBalances(user.id, user.joinedAt, year, new Date(), {
        gender: user.gender,
        maritalStatus: user.maritalStatus,
      });
    }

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
    const creates = buildLeaveBalanceCreates(joinedAt, year, asOf, resolved);
    for (const row of creates) {
      await this.prisma.leaveBalance.upsert({
        where: {
          userId_year_leaveType: {
            userId,
            year: row.year,
            leaveType: row.leaveType,
          },
        },
        create: { userId, ...row },
        update: {},
      });
    }

    await this.pruneIneligibleParentalBalances(userId, year, resolved);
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

    await this.prisma.leaveBalance.update({
      where: {
        userId_year_leaveType: {
          userId,
          year,
          leaveType: LeaveType.ANNUAL,
        },
      },
      data: { entitled: annual },
    });

    await this.prisma.leaveBalance.update({
      where: {
        userId_year_leaveType: {
          userId,
          year,
          leaveType: LeaveType.CASUAL,
        },
      },
      data: { entitled: casual },
    });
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

  /**
   * Removes unused maternity/paternity rows that no longer match gender + marital rules.
   * Rows with used > 0 are kept so historical deductions are not lost.
   */
  private async pruneIneligibleParentalBalances(
    userId: string,
    year: number,
    eligibility: LeaveBalanceEligibility,
  ) {
    const typesToRemove: LeaveType[] = [];
    if (!isMaternityEligible(eligibility)) {
      typesToRemove.push(LeaveType.MATERNITY);
    }
    if (!isPaternityEligible(eligibility)) {
      typesToRemove.push(LeaveType.PATERNITY);
    }
    if (typesToRemove.length === 0) return;

    await this.prisma.leaveBalance.deleteMany({
      where: {
        userId,
        year,
        leaveType: { in: typesToRemove },
        used: 0,
      },
    });
  }
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}
