import { AssetCategory, PrismaClient } from '@prisma/client';

const GENERATOR_NAME = 'Generator';

type FacilitySeed = {
  name: string;
  availableQuantity: number;
  leadTimeHours: number;
  category: AssetCategory;
};

/** Catalog order is the settings list. Lead times apply only when the row is created. */
export const FACILITY_TYPES: FacilitySeed[] = [
  { name: GENERATOR_NAME, availableQuantity: 2, leadTimeHours: 96, category: AssetCategory.NON_IT },
  { name: 'Projector', availableQuantity: 6, leadTimeHours: 2, category: AssetCategory.IT },
  { name: 'Monitor', availableQuantity: 8, leadTimeHours: 2, category: AssetCategory.IT },
  { name: 'Chromecast', availableQuantity: 1, leadTimeHours: 2, category: AssetCategory.IT },
  { name: 'Extension Cord', availableQuantity: 20, leadTimeHours: 2, category: AssetCategory.NON_IT },
  { name: 'Web Camera', availableQuantity: 6, leadTimeHours: 2, category: AssetCategory.IT },
  { name: 'Tripod', availableQuantity: 4, leadTimeHours: 2, category: AssetCategory.NON_IT },
  { name: 'PA System', availableQuantity: 3, leadTimeHours: 2, category: AssetCategory.NON_IT },
  { name: 'Wireless Mic', availableQuantity: 8, leadTimeHours: 2, category: AssetCategory.IT },
  { name: 'HDMI/VGA Kit', availableQuantity: 12, leadTimeHours: 2, category: AssetCategory.IT },
  { name: 'Portable Whiteboard', availableQuantity: 5, leadTimeHours: 2, category: AssetCategory.NON_IT },
];

type ClassroomSeed = {
  name: string;
  location: string;
  seats: number;
  maxSeats: number;
  facilities: string[];
};

/** A few rooms. Projector is built in on the first two only. */
const CLASSROOMS: ClassroomSeed[] = [
  {
    name: 'Boardroom',
    location: 'Building 01 (Main)',
    seats: 8,
    maxSeats: 10,
    facilities: ['Projector', 'Monitor', 'HDMI/VGA Kit', 'Chromecast'],
  },
  {
    name: 'Admin Room',
    location: 'Building 01 (Main)',
    seats: 2,
    maxSeats:3,
    facilities: ['Extension Cord'],
  },
  {
    name: 'Computer Lab',
    location: 'Building 01 (Main)',
    seats: 8,
    maxSeats: 10,
    facilities: ['Monitor', 'HDMI/VGA Kit', 'Projector'],
  },
  {
    name: 'ME Lab',
    location: 'Building 01 (Main)',
    seats: 20,
    maxSeats: 24,
    facilities: ['Monitor', 'HDMI/VGA Kit', 'Extension Cord', 'Projector', 'Chromecast'],
  },
  {
    name: 'Admission Office',
    location: 'Building 01 (Main)',
    seats: 20,
    maxSeats: 24,
    facilities: [],
  },
  {
    name: 'E&E Lab',
    location: 'Building 01 (Main)',
    seats: 20,
    maxSeats: 24,
    facilities: ['Monitor', 'HDMI/VGA Kit', 'Extension Cord', 'Projector', 'Chromecast'],
  },
  {
    name: 'Classroom 101',
    location: 'Building 01 (Main)',
    seats: 24,
    maxSeats: 24,
    facilities: ['Projector', 'HDMI/VGA Kit'],
  },
  {
    name: 'Classroom 102',
    location: 'Building 01 (Main)',
    seats: 24,
    maxSeats: 24,
    facilities: ['Monitor', 'HDMI/VGA Kit', 'Extension Cord'],
  },
  {
    name: 'Classroom 103',
    location: 'Building 01 (Main)',
    seats: 24,
    maxSeats: 24,
    facilities: ['Monitor', 'HDMI/VGA Kit', 'Extension Cord'],
  },

  // Building 02
  {
    name: 'Classroom 101',
    location: 'Building 02',
    seats: 20,
    maxSeats: 24,
    facilities: ['Monitor', 'HDMI/VGA Kit', 'Extension Cord'],
  },
  {
    name: 'Classroom 102',
    location: 'Building 02',
    seats: 20,
    maxSeats: 24,
    facilities: ['Monitor', 'HDMI/VGA Kit', 'Extension Cord'],
  },
  {
    name: 'Classroom 201',
    location: 'Building 02',
    seats: 30,
    maxSeats: 35,
    facilities: ['Monitor', 'HDMI/VGA Kit', 'Extension Cord', 'Projector', 'Chromecast'],
  },
  {
    name: 'Classroom 202',
    location: 'Building 02',
    seats: 20,
    maxSeats: 24,
    facilities: ['Monitor', 'HDMI/VGA Kit', 'Extension Cord', 'Projector', 'Chromecast'],
  },
  {
    name: 'Classroom 301',
    location: 'Building 02',
    seats: 20,
    maxSeats: 24,
    facilities: ['Monitor', 'HDMI/VGA Kit', 'Extension Cord'],
  },
  {
    name: 'Library',
    location: 'Building 02',
    seats: 20,
    maxSeats: 24,
    facilities: [],
  },
];

export async function seedBookings(prisma: PrismaClient): Promise<void> {
  for (const facility of FACILITY_TYPES) {
    await prisma.facilityType.upsert({
      where: { name: facility.name },
      create: {
        name: facility.name,
        availableQuantity: facility.availableQuantity,
        leadTimeHours: facility.leadTimeHours,
        category: facility.category,
        isActive: true,
      },
      update: {
        availableQuantity: facility.availableQuantity,
        category: facility.category,
        isActive: true,
      },
    });
  }

  const settings = await prisma.systemSettings.findUnique({
    where: { id: 'default' },
    select: {
      generatorLeadTimeHours: true,
      otherFacilityLeadTimeHours: true,
    },
  });

  if (settings) {
    await prisma.facilityType.updateMany({
      where: { name: GENERATOR_NAME },
      data: { leadTimeHours: settings.generatorLeadTimeHours },
    });
    await prisma.facilityType.updateMany({
      where: { name: { not: GENERATOR_NAME } },
      data: { leadTimeHours: settings.otherFacilityLeadTimeHours },
    });
  }

  const facilities = await prisma.facilityType.findMany({
    select: { id: true, name: true },
  });
  const idByName = new Map(facilities.map((row) => [row.name, row.id]));

  const buildingNames = [...new Set(CLASSROOMS.map((room) => room.location))];
  for (const name of buildingNames) {
    await prisma.building.upsert({
      where: { name },
      create: { name },
      update: {},
    });
  }

  for (const room of CLASSROOMS) {
    const facilityIds = room.facilities.map((name) => {
      const id = idByName.get(name);
      if (!id) throw new Error(`Missing facility type "${name}" for ${room.name}`);
      return { id };
    });

    await prisma.classroom.upsert({
      where: {
        name_location: { name: room.name, location: room.location },
      },
      create: {
        name: room.name,
        location: room.location,
        seats: room.seats,
        maxSeats: room.maxSeats,
        isActive: true,
        builtInFacilities: { connect: facilityIds },
      },
      update: {
        seats: room.seats,
        maxSeats: room.maxSeats,
        isActive: true,
        builtInFacilities: { set: facilityIds },
      },
    });
  }

  /** Keep Building rows in sync with any classroom locations already in the DB. */
  const existingLocations = await prisma.classroom.findMany({
    select: { location: true },
    distinct: ['location'],
  });
  for (const row of existingLocations) {
    const name = row.location.trim();
    if (!name) continue;
    await prisma.building.upsert({
      where: { name },
      create: { name },
      update: {},
    });
  }

  const classroomCount = await prisma.classroom.count();
  const facilityCount = await prisma.facilityType.count();
  const buildingCount = await prisma.building.count();
  console.log(
    `Seeded bookings catalog: ${facilityCount} facility types, ${buildingCount} buildings, ${classroomCount} classrooms.`,
  );
}
