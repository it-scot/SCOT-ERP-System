import 'dotenv/config';
import {
  EmploymentStatus,
  Gender,
  MaritalStatus,
  PrismaClient,
  Role,
  StaffType,
  Title,
} from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const email = 'hod.finance@scot.lk';
const finance = await prisma.department.findUnique({ where: { name: 'Finance' } });
if (!finance) {
  throw new Error('Finance department not found');
}

const ids = (await prisma.user.findMany({ select: { employeeId: true } }))
  .map((u) => Number(u.employeeId))
  .filter((n) => Number.isFinite(n));
const nextId = String(Math.max(0, ...ids) + 1);

const existing = await prisma.user.findUnique({
  where: { email },
  select: {
    id: true,
    email: true,
    fullName: true,
    employeeId: true,
    role: true,
    department: { select: { name: true } },
  },
});

let user;
if (existing) {
  user = await prisma.user.update({
    where: { email },
    data: {
      role: Role.HOD,
      departmentId: finance.id,
      firstName: 'Test',
      lastName: 'HOD',
      fullName: 'Test HOD',
      gender: Gender.MALE,
      maritalStatus: MaritalStatus.MARRIED,
      status: EmploymentStatus.PERMANENT,
      staffType: StaffType.NON_ACADEMIC,
    },
    select: {
      email: true,
      fullName: true,
      employeeId: true,
      role: true,
      department: { select: { name: true } },
    },
  });
  console.log('UPDATED', JSON.stringify(user, null, 2));
} else {
  const year = new Date().getFullYear();
  user = await prisma.user.create({
    data: {
      email,
      personalEmail: 'test.hod.finance@gmail.com',
      employeeId: nextId,
      title: Title.MR,
      firstName: 'Test',
      lastName: 'HOD',
      fullName: 'Test HOD',
      gender: Gender.MALE,
      maritalStatus: MaritalStatus.MARRIED,
      phone: '+94 77 404 0404',
      address: 'Finance Office, SCOT Campus',
      role: Role.HOD,
      staffType: StaffType.NON_ACADEMIC,
      status: EmploymentStatus.PERMANENT,
      departmentId: finance.id,
      joinedAt: new Date('2024-01-02'),
      bio: 'Test Head of Finance for inter-department request demos.',
      workSchedules: {
        create: [1, 2, 3, 4, 5, 6, 7].map((dayOfWeek) => ({
          dayOfWeek,
          isWorking: dayOfWeek >= 1 && dayOfWeek <= 5,
          startTime: '08:00',
          endTime: '17:00',
        })),
      },
      leaveBalances: {
        create: [
          { year, leaveType: 'ANNUAL', entitled: 14, used: 0 },
          { year, leaveType: 'CASUAL', entitled: 7, used: 0 },
          { year, leaveType: 'PATERNITY', entitled: 5, used: 0 },
          { year, leaveType: 'BEREAVEMENT', entitled: 5, used: 0 },
          { year, leaveType: 'NO_PAY', entitled: 0, used: 0 },
          { year, leaveType: 'COMP_OFF', entitled: 0, used: 0 },
        ],
      },
    },
    select: {
      email: true,
      fullName: true,
      employeeId: true,
      role: true,
      department: { select: { name: true } },
    },
  });
  console.log('CREATED', JSON.stringify(user, null, 2));
}

const hods = await prisma.user.findMany({
  where: { role: Role.HOD },
  select: {
    email: true,
    fullName: true,
    employeeId: true,
    department: { select: { name: true } },
  },
  orderBy: [{ department: { name: 'asc' } }, { fullName: 'asc' }],
});
console.log('ALL_HODS', JSON.stringify(hods, null, 2));

await prisma.$disconnect();
