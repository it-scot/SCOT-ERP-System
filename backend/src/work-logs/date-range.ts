export function dayStartUtc(isoDate: string) {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(year, (month ?? 1) - 1, day ?? 1));
}

export function dayEndExclusiveUtc(isoDate: string) {
  const start = dayStartUtc(isoDate);
  return new Date(start.getTime() + 24 * 60 * 60 * 1000);
}
