import {
  AnnualLeaveSubmissionStatus,
  BookingStatus,
  EmploymentStatus,
  InterDeptAssignmentStatus,
  InterDeptRequestStatus,
  LeaveStatus,
  OffDayWorkStatus,
  Prisma,
  ResignationStatus,
  Role,
  TaskStatus,
  TicketStatus,
} from '@prisma/client';

export const INACTIVE_EMPLOYMENT_STATUSES: EmploymentStatus[] = [
  EmploymentStatus.RESIGNED,
  EmploymentStatus.TERMINATED,
  EmploymentStatus.DISMISSED,
];

export const ACTIVE_RESIGNATION_STATUSES: ResignationStatus[] = [
  ResignationStatus.WITHDRAWAL_OPEN,
  ResignationStatus.CONFIRMED,
  ResignationStatus.COMPLETED,
];

export type ExitedUserRef = {
  id: string;
  departmentId?: string | null;
};

/**
 * Cleans up cross-module state whenever one or more staff accounts transition
 * to RESIGNED / TERMINATED / DISMISSED (either via Staff Management or the
 * resignation scheduler). Runs inside the caller's Prisma transaction.
 */
export async function cleanupExitedUsers(
  tx: Prisma.TransactionClient,
  users: ExitedUserRef[],
  options?: { now?: Date; reason?: string },
) {
  const userIds = [...new Set(users.map((u) => u.id).filter(Boolean))];
  if (userIds.length === 0) return;

  const now = options?.now ?? new Date();
  const reason = options?.reason ?? 'Staff member exited the organization';

  // 1. Reassign direct reports so pending/future leave approvals are never orphaned
  const directReports = await tx.user.findMany({
    where: {
      supervisorId: { in: userIds },
      id: { notIn: userIds },
      status: { notIn: INACTIVE_EMPLOYMENT_STATUSES },
    },
    select: { id: true, role: true, departmentId: true },
  });

  if (directReports.length > 0) {
    const activeCoo = await tx.user.findFirst({
      where: {
        role: Role.COO,
        id: { notIn: userIds },
        status: { notIn: INACTIVE_EMPLOYMENT_STATUSES },
      },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
    });

    const deptIds = [
      ...new Set(
        directReports
          .map((r) => r.departmentId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const activeHods =
      deptIds.length > 0
        ? await tx.user.findMany({
            where: {
              role: Role.HOD,
              departmentId: { in: deptIds },
              id: { notIn: userIds },
              status: { notIn: INACTIVE_EMPLOYMENT_STATUSES },
            },
            select: { id: true, departmentId: true },
            orderBy: { createdAt: 'asc' },
          })
        : [];
    const hodByDept = new Map<string, string>();
    for (const hod of activeHods) {
      if (hod.departmentId && !hodByDept.has(hod.departmentId)) {
        hodByDept.set(hod.departmentId, hod.id);
      }
    }

    // Group updates by target supervisorId to minimize queries
    const groups = new Map<string | null, string[]>();
    for (const report of directReports) {
      let nextSupervisorId: string | null = null;
      if (report.role === Role.HOD) {
        nextSupervisorId =
          activeCoo && activeCoo.id !== report.id ? activeCoo.id : null;
      } else if (report.departmentId) {
        const deptHod = hodByDept.get(report.departmentId);
        nextSupervisorId = deptHod && deptHod !== report.id ? deptHod : null;
      }
      const bucket = groups.get(nextSupervisorId) ?? [];
      bucket.push(report.id);
      groups.set(nextSupervisorId, bucket);
    }

    for (const [nextSupervisorId, reportIds] of groups.entries()) {
      await tx.user.updateMany({
        where: { id: { in: reportIds } },
        data: { supervisorId: nextSupervisorId },
      });
    }
  }

  // 2. Cancel future confirmed bookings made by exited users (+ linked facilities)
  const futureOwnedBookings = await tx.booking.findMany({
    where: {
      userId: { in: userIds },
      status: BookingStatus.CONFIRMED,
      endDateTime: { gt: now },
    },
    select: { id: true },
  });
  if (futureOwnedBookings.length > 0) {
    const ownedIds = futureOwnedBookings.map((b) => b.id);
    await tx.booking.updateMany({
      where: {
        status: BookingStatus.CONFIRMED,
        OR: [
          { id: { in: ownedIds } },
          { linkedClassroomBookingId: { in: ownedIds } },
        ],
      },
      data: {
        status: BookingStatus.CANCELLED,
        cancelledReason: reason,
      },
    });
  }

  // Remove exited users from future BookingBookedFor rows on other people's bookings
  await tx.bookingBookedFor.deleteMany({
    where: {
      userId: { in: userIds },
      booking: {
        status: BookingStatus.CONFIRMED,
        startDateTime: { gte: now },
      },
    },
  });

  // 3. Cancel future HR meetings and campus calendar events
  const futureMeetings = await tx.hrMeetingRequest.findMany({
    where: {
      userId: { in: userIds },
      cancelledAt: null,
      meetingAt: { gte: now },
    },
    select: { id: true, bookingId: true },
  });
  if (futureMeetings.length > 0) {
    const meetingIds = futureMeetings.map((m) => m.id);
    const meetingBookingIds = futureMeetings
      .map((m) => m.bookingId)
      .filter((id): id is string => Boolean(id));
    await tx.hrMeetingRequest.updateMany({
      where: { id: { in: meetingIds } },
      data: { cancelledAt: now },
    });
    if (meetingBookingIds.length > 0) {
      await tx.booking.updateMany({
        where: {
          id: { in: meetingBookingIds },
          status: BookingStatus.CONFIRMED,
        },
        data: { status: BookingStatus.CANCELLED, cancelledReason: reason },
      });
    }
    await tx.campusCalendarEvent.updateMany({
      where: {
        meetingId: { in: meetingIds },
        cancelledAt: null,
      },
      data: { cancelledAt: now, cancelReason: reason },
    });
  }

  // 4. Cancel pending leaves, annual leave submissions, and off-day work requests
  await tx.leaveRequest.updateMany({
    where: {
      userId: { in: userIds },
      status: {
        in: [
          LeaveStatus.PENDING_SUPERVISOR,
          LeaveStatus.PENDING_HOD,
          LeaveStatus.PENDING_HR,
        ],
      },
    },
    data: { status: LeaveStatus.CANCELLED },
  });

  await tx.annualLeaveSubmission.updateMany({
    where: {
      userId: { in: userIds },
      status: AnnualLeaveSubmissionStatus.PENDING,
    },
    data: {
      status: AnnualLeaveSubmissionStatus.REJECTED,
      rejectionReason: reason,
      reviewedAt: now,
    },
  });

  await tx.annualLeaveSubmission.updateMany({
    where: {
      userId: { in: userIds },
      pendingChangeStatus: AnnualLeaveSubmissionStatus.PENDING,
    },
    data: {
      pendingChangeStatus: AnnualLeaveSubmissionStatus.REJECTED,
      pendingChangeRejectNote: reason,
      pendingChangeReviewedAt: now,
    },
  });

  await tx.offDayWorkRequest.updateMany({
    where: {
      userId: { in: userIds },
      status: OffDayWorkStatus.PENDING,
    },
    data: { status: OffDayWorkStatus.CANCELLED },
  });

  // 5. Remove exited technicians from active IT tickets so queues stay assignable
  await tx.ticketAssignee.deleteMany({
    where: {
      userId: { in: userIds },
      ticket: {
        status: {
          in: [
            TicketStatus.OPEN,
            TicketStatus.IN_PROGRESS,
            TicketStatus.REOPENED,
          ],
        },
      },
    },
  });

  // 6. Cancel open HOD-assigned tasks owned by exited staff
  if (typeof tx.task?.updateMany === 'function') {
    await tx.task.updateMany({
      where: {
        assignedToId: { in: userIds },
        status: { in: [TaskStatus.PENDING, TaskStatus.IN_PROGRESS] },
      },
      data: {
        status: TaskStatus.CANCELLED,
        cancelledAt: now,
      },
    });
  }

  // 7. Remove exited staff from open inter-department request assignments and reconcile parent status
  if (
    typeof tx.interDeptAssignment?.findMany === 'function' &&
    typeof tx.interDeptAssignment?.deleteMany === 'function' &&
    typeof tx.interDeptRequest?.update === 'function'
  ) {
    const openAssignments = await tx.interDeptAssignment.findMany({
      where: {
        assignedToId: { in: userIds },
        status: {
          in: [
            InterDeptAssignmentStatus.PENDING,
            InterDeptAssignmentStatus.IN_PROGRESS,
          ],
        },
        request: {
          status: {
            notIn: [
              InterDeptRequestStatus.DELIVERED,
              InterDeptRequestStatus.CANCELLED,
            ],
          },
        },
      },
      select: { id: true, requestId: true },
    });

    if (openAssignments.length > 0) {
      const assignmentIds = openAssignments.map((a) => a.id);
      const affectedRequestIds = [
        ...new Set(openAssignments.map((a) => a.requestId)),
      ];
      await tx.interDeptAssignment.deleteMany({
        where: { id: { in: assignmentIds } },
      });

      const remaining = await tx.interDeptAssignment.findMany({
        where: { requestId: { in: affectedRequestIds } },
        select: { requestId: true, status: true },
      });
      const remainingByRequest = new Map<string, InterDeptAssignmentStatus[]>();
      for (const row of remaining) {
        const list = remainingByRequest.get(row.requestId) ?? [];
        list.push(row.status);
        remainingByRequest.set(row.requestId, list);
      }

      for (const requestId of affectedRequestIds) {
        const statuses = remainingByRequest.get(requestId) ?? [];
        if (statuses.length === 0) {
          await tx.interDeptRequest.update({
            where: { id: requestId },
            data: {
              status: InterDeptRequestStatus.REQUESTED,
              assignedAt: null,
              completedAt: null,
            },
          });
        } else if (
          statuses.every((s) => s === InterDeptAssignmentStatus.COMPLETED)
        ) {
          await tx.interDeptRequest.update({
            where: { id: requestId },
            data: {
              status: InterDeptRequestStatus.COMPLETED,
              completedAt: now,
            },
          });
        }
      }
    }
  }
}

/**
 * Returns a map of `userId -> YYYY-MM-DD` lastWorkingDay for users with an active
 * resignation request (WITHDRAWAL_OPEN / CONFIRMED / COMPLETED).
 */
export async function activeResignationLastDays(
  db: Pick<Prisma.TransactionClient, 'resignationRequest'>,
  userIds: string[],
): Promise<Map<string, string>> {
  const unique = [...new Set(userIds.filter(Boolean))];
  if (unique.length === 0 || !db.resignationRequest) return new Map();

  const rows = await db.resignationRequest.findMany({
    where: {
      userId: { in: unique },
      status: { in: ACTIVE_RESIGNATION_STATUSES },
    },
    select: { userId: true, lastWorkingDay: true },
  });
  const result = new Map<string, string>();
  for (const row of rows) {
    result.set(row.userId, row.lastWorkingDay.toISOString().slice(0, 10));
  }
  return result;
}
