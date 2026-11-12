import { Gender, LeaveType, MaritalStatus } from '@prisma/client';

export function calendarServiceYear(joinedAt: Date, year: number): number {
  return year - joinedAt.getFullYear() + 1;
}

export function annualEntitlement(joinedAt: Date, year: number): number {
  const serviceYear = calendarServiceYear(joinedAt, year);
  if (serviceYear <= 1) return 0;
  if (serviceYear === 2) {
    const month = joinedAt.getMonth();
    if (month <= 2) return 14;
    if (month <= 5) return 10;
    if (month <= 8) return 7;
    return 4;
  }
  return 14;
}

export function completedTwoMonthBlocks(from: Date, to: Date): number {
  if (to < from) return 0;
  const months =
    (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
  const dayAdjust = to.getDate() < from.getDate() ? -1 : 0;
  return Math.max(0, Math.floor((months + dayAdjust) / 2));
}

export function casualEntitlement(
  joinedAt: Date,
  year: number,
  asOf: Date = new Date(),
): number {
  const serviceYear = calendarServiceYear(joinedAt, year);
  if (serviceYear < 1) return 0;
  if (serviceYear === 1) {
    const yearEnd = new Date(year, 11, 31, 23, 59, 59);
    const cap = asOf < yearEnd ? asOf : yearEnd;
    return completedTwoMonthBlocks(joinedAt, cap);
  }
  return 7;
}

export type LeaveBalanceCreate = {
  year: number;
  leaveType: LeaveType;
  entitled: number;
  used: number;
};

export type LeaveBalanceEligibility = {
  gender?: Gender | null;
  maritalStatus?: MaritalStatus | null;
};

export function isMaternityEligible(input: LeaveBalanceEligibility) {
  return input.gender === Gender.FEMALE && input.maritalStatus === MaritalStatus.MARRIED;
}

export function isPaternityEligible(input: LeaveBalanceEligibility) {
  return input.gender === Gender.MALE && input.maritalStatus === MaritalStatus.MARRIED;
}

export function buildLeaveBalanceCreates(
  joinedAt: Date | null | undefined,
  year: number,
  asOf: Date = new Date(),
  eligibility: LeaveBalanceEligibility = {},
): LeaveBalanceCreate[] {
  const join = joinedAt ?? asOf;
  const rows: LeaveBalanceCreate[] = [
    {
      year,
      leaveType: LeaveType.ANNUAL,
      entitled: annualEntitlement(join, year),
      used: 0,
    },
    {
      year,
      leaveType: LeaveType.CASUAL,
      entitled: casualEntitlement(join, year, asOf),
      used: 0,
    },
  ];

  if (isMaternityEligible(eligibility)) {
    rows.push({
      year,
      leaveType: LeaveType.MATERNITY,
      entitled: 84,
      used: 0,
    });
  }

  if (isPaternityEligible(eligibility)) {
    rows.push({
      year,
      leaveType: LeaveType.PATERNITY,
      entitled: 5,
      used: 0,
    });
  }

  rows.push(
    {
      year,
      leaveType: LeaveType.BEREAVEMENT,
      entitled: 5,
      used: 0,
    },
    {
      year,
      leaveType: LeaveType.NO_PAY,
      entitled: 0,
      used: 0,
    },
    {
      year,
      leaveType: LeaveType.COMP_OFF,
      entitled: 0,
      used: 0,
    },
  );

  return rows;
}
