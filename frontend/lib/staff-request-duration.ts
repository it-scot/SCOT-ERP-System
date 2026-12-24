export function formatServiceDuration(parts: {
  years: number;
  months: number;
  days: number;
}) {
  const unit = (n: number, one: string, many: string) =>
    `${n} ${n === 1 ? one : many}`;
  return `${unit(parts.years, "year", "years")}, ${unit(parts.months, "month", "months")}, ${unit(parts.days, "day", "days")}`;
}
