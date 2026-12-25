import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  EmploymentStatus,
  NotificationType,
  Prisma,
  Role,
  TaskPriority,
  TaskStatus,
} from '@prisma/client';
import { findActiveDepartmentHodId } from '../common/department-hod';
import { formatPersonName } from '../common/person-name';
import { assertTicketAttachment } from '../files/file-policy';
import { todayInColombo } from '../leave/leave-rules';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { AddTaskAttachmentsDto } from './dto/add-task-attachments.dto';
import { CancelTaskDto } from './dto/cancel-task.dto';
import { CreateTaskCommentDto } from './dto/create-task-comment.dto';
import { CreateTaskDto } from './dto/create-task.dto';
import { FindMyTasksQueryDto } from './dto/find-my-tasks-query.dto';
import { FindTaskSummaryQueryDto } from './dto/find-task-summary-query.dto';
import { FindTeamTasksQueryDto } from './dto/find-team-tasks-query.dto';
import { ReassignTaskDto } from './dto/reassign-task.dto';
import { ReviewTaskDto } from './dto/review-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { UpdateTaskStatusDto } from './dto/update-task-status.dto';

const INACTIVE_STATUSES: EmploymentStatus[] = [
  EmploymentStatus.RESIGNED,
  EmploymentStatus.TERMINATED,
  EmploymentStatus.DISMISSED,
];

const CLOSED_STATUSES: TaskStatus[] = [
  TaskStatus.COMPLETED,
  TaskStatus.REVIEWED,
  TaskStatus.CANCELLED,
];

const EDITABLE_STATUSES: TaskStatus[] = [
  TaskStatus.PENDING,
  TaskStatus.IN_PROGRESS,
];

const EMPLOYEE_NEXT_STATUS: Partial<Record<TaskStatus, TaskStatus>> = {
  [TaskStatus.PENDING]: TaskStatus.IN_PROGRESS,
  [TaskStatus.IN_PROGRESS]: TaskStatus.COMPLETED,
};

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

const commentSelect = {
  id: true,
  body: true,
  createdAt: true,
  authorId: true,
  author: {
    select: {
      id: true,
      fullName: true,
      firstName: true,
      lastName: true,
      employeeId: true,
      role: true,
    },
  },
} satisfies Prisma.TaskCommentSelect;

const taskInclude = {
  assignedTo: { select: personSelect },
  assignedBy: { select: personSelect },
  department: { select: { id: true, name: true, code: true } },
  comments: {
    orderBy: { createdAt: 'asc' as const },
    select: commentSelect,
  },
} satisfies Prisma.TaskInclude;

const taskListInclude = {
  assignedTo: { select: personSelect },
  assignedBy: { select: personSelect },
  department: { select: { id: true, name: true, code: true } },
} satisfies Prisma.TaskInclude;

type TaskSerializeInput = {
  id: string;
  groupId: string;
  title: string;
  description: string | null;
  assignedToId: string;
  assignedById: string;
  departmentId: string;
  dueDate: Date;
  priority: TaskPriority;
  status: TaskStatus;
  attachments?: Prisma.JsonValue | null;
  createdAt: Date;
  updatedAt: Date;
  completedAt: Date | null;
  cancelledAt: Date | null;
  assignedTo: Prisma.UserGetPayload<{ select: typeof personSelect }>;
  assignedBy: Prisma.UserGetPayload<{ select: typeof personSelect }>;
  department: { id: string; name: string; code: string | null };
  comments?: Prisma.TaskCommentGetPayload<{ select: typeof commentSelect }>[];
};

type TaskAttachment = {
  url: string;
  fileName: string;
};

function monthRange(year: number, month: number) {
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 1));
  return { start, end };
}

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

function dueDateFilter(
  year?: number,
  month?: number,
): Prisma.DateTimeFilter | undefined {
  if (!year && !month) return undefined;
  if (year && month) {
    const { start, end } = monthRange(year, month);
    return { gte: start, lt: end };
  }
  if (year) {
    return {
      gte: new Date(Date.UTC(year, 0, 1)),
      lt: new Date(Date.UTC(year + 1, 0, 1)),
    };
  }
  return undefined;
}

function isOverdue(dueDate: Date, status: TaskStatus, today: Date) {
  if (CLOSED_STATUSES.includes(status)) return false;
  return dueDate.getTime() < today.getTime();
}

@Injectable()
export class TasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly notifications: NotificationsService,
  ) {}

  async create(dto: CreateTaskDto) {
    const hod = await this.requireHod(dto.assignedById);
    const assigneeIds = [
      ...new Set(dto.assignedToIds.map((id) => id.trim()).filter(Boolean)),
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
          'Assign the task to department employees, not yourself',
        );
      }
      if (assignee.departmentId !== hod.departmentId) {
        throw new ForbiddenException(
          'You can only assign tasks to staff in your department',
        );
      }
      if (INACTIVE_STATUSES.includes(assignee.status)) {
        throw new BadRequestException(
          `${formatPersonName(assignee)} is no longer active`,
        );
      }
    }

    const attachments = await this.normalizeAttachments(dto.attachments);
    const dueDate = parseDueDate(dto.dueDate);
    const title = dto.title.trim();
    const description = dto.description?.trim() || null;
    const priority = dto.priority ?? TaskPriority.MEDIUM;
    const groupId = newTaskGroupId();

    const created = await this.prisma.$transaction(async (tx) => {
      const inserted = await tx.task.createManyAndReturn({
        data: assignees.map((assignee) => ({
          groupId,
          title,
          description,
          assignedToId: assignee.id,
          assignedById: hod.id,
          departmentId: hod.departmentId!,
          dueDate,
          priority,
          status: TaskStatus.PENDING,
          attachments: attachments ?? Prisma.JsonNull,
        })),
        select: { id: true },
      });
      return tx.task.findMany({
        where: { id: { in: inserted.map((row) => row.id) } },
        include: taskInclude,
      });
    });

    await this.notifications.createMany(
      created.map((task) => ({
        userId: task.assignedToId,
        type: NotificationType.TASK_ASSIGNED,
        title: 'New team task',
        message: `${formatPersonName(hod)} assigned you “${task.title}”.`,
        taskId: task.id,
      })),
    );

    return this.serializeManyWithGroup(created);
  }

  async findMine(query: FindMyTasksQueryDto) {
    await this.requireUser(query.userId);
    const dueDate = dueDateFilter(query.year, query.month);
    const rows = await this.prisma.task.findMany({
      where: {
        assignedToId: query.userId,
        ...(query.status ? { status: query.status } : {}),
        ...(dueDate ? { dueDate } : {}),
      },
      omit: { attachments: true },
      include: taskListInclude,
      orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
      take: 500,
    });
    return this.serializeManyWithGroup(rows);
  }

  async findTeam(query: FindTeamTasksQueryDto) {
    const hod = await this.requireHod(query.hodUserId);
    const dueDate = dueDateFilter(query.year, query.month);
    const rows = await this.prisma.task.findMany({
      where: {
        departmentId: hod.departmentId!,
        ...(query.status ? { status: query.status } : {}),
        ...(query.assignedToId ? { assignedToId: query.assignedToId } : {}),
        ...(dueDate ? { dueDate } : {}),
      },
      omit: { attachments: true },
      include: taskListInclude,
      orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
      take: 500,
    });
    return this.serializeManyWithGroup(rows);
  }

  async departmentSummary(query: FindTaskSummaryQueryDto) {
    const hod = await this.requireHod(query.hodUserId);
    const now = new Date();
    const year = query.year ?? now.getFullYear();
    const month = query.month ?? now.getMonth() + 1;
    const { start, end } = monthRange(year, month);
    const today = todayInColombo();

    const rows = await this.prisma.task.findMany({
      where: {
        departmentId: hod.departmentId!,
        dueDate: { gte: start, lt: end },
      },
      select: {
        status: true,
        priority: true,
        dueDate: true,
        assignedToId: true,
        assignedTo: {
          select: {
            id: true,
            fullName: true,
            firstName: true,
            lastName: true,
            employeeId: true,
          },
        },
      },
    });

    const byStatus: Record<TaskStatus, number> = {
      PENDING: 0,
      IN_PROGRESS: 0,
      COMPLETED: 0,
      REVIEWED: 0,
      CANCELLED: 0,
    };
    const byPriority: Record<TaskPriority, number> = {
      LOW: 0,
      MEDIUM: 0,
      HIGH: 0,
    };

    const employeeMap = new Map<
      string,
      {
        userId: string;
        fullName: string;
        employeeId: string | null;
        total: number;
        completed: number;
        pending: number;
        overdue: number;
        cancelled: number;
      }
    >();

    let overdue = 0;
    for (const row of rows) {
      byStatus[row.status] += 1;
      byPriority[row.priority] += 1;
      const overdueRow = isOverdue(row.dueDate, row.status, today);
      if (overdueRow) overdue += 1;

      const current = employeeMap.get(row.assignedToId) ?? {
        userId: row.assignedTo.id,
        fullName: row.assignedTo.fullName,
        employeeId: row.assignedTo.employeeId,
        total: 0,
        completed: 0,
        pending: 0,
        overdue: 0,
        cancelled: 0,
      };
      current.total += 1;
      if (
        row.status === TaskStatus.COMPLETED ||
        row.status === TaskStatus.REVIEWED
      ) {
        current.completed += 1;
      } else if (
        row.status === TaskStatus.PENDING ||
        row.status === TaskStatus.IN_PROGRESS
      ) {
        current.pending += 1;
      } else if (row.status === TaskStatus.CANCELLED) {
        current.cancelled += 1;
      }
      if (overdueRow) current.overdue += 1;
      employeeMap.set(row.assignedToId, current);
    }

    return {
      year,
      month,
      departmentId: hod.departmentId,
      departmentName: hod.department?.name ?? null,
      total: rows.length,
      completed: byStatus.COMPLETED + byStatus.REVIEWED,
      pending: byStatus.PENDING + byStatus.IN_PROGRESS,
      overdue,
      cancelled: byStatus.CANCELLED,
      byStatus,
      byPriority,
      byEmployee: [...employeeMap.values()].sort((a, b) =>
        a.fullName.localeCompare(b.fullName),
      ),
    };
  }

  async findOne(id: string, actorUserId: string) {
    const actor = await this.requireUser(actorUserId);
    const task = await this.requireTask(id);
    this.assertCanView(task, actor);
    return this.serializeWithGroup(task);
  }

  async update(id: string, dto: UpdateTaskDto) {
    const hod = await this.requireHod(dto.actorUserId);
    const task = await this.requireTask(id);
    this.assertSameDepartment(task, hod);
    if (!EDITABLE_STATUSES.includes(task.status)) {
      throw new BadRequestException(
        'Only pending or in-progress tasks can be edited',
      );
    }

    const data: Prisma.TaskUpdateInput = {};
    if (dto.title !== undefined) data.title = dto.title.trim();
    if (dto.description !== undefined) {
      data.description = dto.description?.trim() || null;
    }
    if (dto.dueDate !== undefined) data.dueDate = parseDueDate(dto.dueDate);
    if (dto.priority !== undefined) data.priority = dto.priority;

    if (Object.keys(data).length === 0) {
      throw new BadRequestException('No changes provided');
    }

    const updated = await this.prisma.task.update({
      where: { id },
      data,
      include: taskInclude,
    });

    if (updated.assignedToId !== hod.id) {
      await this.notifications.create({
        userId: updated.assignedToId,
        type: NotificationType.TASK_UPDATED,
        title: 'Task updated',
        message: `${formatPersonName(hod)} updated “${updated.title}”.`,
        taskId: updated.id,
      });
    }

    return this.serializeWithGroup(updated);
  }

  async updateStatus(id: string, dto: UpdateTaskStatusDto) {
    const actor = await this.requireUser(dto.actorUserId);
    const task = await this.requireTask(id);
    if (task.assignedToId !== actor.id) {
      throw new ForbiddenException(
        'Only the assigned staff member can update this task',
      );
    }
    if (
      dto.status === TaskStatus.REVIEWED ||
      dto.status === TaskStatus.CANCELLED
    ) {
      throw new ForbiddenException(
        'Only the HOD can cancel or review this task',
      );
    }

    const allowed = EMPLOYEE_NEXT_STATUS[task.status];
    if (!allowed || allowed !== dto.status) {
      throw new BadRequestException(
        task.status === TaskStatus.PENDING
          ? 'Start the task before marking it completed'
          : task.status === TaskStatus.IN_PROGRESS
            ? 'Mark the task completed after it is in progress'
            : 'This task can no longer be updated',
      );
    }

    const updated = await this.prisma.task.update({
      where: { id },
      data: {
        status: dto.status,
        completedAt:
          dto.status === TaskStatus.COMPLETED ? new Date() : task.completedAt,
      },
      include: taskInclude,
    });

    if (dto.status === TaskStatus.COMPLETED) {
      const targetHodId =
        (await findActiveDepartmentHodId(this.prisma, updated.departmentId)) ??
        updated.assignedById;
      if (targetHodId !== actor.id) {
        await this.notifications.create({
          userId: targetHodId,
          type: NotificationType.TASK_COMPLETED,
          title: 'Task ready for review',
          message: `${formatPersonName(actor)} marked “${updated.title}” as completed.`,
          taskId: updated.id,
        });
      }
    }

    return this.serializeWithGroup(updated);
  }

  async review(id: string, dto: ReviewTaskDto) {
    const hod = await this.requireHod(dto.actorUserId);
    const task = await this.requireTask(id);
    this.assertSameDepartment(task, hod);
    if (task.status !== TaskStatus.COMPLETED) {
      throw new BadRequestException('Only completed tasks can be reviewed');
    }

    const updated = await this.prisma.task.update({
      where: { id },
      data: { status: TaskStatus.REVIEWED },
      include: taskInclude,
    });

    if (updated.assignedToId !== hod.id) {
      await this.notifications.create({
        userId: updated.assignedToId,
        type: NotificationType.TASK_REVIEWED,
        title: 'Task reviewed',
        message: `${formatPersonName(hod)} reviewed “${updated.title}”.`,
        taskId: updated.id,
      });
    }

    return this.serializeWithGroup(updated);
  }

  async cancel(id: string, dto: CancelTaskDto) {
    const hod = await this.requireHod(dto.actorUserId);
    const task = await this.requireTask(id);
    this.assertSameDepartment(task, hod);
    if (task.status === TaskStatus.REVIEWED) {
      throw new BadRequestException('Reviewed tasks cannot be cancelled');
    }
    if (task.status === TaskStatus.CANCELLED) {
      throw new BadRequestException('This task is already cancelled');
    }

    const updated = await this.prisma.task.update({
      where: { id },
      data: {
        status: TaskStatus.CANCELLED,
        cancelledAt: new Date(),
      },
      include: taskInclude,
    });

    if (updated.assignedToId !== hod.id) {
      await this.notifications.create({
        userId: updated.assignedToId,
        type: NotificationType.TASK_CANCELLED,
        title: 'Task cancelled',
        message: `${formatPersonName(hod)} cancelled “${updated.title}”.`,
        taskId: updated.id,
      });
    }

    return this.serializeWithGroup(updated);
  }

  async reassign(id: string, dto: ReassignTaskDto) {
    const hod = await this.requireHod(dto.actorUserId);
    const task = await this.requireTask(id);
    this.assertSameDepartment(task, hod);
    if (!EDITABLE_STATUSES.includes(task.status)) {
      throw new BadRequestException(
        'Only pending or in-progress tasks can be reassigned',
      );
    }

    const assigneeIds = [
      ...new Set(
        dto.assignedToIds.map((value) => value.trim()).filter(Boolean),
      ),
    ];
    if (assigneeIds.length === 0) {
      throw new BadRequestException('Select at least one employee');
    }
    if (assigneeIds.length === 1 && assigneeIds[0] === task.assignedToId) {
      throw new BadRequestException('That employee already has this task');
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

    const assigneeById = new Map(assignees.map((row) => [row.id, row]));
    for (const assigneeId of assigneeIds) {
      const assignee = assigneeById.get(assigneeId)!;
      if (assignee.id === hod.id) {
        throw new BadRequestException(
          'Reassign the task to department employees, not yourself',
        );
      }
      if (assignee.departmentId !== hod.departmentId) {
        throw new ForbiddenException(
          'You can only reassign tasks within your department',
        );
      }
      if (INACTIVE_STATUSES.includes(assignee.status)) {
        throw new BadRequestException(
          `${formatPersonName(assignee)} is no longer active`,
        );
      }
    }

    const groupId = task.groupId || task.id;
    const previousAssigneeId = task.assignedToId;
    const previousName = formatPersonName(task.assignedTo);
    const [primaryId, ...extraIds] = assigneeIds;
    const primary = assigneeById.get(primaryId)!;

    const existingGroup = await this.prisma.task.findMany({
      where: { groupId },
      select: { id: true, assignedToId: true },
    });
    const existingAssigneeIds = new Set(
      existingGroup.map((row) => row.assignedToId),
    );

    const updated = await this.prisma.$transaction(async (tx) => {
      const primaryTask = await tx.task.update({
        where: { id },
        data: {
          assignedToId: primary.id,
          groupId,
        },
        include: taskInclude,
      });

      const created = [];
      for (const extraId of extraIds) {
        if (extraId === previousAssigneeId) continue;
        if (existingAssigneeIds.has(extraId) && extraId !== previousAssigneeId)
          continue;
        if (extraId === primary.id) continue;

        const createdTask = await tx.task.create({
          data: {
            groupId,
            title: task.title,
            description: task.description,
            assignedToId: extraId,
            assignedById: hod.id,
            departmentId: task.departmentId,
            dueDate: task.dueDate,
            priority: task.priority,
            status: TaskStatus.PENDING,
            attachments: task.attachments ?? Prisma.JsonNull,
          },
          include: taskInclude,
        });
        created.push(createdTask);
      }

      return { primaryTask, created };
    });

    if (previousAssigneeId !== primary.id && previousAssigneeId !== hod.id) {
      const names =
        assigneeIds.length === 1
          ? formatPersonName(primary)
          : `${assigneeIds.length} employees`;
      await this.notifications.create({
        userId: previousAssigneeId,
        type: NotificationType.TASK_REASSIGNED,
        title: 'Task reassigned',
        message: `${formatPersonName(hod)} reassigned “${updated.primaryTask.title}” to ${names}.`,
        taskId: updated.primaryTask.id,
      });
    }

    if (primary.id !== previousAssigneeId && primary.id !== hod.id) {
      await this.notifications.create({
        userId: primary.id,
        type: NotificationType.TASK_REASSIGNED,
        title: 'Task assigned to you',
        message: `${formatPersonName(hod)} reassigned “${updated.primaryTask.title}” from ${previousName} to you.`,
        taskId: updated.primaryTask.id,
      });
    }

    await this.notifications.createMany(
      updated.created.map((createdTask) => ({
        userId: createdTask.assignedToId,
        type: NotificationType.TASK_REASSIGNED,
        title: 'Task assigned to you',
        message: `${formatPersonName(hod)} assigned you “${createdTask.title}”.`,
        taskId: createdTask.id,
      })),
    );

    return this.serializeWithGroup(updated.primaryTask);
  }

  async addComment(id: string, dto: CreateTaskCommentDto) {
    const actor = await this.requireUser(dto.actorUserId);
    const task = await this.requireTask(id);
    this.assertCanView(task, actor);
    if (task.status === TaskStatus.CANCELLED) {
      throw new BadRequestException('Cannot comment on a cancelled task');
    }

    const body = dto.body.trim();
    if (!body) {
      throw new BadRequestException('Comment cannot be empty');
    }

    await this.prisma.taskComment.create({
      data: {
        taskId: id,
        authorId: actor.id,
        body,
      },
    });

    const activeHodId =
      (await findActiveDepartmentHodId(this.prisma, task.departmentId)) ??
      task.assignedById;
    const notifyIds = new Set<string>();
    if (task.assignedToId !== actor.id) notifyIds.add(task.assignedToId);
    if (activeHodId !== actor.id) notifyIds.add(activeHodId);

    await this.notifications.createMany(
      [...notifyIds].map((userId) => ({
        userId,
        type: NotificationType.TASK_COMMENT,
        title: 'New task comment',
        message: `${formatPersonName(actor)} commented on “${task.title}”.`,
        taskId: task.id,
      })),
    );

    const refreshed = await this.requireTask(id);
    return this.serializeWithGroup(refreshed);
  }

  async addAttachments(id: string, dto: AddTaskAttachmentsDto) {
    const actor = await this.requireUser(dto.actorUserId);
    const task = await this.requireTask(id);
    if (task.assignedToId !== actor.id) {
      throw new ForbiddenException(
        'Only the assigned staff member can add attachments',
      );
    }
    if (
      task.status === TaskStatus.REVIEWED ||
      task.status === TaskStatus.CANCELLED
    ) {
      throw new BadRequestException('Cannot add attachments to this task');
    }

    const incoming = await this.normalizeAttachments(dto.attachments);
    if (!Array.isArray(incoming) || incoming.length === 0) {
      throw new BadRequestException('Add at least one attachment');
    }

    const existing = this.readAttachments(task.attachments);
    if (existing.length + incoming.length > 10) {
      throw new BadRequestException('A task can have at most 10 attachments');
    }

    const updated = await this.prisma.task.update({
      where: { id },
      data: { attachments: [...existing, ...incoming] },
      include: taskInclude,
    });

    const targetHodId =
      (await findActiveDepartmentHodId(this.prisma, updated.departmentId)) ??
      updated.assignedById;
    if (targetHodId !== actor.id) {
      await this.notifications.create({
        userId: targetHodId,
        type: NotificationType.TASK_COMMENT,
        title: 'Task attachment added',
        message: `${formatPersonName(actor)} added a file to “${updated.title}”.`,
        taskId: updated.id,
      });
    }

    return this.serializeWithGroup(updated);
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
        departmentId: true,
        department: { select: { id: true, name: true, code: true } },
      },
    });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }
    return user;
  }

  private async requireHod(userId: string) {
    const user = await this.requireUser(userId);
    if (user.role !== Role.HOD) {
      throw new ForbiddenException('Only an HOD can manage team tasks');
    }
    if (!user.departmentId) {
      throw new BadRequestException('HOD must belong to a department');
    }
    return user;
  }

  private async requireTask(id: string) {
    const task = await this.prisma.task.findUnique({
      where: { id },
      include: taskInclude,
    });
    if (!task) {
      throw new NotFoundException('Task not found');
    }
    return task;
  }

  private assertSameDepartment(
    task: { departmentId: string },
    hod: { departmentId: string | null },
  ) {
    if (task.departmentId !== hod.departmentId) {
      throw new ForbiddenException(
        'You can only manage tasks in your department',
      );
    }
  }

  private assertCanView(
    task: { assignedToId: string; departmentId: string },
    actor: { id: string; role: Role; departmentId: string | null },
  ) {
    const isAssignee = task.assignedToId === actor.id;
    const isHod =
      actor.role === Role.HOD && actor.departmentId === task.departmentId;
    if (!isAssignee && !isHod) {
      throw new ForbiddenException(
        'You can only view your own or your department tasks',
      );
    }
  }

  private async normalizeAttachments(
    items?: Array<{ url: string; fileName: string }>,
  ) {
    if (!items?.length) return Prisma.JsonNull;

    const limits = await this.settings.getUploadLimits();
    const maxSizeMB = Math.max(limits.maxPhotoSizeMB, limits.maxDocumentSizeMB);
    const attachments: TaskAttachment[] = [];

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

  private serialize(task: TaskSerializeInput) {
    const today = todayInColombo();
    return {
      ...task,
      comments: task.comments ?? [],
      attachments: this.readAttachments(task.attachments ?? null),
      overdue: isOverdue(task.dueDate, task.status, today),
      groupAssignees: [
        {
          taskId: task.id,
          status: task.status,
          overdue: isOverdue(task.dueDate, task.status, today),
          assignedTo: task.assignedTo,
        },
      ],
    };
  }

  private async serializeWithGroup(task: TaskSerializeInput) {
    const [serialized] = await this.serializeManyWithGroup([task]);
    return serialized;
  }

  private async serializeManyWithGroup(tasks: TaskSerializeInput[]) {
    if (tasks.length === 0) return [];
    const today = todayInColombo();
    const groupIds = [...new Set(tasks.map((task) => task.groupId))];
    const siblings = await this.prisma.task.findMany({
      where: { groupId: { in: groupIds } },
      select: {
        id: true,
        groupId: true,
        status: true,
        dueDate: true,
        assignedTo: { select: personSelect },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const byGroup = new Map<string, typeof siblings>();
    for (const row of siblings) {
      const list = byGroup.get(row.groupId) ?? [];
      list.push(row);
      byGroup.set(row.groupId, list);
    }

    return tasks.map((task) => ({
      ...this.serialize(task),
      groupAssignees: (byGroup.get(task.groupId) ?? []).map((row) => ({
        taskId: row.id,
        status: row.status,
        overdue: isOverdue(row.dueDate, row.status, today),
        assignedTo: row.assignedTo,
      })),
    }));
  }

  private readAttachments(value: Prisma.JsonValue | null): TaskAttachment[] {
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

function newTaskGroupId() {
  return crypto.randomUUID().replace(/-/g, '');
}
