import type { PrismaClient } from '@prisma/client';

export const DEPARTMENTS: Array<{
  name: string;
  code: string;
  description: string;
}> = [
  {
    name: 'Admin & Logistics',
    code: 'ADM-LOG',
    description: 'Campus administration and logistics operations',
  },
  {
    name: 'C&C',
    code: 'CIV',
    description: 'Civil and construction',
  },
  {
    name: 'COO Office',
    code: 'COO',
    description: 'Chief Operating Officer office',
  },
  {
    name: 'C-Suit',
    code: 'CSUIT',
    description: 'Campus C-suite leadership',
  },
  {
    name: 'Digital Infrastructure',
    code: 'DI',
    description: 'Campus digital infrastructure and IT systems',
  },
  {
    name: 'EEE',
    code: 'EEE',
    description: 'Electrical and Electronic Engineering',
  },
  {
    name: 'Finance',
    code: 'FIN',
    description: 'Finance and accounts',
  },
  {
    name: 'HR',
    code: 'HR',
    description: 'Human resources and staff management',
  },
  {
    name: 'Library',
    code: 'LIB',
    description: 'Campus library',
  },
  {
    name: 'Marketing',
    code: 'MKT',
    description: 'Marketing and communications',
  },
  {
    name: 'Mechanical Engineering',
    code: 'ME',
    description: 'Mechanical Engineering',
  },
  {
    name: 'Registrar',
    code: 'REG',
    description: 'Academic records and registrar office',
  },
  {
    name: 'Research & Development',
    code: 'RND',
    description: 'Research and development',
  },
  {
    name: 'School of Business Management',
    code: 'BUS',
    description: 'School of Business Management',
  },
  {
    name: 'School of Engineering',
    code: 'SOE',
    description: 'School of Engineering academic administration',
  },
  {
    name: 'Student Admission',
    code: 'ADM',
    description: 'Student admissions and enrollment',
  },
];

/** Rename legacy department display names before upsert (preserves FKs). */
const DEPARTMENT_RENAMES: Array<{ from: string; to: string }> = [
  { from: 'Admin & Logistic', to: 'Admin & Logistics' },
  { from: 'Business', to: 'School of Business Management' },
  { from: 'Business Management', to: 'School of Business Management' },
  { from: 'Civil & Construction', to: 'C&C' },
  {
    from: 'Industry Relations, Affiliations & Student Support (coo office)',
    to: 'COO Office',
  },
  { from: 'ME', to: 'Mechanical Engineering' },
];

/** Soft-deactivate legacy department names that must not appear in dropdowns. */
const RETIRED_DEPARTMENT_NAMES: string[] = [];

export async function seedDepartments(prisma: PrismaClient): Promise<void> {
  for (const rename of DEPARTMENT_RENAMES) {
    const existing = await prisma.department.findUnique({
      where: { name: rename.from },
      select: { id: true },
    });
    if (!existing) continue;
    const conflict = await prisma.department.findUnique({
      where: { name: rename.to },
      select: { id: true },
    });
    if (conflict && conflict.id !== existing.id) {
      console.warn(
        `Skip department rename ${rename.from} → ${rename.to}: target name already exists`,
      );
      continue;
    }
    await prisma.department.update({
      where: { id: existing.id },
      data: { name: rename.to, isActive: true },
    });
  }

  for (const name of RETIRED_DEPARTMENT_NAMES) {
    await prisma.department.updateMany({
      where: { name },
      data: { isActive: false },
    });
  }

  for (const department of DEPARTMENTS) {
    await prisma.department.upsert({
      where: { name: department.name },
      update: {
        code: department.code,
        description: department.description,
        isActive: true,
      },
      create: department,
    });
  }

  const count = await prisma.department.count({ where: { isActive: true } });
  console.log(
    `Seeded ${DEPARTMENTS.length} departments. Active in DB: ${count}`,
  );
}
