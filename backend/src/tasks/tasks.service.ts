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
import { assertTicketAttachment } from '../files/file-policy';
import { todayInColombo } from '../leave/leave-rules';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { CreateTaskDto } from './dto/create-task.dto';
import { FindMyTasksQueryDto } from './dto/find-my-tasks-query.dto';
import { FindTaskSummaryQueryDto } from './dto/find-task-summary-query.dto';
import { FindTeamTasksQueryDto } from './dto/find-team-tasks-query.dto';
import { ReviewTaskDto } from './dto/review-task.dto';
import { UpdateTaskStatusDto } from './dto/update-task-status.dto';

const INACTIVE_STATUSES: EmploymentStatus[] = [
  EmploymentStatus.RESIGNED,
  EmploymentStatus.TERMINATED,
];

const DONE_STATUSES: TaskStatus[] = [TaskStatus.COMPLETED, TaskStatus.REVIEWED];

const EMPLOYEE_NEXT_STATUS: Partial<Record<TaskStatus, TaskStatus>> = {
  [TaskStatus.PENDING]: TaskStatus.IN_PROGRESS,
  [TaskStatus.IN_PROGRESS]: TaskStatus.COMPLETED,
};

const personSelect = {
  id: true,
  fullName: true,
  firstName: true,
  employeeId: true,
  email: true,
  role: true,
  departmentId: true,
  department: { select: { id: true, name: true, code: true } },
} satisfies Prisma.UserSelect;

const taskInclude = {
  assignedTo: { select: personSelect },
  assignedBy: { select: personSelect },
  department: { select: { id: true, name: true, code: true } },
} satisfies Prisma.TaskInclude;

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

function dueDateFilter(year?: number, month?: number): Prisma.DateTimeFilter | undefined {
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
  if (DONE_STATUSES.includes(status)) return false;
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
    if (!hod.departmentId) {
      throw new BadRequestException('HOD must belong to a department to assign tasks');
    }

    const assignee = await this.prisma.user.findUnique({
      where: { id: dto.assignedToId },
      select: {
        id: true,
        fullName: true,
        departmentId: true,
        status: true,
      },
    });
    if (!assignee) {
      throw new NotFoundException('Assigned staff member was not found');
    }
    if (assignee.id === hod.id) {
      throw new BadRequestException('Assign the task to a department employee, not yourself');
    }
    if (assignee.departmentId !== hod.departmentId) {
      throw new ForbiddenException('You can only assign tasks to staff in your department');
    }
    if (INACTIVE_STATUSES.includes(assignee.status)) {
      throw new BadRequestException('That staff member is no longer active');
    }

    const attachments = await this.normalizeAttachments(dto.attachments);
    const dueDate = parseDueDate(dto.dueDate);

    const task = await this.prisma.task.create({
      data: {
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        assignedToId: assignee.id,
        assignedById: hod.id,
        departmentId: hod.departmentId,
        dueDate,
        priority: dto.priority ?? TaskPriority.MEDIUM,
        status: TaskStatus.PENDING,
        attachments,
      },
      include: taskInclude,
    });

    await this.notifications.create({
      userId: assignee.id,
      type: NotificationType.TASK_ASSIGNED,
      title: 'New team task',
      message: `${hod.fullName} assigned you “${task.title}”.`,
      taskId: task.id,
    });

    return this.serialize(task);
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
      include: taskInclude,
      orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
    });
    return rows.map((row) => this.serialize(row));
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
      include: taskInclude,
      orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
    });
    return rows.map((row) => this.serialize(row));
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
      },
    });

    const byStatus: Record<TaskStatus, number> = {
      PENDING: 0,
      IN_PROGRESS: 0,
      COMPLETED: 0,
      REVIEWED: 0,
    };
    const byPriority: Record<TaskPriority, number> = {
      LOW: 0,
      MEDIUM: 0,
      HIGH: 0,
    };

    let overdue = 0;
    for (const row of rows) {
      byStatus[row.status] += 1;
      byPriority[row.priority] += 1;
      if (isOverdue(row.dueDate, row.status, today)) overdue += 1;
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
      byStatus,
      byPriority,
    };
  }

  async findOne(id: string, actorUserId: string) {
    const actor = await this.requireUser(actorUserId);
    const task = await this.prisma.task.findUnique({
      where: { id },
      include: taskInclude,
    });
    if (!task) {
      throw new NotFoundException('Task not found');
    }

    const isAssignee = task.assignedToId === actor.id;
    const isHod =
      actor.role === Role.HOD &&
      actor.departmentId === task.departmentId;
    if (!isAssignee && !isHod) {
      throw new ForbiddenException('You can only view your own or your department tasks');
    }

    return this.serialize(task);
  }

  async updateStatus(id: string, dto: UpdateTaskStatusDto) {
    const actor = await this.requireUser(dto.actorUserId);
    const task = await this.prisma.task.findUnique({
      where: { id },
      include: taskInclude,
    });
    if (!task) {
      throw new NotFoundException('Task not found');
    }
    if (task.assignedToId !== actor.id) {
      throw new ForbiddenException('Only the assigned staff member can update this task');
    }
    if (dto.status === TaskStatus.REVIEWED) {
      throw new ForbiddenException('Only the HOD can mark a task as reviewed');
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
        completedAt: dto.status === TaskStatus.COMPLETED ? new Date() : task.completedAt,
      },
      include: taskInclude,
    });

    if (dto.status === TaskStatus.COMPLETED && updated.assignedById !== actor.id) {
      await this.notifications.create({
        userId: updated.assignedById,
        type: NotificationType.TASK_COMPLETED,
        title: 'Task ready for review',
        message: `${actor.fullName} marked “${updated.title}” as completed.`,
        taskId: updated.id,
      });
    }

    return this.serialize(updated);
  }

  async review(id: string, dto: ReviewTaskDto) {
    const hod = await this.requireHod(dto.actorUserId);
    const task = await this.prisma.task.findUnique({
      where: { id },
      include: taskInclude,
    });
    if (!task) {
      throw new NotFoundException('Task not found');
    }
    if (task.departmentId !== hod.departmentId) {
      throw new ForbiddenException('You can only review tasks in your department');
    }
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
        message: `${hod.fullName} reviewed “${updated.title}”.`,
        taskId: updated.id,
      });
    }

    return this.serialize(updated);
  }

  private async requireUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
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

  private async normalizeAttachments(items?: CreateTaskDto['attachments']) {
    if (!items?.length) return Prisma.JsonNull;

    const limits = await this.settings.get();
    const maxSizeMB = Math.max(limits.maxPhotoSizeMB, limits.maxDocumentSizeMB);
    const attachments: TaskAttachment[] = [];

    for (const item of items) {
      const fileName = item.fileName.trim();
      const url = item.url.trim();
      if (!fileName || !url) {
        throw new BadRequestException('Each attachment needs a file name and file data');
      }
      assertTicketAttachment({ fileName, dataUrl: url, maxSizeMB });
      attachments.push({ url, fileName });
    }

    return attachments;
  }

  private serialize(task: Prisma.TaskGetPayload<{ include: typeof taskInclude }>) {
    const today = todayInColombo();
    return {
      ...task,
      attachments: this.readAttachments(task.attachments),
      overdue: isOverdue(task.dueDate, task.status, today),
    };
  }

  private readAttachments(value: Prisma.JsonValue | null): TaskAttachment[] {
    if (!Array.isArray(value)) return [];
    return value.flatMap((item) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
      const row = item as { url?: unknown; fileName?: unknown };
      if (typeof row.url !== 'string' || typeof row.fileName !== 'string') return [];
      return [{ url: row.url, fileName: row.fileName }];
    });
  }
}
