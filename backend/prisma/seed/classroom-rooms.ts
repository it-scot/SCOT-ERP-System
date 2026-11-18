import type { PrismaClient } from '@prisma/client';

const ROOMS = [
  {
    building: 'Main Block',
    name: 'A101',
    capacity: 40,
    facilities: ['GENERATOR', 'EXTENSION_CORD', 'MONITOR'],
  },
  {
    building: 'Main Block',
    name: 'A102',
    capacity: 30,
    facilities: ['EXTENSION_CORD', 'MONITOR'],
  },
  {
    building: 'Main Block',
    name: 'Seminar Hall',
    capacity: 80,
    facilities: ['GENERATOR', 'EXTENSION_CORD', 'MONITOR'],
  },
  {
    building: 'Annex',
    name: 'B201',
    capacity: 25,
    facilities: ['EXTENSION_CORD'],
  },
  {
    building: 'Annex',
    name: 'Lab 1',
    capacity: 35,
    facilities: ['GENERATOR', 'MONITOR'],
  },
] as const;

export async function seedClassroomRooms(prisma: PrismaClient) {
  for (const room of ROOMS) {
    const existing = await prisma.classroomRoom.findFirst({
      where: {
        building: { equals: room.building, mode: 'insensitive' },
        name: { equals: room.name, mode: 'insensitive' },
      },
    });
    if (existing) {
      await prisma.classroomRoom.update({
        where: { id: existing.id },
        data: {
          capacity: room.capacity,
          facilities: [...room.facilities],
          isActive: true,
        },
      });
    } else {
      await prisma.classroomRoom.create({
        data: {
          building: room.building,
          name: room.name,
          capacity: room.capacity,
          facilities: [...room.facilities],
        },
      });
    }
  }
}
