import { EmploymentStatus, NotificationType, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { formatDateOnly } from './classroom-rules';

type BookingNotifyShape = {
  id: string;
  date: Date;
  startTime: string;
  endTime: string;
  bookerId: string;
  departmentId: string;
  booker: { fullName: string };
  department: { name: string };
  rooms: { room: { building: string; name: string } }[];
};

const ACTIVE = {
  notIn: [EmploymentStatus.RESIGNED, EmploymentStatus.TERMINATED],
};

export function roomLabels(
  rooms: { room: { building: string; name: string } }[],
) {
  return rooms.map((r) => `${r.room.building} · ${r.room.name}`).join(', ');
}

export function bookingNotifyMessage(
  booking: BookingNotifyShape,
  action: 'Booked' | 'Cancelled',
) {
  return [
    `${action}: ${booking.booker.fullName}`,
    `Rooms: ${roomLabels(booking.rooms)}`,
    `When: ${formatDateOnly(booking.date)} ${booking.startTime}–${booking.endTime}`,
    `Department: ${booking.department.name}`,
  ].join(' · ');
}

export async function resolveClassroomNotifyUserIds(
  prisma: PrismaService,
  bookerId: string,
  departmentId: string,
) {
  const ids = new Set<string>();

  const booker = await prisma.user.findUnique({
    where: { id: bookerId },
    select: {
      id: true,
      supervisorId: true,
      supervisor: { select: { id: true, role: true, status: true } },
    },
  });

  if (
    booker?.supervisorId &&
    booker.supervisor &&
    booker.supervisor.role === Role.HOD &&
    booker.supervisor.status !== 'RESIGNED' &&
    booker.supervisor.status !== 'TERMINATED'
  ) {
    ids.add(booker.supervisorId);
  } else if (departmentId) {
    const deptHod = await prisma.user.findFirst({
      where: {
        departmentId,
        role: Role.HOD,
        status: ACTIVE,
      },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
    });
    if (deptHod) ids.add(deptHod.id);
  }

  const ops = await prisma.user.findMany({
    where: {
      role: { in: [Role.DI, Role.ADMIN_LOGISTICS] },
      status: ACTIVE,
    },
    select: { id: true },
  });
  for (const user of ops) ids.add(user.id);

  ids.delete(bookerId);

  return [...ids];
}

export async function notifyClassroomStakeholders(
  prisma: PrismaService,
  notifications: NotificationsService,
  booking: BookingNotifyShape,
  type:
    | typeof NotificationType.CLASSROOM_BOOKED
    | typeof NotificationType.CLASSROOM_CANCELLED,
  action: 'Booked' | 'Cancelled',
  extraOccurrenceNote?: string,
) {
  const recipients = await resolveClassroomNotifyUserIds(
    prisma,
    booking.bookerId,
    booking.departmentId,
  );
  if (!recipients.length) return;

  const title =
    type === NotificationType.CLASSROOM_BOOKED
      ? 'Classroom booked'
      : 'Classroom booking cancelled';
  const message =
    bookingNotifyMessage(booking, action) +
    (extraOccurrenceNote ? ` · ${extraOccurrenceNote}` : '');

  await Promise.all(
    recipients.map((userId) =>
      notifications.create({
        userId,
        type,
        title,
        message,
        classroomBookingId: booking.id,
      }),
    ),
  );
}
