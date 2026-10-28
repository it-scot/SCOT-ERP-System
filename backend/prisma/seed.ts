import { PrismaPg } from '@prisma/adapter-pg';
import {
  EmploymentStatus,
  MaritalStatus,
  PrismaClient,
  Role,
  StaffType,
  Title,
} from '@prisma/client';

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

  const departmentByName = Object.fromEntries(
    (
      await prisma.department.findMany({
        select: { id: true, name: true },
      })
    ).map((department) => [department.name, department.id]),
  );

  const users: Array<{
    email: string;
    personalEmail: string;
    employeeId: string;
    title: Title;
    firstName: string;
    lastName: string;
    fullName: string;
    nic: string;
    dateOfBirth: Date;
    maritalStatus: MaritalStatus;
    phone: string;
    address: string;
    emergencyContactName: string;
    emergencyContactRelationship: string;
    emergencyContactPhone: string;
    emergencyContactAddress: string;
    role: Role;
    staffType: StaffType;
    status: EmploymentStatus;
    departmentName: string;
    supervisorEmail?: string;
    joinedAt: Date;
    probationEndDate?: Date;
    cvUrl?: string;
    workStart: string;
    workEnd: string;
  }> = [
    {
      email: 'hr.test@scot.lk',
      personalEmail: 'chamari.perera@gmail.com',
      employeeId: 'SCOT-HR-001',
      title: Title.MS,
      firstName: 'Chamari',
      lastName: 'Perera',
      fullName: 'Chamari Perera',
      nic: '199056412345',
      dateOfBirth: new Date('1990-04-12'),
      maritalStatus: MaritalStatus.SINGLE,
      phone: '+94 77 123 4501',
      address: '42/3 Flower Road, Colombo 07',
      emergencyContactName: 'Nalini Perera',
      emergencyContactRelationship: 'Mother',
      emergencyContactPhone: '+94 77 555 1201',
      emergencyContactAddress: '42/3 Flower Road, Colombo 07',
      role: Role.HR,
      staffType: StaffType.NON_ACADEMIC,
      status: EmploymentStatus.PERMANENT,
      departmentName: 'HR',
      joinedAt: new Date('2019-03-01'),
      cvUrl: 'https://scot.lk/files/cv/SCOT-HR-001.pdf',
      workStart: '08:00',
      workEnd: '17:00',
    },
    {
      email: 'di.test@scot.lk',
      personalEmail: 'nuwan.fernando@yahoo.com',
      employeeId: 'SCOT-DI-001',
      title: Title.MR,
      firstName: 'Nuwan',
      lastName: 'Fernando',
      fullName: 'Nuwan Fernando',
      nic: '198512345678',
      dateOfBirth: new Date('1985-08-22'),
      maritalStatus: MaritalStatus.MARRIED,
      phone: '+94 77 123 4502',
      address: '15 Templers Road, Mount Lavinia',
      emergencyContactName: 'Dilani Fernando',
      emergencyContactRelationship: 'Spouse',
      emergencyContactPhone: '+94 77 555 1202',
      emergencyContactAddress: '15 Templers Road, Mount Lavinia',
      role: Role.DI,
      staffType: StaffType.NON_ACADEMIC,
      status: EmploymentStatus.PERMANENT,
      departmentName: 'Digital Infrastructure',
      joinedAt: new Date('2018-01-15'),
      cvUrl: 'https://scot.lk/files/cv/SCOT-DI-001.pdf',
      workStart: '08:00',
      workEnd: '17:00',
    },
    {
      email: 'admin.test@scot.lk',
      personalEmail: 'dinesh.jaya@gmail.com',
      employeeId: 'SCOT-ADM-001',
      title: Title.MR,
      firstName: 'Dinesh',
      lastName: 'Jayawardena',
      fullName: 'Dinesh Jayawardena',
      nic: '198823456789',
      dateOfBirth: new Date('1988-11-03'),
      maritalStatus: MaritalStatus.MARRIED,
      phone: '+94 77 123 4503',
      address: '8/A Kandy Road, Kadawatha',
      emergencyContactName: 'Ishara Jayawardena',
      emergencyContactRelationship: 'Spouse',
      emergencyContactPhone: '+94 77 555 1203',
      emergencyContactAddress: '8/A Kandy Road, Kadawatha',
      role: Role.ADMIN_LOGISTICS,
      staffType: StaffType.NON_ACADEMIC,
      status: EmploymentStatus.PERMANENT,
      departmentName: 'Admin & Logistic',
      joinedAt: new Date('2020-06-01'),
      cvUrl: 'https://scot.lk/files/cv/SCOT-ADM-001.pdf',
      workStart: '08:00',
      workEnd: '17:00',
    },
    {
      email: 'sanduni.wijesinghe@scot.lk',
      personalEmail: 'sanduni.w@gmail.com',
      employeeId: 'SCOT-EEE-014',
      title: Title.MS,
      firstName: 'Sanduni',
      lastName: 'Wijesinghe',
      fullName: 'Sanduni Wijesinghe',
      nic: '199367890123',
      dateOfBirth: new Date('1993-02-18'),
      maritalStatus: MaritalStatus.SINGLE,
      phone: '+94 71 234 5610',
      address: '27 Galle Road, Dehiwala',
      emergencyContactName: 'Ajith Wijesinghe',
      emergencyContactRelationship: 'Father',
      emergencyContactPhone: '+94 71 555 2210',
      emergencyContactAddress: '27 Galle Road, Dehiwala',
      role: Role.EMPLOYEE,
      staffType: StaffType.ACADEMIC,
      status: EmploymentStatus.PERMANENT,
      departmentName: 'EEE',
      supervisorEmail: 'di.test@scot.lk',
      joinedAt: new Date('2021-09-01'),
      cvUrl: 'https://scot.lk/files/cv/SCOT-EEE-014.pdf',
      workStart: '08:30',
      workEnd: '16:30',
    },
    {
      email: 'kasun.rathnayake@scot.lk',
      personalEmail: 'kasun.rath@gmail.com',
      employeeId: 'SCOT-ME-008',
      title: Title.MR,
      firstName: 'Kasun',
      lastName: 'Rathnayake',
      fullName: 'Kasun Rathnayake',
      nic: '199478901234',
      dateOfBirth: new Date('1994-06-09'),
      maritalStatus: MaritalStatus.SINGLE,
      phone: '+94 71 234 5611',
      address: '19 Peradeniya Road, Kandy',
      emergencyContactName: 'Sunil Rathnayake',
      emergencyContactRelationship: 'Father',
      emergencyContactPhone: '+94 71 555 2211',
      emergencyContactAddress: '19 Peradeniya Road, Kandy',
      role: Role.EMPLOYEE,
      staffType: StaffType.ACADEMIC,
      status: EmploymentStatus.PERMANENT,
      departmentName: 'ME',
      supervisorEmail: 'di.test@scot.lk',
      joinedAt: new Date('2022-02-14'),
      workStart: '08:30',
      workEnd: '16:30',
    },
    {
      email: 'tharushi.gunasekara@scot.lk',
      personalEmail: 'tharushi.g@hotmail.com',
      employeeId: 'SCOT-BUS-005',
      title: Title.MRS,
      firstName: 'Tharushi',
      lastName: 'Gunasekara',
      fullName: 'Tharushi Gunasekara',
      nic: '199189012345',
      dateOfBirth: new Date('1991-09-27'),
      maritalStatus: MaritalStatus.MARRIED,
      phone: '+94 76 345 6720',
      address: '5A Nawala Road, Rajagiriya',
      emergencyContactName: 'Pradeep Gunasekara',
      emergencyContactRelationship: 'Spouse',
      emergencyContactPhone: '+94 76 555 3320',
      emergencyContactAddress: '5A Nawala Road, Rajagiriya',
      role: Role.EMPLOYEE,
      staffType: StaffType.NON_ACADEMIC,
      status: EmploymentStatus.PERMANENT,
      departmentName: 'Business',
      supervisorEmail: 'hr.test@scot.lk',
      joinedAt: new Date('2023-01-09'),
      workStart: '08:00',
      workEnd: '17:00',
    },
    {
      email: 'isuru.bandara@scot.lk',
      personalEmail: 'isuru.bandara@gmail.com',
      employeeId: 'SCOT-FIN-003',
      title: Title.MR,
      firstName: 'Isuru',
      lastName: 'Bandara',
      fullName: 'Isuru Bandara',
      nic: '199890123456',
      dateOfBirth: new Date('1998-12-05'),
      maritalStatus: MaritalStatus.SINGLE,
      phone: '+94 76 345 6721',
      address: '31 Hill Street, Kegalle',
      emergencyContactName: 'Malini Bandara',
      emergencyContactRelationship: 'Mother',
      emergencyContactPhone: '+94 76 555 3321',
      emergencyContactAddress: '31 Hill Street, Kegalle',
      role: Role.EMPLOYEE,
      staffType: StaffType.NON_ACADEMIC,
      status: EmploymentStatus.PROBATION,
      departmentName: 'Finance',
      supervisorEmail: 'admin.test@scot.lk',
      joinedAt: new Date('2025-08-01'),
      probationEndDate: new Date('2026-02-01'),
      workStart: '08:00',
      workEnd: '17:00',
    },
  ];

  for (const user of users) {
    const { departmentName, supervisorEmail: _supervisorEmail, workStart: _ws, workEnd: _we, ...userData } =
      user;
    const departmentId = departmentByName[departmentName];

    if (!departmentId) {
      throw new Error(`Seed department not found: ${departmentName}`);
    }

    await prisma.user.upsert({
      where: { email: userData.email },
      update: {
        ...userData,
        departmentId,
      },
      create: {
        ...userData,
        departmentId,
      },
    });
  }

  const seededUsers = await prisma.user.findMany({
    select: { id: true, email: true },
  });
  const userIdByEmail = Object.fromEntries(
    seededUsers.map((user) => [user.email, user.id]),
  );

  for (const user of users) {
    const userId = userIdByEmail[user.email];
    if (!userId) continue;

    const supervisorId = user.supervisorEmail
      ? userIdByEmail[user.supervisorEmail]
      : null;

    await prisma.user.update({
      where: { id: userId },
      data: { supervisorId: supervisorId ?? null },
    });

    for (let dayOfWeek = 1; dayOfWeek <= 7; dayOfWeek += 1) {
      const isWorking = dayOfWeek <= 5;
      await prisma.workSchedule.upsert({
        where: { userId_dayOfWeek: { userId, dayOfWeek } },
        update: {
          startTime: user.workStart,
          endTime: user.workEnd,
          isWorking,
        },
        create: {
          userId,
          dayOfWeek,
          startTime: user.workStart,
          endTime: user.workEnd,
          isWorking,
        },
      });
    }
  }

  const userCount = await prisma.user.count();
  const scheduleCount = await prisma.workSchedule.count();
  console.log(`Seeded ${users.length} users. Total in DB: ${userCount}`);
  console.log(`Seeded work schedules. Total rows: ${scheduleCount}`);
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
