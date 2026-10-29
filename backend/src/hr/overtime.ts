export const DUMMY_BASE_SALARY = 80_000;
export const LATE_GRACE_MINUTES = 10;

export function roundHours(value: number): number {
  return Math.round(value * 100) / 100;
}

export function minutesBetween(from: Date, to: Date): number {
  return Math.max(0, Math.round((to.getTime() - from.getTime()) / 60_000));
}

export function parseTimeOnDate(date: Date, hhmm: string): Date {
  const [hours, minutes] = hhmm.split(':').map(Number);
  const result = new Date(date);
  result.setHours(hours, minutes, 0, 0);
  return result;
}

export function overtimePay(
  otHours: number,
  isDouble: boolean,
  baseSalary = DUMMY_BASE_SALARY,
): number {
  const multiplier = isDouble ? 2 : 1.5;
  return roundHours((baseSalary / 240) * multiplier * otHours);
}
