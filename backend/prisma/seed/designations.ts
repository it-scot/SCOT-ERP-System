import type { PrismaClient } from '@prisma/client';

/** Preset designations (A–Z). Seeded on every `prisma db seed`. */
export const PRESET_DESIGNATIONS = [
  'Academic Coordinator',
  'Academic Executive',
  'Academic Registrar',
  'Accountant',
  'Assistant Accountant',
  'Assistant Lecturer',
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
  'Front Office (Intern)',
  'Front Office Executive',
  'Front Office Junior Executive',
  'Intern',
  'Junior Executive',
  'Lab Technician',
  'Lab Technician (Intern)',
  'Lecturer - Grade I',
  'Lecturer - Grade II',
  'Librarian',
  'Manager',
  'Office Assistant',
  'QA Executive',
  'QA Junior Executive',
  'Senior Executive',
  'Senior Lecturer - Grade I',
  'Senior Lecturer - Grade II',
  'Senior Manager',
  'Student Enrollment Executive',
  'Student Enrollment Junior Executive',
  'Student Support Executive',
  'Student Support Junior Executive',
  'Trainee',
] as const;

/**
 * Rename legacy designation display names before upsert (preserves FKs / user strings).
 * Old catalog rows are merged into the target when the target already exists.
 */
const DESIGNATION_RENAMES: Array<{ from: string; to: string }> = [
  { from: 'Front office Executive', to: 'Front Office Executive' },
  { from: 'Intern-Front Office', to: 'Front Office (Intern)' },
  { from: 'Junior Front Office Executive', to: 'Front Office Junior Executive' },
  { from: 'Junior QA Executive', to: 'QA Junior Executive' },
  {
    from: 'Junior Student Support Executive',
    to: 'Student Support Junior Executive',
  },
  { from: 'Head of', to: 'Manager' },
  { from: 'Head of Business Management', to: 'Manager' },
  { from: 'Head of Business Studies', to: 'Manager' },
  { from: 'Head of Mechanical Engineering', to: 'Manager' },
  { from: 'Lecturer — Mechanical Engineering', to: 'Lecturer - Grade II' },
  { from: 'Lecturer - Mechanical Engineering', to: 'Lecturer - Grade II' },
];

/** Deactivate retired catalog names that should no longer appear in dropdowns. */
const RETIRED_DESIGNATION_NAMES = [
  'Intern-Front Office',
  'Junior Front Office Executive',
  'Junior QA Executive',
  'Junior Student Support Executive',
  'Head of',
  'Head of Business Management',
  'Head of Business Studies',
  'Head of Mechanical Engineering',
  'Lecturer — Mechanical Engineering',
  'Lecturer - Mechanical Engineering',
] as const;

async function renameDesignation(
  prisma: PrismaClient,
  from: string,
  to: string,
): Promise<void> {
  const existing = await prisma.designation.findUnique({
    where: { name: from },
    select: { id: true },
  });
  if (!existing) {
    await prisma.user.updateMany({
      where: { designation: from },
      data: { designation: to },
    });
    return;
  }

  const conflict = await prisma.designation.findUnique({
    where: { name: to },
    select: { id: true },
  });

  await prisma.user.updateMany({
    where: { designation: from },
    data: { designation: to },
  });

  if (conflict && conflict.id !== existing.id) {
    await prisma.designation.update({
      where: { id: existing.id },
      data: { isActive: false },
    });
    await prisma.designation.update({
      where: { id: conflict.id },
      data: { isActive: true, isCustom: false },
    });
    return;
  }

  await prisma.designation.update({
    where: { id: existing.id },
    data: { name: to, isActive: true, isCustom: false },
  });
}

export async function seedDesignations(prisma: PrismaClient): Promise<void> {
  for (const rename of DESIGNATION_RENAMES) {
    await renameDesignation(prisma, rename.from, rename.to);
  }

  for (const name of PRESET_DESIGNATIONS) {
    await prisma.designation.upsert({
      where: { name },
      update: { isActive: true, isCustom: false },
      create: { name, isCustom: false, isActive: true },
    });
  }

  for (const name of RETIRED_DESIGNATION_NAMES) {
    await prisma.designation.updateMany({
      where: { name },
      data: { isActive: false },
    });
  }

  // Preserve free-text designations already on users as custom catalog entries.
  const used = await prisma.user.findMany({
    where: { designation: { not: null } },
    select: { designation: true },
    distinct: ['designation'],
  });
  const presetSet = new Set(
    PRESET_DESIGNATIONS.map((name) => name.toLowerCase()),
  );
  const retiredSet = new Set(
    RETIRED_DESIGNATION_NAMES.map((name) => name.toLowerCase()),
  );
  let synced = 0;
  for (const row of used) {
    const name = row.designation?.trim();
    if (!name) continue;
    if (retiredSet.has(name.toLowerCase())) continue;
    const existing = await prisma.designation.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
      select: { id: true },
    });
    if (existing) continue;
    if (presetSet.has(name.toLowerCase())) continue;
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
