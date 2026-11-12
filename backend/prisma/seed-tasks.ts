import { NotificationType, PrismaClient, TaskPriority, TaskStatus } from '@prisma/client';

type SeedTask = {
  title: string;
  description: string;
  assigneeEmail: string;
  assignerEmail: string;
  dueDate: Date;
  priority: TaskPriority;
  status: TaskStatus;
  completedAt?: Date;
  createdAt: Date;
};

const tasks: SeedTask[] = [
  {
    title: 'Prepare lab safety briefing slides',
    description:
      'Update the ME workshop safety deck for the November intake. Include PPE rules, machine lock-out, and the new fire-exit map.',
    assigneeEmail: 'kasun.rathnayake@scot.lk',
    assignerEmail: 'hod.test@scot.lk',
    dueDate: new Date('2026-11-08'),
    priority: TaskPriority.HIGH,
    status: TaskStatus.PENDING,
    createdAt: new Date('2026-10-28T09:15:00'),
  },
  {
    title: 'Review student project proposals',
    description:
      'Score the five final-year project proposals from Group B and return comments before the faculty review meeting.',
    assigneeEmail: 'kasun.rathnayake@scot.lk',
    assignerEmail: 'hod.test@scot.lk',
    dueDate: new Date('2026-11-12'),
    priority: TaskPriority.MEDIUM,
    status: TaskStatus.IN_PROGRESS,
    createdAt: new Date('2026-10-29T11:40:00'),
  },
  {
    title: 'Submit workshop inventory count',
    description:
      'Count consumables in Workshop 2 (cutting discs, coolant, gloves) and send the tally for the November purchase list.',
    assigneeEmail: 'kasun.rathnayake@scot.lk',
    assignerEmail: 'hod.test@scot.lk',
    dueDate: new Date('2026-10-28'),
    priority: TaskPriority.MEDIUM,
    status: TaskStatus.COMPLETED,
    completedAt: new Date('2026-10-27T16:20:00'),
    createdAt: new Date('2026-10-20T08:30:00'),
  },
  {
    title: 'Draft ME department meeting minutes',
    description:
      'Write minutes from the 14 October department meeting and circulate them to academic staff.',
    assigneeEmail: 'kasun.rathnayake@scot.lk',
    assignerEmail: 'hod.test@scot.lk',
    dueDate: new Date('2026-10-20'),
    priority: TaskPriority.LOW,
    status: TaskStatus.REVIEWED,
    completedAt: new Date('2026-10-18T14:05:00'),
    createdAt: new Date('2026-10-14T17:10:00'),
  },
  {
    title: 'Complete CAD lab checklist',
    description:
      'Walk through the CAD lab startup checklist (licenses, plotter, plot paper, and SolidWorks seats) before next week’s practicals.',
    assigneeEmail: 'kasun.rathnayake@scot.lk',
    assignerEmail: 'hod.test@scot.lk',
    dueDate: new Date('2026-10-25'),
    priority: TaskPriority.HIGH,
    status: TaskStatus.PENDING,
    createdAt: new Date('2026-10-18T10:00:00'),
  },
];

export async function seedTasks(
  prisma: PrismaClient,
  userIdByEmail: Record<string, string>,
) {
  const hodId = userIdByEmail['hod.test@scot.lk'];
  const kasunId = userIdByEmail['kasun.rathnayake@scot.lk'];
  if (!hodId || !kasunId) {
    return { taskCount: 0, notificationCount: 0 };
  }

  const hod = await prisma.user.findUnique({
    where: { id: hodId },
    select: { departmentId: true, fullName: true },
  });
  if (!hod?.departmentId) {
    return { taskCount: 0, notificationCount: 0 };
  }

  let created = 0;
  let notifications = 0;

  for (const row of tasks) {
    const assignedToId = userIdByEmail[row.assigneeEmail];
    const assignedById = userIdByEmail[row.assignerEmail];
    if (!assignedToId || !assignedById) continue;

    const existing = await prisma.task.findFirst({
      where: {
        title: row.title,
        assignedToId,
        assignedById,
      },
      select: { id: true },
    });
    if (existing) continue;

    const task = await prisma.task.create({
      data: {
        groupId: crypto.randomUUID().replace(/-/g, ''),
        title: row.title,
        description: row.description,
        assignedToId,
        assignedById,
        departmentId: hod.departmentId,
        dueDate: row.dueDate,
        priority: row.priority,
        status: row.status,
        completedAt: row.completedAt,
        createdAt: row.createdAt,
        updatedAt: row.completedAt ?? row.createdAt,
      },
    });
    created += 1;

    if (row.status === TaskStatus.PENDING || row.status === TaskStatus.IN_PROGRESS) {
      await prisma.notification.create({
        data: {
          userId: assignedToId,
          type: NotificationType.TASK_ASSIGNED,
          title: 'New team task',
          message: `${hod.fullName} assigned you “${row.title}”.`,
          taskId: task.id,
        },
      });
      notifications += 1;
    }

    if (row.status === TaskStatus.COMPLETED) {
      await prisma.notification.create({
        data: {
          userId: assignedById,
          type: NotificationType.TASK_COMPLETED,
          title: 'Task ready for review',
          message: `Kasun Rathnayake marked “${row.title}” as completed.`,
          taskId: task.id,
        },
      });
      notifications += 1;
    }

    if (row.status === TaskStatus.REVIEWED) {
      await prisma.notification.create({
        data: {
          userId: assignedToId,
          type: NotificationType.TASK_REVIEWED,
          title: 'Task reviewed',
          message: `${hod.fullName} reviewed “${row.title}”.`,
          taskId: task.id,
        },
      });
      notifications += 1;
    }
  }

  return { taskCount: created, notificationCount: notifications };
}
