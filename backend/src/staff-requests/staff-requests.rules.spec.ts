import {
  addWorkingDays,
  earliestLastWorkingDay,
  handoverSlots,
  hasCompletedOneYear,
  isHandoverTimeAllowed,
  progressPercent,
  remainingWorkingDays,
  resignedAtAfterLastWorkingDay,
  serviceDurationParts,
} from './staff-requests.rules';

describe('staff request rules', () => {
  it('counts service duration in years, months, and days', () => {
    const parts = serviceDurationParts(
      new Date('2025-01-10T00:00:00+05:30'),
      new Date('2026-03-12T00:00:00+05:30'),
    );
    expect(parts).toEqual({ years: 1, months: 2, days: 2 });
  });

  it('enables a service letter only after one full year', () => {
    expect(
      hasCompletedOneYear(
        new Date('2025-12-24T00:00:00+05:30'),
        new Date('2026-12-23T00:00:00+05:30'),
      ),
    ).toBe(false);
    expect(
      hasCompletedOneYear(
        new Date('2025-12-24T00:00:00+05:30'),
        new Date('2026-12-24T00:00:00+05:30'),
      ),
    ).toBe(true);
    expect(hasCompletedOneYear(null)).toBe(false);
  });

  it('sets the earliest last working day one calendar month ahead', () => {
    expect(earliestLastWorkingDay(new Date('2026-01-31T08:00:00+05:30'))).toBe(
      '2026-02-28',
    );
  });

  it('allows handover slots from 09:00 through 16:00 only', () => {
    expect(isHandoverTimeAllowed('09:00')).toBe(true);
    expect(isHandoverTimeAllowed('16:00')).toBe(true);
    expect(isHandoverTimeAllowed('16:30')).toBe(false);
    expect(isHandoverTimeAllowed('08:30')).toBe(false);
    expect(handoverSlots().at(-1)).toBe('16:00');
  });

  it('counts working days while skipping weekends and holidays', () => {
    const holidays = new Set(['2026-12-25']);
    expect(addWorkingDays('2026-12-24', 2, [6, 7], holidays)).toBe(
      '2026-12-29',
    );
    expect(
      remainingWorkingDays('2026-12-24', '2026-12-29', [6, 7], holidays),
    ).toBe(3);
  });

  it('marks resigned one hour after the last working day ends', () => {
    expect(
      resignedAtAfterLastWorkingDay('2027-01-24').toISOString(),
    ).toBe('2027-01-24T19:30:00.000Z');
  });

  it('moves resignation progress through the handover stages', () => {
    expect(
      progressPercent({
        status: 'WITHDRAWAL_OPEN',
        workHandoverStatus: 'PENDING',
        adminHandoverStatus: 'PENDING',
        itHandoverStatus: 'PENDING',
      }),
    ).toBe(10);
    expect(
      progressPercent({
        status: 'CONFIRMED',
        workHandoverStatus: 'COMPLETED',
        adminHandoverStatus: 'COMPLETED',
        itHandoverStatus: 'COMPLETED',
      }),
    ).toBe(100);
    expect(
      progressPercent({
        status: 'WITHDRAWN',
        workHandoverStatus: 'PENDING',
        adminHandoverStatus: 'PENDING',
        itHandoverStatus: 'PENDING',
      }),
    ).toBe(0);
  });
});
