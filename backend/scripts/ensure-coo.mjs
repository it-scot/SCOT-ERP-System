import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const adapter = new PrismaPg({
  connectionString:
    process.env.DATABASE_URL ??
    'postgresql://scot:scot123@localhost:5432/scot_erp?schema=public',
});
const prisma = new PrismaClient({ adapter });

async function main() {
  const dept = await prisma.department.findFirst({
    where: {
      OR: [
        { code: 'COO' },
        {
          name: {
            contains: 'coo office',
            mode: 'insensitive',
          },
        },
      ],
    },
  });
  if (!dept) throw new Error('COO office department not found');

  const existingIds = await prisma.user.findMany({
    where: { employeeId: { not: null } },
    select: { employeeId: true },
  });
  let max = 0;
  for (const row of existingIds) {
    const n = Number(row.employeeId);
    if (Number.isFinite(n) && n > max) max = n;
  }

  const coo = await prisma.user.upsert({
    where: { email: 'coo@scot.lk' },
    update: {
      firstName: 'Yohan',
      lastName: 'Perera',
      fullName: 'Yohan Perera',
      role: 'COO',
      gender: 'MALE',
      maritalStatus: 'MARRIED',
      departmentId: dept.id,
      status: 'PERMANENT',
      staffType: 'NON_ACADEMIC',
    },
    create: {
      email: 'coo@scot.lk',
      personalEmail: 'yohan.coo@gmail.com',
      employeeId: String(max + 1),
      title: 'MR',
      firstName: 'Yohan',
      lastName: 'Perera',
      fullName: 'Yohan Perera',
      gender: 'MALE',
      maritalStatus: 'MARRIED',
      role: 'COO',
      staffType: 'NON_ACADEMIC',
      status: 'PERMANENT',
      departmentId: dept.id,
      joinedAt: new Date('2018-01-08'),
      phone: '+94 77 123 4407',
      bio: 'Chief Operating Officer. Oversees campus operations, department heads, and institutional policy approval.',
    },
  });

  await prisma.user.updateMany({
    where: { role: 'HOD', id: { not: coo.id } },
    data: { supervisorId: coo.id },
  });

  for (const name of ['HR Policy', 'Leave Policy']) {
    await prisma.policyType.upsert({
      where: { name },
      update: { isActive: true },
      create: { name, isActive: true },
    });
  }
  const legacyAttendanceType = await prisma.policyType.findUnique({
    where: { name: 'Attendance' },
    select: { id: true, _count: { select: { policies: true } } },
  });
  if (legacyAttendanceType && legacyAttendanceType._count.policies === 0) {
    await prisma.policyType.delete({ where: { id: legacyAttendanceType.id } });
  }

  console.log('COO ready:', {
    id: coo.id,
    email: coo.email,
    employeeId: coo.employeeId,
    department: dept.name,
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
