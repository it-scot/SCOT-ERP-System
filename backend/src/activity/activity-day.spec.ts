import {
  activityScore,
  classifyActivityPath,
  dominantActivityType,
  getRecapSchedule,
  isRecapUnlocked,
} from './activity-day';

describe('activity-day', () => {
  it('classifies write paths by campus area', () => {
    expect(classifyActivityPath('/api/leaves')).toBe('leave');
    expect(classifyActivityPath('/api/tickets/abc/messages')).toBe('ticket');
    expect(classifyActivityPath('/api/bookings')).toBe('booking');
    expect(classifyActivityPath('/api/tasks/1')).toBe('task');
    expect(classifyActivityPath('/api/users/1/profile')).toBe('other');
  });

  it('scores visits and actions', () => {
    expect(activityScore(2, 3)).toBe(8);
  });

  it('picks a dominant type and marks mixed days', () => {
    expect(
      dominantActivityType({
        visits: 1,
        leaveActions: 4,
        ticketActions: 0,
        bookingActions: 0,
        taskActions: 0,
        otherActions: 0,
      }),
    ).toBe('leave');
    expect(
      dominantActivityType({
        visits: 3,
        leaveActions: 3,
        ticketActions: 0,
        bookingActions: 0,
        taskActions: 0,
        otherActions: 0,
      }),
    ).toBe('mixed');
  });

  it('automatically unlocks the current year recap only in December and rolls over every year', () => {
    expect(getRecapSchedule('2026-12-01')).toMatchObject({
      year: 2026,
      unlocked: true,
      label: '2026 Recap',
    });
    expect(getRecapSchedule('2026-12-31')).toMatchObject({
      year: 2026,
      unlocked: true,
      label: '2026 Recap',
    });
    expect(getRecapSchedule('2027-01-01')).toMatchObject({
      year: 2027,
      unlocked: false,
      label: '2027 Recap',
      unlocksOn: '2027-12-01',
    });
    expect(getRecapSchedule('2027-11-30')).toMatchObject({
      year: 2027,
      unlocked: false,
      label: '2027 Recap',
    });
    expect(getRecapSchedule('2027-12-01')).toMatchObject({
      year: 2027,
      unlocked: true,
      label: '2027 Recap',
    });
    expect(getRecapSchedule('2028-01-01')).toMatchObject({
      year: 2028,
      unlocked: false,
      label: '2028 Recap',
    });
    expect(getRecapSchedule('2028-12-15')).toMatchObject({
      year: 2028,
      unlocked: true,
      label: '2028 Recap',
    });

    expect(isRecapUnlocked(2026, '2026-12-25')).toBe(true);
    expect(isRecapUnlocked(2026, '2027-01-01')).toBe(false);
    expect(isRecapUnlocked(2027, '2027-05-10')).toBe(false);
    expect(isRecapUnlocked(2027, '2027-12-20')).toBe(true);
  });
});
