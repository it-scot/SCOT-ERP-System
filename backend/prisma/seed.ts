import { PrismaPg } from '@prisma/adapter-pg';
import {
  EmploymentStatus,
  Gender,
  LetterType,
  MaritalStatus,
  PrismaClient,
  Role,
  StaffType,
  Title,
} from '@prisma/client';
import { isWeeklyHoliday } from '../src/hr/work-schedule.util';
import { seedAssets } from './seed-assets';
import { seedAttendanceAndLeave } from './seed-attendance';
import { seedExtendedEmployeeData } from './seed-extended-employee';
import { seedLeaveRequests } from './seed-leaves';
import { seedTasks } from './seed-tasks';
import { seedTicketsAndNotifications } from './seed-tickets';
import { seedWorkLogs } from './seed-work-logs';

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
    gender: Gender;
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
    cvFileName?: string;
    bio?: string;
    profileImageUrl?: string;
    bannerImageUrl?: string;
    workStart: string;
    workEnd: string;
  }> = [
    {
      email: 'hr.test@scot.lk',
      personalEmail: 'chamari.perera@gmail.com',
      employeeId: '56',
      title: Title.MS,
      firstName: 'Chamari',
      lastName: 'Perera',
      fullName: 'Chamari Perera',
      nic: '199056412345',
      dateOfBirth: new Date('1990-04-12'),
      maritalStatus: MaritalStatus.SINGLE,
      gender: Gender.FEMALE,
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
      cvUrl: 'https://scot.lk/files/cv/56.pdf',
      cvFileName: 'Chamari_Perera_CV.pdf',
      bio: 'HR professional supporting recruitment, staff welfare, and campus policy. Currently leading the ERP people-records rollout across SCOT.',
      profileImageUrl:
        'https://api.dicebear.com/9.x/notionists/svg?seed=ChamariPerera&backgroundColor=071b3c',
      bannerImageUrl:
        'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1600&q=80',
      workStart: '08:00',
      workEnd: '17:00',
    },
    {
      email: 'di.test@scot.lk',
      personalEmail: 'nuwan.fernando@yahoo.com',
      employeeId: '12',
      title: Title.MR,
      firstName: 'Nuwan',
      lastName: 'Fernando',
      fullName: 'Nuwan Fernando',
      nic: '198512345678',
      dateOfBirth: new Date('1985-08-22'),
      maritalStatus: MaritalStatus.MARRIED,
      gender: Gender.MALE,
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
      cvUrl: 'https://scot.lk/files/cv/12.pdf',
      cvFileName: 'Nuwan_Fernando_CV.pdf',
      bio: 'Leads campus digital infrastructure, identity, and the SCOT ERP platform. Focused on reliable systems and a calm support culture.',
      profileImageUrl:
        'https://api.dicebear.com/9.x/notionists/svg?seed=NuwanFernando&backgroundColor=071b3c',
      bannerImageUrl:
        'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1600&q=80',
      workStart: '08:00',
      workEnd: '17:00',
    },
    {
      email: 'admin.test@scot.lk',
      personalEmail: 'dinesh.jaya@gmail.com',
      employeeId: '24',
      title: Title.MR,
      firstName: 'Dinesh',
      lastName: 'Jayawardena',
      fullName: 'Dinesh Jayawardena',
      nic: '198823456789',
      dateOfBirth: new Date('1988-11-03'),
      maritalStatus: MaritalStatus.MARRIED,
      gender: Gender.MALE,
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
      cvUrl: 'https://scot.lk/files/cv/24.pdf',
      cvFileName: 'Dinesh_Jayawardena_CV.pdf',
      bio: 'Manages campus administration, facilities, and logistics. Coordinates staff services, fleet, and day-to-day operations.',
      profileImageUrl:
        'https://api.dicebear.com/9.x/notionists/svg?seed=DineshJayawardena&backgroundColor=071b3c',
      bannerImageUrl:
        'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1600&q=80',
      workStart: '08:00',
      workEnd: '17:00',
    },
    {
      email: 'coo@scot.lk',
      personalEmail: 'yohan.coo@gmail.com',
      employeeId: '407',
      title: Title.MR,
      firstName: 'Yohan',
      lastName: 'Perera',
      fullName: 'Yohan Perera',
      nic: '198512345678',
      dateOfBirth: new Date('1985-03-12'),
      maritalStatus: MaritalStatus.MARRIED,
      gender: Gender.MALE,
      phone: '+94 77 123 4407',
      address: '88 Independence Avenue, Colombo 07',
      emergencyContactName: 'Nadeesha Perera',
      emergencyContactRelationship: 'Spouse',
      emergencyContactPhone: '+94 77 555 1407',
      emergencyContactAddress: '88 Independence Avenue, Colombo 07',
      role: Role.COO,
      staffType: StaffType.NON_ACADEMIC,
      status: EmploymentStatus.PERMANENT,
      departmentName:
        'Industry Relations, Affiliations & Student Support (coo office)',
      joinedAt: new Date('2018-01-08'),
      cvUrl: 'https://scot.lk/files/cv/407.pdf',
      cvFileName: 'Yohan_Perera_CV.pdf',
      bio: 'Chief Operating Officer. Oversees campus operations, department heads, and institutional policy approval.',
      profileImageUrl:
        'https://api.dicebear.com/9.x/notionists/svg?seed=YohanPerera&backgroundColor=071b3c',
      bannerImageUrl:
        'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1600&q=80',
      workStart: '08:00',
      workEnd: '17:00',
    },
    {
      email: 'hod.test@scot.lk',
      personalEmail: 'nimal.senanayake@gmail.com',
      employeeId: '41',
      title: Title.DR,
      firstName: 'Nimal',
      lastName: 'Senanayake',
      fullName: 'Nimal Senanayake',
      nic: '197845678901',
      dateOfBirth: new Date('1978-05-16'),
      maritalStatus: MaritalStatus.MARRIED,
      gender: Gender.MALE,
      phone: '+94 77 123 4541',
      address: '12 Gregory Road, Colombo 07',
      emergencyContactName: 'Kumari Senanayake',
      emergencyContactRelationship: 'Spouse',
      emergencyContactPhone: '+94 77 555 1241',
      emergencyContactAddress: '12 Gregory Road, Colombo 07',
      role: Role.HOD,
      staffType: StaffType.ACADEMIC,
      status: EmploymentStatus.PERMANENT,
      departmentName: 'ME',
      supervisorEmail: 'coo@scot.lk',
      joinedAt: new Date('2016-01-04'),
      cvUrl: 'https://scot.lk/files/cv/41.pdf',
      cvFileName: 'Nimal_Senanayake_CV.pdf',
      bio: 'Head of Mechanical Engineering. Oversees academic delivery, staff welfare, and workshop standards for the ME department.',
      profileImageUrl:
        'https://api.dicebear.com/9.x/notionists/svg?seed=NimalSenanayake&backgroundColor=071b3c',
      bannerImageUrl:
        'https://images.unsplash.com/photo-1581092160562-40aa08e78837?auto=format&fit=crop&w=1600&q=80',
      workStart: '08:30',
      workEnd: '16:30',
    },
    {
      email: 'sanduni.wijesinghe@scot.lk',
      personalEmail: 'sanduni.w@gmail.com',
      employeeId: '137',
      title: Title.MS,
      firstName: 'Sanduni',
      lastName: 'Wijesinghe',
      fullName: 'Sanduni Wijesinghe',
      nic: '199367890123',
      dateOfBirth: new Date('1993-02-18'),
      maritalStatus: MaritalStatus.SINGLE,
      gender: Gender.FEMALE,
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
      cvUrl: 'https://scot.lk/files/cv/137.pdf',
      cvFileName: 'Sanduni_Wijesinghe_CV.pdf',
      bio: 'EEE lecturer covering circuits, power systems, and laboratory work. Advises the campus electronics society.',
      profileImageUrl:
        'https://api.dicebear.com/9.x/notionists/svg?seed=SanduniWijesinghe&backgroundColor=071b3c',
      bannerImageUrl:
        'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&w=1600&q=80',
      workStart: '08:30',
      workEnd: '16:30',
    },
    {
      email: 'kasun.rathnayake@scot.lk',
      personalEmail: 'kasun.rath@gmail.com',
      employeeId: '167',
      title: Title.MR,
      firstName: 'Kasun',
      lastName: 'Rathnayake',
      fullName: 'Kasun Rathnayake',
      nic: '199478901234',
      dateOfBirth: new Date('1994-06-09'),
      maritalStatus: MaritalStatus.SINGLE,
      gender: Gender.MALE,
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
      supervisorEmail: 'hod.test@scot.lk',
      joinedAt: new Date('2022-02-14'),
      cvUrl: 'https://scot.lk/files/cv/167.pdf',
      cvFileName: 'Kasun_Rathnayake_CV.pdf',
      bio: 'Mechanical engineering lecturer focused on applied thermodynamics and workshop practice. Mentors first-year students and the campus robotics club.',
      profileImageUrl:
        'https://api.dicebear.com/9.x/notionists/svg?seed=KasunRathnayake&backgroundColor=071b3c',
      bannerImageUrl:
        'https://images.unsplash.com/photo-1581094794329-c8112a89af12?auto=format&fit=crop&w=1600&q=80',
      workStart: '08:30',
      workEnd: '16:30',
    },
    {
      email: 'employee.marketing@scot.lk',
      personalEmail: 'test.marketing.employee@gmail.com',
      employeeId: '405',
      title: Title.MR,
      firstName: 'Test Marketing',
      lastName: 'Employee',
      fullName: 'Test Marketing Employee',
      nic: '199505050405',
      dateOfBirth: new Date('1995-05-05'),
      maritalStatus: MaritalStatus.SINGLE,
      gender: Gender.MALE,
      phone: '+94 77 405 0505',
      address: 'Marketing Office, SCOT Campus',
      emergencyContactName: 'Marketing Desk',
      emergencyContactRelationship: 'Office',
      emergencyContactPhone: '+94 11 234 0505',
      emergencyContactAddress: 'Marketing Office, SCOT Campus',
      role: Role.EMPLOYEE,
      staffType: StaffType.NON_ACADEMIC,
      status: EmploymentStatus.ACTIVE,
      departmentName: 'Marketing',
      supervisorEmail: 'adam@scot.lk',
      joinedAt: new Date('2025-01-06'),
      cvUrl: 'https://scot.lk/files/cv/405.pdf',
      cvFileName: 'Test_Marketing_Employee_CV.pdf',
      bio: 'Test Marketing employee for HOD team-task and inter-department assignment demos.',
      profileImageUrl:
        'https://api.dicebear.com/9.x/notionists/svg?seed=TestMarketingEmployee&backgroundColor=071b3c',
      bannerImageUrl:
        'https://images.unsplash.com/photo-1557804506-669a67965ba0?auto=format&fit=crop&w=1600&q=80',
      workStart: '08:00',
      workEnd: '17:00',
    },
    {
      email: 'employee.me@scot.lk',
      personalEmail: 'test.me.employee@gmail.com',
      employeeId: '406',
      title: Title.MR,
      firstName: 'Test ME',
      lastName: 'Employee',
      fullName: 'Test ME Employee',
      nic: '199606060406',
      dateOfBirth: new Date('1996-06-06'),
      maritalStatus: MaritalStatus.SINGLE,
      gender: Gender.MALE,
      phone: '+94 77 406 0606',
      address: 'ME Department, SCOT Campus',
      emergencyContactName: 'ME Desk',
      emergencyContactRelationship: 'Office',
      emergencyContactPhone: '+94 11 234 0606',
      emergencyContactAddress: 'ME Department, SCOT Campus',
      role: Role.EMPLOYEE,
      staffType: StaffType.ACADEMIC,
      status: EmploymentStatus.ACTIVE,
      departmentName: 'ME',
      supervisorEmail: 'hod.test@scot.lk',
      joinedAt: new Date('2025-01-06'),
      cvUrl: 'https://scot.lk/files/cv/406.pdf',
      cvFileName: 'Test_ME_Employee_CV.pdf',
      bio: 'Test ME employee for HOD team-task and inter-department assignment demos.',
      profileImageUrl:
        'https://api.dicebear.com/9.x/notionists/svg?seed=TestMEEmployee&backgroundColor=071b3c',
      bannerImageUrl:
        'https://images.unsplash.com/photo-1581094794329-c8112a89af12?auto=format&fit=crop&w=1600&q=80',
      workStart: '08:30',
      workEnd: '16:30',
    },
    {
      email: 'tharushi.gunasekara@scot.lk',
      personalEmail: 'tharushi.g@hotmail.com',
      employeeId: '201',
      title: Title.MRS,
      firstName: 'Tharushi',
      lastName: 'Gunasekara',
      fullName: 'Tharushi Gunasekara',
      nic: '199189012345',
      dateOfBirth: new Date('1991-09-27'),
      maritalStatus: MaritalStatus.MARRIED,
      gender: Gender.FEMALE,
      phone: '+94 76 345 6720',
      address: '5A Nawala Road, Rajagiriya',
      emergencyContactName: 'Pradeep Gunasekara',
      emergencyContactRelationship: 'Spouse',
      emergencyContactPhone: '+94 76 555 3320',
      emergencyContactAddress: '5A Nawala Road, Rajagiriya',
      role: Role.HOD,
      staffType: StaffType.NON_ACADEMIC,
      status: EmploymentStatus.PERMANENT,
      departmentName: 'Business',
      supervisorEmail: 'coo@scot.lk',
      joinedAt: new Date('2023-01-09'),
      cvUrl: 'https://scot.lk/files/cv/201.pdf',
      cvFileName: 'Tharushi_Gunasekara_CV.pdf',
      bio: 'Head of Business studies. Supports student onboarding, industry visits, and academic administration.',
      profileImageUrl:
        'https://api.dicebear.com/9.x/notionists/svg?seed=TharushiGunasekara&backgroundColor=071b3c',
      bannerImageUrl:
        'https://images.unsplash.com/photo-1521737604893-d14cc237f11d?auto=format&fit=crop&w=1600&q=80',
      workStart: '08:00',
      workEnd: '17:00',
    },
    {
      email: 'hod.finance@scot.lk',
      personalEmail: 'test.hod.finance@gmail.com',
      employeeId: '404',
      title: Title.MR,
      firstName: 'Test',
      lastName: 'HOD',
      fullName: 'Test HOD',
      nic: '198012340404',
      dateOfBirth: new Date('1980-04-04'),
      maritalStatus: MaritalStatus.MARRIED,
      gender: Gender.MALE,
      phone: '+94 77 404 0404',
      address: 'Finance Office, SCOT Campus',
      emergencyContactName: 'Finance Desk',
      emergencyContactRelationship: 'Office',
      emergencyContactPhone: '+94 11 234 0404',
      emergencyContactAddress: 'Finance Office, SCOT Campus',
      role: Role.HOD,
      staffType: StaffType.NON_ACADEMIC,
      status: EmploymentStatus.PERMANENT,
      departmentName: 'Finance',
      supervisorEmail: 'coo@scot.lk',
      joinedAt: new Date('2024-01-02'),
      cvUrl: 'https://scot.lk/files/cv/404.pdf',
      cvFileName: 'Test_HOD_Finance_CV.pdf',
      bio: 'Test Head of Finance for inter-department request demos between departments.',
      profileImageUrl:
        'https://api.dicebear.com/9.x/notionists/svg?seed=TestHodFinance&backgroundColor=071b3c',
      bannerImageUrl:
        'https://images.unsplash.com/photo-1554224155-6726b3ff858f?auto=format&fit=crop&w=1600&q=80',
      workStart: '08:00',
      workEnd: '17:00',
    },
    {
      email: 'isuru.bandara@scot.lk',
      personalEmail: 'isuru.bandara@gmail.com',
      employeeId: '318',
      title: Title.MR,
      firstName: 'Isuru',
      lastName: 'Bandara',
      fullName: 'Isuru Bandara',
      nic: '199890123456',
      dateOfBirth: new Date('1998-12-05'),
      maritalStatus: MaritalStatus.SINGLE,
      gender: Gender.MALE,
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
      supervisorEmail: 'hod.finance@scot.lk',
      joinedAt: new Date('2025-08-01'),
      probationEndDate: new Date('2026-02-01'),
      cvUrl: 'https://scot.lk/files/cv/318.pdf',
      cvFileName: 'Isuru_Bandara_CV.pdf',
      bio: 'Junior accountant supporting payroll, vendor payments, and monthly campus reporting. Completing probation in early 2026.',
      profileImageUrl:
        'https://api.dicebear.com/9.x/notionists/svg?seed=IsuruBandara&backgroundColor=071b3c',
      bannerImageUrl:
        'https://images.unsplash.com/photo-1554224155-6726b3ff858f?auto=format&fit=crop&w=1600&q=80',
      workStart: '08:00',
      workEnd: '17:00',
    },
    {
      email: 'hasitha.perera@scot.lk',
      personalEmail: 'hasitha.p@gmail.com',
      employeeId: '401',
      title: Title.MR,
      firstName: 'Hasitha',
      lastName: 'Perera',
      fullName: 'Hasitha Perera',
      nic: '199512345001',
      dateOfBirth: new Date('1995-03-09'),
      maritalStatus: MaritalStatus.SINGLE,
      gender: Gender.MALE,
      phone: '+94 77 401 1101',
      address: '19 Station Road, Nugegoda',
      emergencyContactName: 'Ruwan Perera',
      emergencyContactRelationship: 'Father',
      emergencyContactPhone: '+94 77 401 2201',
      emergencyContactAddress: '19 Station Road, Nugegoda',
      role: Role.EMPLOYEE,
      staffType: StaffType.NON_ACADEMIC,
      status: EmploymentStatus.PERMANENT,
      departmentName: 'Digital Infrastructure',
      supervisorEmail: 'di.test@scot.lk',
      joinedAt: new Date('2023-01-09'),
      cvUrl: 'https://scot.lk/files/cv/401.pdf',
      cvFileName: 'Hasitha_Perera_CV.pdf',
      bio: 'DI technician covering campus hardware, printers, and on-site classroom support.',
      profileImageUrl:
        'https://api.dicebear.com/9.x/notionists/svg?seed=HasithaPerera&backgroundColor=071b3c',
      bannerImageUrl:
        'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1600&q=80',
      workStart: '08:00',
      workEnd: '17:00',
    },
    {
      email: 'malsha.fernando@scot.lk',
      personalEmail: 'malsha.f@gmail.com',
      employeeId: '402',
      title: Title.MS,
      firstName: 'Malsha',
      lastName: 'Fernando',
      fullName: 'Malsha Fernando',
      nic: '199612345002',
      dateOfBirth: new Date('1996-07-21'),
      maritalStatus: MaritalStatus.SINGLE,
      gender: Gender.FEMALE,
      phone: '+94 77 402 1102',
      address: '6 Park Avenue, Rajagiriya',
      emergencyContactName: 'Nadeeka Fernando',
      emergencyContactRelationship: 'Mother',
      emergencyContactPhone: '+94 77 402 2202',
      emergencyContactAddress: '6 Park Avenue, Rajagiriya',
      role: Role.EMPLOYEE,
      staffType: StaffType.NON_ACADEMIC,
      status: EmploymentStatus.PERMANENT,
      departmentName: 'Digital Infrastructure',
      supervisorEmail: 'di.test@scot.lk',
      joinedAt: new Date('2023-06-12'),
      cvUrl: 'https://scot.lk/files/cv/402.pdf',
      cvFileName: 'Malsha_Fernando_CV.pdf',
      bio: 'DI technician for identity, Wi-Fi, and remote staff access issues.',
      profileImageUrl:
        'https://api.dicebear.com/9.x/notionists/svg?seed=MalshaFernando&backgroundColor=071b3c',
      bannerImageUrl:
        'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=1600&q=80',
      workStart: '08:00',
      workEnd: '17:00',
    },
    {
      email: 'ravindu.silva@scot.lk',
      personalEmail: 'ravindu.s@gmail.com',
      employeeId: '403',
      title: Title.MR,
      firstName: 'Ravindu',
      lastName: 'Silva',
      fullName: 'Ravindu Silva',
      nic: '199712345003',
      dateOfBirth: new Date('1997-11-02'),
      maritalStatus: MaritalStatus.SINGLE,
      gender: Gender.MALE,
      phone: '+94 77 403 1103',
      address: '44 Marine Drive, Colombo 04',
      emergencyContactName: 'Asanka Silva',
      emergencyContactRelationship: 'Brother',
      emergencyContactPhone: '+94 77 403 2203',
      emergencyContactAddress: '44 Marine Drive, Colombo 04',
      role: Role.EMPLOYEE,
      staffType: StaffType.NON_ACADEMIC,
      status: EmploymentStatus.PERMANENT,
      departmentName: 'Digital Infrastructure',
      supervisorEmail: 'di.test@scot.lk',
      joinedAt: new Date('2024-02-01'),
      cvUrl: 'https://scot.lk/files/cv/403.pdf',
      cvFileName: 'Ravindu_Silva_CV.pdf',
      bio: 'Junior DI technician supporting accounts, software installs, and ticket chat follow-up.',
      profileImageUrl:
        'https://api.dicebear.com/9.x/notionists/svg?seed=RavinduSilva&backgroundColor=071b3c',
      bannerImageUrl:
        'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&w=1600&q=80',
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
      const isWorking = !isWeeklyHoliday(user.staffType, dayOfWeek);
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

  const letters: Array<{
    userEmail: string;
    uploadedByEmail: string;
    type: LetterType;
    title: string;
    issuedAt: Date;
    fileName: string;
    notes?: string;
  }> = [
    {
      userEmail: 'kasun.rathnayake@scot.lk',
      uploadedByEmail: 'hr.test@scot.lk',
      type: LetterType.APPOINTMENT,
      title: 'Letter of Appointment — Lecturer, Mechanical Engineering',
      issuedAt: new Date('2022-02-14'),
      fileName: '167-appointment-2022.pdf',
      notes: 'Confirmed appointment as Lecturer (ME) effective 14 Feb 2022.',
    },
    {
      userEmail: 'kasun.rathnayake@scot.lk',
      uploadedByEmail: 'hr.test@scot.lk',
      type: LetterType.CONFIRMATION,
      title: 'Confirmation of Employment',
      issuedAt: new Date('2023-02-14'),
      fileName: '167-confirmation-2023.pdf',
    },
    {
      userEmail: 'kasun.rathnayake@scot.lk',
      uploadedByEmail: 'hr.test@scot.lk',
      type: LetterType.APPRECIATION,
      title: 'Letter of Appreciation — Robotics Club Mentorship',
      issuedAt: new Date('2024-12-12'),
      fileName: '167-appreciation-2024.pdf',
      notes: 'Recognised for outstanding student mentorship in 2024.',
    },
    {
      userEmail: 'kasun.rathnayake@scot.lk',
      uploadedByEmail: 'admin.test@scot.lk',
      type: LetterType.OTHER,
      title: 'Workshop Safety Certification',
      issuedAt: new Date('2025-03-03'),
      fileName: '167-workshop-safety-2025.pdf',
    },
    {
      userEmail: 'hr.test@scot.lk',
      uploadedByEmail: 'di.test@scot.lk',
      type: LetterType.APPOINTMENT,
      title: 'Letter of Appointment — HR Executive',
      issuedAt: new Date('2019-03-01'),
      fileName: '56-appointment-2019.pdf',
    },
    {
      userEmail: 'hr.test@scot.lk',
      uploadedByEmail: 'di.test@scot.lk',
      type: LetterType.PROMOTION,
      title: 'Promotion — Senior HR Executive',
      issuedAt: new Date('2023-04-01'),
      fileName: '56-promotion-2023.pdf',
    },
    {
      userEmail: 'di.test@scot.lk',
      uploadedByEmail: 'hr.test@scot.lk',
      type: LetterType.APPOINTMENT,
      title: 'Letter of Appointment — Head of Digital Infrastructure',
      issuedAt: new Date('2018-01-15'),
      fileName: '12-appointment-2018.pdf',
    },
    {
      userEmail: 'di.test@scot.lk',
      uploadedByEmail: 'hr.test@scot.lk',
      type: LetterType.APPRECIATION,
      title: 'Letter of Appreciation — ERP Go-Live',
      issuedAt: new Date('2025-09-20'),
      fileName: '12-appreciation-2025.pdf',
    },
    {
      userEmail: 'admin.test@scot.lk',
      uploadedByEmail: 'hr.test@scot.lk',
      type: LetterType.APPOINTMENT,
      title: 'Letter of Appointment — Manager, Admin & Logistics',
      issuedAt: new Date('2020-06-01'),
      fileName: '24-appointment-2020.pdf',
    },
    {
      userEmail: 'admin.test@scot.lk',
      uploadedByEmail: 'hr.test@scot.lk',
      type: LetterType.CONFIRMATION,
      title: 'Confirmation of Employment',
      issuedAt: new Date('2021-06-01'),
      fileName: '24-confirmation-2021.pdf',
    },
    {
      userEmail: 'hod.test@scot.lk',
      uploadedByEmail: 'hr.test@scot.lk',
      type: LetterType.APPOINTMENT,
      title: 'Letter of Appointment — Head of Mechanical Engineering',
      issuedAt: new Date('2016-01-04'),
      fileName: '41-appointment-2016.pdf',
    },
    {
      userEmail: 'hod.test@scot.lk',
      uploadedByEmail: 'hr.test@scot.lk',
      type: LetterType.PROMOTION,
      title: 'Promotion — Head of Department, Mechanical Engineering',
      issuedAt: new Date('2020-01-06'),
      fileName: '41-hod-promotion-2020.pdf',
    },
    {
      userEmail: 'sanduni.wijesinghe@scot.lk',
      uploadedByEmail: 'hr.test@scot.lk',
      type: LetterType.APPOINTMENT,
      title: 'Letter of Appointment — Lecturer, EEE',
      issuedAt: new Date('2021-09-01'),
      fileName: '137-appointment-2021.pdf',
    },
    {
      userEmail: 'sanduni.wijesinghe@scot.lk',
      uploadedByEmail: 'hr.test@scot.lk',
      type: LetterType.CONFIRMATION,
      title: 'Confirmation of Employment',
      issuedAt: new Date('2022-09-01'),
      fileName: '137-confirmation-2022.pdf',
    },
    {
      userEmail: 'tharushi.gunasekara@scot.lk',
      uploadedByEmail: 'hr.test@scot.lk',
      type: LetterType.APPOINTMENT,
      title: 'Letter of Appointment — Programme Coordinator',
      issuedAt: new Date('2023-01-09'),
      fileName: '201-appointment-2023.pdf',
    },
    {
      userEmail: 'isuru.bandara@scot.lk',
      uploadedByEmail: 'hr.test@scot.lk',
      type: LetterType.APPOINTMENT,
      title: 'Letter of Appointment — Junior Accountant (Probation)',
      issuedAt: new Date('2025-08-01'),
      fileName: '318-appointment-2025.pdf',
    },
    {
      userEmail: 'isuru.bandara@scot.lk',
      uploadedByEmail: 'hr.test@scot.lk',
      type: LetterType.CONTRACT,
      title: 'Probationary Contract of Employment',
      issuedAt: new Date('2025-08-01'),
      fileName: '318-contract-2025.pdf',
    },
  ];

  let letterCountCreated = 0;
  for (const letter of letters) {
    const userId = userIdByEmail[letter.userEmail];
    const uploadedById = userIdByEmail[letter.uploadedByEmail];
    if (!userId || !uploadedById) continue;

    const existing = await prisma.letter.findFirst({
      where: {
        userId,
        title: letter.title,
        type: letter.type,
      },
      select: { id: true },
    });

    if (existing) {
      await prisma.letter.update({
        where: { id: existing.id },
        data: {
          issuedAt: letter.issuedAt,
          fileName: letter.fileName,
          notes: letter.notes,
          uploadedById,
          fileUrl: `mock://letters/${letter.fileName}`,
          deletedAt: null,
        },
      });
    } else {
      await prisma.letter.create({
        data: {
          userId,
          uploadedById,
          type: letter.type,
          title: letter.title,
          issuedAt: letter.issuedAt,
          fileName: letter.fileName,
          notes: letter.notes,
          fileUrl: `mock://letters/${letter.fileName}`,
        },
      });
      letterCountCreated += 1;
    }
  }

  await prisma.systemSettings.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      maxPhotoSizeMB: 2,
      maxDocumentSizeMB: 5,
    },
  });

  await prisma.policyType.upsert({
    where: { name: 'Attendance' },
    update: { isActive: true },
    create: { name: 'Attendance', isActive: true },
  });

  // COO is the boss of all HODs (including any HOD created outside this seed list).
  const cooId = userIdByEmail['coo@scot.lk'];
  if (cooId) {
    await prisma.user.updateMany({
      where: { role: Role.HOD, id: { not: cooId } },
      data: { supervisorId: cooId },
    });
  }

  const allDbUsers = await prisma.user.findMany({
    select: {
      id: true,
      email: true,
      staffType: true,
      joinedAt: true,
      createdAt: true,
      workSchedules: {
        select: { startTime: true, endTime: true, isWorking: true },
      },
    },
  });
  const hoursByEmail = Object.fromEntries(
    users.map((user) => [user.email, { workStart: user.workStart, workEnd: user.workEnd }]),
  );

  await seedAttendanceAndLeave(
    prisma,
    allDbUsers.map((user) => {
      const hours = hoursByEmail[user.email];
      const working = user.workSchedules.find((row) => row.isWorking);
      return {
        email: user.email,
        staffType: user.staffType,
        joinedAt: user.joinedAt ?? user.createdAt,
        workStart: hours?.workStart ?? working?.startTime ?? '08:00',
        workEnd: hours?.workEnd ?? working?.endTime ?? '17:00',
      };
    }),
    Object.fromEntries(allDbUsers.map((user) => [user.email, user.id])),
  );

  const userCount = await prisma.user.count();
  const scheduleCount = await prisma.workSchedule.count();
  const letterCount = await prisma.letter.count();
  const attendanceCount = await prisma.attendance.count();
  const leaveCount = await prisma.leaveBalance.count();
  console.log(`Seeded ${users.length} users. Total in DB: ${userCount}`);
  console.log(`Seeded work schedules. Total rows: ${scheduleCount}`);
  console.log(
    `Seeded letters (${letterCountCreated} new). Total in DB: ${letterCount}`,
  );
  const ticketSeed = await seedTicketsAndNotifications(prisma, userIdByEmail);
  const workLogCreated = await seedWorkLogs(prisma, userIdByEmail);
  const leaveSeed = await seedLeaveRequests(prisma, userIdByEmail);
  const assetSeed = await seedAssets(prisma, userIdByEmail);
  const taskSeed = await seedTasks(prisma, userIdByEmail);
  const extendedSeed = await seedExtendedEmployeeData(prisma, userIdByEmail);

  console.log(`Attendance rows: ${attendanceCount}`);
  console.log(`Leave balance rows: ${leaveCount}`);
  console.log(
    `Tickets: ${ticketSeed.ticketCount} · messages: ${ticketSeed.messageCount} · notifications: ${ticketSeed.notificationCount}`,
  );
  console.log(`Work logs created this run: ${workLogCreated}`);
  console.log(
    `Leave requests: ${leaveSeed.requestCount} · comp-off balance rows: ${leaveSeed.compOffCount}`,
  );
  console.log(
    `Assets: ${assetSeed.assets} · assignments: ${assetSeed.assignments} · repairs: ${assetSeed.repairs} · procurement: ${assetSeed.procurement}`,
  );
  console.log(
    `Team tasks created this run: ${taskSeed.taskCount} · task notifications: ${taskSeed.notificationCount}`,
  );
  console.log(
    `Extended employee profiles: ${extendedSeed.usersUpdated} users · personalInfo ${extendedSeed.personalInfo} · spouses ${extendedSeed.spouses} · children ${extendedSeed.children} · secondaryRoles ${extendedSeed.secondaryRoles}`,
  );
  const settings = await prisma.systemSettings.findUnique({
    where: { id: 'default' },
  });
  console.log(
    `Upload limits: photos ${settings?.maxPhotoSizeMB} MB, documents ${settings?.maxDocumentSizeMB} MB`,
  );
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
