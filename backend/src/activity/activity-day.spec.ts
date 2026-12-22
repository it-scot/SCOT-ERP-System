import {
  activityScore,
  classifyActivityPath,
  dominantActivityType,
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
});
