import {
  EmploymentStatus,
  Gender,
  LeaveType,
  MaritalStatus,
} from '@prisma/client';

export function calendarServiceYear(joinedAt: Date, year: number): number {
  return year - joinedAt.getUTCFullYear() + 1;
}

export function annualEntitlement(joinedAt: Date, year: number): number {
  const serviceYear = calendarServiceYear(joinedAt, year);
  if (serviceYear <= 1) return 0;
  if (serviceYear === 2) {
    const month = joinedAt.getUTCMonth();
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
    (to.getUTCFullYear() - from.getUTCFullYear()) * 12 +
    (to.getUTCMonth() - from.getUTCMonth());
  const dayAdjust = to.getUTCDate() < from.getUTCDate() ? -1 : 0;
  return Math.max(0, Math.floor((months + dayAdjust) / 2));
}

export type CasualProbationContext = {
  probationEndDate?: Date | null;
  status?: EmploymentStatus | null;
};

export function isEmployeeOnProbation(
  context?: CasualProbationContext | null,
  asOf: Date = new Date(),
): boolean {
  if (!context) return false;
  if (context.status === EmploymentStatus.PERMANENT) return false;
  if (context.probationEndDate) {
    return asOf.getTime() < context.probationEndDate.getTime();
  }
  return context.status === EmploymentStatus.PROBATION;
}

export function casualEntitlement(
  joinedAt: Date,
  year: number,
  asOf: Date = new Date(),
  probation?: CasualProbationContext | null,
): number {
  const serviceYear = calendarServiceYear(joinedAt, year);
  if (serviceYear < 1) return 0;

  if (isEmployeeOnProbation(probation, asOf)) {
    const yearEnd = new Date(Date.UTC(year, 11, 31, 23, 59, 59));
    const cap = asOf < yearEnd ? asOf : yearEnd;
    if (cap.getUTCFullYear() < year) return 0;
    const startMonth =
      joinedAt.getUTCFullYear() === year ? joinedAt.getUTCMonth() : 0;
    const endMonth = cap.getUTCFullYear() === year ? cap.getUTCMonth() : 11;
    if (endMonth < startMonth) return 0;
    return (endMonth - startMonth + 1) * 0.5;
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
  probationEndDate?: Date | null;
  status?: EmploymentStatus | null;
};

export function isMaternityEligible(input: LeaveBalanceEligibility) {
  return (
    input.gender === Gender.FEMALE &&
    input.maritalStatus === MaritalStatus.MARRIED
  );
}

export function isPaternityEligible(input: LeaveBalanceEligibility) {
  return (
    input.gender === Gender.MALE &&
    input.maritalStatus === MaritalStatus.MARRIED
  );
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
      entitled: casualEntitlement(join, year, asOf, {
        probationEndDate: eligibility.probationEndDate,
        status: eligibility.status,
      }),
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
