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

const email = 'employee.me@scot.lk';
const me = await prisma.department.findUnique({ where: { name: 'ME' } });
if (!me) throw new Error('ME department not found');

const nimal = await prisma.user.findUnique({
  where: { email: 'hod.test@scot.lk' },
  select: { id: true, fullName: true, departmentId: true },
});
if (!nimal) throw new Error('ME HOD hod.test@scot.lk not found');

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
      firstName: 'Test ME',
      lastName: 'Employee',
      fullName: 'Test ME Employee',
      role: Role.EMPLOYEE,
      departmentId: me.id,
      supervisorId: nimal.id,
      gender: Gender.MALE,
      maritalStatus: MaritalStatus.SINGLE,
      status: EmploymentStatus.ACTIVE,
      staffType: StaffType.ACADEMIC,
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
      personalEmail: 'test.me.employee@gmail.com',
      employeeId: nextId,
      title: Title.MR,
      firstName: 'Test ME',
      lastName: 'Employee',
      fullName: 'Test ME Employee',
      gender: Gender.MALE,
      maritalStatus: MaritalStatus.SINGLE,
      phone: '+94 77 406 0606',
      address: 'ME Department, SCOT Campus',
      role: Role.EMPLOYEE,
      staffType: StaffType.ACADEMIC,
      status: EmploymentStatus.ACTIVE,
      departmentId: me.id,
      supervisorId: nimal.id,
      joinedAt: new Date('2025-01-06'),
      bio: 'Test ME employee for HOD team-task and inter-department assignment demos.',
      workSchedules: {
        create: [1, 2, 3, 4, 5, 6, 7].map((dayOfWeek) => ({
          dayOfWeek,
          // Academic weekly holidays = Tue/Wed
          isWorking: dayOfWeek !== 2 && dayOfWeek !== 3,
          startTime: '08:30',
          endTime: '16:30',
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
