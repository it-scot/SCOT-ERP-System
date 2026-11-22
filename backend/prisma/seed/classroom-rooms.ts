import type { PrismaClient } from '@prisma/client';

type RoomSeed = {
  building: string;
  name: string;
  capacity: number;
  facilities: string[];
};

/** Canonical campus buildings + rooms (only these should exist after seed). */
export const CANONICAL_BUILDINGS = [
  'Building 01 (Main)',
  'Building 02',
] as const;

/** Real campus rooms — seeded on every `prisma db seed` (upsert-safe). */
export const CLASSROOM_ROOMS: RoomSeed[] = [
  // Building 01 (Main)
  {
    building: 'Building 01 (Main)',
    name: 'Boardroom',
    capacity: 16,
    facilities: ['GENERATOR', 'EXTENSION_CORD', 'MONITOR'],
  },
  {
    building: 'Building 01 (Main)',
    name: 'Admin Room',
    capacity: 10,
    facilities: ['EXTENSION_CORD', 'MONITOR'],
  },
  {
    building: 'Building 01 (Main)',
    name: 'Admission Office',
    capacity: 8,
    facilities: ['EXTENSION_CORD', 'MONITOR'],
  },
  {
    building: 'Building 01 (Main)',
    name: 'Mechatronics Lab',
    capacity: 30,
    facilities: ['GENERATOR', 'EXTENSION_CORD', 'MONITOR'],
  },
  {
    building: 'Building 01 (Main)',
    name: 'E&E Lab',
    capacity: 30,
    facilities: ['GENERATOR', 'EXTENSION_CORD', 'MONITOR'],
  },
  {
    building: 'Building 01 (Main)',
    name: 'Computer Lab',
    capacity: 40,
    facilities: ['GENERATOR', 'EXTENSION_CORD', 'MONITOR'],
  },
  {
    building: 'Building 01 (Main)',
    name: 'Classroom 101',
    capacity: 45,
    facilities: ['EXTENSION_CORD', 'MONITOR'],
  },
  {
    building: 'Building 01 (Main)',
    name: 'Classroom 102',
    capacity: 45,
    facilities: ['EXTENSION_CORD', 'MONITOR'],
  },
  {
    building: 'Building 01 (Main)',
    name: 'Classroom 103',
    capacity: 45,
    facilities: ['EXTENSION_CORD', 'MONITOR'],
  },
  // Building 02
  {
    building: 'Building 02',
    name: 'Library',
    capacity: 60,
    facilities: ['EXTENSION_CORD', 'MONITOR'],
  },
  {
    building: 'Building 02',
    name: 'Classroom 101',
    capacity: 40,
    facilities: ['EXTENSION_CORD', 'MONITOR'],
  },
  {
    building: 'Building 02',
    name: 'Classroom 102',
    capacity: 40,
    facilities: ['EXTENSION_CORD', 'MONITOR'],
  },
  {
    building: 'Building 02',
    name: 'Classroom 201',
    capacity: 40,
    facilities: ['EXTENSION_CORD', 'MONITOR'],
  },
  {
    building: 'Building 02',
    name: 'Classroom 202',
    capacity: 40,
    facilities: ['EXTENSION_CORD', 'MONITOR'],
  },
  {
    building: 'Building 02',
    name: 'Classroom 301',
    capacity: 50,
    facilities: ['GENERATOR', 'EXTENSION_CORD', 'MONITOR'],
  },
];

/**
 * Wipe all classroom domain rows (bookings, rooms, freeze logs, weekend logs).
 * Keeps tables; safe to re-run before upserting canonical rooms.
 */
export async function clearClassroomData(prisma: PrismaClient): Promise<void> {
  const freeze = await prisma.classroomFreezeOverride.deleteMany({});
  const bookingRooms = await prisma.classroomBookingRoom.deleteMany({});
  const bookings = await prisma.classroomBooking.deleteMany({});
  const weekendLogs = await prisma.classroomWeekendSummaryLog.deleteMany({});
  const rooms = await prisma.classroomRoom.deleteMany({});

  // Detach any leftover notification deep-links (booking FKs already SetNull on delete).
  await prisma.notification.updateMany({
    where: { classroomBookingId: { not: null } },
    data: { classroomBookingId: null },
  });

  console.log(
    `Cleared classroom data: ${rooms.count} rooms, ${bookings.count} bookings, ${bookingRooms.count} booking-rooms, ${freeze.count} freeze overrides, ${weekendLogs.count} weekend logs.`,
  );
}

export async function seedClassroomRooms(prisma: PrismaClient): Promise<void> {
  await clearClassroomData(prisma);

  for (const room of CLASSROOM_ROOMS) {
    await prisma.classroomRoom.upsert({
      where: {
        building_name: {
          building: room.building,
          name: room.name,
        },
      },
      update: {
        capacity: room.capacity,
        facilities: [...room.facilities],
        isActive: true,
      },
      create: {
        building: room.building,
        name: room.name,
        capacity: room.capacity,
        facilities: [...room.facilities],
        isActive: true,
      },
    });
  }

  // Remove any stray rooms outside the two real buildings (defensive).
  const removedExtra = await prisma.classroomRoom.deleteMany({
    where: {
      building: { notIn: [...CANONICAL_BUILDINGS] },
    },
  });

  const total = await prisma.classroomRoom.count();
  const buildings = await prisma.classroomRoom.findMany({
    distinct: ['building'],
    select: { building: true },
    orderBy: { building: 'asc' },
  });

  console.log(
    `Seeded ${CLASSROOM_ROOMS.length} campus classrooms. Total rooms: ${total}. Buildings: ${buildings.map((b) => b.building).join(', ') || '—'}${
      removedExtra.count ? ` (removed ${removedExtra.count} non-canonical)` : ''
    }.`,
  );
}
