import {
  ClassroomBookingLogAction,
  type Prisma,
} from '@prisma/client';

type Tx = Prisma.TransactionClient;

type RoomSnap = {
  id: string;
  building: string;
  name: string;
};

type BookingSnap = {
  id: string;
  date: Date;
  startTime: string;
  endTime: string;
  reason: string;
  departmentId: string;
  department?: { name: string } | null;
  rooms: Array<{ room: RoomSnap }>;
};

function roomLabel(room: Pick<RoomSnap, 'building' | 'name'>) {
  return `${room.building} · ${room.name}`;
}

/** One log row per room on the booking. */
export async function writeClassroomBookingLogs(
  tx: Tx,
  input: {
    action: ClassroomBookingLogAction;
    performedById: string;
    booking: BookingSnap;
  },
) {
  const rooms = input.booking.rooms.map((r) => r.room);
  if (rooms.length === 0) return;

  const departmentName = input.booking.department?.name ?? null;

  await tx.classroomBookingLog.createMany({
    data: rooms.map((room) => ({
      action: input.action,
      performedById: input.performedById,
      bookingId: input.booking.id,
      roomId: room.id,
      roomName: roomLabel(room),
      bookingDate: input.booking.date,
      startTime: input.booking.startTime,
      endTime: input.booking.endTime,
      purpose: input.booking.reason?.trim() || null,
      departmentId: input.booking.departmentId,
      departmentName,
    })),
  });
}
