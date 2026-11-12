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

const email = 'employee.marketing@scot.lk';
const marketing = await prisma.department.findUnique({ where: { name: 'Marketing' } });
if (!marketing) throw new Error('Marketing department not found');

const adam = await prisma.user.findUnique({
  where: { email: 'adam@scot.lk' },
  select: { id: true, fullName: true, departmentId: true },
});
if (!adam) throw new Error('Marketing HOD adam@scot.lk not found');

const ids = (await prisma.user.findMany({ select: { employeeId: true } }))
  .map((u) => Number(u.employeeId))
  .filter((n) => Number.isFinite(n));
const nextId = String(Math.max(0, ...ids) + 1);
const year = new Date().getFullYear();

const existing = await prisma.user.findUnique({ where: { email } });

let user;
if (existing) {
  user = await prisma.user.update({
    where: { email },
    data: {
      firstName: 'Test Marketing',
      lastName: 'Employee',
      fullName: 'Test Marketing Employee',
      role: Role.EMPLOYEE,
      departmentId: marketing.id,
      supervisorId: adam.id,
      gender: Gender.MALE,
      maritalStatus: MaritalStatus.SINGLE,
      status: EmploymentStatus.ACTIVE,
      staffType: StaffType.NON_ACADEMIC,
    },
    select: {
      email: true,
      fullName: true,
      employeeId: true,
      role: true,
      status: true,
      department: { select: { name: true } },
      supervisor: { select: { email: true, fullName: true } },
    },
  });
  console.log('UPDATED', JSON.stringify(user, null, 2));
} else {
  user = await prisma.user.create({
    data: {
      email,
      personalEmail: 'test.marketing.employee@gmail.com',
      employeeId: nextId,
      title: Title.MR,
      firstName: 'Test Marketing',
      lastName: 'Employee',
      fullName: 'Test Marketing Employee',
      gender: Gender.MALE,
      maritalStatus: MaritalStatus.SINGLE,
      phone: '+94 77 405 0505',
      address: 'Marketing Office, SCOT Campus',
      role: Role.EMPLOYEE,
      staffType: StaffType.NON_ACADEMIC,
      status: EmploymentStatus.ACTIVE,
      departmentId: marketing.id,
      supervisorId: adam.id,
      joinedAt: new Date('2025-01-06'),
      bio: 'Test Marketing employee for HOD team-task and inter-department assignment demos.',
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
      status: true,
      department: { select: { name: true } },
      supervisor: { select: { email: true, fullName: true } },
    },
  });
  console.log('CREATED', JSON.stringify(user, null, 2));
}

await prisma.$disconnect();
