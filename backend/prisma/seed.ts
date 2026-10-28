import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const adapter = new PrismaPg({
  connectionString:
    'postgresql://scot:scot123@localhost:5432/scot_erp?schema=public',
});
const prisma = new PrismaClient({ adapter });

const departments: Array<{
  name: string;
  code: string;
  description: string;
}> = [
  {
    name: 'Admin & Logistic',
    code: 'ADM-LOG',
    description: 'Campus administration and logistics operations',
  },
  {
    name: 'HR',
    code: 'HR',
    description: 'Human resources and staff management',
  },
  {
    name: 'EEE',
    code: 'EEE',
    description: 'Electrical and Electronic Engineering',
  },
  {
    name: 'ME',
    code: 'ME',
    description: 'Mechanical Engineering',
  },
  {
    name: 'School of Engineering',
    code: 'SOE',
    description: 'School of Engineering academic administration',
  },
  {
    name: 'Business',
    code: 'BUS',
    description: 'Business studies and management',
  },
  {
    name: 'Digital Infrastructure',
    code: 'DI',
    description: 'Campus digital infrastructure and IT systems',
  },
  {
    name: 'Marketing',
    code: 'MKT',
    description: 'Marketing and communications',
  },
  {
    name: 'Student Admission',
    code: 'ADM',
    description: 'Student admissions and enrollment',
  },
  {
    name: 'Finance',
    code: 'FIN',
    description: 'Finance and accounts',
  },
  {
    name: 'Registrar',
    code: 'REG',
    description: 'Academic records and registrar office',
  },
  {
    name: 'Industry Relations, Affiliations & Student Support (coo office)',
    code: 'COO',
    description:
      'Industry relations, affiliations, and student support (COO office)',
  },
  {
    name: 'Research & Development',
    code: 'RND',
    description: 'Research and development',
  },
  {
    name: 'Library',
    code: 'LIB',
    description: 'Library and learning resources',
  },
  {
    name: 'Civil & Construction',
    code: 'CIV',
    description: 'Civil engineering and construction',
  },
];

async function main(): Promise<void> {
  for (const department of departments) {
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

  const count = await prisma.department.count();
  console.log(`Seeded ${departments.length} departments. Total in DB: ${count}`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error: unknown) => {
    console.error('Seed failed:', error);
    await prisma.$disconnect();
    throw error;
  });
