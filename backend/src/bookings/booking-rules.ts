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

export type QuantityInterval = {
  start: Date;
  end: Date;
  quantity: number;
};

/**
 * Exact peak simultaneous quantity across half-open `[start, end)` intervals
 * clamped to `slot`. Unlike naive sums, non-overlapping bookings inside a wide
 * slot (e.g. 09:00–10:00 and 11:00–12:00) do not artificially stack.
 */
export function peakConcurrentQuantity(
  slot: BookingSlot,
  intervals: QuantityInterval[],
): number {
  const slotStart = slot.start.getTime();
  const slotEnd = slot.end.getTime();
  if (slotEnd <= slotStart || intervals.length === 0) return 0;

  const events: Array<{ time: number; delta: number }> = [];
  for (const item of intervals) {
    if (item.quantity <= 0) continue;
    const startMs = Math.max(item.start.getTime(), slotStart);
    const endMs = Math.min(item.end.getTime(), slotEnd);
    if (endMs <= startMs) continue;
    events.push({ time: startMs, delta: item.quantity });
    events.push({ time: endMs, delta: -item.quantity });
  }
  if (events.length === 0) return 0;

  // Negative deltas sort before positive deltas at equal timestamps (half-open [start, end)).
  events.sort((a, b) => a.time - b.time || a.delta - b.delta);

  let running = 0;
  let peak = 0;
  for (const ev of events) {
    running += ev.delta;
    if (running > peak) peak = running;
  }
  return peak;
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
