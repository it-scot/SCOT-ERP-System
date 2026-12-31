import {
  InterDeptAssignmentStatus,
  InterDeptRequestStatus,
  TaskStatus,
} from '@prisma/client';
import { cleanupExitedUsers } from '../common/exit-cleanup';
import { peakConcurrentQuantity } from './booking-rules';

describe('peakConcurrentQuantity (sweep-line facility capacity)', () => {
  const slot = {
    start: new Date('2027-01-10T08:00:00+05:30'),
    end: new Date('2027-01-10T17:00:00+05:30'),
  };

  it('does not falsely sum disjoint bookings inside a wider slot', () => {
    const peak = peakConcurrentQuantity(slot, [
      {
        start: new Date('2027-01-10T09:00:00+05:30'),
        end: new Date('2027-01-10T10:00:00+05:30'),
        quantity: 2,
      },
      {
        start: new Date('2027-01-10T10:00:00+05:30'),
        end: new Date('2027-01-10T11:00:00+05:30'),
        quantity: 2,
      },
      {
        start: new Date('2027-01-10T13:00:00+05:30'),
        end: new Date('2027-01-10T14:00:00+05:30'),
        quantity: 1,
      },
    ]);
    expect(peak).toBe(2);
  });

  it('sums truly overlapping intervals to compute exact peak demand', () => {
    const peak = peakConcurrentQuantity(slot, [
      {
        start: new Date('2027-01-10T09:00:00+05:30'),
        end: new Date('2027-01-10T11:00:00+05:30'),
        quantity: 2,
      },
      {
        start: new Date('2027-01-10T10:00:00+05:30'),
        end: new Date('2027-01-10T12:00:00+05:30'),
        quantity: 3,
      },
      {
        start: new Date('2027-01-10T11:00:00+05:30'),
        end: new Date('2027-01-10T13:00:00+05:30'),
        quantity: 1,
      },
    ]);
    expect(peak).toBe(5);
  });

  it('clamps intervals extending outside the query slot and ignores non-overlapping ones', () => {
    const peak = peakConcurrentQuantity(
      {
        start: new Date('2027-01-10T10:00:00+05:30'),
        end: new Date('2027-01-10T11:00:00+05:30'),
      },
      [
        {
          start: new Date('2027-01-10T08:00:00+05:30'),
          end: new Date('2027-01-10T10:00:00+05:30'),
          quantity: 5,
        },
        {
          start: new Date('2027-01-10T09:30:00+05:30'),
          end: new Date('2027-01-10T12:00:00+05:30'),
          quantity: 2,
        },
        {
          start: new Date('2027-01-10T11:00:00+05:30'),
          end: new Date('2027-01-10T13:00:00+05:30'),
          quantity: 4,
        },
      ],
    );
    expect(peak).toBe(2);
  });
});

describe('cleanupExitedUsers (tasks & inter-dept reconciliation)', () => {
  it('cancels open tasks and reconciles inter-dept requests to REQUESTED or COMPLETED', async () => {
    const now = new Date('2027-01-05T10:00:00Z');
    const tx = {
      user: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      booking: {
        findMany: jest.fn().mockResolvedValue([]),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      bookingBookedFor: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      hrMeetingRequest: {
        findMany: jest.fn().mockResolvedValue([]),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      campusCalendarEvent: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      leaveRequest: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      annualLeaveSubmission: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      offDayWorkRequest: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      ticketAssignee: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      task: {
        updateMany: jest.fn().mockResolvedValue({ count: 2 }),
      },
      interDeptAssignment: {
        findMany: jest
          .fn()
          // 1st call: open assignments belonging to exited user
          .mockResolvedValueOnce([
            { id: 'asgn-1', requestId: 'req-unblock' },
            { id: 'asgn-2', requestId: 'req-complete' },
          ])
          // 2nd call: remaining assignments for those affected requests
          .mockResolvedValueOnce([
            {
              requestId: 'req-complete',
              status: InterDeptAssignmentStatus.COMPLETED,
            },
          ]),
        deleteMany: jest.fn().mockResolvedValue({ count: 2 }),
      },
      interDeptRequest: {
        update: jest.fn().mockResolvedValue({}),
      },
    };

    await cleanupExitedUsers(tx as never, [{ id: 'user-exited' }], { now });

    expect(tx.task.updateMany).toHaveBeenCalledWith({
      where: {
        assignedToId: { in: ['user-exited'] },
        status: { in: [TaskStatus.PENDING, TaskStatus.IN_PROGRESS] },
      },
      data: {
        status: TaskStatus.CANCELLED,
        cancelledAt: now,
      },
    });

    expect(tx.interDeptAssignment.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ['asgn-1', 'asgn-2'] } },
    });

    expect(tx.interDeptRequest.update).toHaveBeenCalledWith({
      where: { id: 'req-unblock' },
      data: {
        status: InterDeptRequestStatus.REQUESTED,
        assignedAt: null,
        completedAt: null,
      },
    });

    expect(tx.interDeptRequest.update).toHaveBeenCalledWith({
      where: { id: 'req-complete' },
      data: {
        status: InterDeptRequestStatus.COMPLETED,
        completedAt: now,
      },
    });
  });
});
