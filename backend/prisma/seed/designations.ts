import type { PrismaClient } from '@prisma/client';

/** Preset designations (A–Z). Seeded on every `prisma db seed`. */
export const PRESET_DESIGNATIONS = [
  'Academic Coordinator',
  'Academic Executive',
  'Academic Registrar',
  'Accountant',
  'Assistant Accountant',
  'Assistant Manager',
  'Assistant Registrar',
  'Chief Academic Officer (CAO)',
  'Chief Executive Officer (CEO)',
  'Chief Finance Officer (CFO)',
  'Chief Operations Officer (COO)',
  'Demonstrator',
  'Deputy Registrar',
  'Driver',
  'Executive',
  'Front office Executive',
  'Intern',
  'Intern-Front Office',
  'Junior Executive',
  'Lab Technician',
  'Lecturer - Grade I',
  'Lecturer - Grade II',
  'Librarian',
  'Manager',
  'Office Assistant',
  'Senior Executive',
  'Senior Lecturer - Grade I',
  'Senior Lecturer - Grade II',
  'Senior Manager',
  'Trainee',
] as const;

export async function seedDesignations(prisma: PrismaClient): Promise<void> {
  for (const name of PRESET_DESIGNATIONS) {
    await prisma.designation.upsert({
      where: { name },
      update: { isActive: true, isCustom: false },
      create: { name, isCustom: false, isActive: true },
    });
  }

  // Preserve free-text designations already on users as custom catalog entries.
  const used = await prisma.user.findMany({
    where: { designation: { not: null } },
    select: { designation: true },
    distinct: ['designation'],
  });
  let synced = 0;
  for (const row of used) {
    const name = row.designation?.trim();
    if (!name) continue;
    const existing = await prisma.designation.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
      select: { id: true },
    });
    if (existing) continue;
    await prisma.designation.create({
      data: { name, isCustom: true, isActive: true },
    });
    synced += 1;
  }

  console.log(
    `Seeded ${PRESET_DESIGNATIONS.length} preset designations` +
      (synced ? ` (+${synced} from existing users).` : '.'),
  );
}
