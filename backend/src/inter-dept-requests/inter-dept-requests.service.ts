import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  EmploymentStatus,
  InterDeptAssignmentStatus,
  InterDeptRequestStatus,
  NotificationType,
  Prisma,
  Role,
  TaskPriority,
} from '@prisma/client';
import { findActiveDepartmentHodId } from '../common/department-hod';
import { formatPersonName } from '../common/person-name';
import { assertTicketAttachment } from '../files/file-policy';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { AssignInterDeptRequestDto } from './dto/assign-inter-dept-request.dto';
import { CancelInterDeptRequestDto } from './dto/cancel-inter-dept-request.dto';
import { CreateInterDeptRequestDto } from './dto/create-inter-dept-request.dto';
import { DeliverInterDeptRequestDto } from './dto/deliver-inter-dept-request.dto';
import { UpdateAssignmentStatusDto } from './dto/update-assignment-status.dto';

const INACTIVE_STATUSES: EmploymentStatus[] = [
  EmploymentStatus.RESIGNED,
  EmploymentStatus.TERMINATED,
  EmploymentStatus.DISMISSED,
];

const ASSIGNABLE_REQUEST_STATUSES: InterDeptRequestStatus[] = [
  InterDeptRequestStatus.REQUESTED,
  InterDeptRequestStatus.ASSIGNED,
  InterDeptRequestStatus.IN_PROGRESS,
];

const DELIVERABLE_STATUSES: InterDeptRequestStatus[] = [
  InterDeptRequestStatus.COMPLETED,
];

const personSelect = {
  id: true,
  fullName: true,
  firstName: true,
  lastName: true,
  employeeId: true,
  email: true,
  role: true,
  departmentId: true,
  department: { select: { id: true, name: true, code: true } },
} satisfies Prisma.UserSelect;

const departmentSelect = {
  id: true,
  name: true,
  code: true,
} satisfies Prisma.DepartmentSelect;

const assignmentInclude = {
  assignedTo: { select: personSelect },
} satisfies Prisma.InterDeptAssignmentInclude;

const requestInclude = {
  fromHod: { select: personSelect },
  toHod: { select: personSelect },
  fromDepartment: { select: departmentSelect },
  toDepartment: { select: departmentSelect },
  assignments: {
    include: assignmentInclude,
    orderBy: { createdAt: 'asc' as const },
  },
} satisfies Prisma.InterDeptRequestInclude;

const requestListOmit = {
  attachments: true,
  resultAttachments: true,
} satisfies Prisma.InterDeptRequestOmit;

type RequestAttachment = { url: string; fileName: string };

type RequestSerializeInput = Omit<
  Prisma.InterDeptRequestGetPayload<{ include: typeof requestInclude }>,
  'attachments' | 'resultAttachments'
> & {
  attachments?: Prisma.JsonValue | null;
  resultAttachments?: Prisma.JsonValue | null;
};

const ASSIGNMENT_NEXT: Partial<
  Record<InterDeptAssignmentStatus, InterDeptAssignmentStatus>
> = {
  [InterDeptAssignmentStatus.PENDING]: InterDeptAssignmentStatus.IN_PROGRESS,
  [InterDeptAssignmentStatus.IN_PROGRESS]: InterDeptAssignmentStatus.COMPLETED,
};

function parseDueDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!match) {
    throw new BadRequestException('Due date must be YYYY-MM-DD');
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new BadRequestException('Due date is not a valid calendar day');
  }
  return date;
}

@Injectable()
export class InterDeptRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly notifications: NotificationsService,
  ) {}

  async listTargetHods(actorUserId: string) {
    const actor = await this.requireHod(actorUserId);
    const hods = await this.prisma.user.findMany({
      where: {
        role: Role.HOD,
        id: { not: actor.id },
        departmentId: { not: null },
        status: { notIn: INACTIVE_STATUSES },
      },
      select: personSelect,
      orderBy: [{ department: { name: 'asc' } }, { fullName: 'asc' }],
    });
    return hods.filter((hod) => hod.departmentId !== actor.departmentId);
  }

  async create(dto: CreateInterDeptRequestDto) {
    const fromHod = await this.requireHod(dto.fromHodId);
    const toHod = await this.requireHod(dto.toHodId);
    if (toHod.id === fromHod.id) {
      throw new BadRequestException('Choose a different department HOD');
    }
    if (toHod.departmentId === fromHod.departmentId) {
      throw new BadRequestException('Send requests to a different department');
    }

    const attachments = await this.normalizeAttachments(dto.attachments);
    const created = await this.prisma.interDeptRequest.create({
      data: {
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        priority: dto.priority ?? TaskPriority.MEDIUM,
        dueDate: parseDueDate(dto.dueDate),
        status: InterDeptRequestStatus.REQUESTED,
        attachments,
        fromHodId: fromHod.id,
        fromDepartmentId: fromHod.departmentId!,
        toHodId: toHod.id,
        toDepartmentId: toHod.departmentId!,
      },
      include: requestInclude,
    });

    await this.notifications.create({
      userId: toHod.id,
      type: NotificationType.INTER_DEPT_REQUESTED,
      title: 'Inter-department request',
      message: `${formatPersonName(fromHod)} (${fromHod.department?.name ?? 'Department'}) sent “${created.title}”.`,
      interDeptRequestId: created.id,
    });

    return this.serialize(created);
  }

  async findOutgoing(hodUserId: string, status?: string) {
    const hod = await this.requireHod(hodUserId);
    const rows = await this.prisma.interDeptRequest.findMany({
      where: {
        fromDepartmentId: hod.departmentId!,
        ...(status ? { status: status as InterDeptRequestStatus } : {}),
      },
      omit: requestListOmit,
      include: requestInclude,
      orderBy: [{ createdAt: 'desc' }],
      take: 500,
    });
    return rows.map((row) => this.serialize(row, false));
  }

  async findIncoming(hodUserId: string, status?: string) {
    const hod = await this.requireHod(hodUserId);
    const rows = await this.prisma.interDeptRequest.findMany({
      where: {
        toDepartmentId: hod.departmentId!,
        ...(status ? { status: status as InterDeptRequestStatus } : {}),
      },
      omit: requestListOmit,
      include: requestInclude,
      orderBy: [{ createdAt: 'desc' }],
      take: 500,
    });
    return rows.map((row) => this.serialize(row, false));
  }

  async findMyAssignments(userId: string) {
    await this.requireUser(userId);
    const rows = await this.prisma.interDeptAssignment.findMany({
      where: { assignedToId: userId },
      include: {
        assignedTo: { select: personSelect },
        request: { omit: requestListOmit, include: requestInclude },
      },
      orderBy: [{ createdAt: 'desc' }],
      take: 500,
    });
    return rows.map((row) => ({
      ...this.serializeAssignment(row),
      request: this.serialize(row.request, false),
    }));
  }

  async findOne(id: string, actorUserId: string) {
    const actor = await this.requireUser(actorUserId);
    const request = await this.requireRequest(id);
    this.assertCanView(request, actor);
    return this.serialize(request);
  }

  async assign(id: string, dto: AssignInterDeptRequestDto) {
    const hod = await this.requireHod(dto.actorUserId);
    const request = await this.requireRequest(id);
    if (request.toDepartmentId !== hod.departmentId) {
      throw new ForbiddenException(
        'Only the receiving HOD can assign this request',
      );
    }
    if (!ASSIGNABLE_REQUEST_STATUSES.includes(request.status)) {
      throw new BadRequestException('This request can no longer be assigned');
    }

    const assigneeIds = [
      ...new Set(
        dto.assignedToIds.map((value) => value.trim()).filter(Boolean),
      ),
    ];
    if (assigneeIds.length === 0) {
      throw new BadRequestException('Select at least one employee');
    }

    const assignees = await this.prisma.user.findMany({
      where: { id: { in: assigneeIds } },
      select: {
        id: true,
        fullName: true,
        firstName: true,
        lastName: true,
        departmentId: true,
        status: true,
      },
    });
    if (assignees.length !== assigneeIds.length) {
      throw new NotFoundException(
        'One or more assigned staff members were not found',
      );
    }

    for (const assignee of assignees) {
      if (assignee.id === hod.id) {
        throw new BadRequestException(
          'Assign to department employees, not yourself',
        );
      }
      if (assignee.departmentId !== hod.departmentId) {
        throw new ForbiddenException(
          'You can only assign staff in your department',
        );
      }
      if (INACTIVE_STATUSES.includes(assignee.status)) {
        throw new BadRequestException(
          `${formatPersonName(assignee)} is no longer active`,
        );
      }
    }

    const existing = new Set(
      request.assignments.map((row) => row.assignedToId),
    );
    const fresh = assignees.filter((row) => !existing.has(row.id));
    if (fresh.length === 0) {
      throw new BadRequestException('Those employees are already assigned');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.interDeptAssignment.createMany({
        data: fresh.map((assignee) => ({
          requestId: request.id,
          assignedToId: assignee.id,
          status: InterDeptAssignmentStatus.PENDING,
        })),
      });

      return tx.interDeptRequest.update({
        where: { id: request.id },
        data: {
          status:
            request.status === InterDeptRequestStatus.REQUESTED
              ? InterDeptRequestStatus.ASSIGNED
              : request.status,
          assignedAt: request.assignedAt ?? new Date(),
        },
        include: requestInclude,
      });
    });

    await this.notifications.createMany(
      fresh.map((assignee) => ({
        userId: assignee.id,
        type: NotificationType.INTER_DEPT_ASSIGNED,
        title: 'Inter-department assignment',
        message: `${formatPersonName(hod)} assigned you to “${updated.title}” from ${updated.fromDepartment.name}.`,
        interDeptRequestId: updated.id,
      })),
    );

    return this.serialize(updated);
  }

  async updateAssignmentStatus(
    requestId: string,
    assignmentId: string,
    dto: UpdateAssignmentStatusDto,
  ) {
    const actor = await this.requireUser(dto.actorUserId);
    const request = await this.requireRequest(requestId);
    const assignment = request.assignments.find(
      (row) => row.id === assignmentId,
    );
    if (!assignment) {
      throw new NotFoundException('Assignment not found');
    }
    if (assignment.assignedToId !== actor.id) {
      throw new ForbiddenException(
        'Only the assigned staff member can update this',
      );
    }
    if (
      request.status === InterDeptRequestStatus.CANCELLED ||
      request.status === InterDeptRequestStatus.DELIVERED
    ) {
      throw new BadRequestException('This request is closed');
    }

    const expected = ASSIGNMENT_NEXT[assignment.status];
    if (!expected || expected !== dto.status) {
      throw new BadRequestException('Invalid status transition');
    }

    const now = new Date();
    const { updated, allCompleted } = await this.prisma.$transaction(
      async (tx) => {
        if (typeof tx.$executeRaw === 'function') {
          await tx.$executeRaw`SELECT id FROM "inter_dept_requests" WHERE id = ${requestId} FOR UPDATE`;
        }
        const lockedRequest = await tx.interDeptRequest.findUnique({
          where: { id: requestId },
          select: { status: true },
        });
        if (!lockedRequest) {
          throw new NotFoundException('Request not found');
        }
        if (
          lockedRequest.status === InterDeptRequestStatus.CANCELLED ||
          lockedRequest.status === InterDeptRequestStatus.DELIVERED
        ) {
          throw new BadRequestException('This request is closed');
        }

        const claimed = await tx.interDeptAssignment.updateMany({
          where: { id: assignmentId, requestId, status: assignment.status },
          data: {
            status: dto.status,
            ...(dto.status === InterDeptAssignmentStatus.IN_PROGRESS
              ? { startedAt: assignment.startedAt ?? now }
              : {}),
            ...(dto.status === InterDeptAssignmentStatus.COMPLETED
              ? { completedAt: now }
              : {}),
          },
        });
        if (claimed.count === 0) {
          throw new BadRequestException(
            'Assignment status was already updated',
          );
        }

        const refreshedAssignments = await tx.interDeptAssignment.findMany({
          where: { requestId },
          select: { status: true },
        });
        const done = refreshedAssignments.every(
          (row) => row.status === InterDeptAssignmentStatus.COMPLETED,
        );
        const anyStarted = refreshedAssignments.some(
          (row) => row.status !== InterDeptAssignmentStatus.PENDING,
        );

        let nextStatus = lockedRequest.status;
        if (done) nextStatus = InterDeptRequestStatus.COMPLETED;
        else if (
          anyStarted &&
          lockedRequest.status === InterDeptRequestStatus.ASSIGNED
        ) {
          nextStatus = InterDeptRequestStatus.IN_PROGRESS;
        }

        const saved = await tx.interDeptRequest.update({
          where: { id: requestId },
          data: {
            status: nextStatus,
            ...(done ? { completedAt: now } : {}),
          },
          include: requestInclude,
        });
        return { updated: saved, allCompleted: done };
      },
    );

    if (dto.status === InterDeptAssignmentStatus.COMPLETED) {
      const activeToHodId =
        (await findActiveDepartmentHodId(
          this.prisma,
          updated.toDepartmentId,
        )) ?? updated.toHodId;
      await this.notifications.create({
        userId: activeToHodId,
        type: NotificationType.INTER_DEPT_COMPLETED,
        title: allCompleted
          ? 'Request ready to deliver'
          : 'Assignment completed',
        message: allCompleted
          ? `All assignees completed “${updated.title}”. You can send the result.`
          : `${formatPersonName(actor)} completed their part of “${updated.title}”.`,
        interDeptRequestId: updated.id,
      });
    }

    return this.serialize(updated);
  }

  async deliver(id: string, dto: DeliverInterDeptRequestDto) {
    const hod = await this.requireHod(dto.actorUserId);
    const request = await this.requireRequest(id);
    if (request.toDepartmentId !== hod.departmentId) {
      throw new ForbiddenException(
        'Only the receiving HOD can deliver results',
      );
    }
    if (!DELIVERABLE_STATUSES.includes(request.status)) {
      throw new BadRequestException('This request cannot be delivered yet');
    }
    if (request.assignments.length === 0) {
      throw new BadRequestException('Assign team members before delivering');
    }

    const resultAttachments = await this.normalizeAttachments(
      dto.resultAttachments,
    );
    const updated = await this.prisma.interDeptRequest.update({
      where: { id },
      data: {
        status: InterDeptRequestStatus.DELIVERED,
        resultMessage: dto.resultMessage.trim(),
        resultAttachments,
        deliveredAt: new Date(),
        completedAt: request.completedAt ?? new Date(),
      },
      include: requestInclude,
    });

    const activeFromHodId =
      (await findActiveDepartmentHodId(
        this.prisma,
        updated.fromDepartmentId,
      )) ?? updated.fromHodId;
    await this.notifications.create({
      userId: activeFromHodId,
      type: NotificationType.INTER_DEPT_DELIVERED,
      title: 'Request result delivered',
      message: `${formatPersonName(hod)} delivered results for “${updated.title}”.`,
      interDeptRequestId: updated.id,
    });

    return this.serialize(updated);
  }

  async cancel(id: string, dto: CancelInterDeptRequestDto) {
    const hod = await this.requireHod(dto.actorUserId);
    const request = await this.requireRequest(id);
    if (request.fromDepartmentId !== hod.departmentId) {
      throw new ForbiddenException(
        'Only the requesting HOD can cancel this request',
      );
    }
    if (
      request.status === InterDeptRequestStatus.DELIVERED ||
      request.status === InterDeptRequestStatus.CANCELLED
    ) {
      throw new BadRequestException('This request can no longer be cancelled');
    }

    const updated = await this.prisma.interDeptRequest.update({
      where: { id },
      data: {
        status: InterDeptRequestStatus.CANCELLED,
        cancelledAt: new Date(),
      },
      include: requestInclude,
    });

    const activeToHodId =
      (await findActiveDepartmentHodId(this.prisma, updated.toDepartmentId)) ??
      updated.toHodId;
    const cancelRecipients = new Set<string>([
      activeToHodId,
      ...updated.assignments.map((a) => a.assignedTo.id),
    ]);
    cancelRecipients.delete(hod.id);
    if (cancelRecipients.size > 0) {
      await this.notifications.safeCreateMany(
        [...cancelRecipients].map((userId) => ({
          userId,
          type: NotificationType.INTER_DEPT_CANCELLED,
          title: 'Inter-department request cancelled',
          message: `${formatPersonName(hod)} cancelled “${updated.title}”.`,
          interDeptRequestId: updated.id,
        })),
        { skipEntityCheck: true, context: 'inter-dept.cancel' },
      );
    }

    return this.serialize(updated);
  }

  private async requireUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        firstName: true,
        lastName: true,
        role: true,
        status: true,
        departmentId: true,
        department: { select: departmentSelect },
      },
    });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }
    return user;
  }

  private async requireHod(userId: string) {
    const user = await this.requireUser(userId);
    if (INACTIVE_STATUSES.includes(user.status)) {
      throw new BadRequestException('Selected HOD account is inactive');
    }
    if (user.role !== Role.HOD) {
      throw new ForbiddenException(
        'Only an HOD can manage inter-department requests',
      );
    }
    if (!user.departmentId) {
      throw new BadRequestException('HOD must belong to a department');
    }
    return user;
  }

  private async requireRequest(id: string) {
    const request = await this.prisma.interDeptRequest.findUnique({
      where: { id },
      include: requestInclude,
    });
    if (!request) {
      throw new NotFoundException('Inter-department request not found');
    }
    return request;
  }

  private assertCanView(
    request: {
      fromHodId: string;
      toHodId: string;
      fromDepartmentId: string;
      toDepartmentId: string;
      assignments: Array<{ assignedToId: string }>;
    },
    actor: { id: string; role: Role; departmentId: string | null },
  ) {
    const isParty =
      request.fromHodId === actor.id ||
      request.toHodId === actor.id ||
      (actor.role === Role.HOD &&
        Boolean(actor.departmentId) &&
        (request.fromDepartmentId === actor.departmentId ||
          request.toDepartmentId === actor.departmentId));
    const isAssignee = request.assignments.some(
      (row) => row.assignedToId === actor.id,
    );
    if (!isParty && !isAssignee) {
      throw new ForbiddenException('You cannot view this request');
    }
  }

  private async normalizeAttachments(
    items?: Array<{ url: string; fileName: string }>,
  ) {
    if (!items?.length) return Prisma.JsonNull;

    const limits = await this.settings.getUploadLimits();
    const maxSizeMB = Math.max(limits.maxPhotoSizeMB, limits.maxDocumentSizeMB);
    const attachments: RequestAttachment[] = [];

    for (const item of items) {
      const fileName = item.fileName.trim();
      const url = item.url.trim();
      if (!fileName || !url) {
        throw new BadRequestException(
          'Each attachment needs a file name and file data',
        );
      }
      await assertTicketAttachment({ fileName, dataUrl: url, maxSizeMB });
      attachments.push({ url, fileName });
    }

    return attachments;
  }

  private serialize(request: RequestSerializeInput, includeAttachments = true) {
    return {
      ...request,
      attachments: includeAttachments
        ? this.readAttachments(request.attachments ?? null)
        : [],
      resultAttachments: includeAttachments
        ? this.readAttachments(request.resultAttachments ?? null)
        : [],
      assignments: request.assignments.map((row) =>
        this.serializeAssignment(row),
      ),
    };
  }

  private serializeAssignment(
    assignment: Prisma.InterDeptAssignmentGetPayload<{
      include: typeof assignmentInclude;
    }>,
  ) {
    return assignment;
  }

  private readAttachments(value: Prisma.JsonValue | null): RequestAttachment[] {
    if (!Array.isArray(value)) return [];
    return value.flatMap((item) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
      const row = item as { url?: unknown; fileName?: unknown };
      if (typeof row.url !== 'string' || typeof row.fileName !== 'string')
        return [];
      return [{ url: row.url, fileName: row.fileName }];
    });
  }
}
