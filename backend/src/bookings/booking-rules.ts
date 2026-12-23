import { BadRequestException } from '@nestjs/common';
import { RecurrenceRule } from '@prisma/client';

/** A single booking cannot span more than two weeks. */
export const MAX_BOOKING_DURATION_MS = 14 * 24 * 60 * 60 * 1000;

const COLOMBO_OFFSET = '+05:30';

export type BookingSlot = {
  start: Date;
  end: Date;
};

export function parseBookingRange(
  startRaw: string,
  endRaw: string,
): BookingSlot {
  const start = new Date(startRaw);
  const end = new Date(endRaw);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new BadRequestException('Start and end must be valid dates');
  }
  if (end.getTime() <= start.getTime()) {
    throw new BadRequestException('End time must be after the start time');
  }
  if (end.getTime() - start.getTime() > MAX_BOOKING_DURATION_MS) {
    throw new BadRequestException('A booking cannot last longer than 14 days');
  }
  return { start, end };
}

export function expandSlots(
  first: BookingSlot,
  rule: RecurrenceRule | null,
  occurrenceCount: number,
): BookingSlot[] {
  const stepDays =
    rule === RecurrenceRule.BIWEEKLY
      ? 14
      : rule === RecurrenceRule.WEEKLY
        ? 7
        : 0;
  const slots: BookingSlot[] = [];
  for (let index = 0; index < occurrenceCount; index += 1) {
    const shift = stepDays * index * 24 * 60 * 60 * 1000;
    slots.push({
      start: new Date(first.start.getTime() + shift),
      end: new Date(first.end.getTime() + shift),
    });
  }
  return slots;
}

/** Half-open overlap: a booking that ends when the next one starts does not conflict. */
export function rangesOverlap(a: BookingSlot, b: BookingSlot): boolean {
  return (
    a.start.getTime() < b.end.getTime() && a.end.getTime() > b.start.getTime()
  );
}

export function siblingOverlapCount(
  slots: BookingSlot[],
  index: number,
): number {
  return slots.reduce((count, other, otherIndex) => {
    if (otherIndex === index) return count;
    return rangesOverlap(slots[index], other) ? count + 1 : count;
  }, 0);
}

export function colomboDayBounds(date: string): BookingSlot {
  const start = new Date(`${date}T00:00:00.000${COLOMBO_OFFSET}`);
  if (Number.isNaN(start.getTime())) {
    throw new BadRequestException('date is not a real calendar day');
  }
  const formatted = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Colombo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(start);
  if (formatted !== date) {
    throw new BadRequestException('date is not a real calendar day');
  }
  return {
    start,
    end: new Date(start.getTime() + 24 * 60 * 60 * 1000),
  };
}

/** Today's calendar day in Asia/Colombo as YYYY-MM-DD. */
export function colomboToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Colombo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function formatColombo(date: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Colombo',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}
