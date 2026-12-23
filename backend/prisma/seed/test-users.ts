/**
 * Optional demo / test users + sample data (letters, attendance, tickets, etc.).
 * Enable via SEED_TEST_USERS=1 when running `npx prisma db seed`.
 */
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
import { buildWorkSchedulesFromShift } from '../../src/hr/work-schedule.util';
import { seedAssets } from '../seed-assets';
import { seedAttendanceAndLeave } from '../seed-attendance';
import { seedExtendedEmployeeData } from '../seed-extended-employee';
import { seedLeaveRequests } from '../seed-leaves';
import { seedTasks } from '../seed-tasks';
import { seedTicketsAndNotifications } from '../seed-tickets';
import { seedWorkLogs } from '../seed-work-logs';
import { defaultShiftIdForStaffType } from './shifts';

export async function seedTestUsers(
  prisma: PrismaClient,
  shiftIds: { academicDefaultId: string; nonAcademicDefaultId: string },
): Promise<void> {
  console.log('Seeding optional test users and demo data…');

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
    // HR / DI / Admin & Logistics are system admin accounts (seeded separately) — not staff.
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
      departmentName: 'COO Office',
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
      departmentName: 'Mechanical Engineering',
      supervisorEmail: 'coo@scot.lk',
      joinedAt: new Date('2016-01-04'),
      cvUrl: 'https://scot.lk/files/cv/41.pdf',
      cvFileName: 'Nimal_Senanayake_CV.pdf',
      bio: 'Head of Mechanical Engineering. Oversees academic delivery, staff welfare, and workshop standards for the Mechanical Engineering department.',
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
      supervisorEmail: 'it@scot.lk',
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
      departmentName: 'Mechanical Engineering',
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
      fullName: 'Test Mechanical Engineering employee',
      nic: '199606060406',
      dateOfBirth: new Date('1996-06-06'),
      maritalStatus: MaritalStatus.SINGLE,
      gender: Gender.MALE,
      phone: '+94 77 406 0606',
      address: 'Mechanical Engineering Department, SCOT Campus',
      emergencyContactName: 'ME Desk',
      emergencyContactRelationship: 'Office',
      emergencyContactPhone: '+94 11 234 0606',
      emergencyContactAddress: 'Mechanical Engineering Department, SCOT Campus',
      role: Role.EMPLOYEE,
      staffType: StaffType.ACADEMIC,
      status: EmploymentStatus.ACTIVE,
      departmentName: 'Mechanical Engineering',
      supervisorEmail: 'hod.test@scot.lk',
      joinedAt: new Date('2025-01-06'),
      cvUrl: 'https://scot.lk/files/cv/406.pdf',
      cvFileName: 'Test_ME_Employee_CV.pdf',
      bio: 'Test Mechanical Engineering employee for HOD team-task and inter-department assignment demos.',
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
      departmentName: 'School of Business Management',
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
      supervisorEmail: 'it@scot.lk',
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
      supervisorEmail: 'it@scot.lk',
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
      supervisorEmail: 'it@scot.lk',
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

    const shiftId = defaultShiftIdForStaffType(userData.staffType, shiftIds);
    await prisma.user.upsert({
      where: { email: userData.email },
      update: {
        ...userData,
        departmentId,
        shiftId,
      },
      create: {
        ...userData,
        departmentId,
        shiftId,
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

    const shiftId = defaultShiftIdForStaffType(user.staffType, shiftIds);
    const shift = await prisma.shift.findUnique({
      where: { id: shiftId },
      select: { startTime: true, endTime: true, offDays: true },
    });
    if (!shift) {
      throw new Error(`Seed shift missing for ${user.email}`);
    }
    for (const schedule of buildWorkSchedulesFromShift(shift)) {
      await prisma.workSchedule.upsert({
        where: { userId_dayOfWeek: { userId, dayOfWeek: schedule.dayOfWeek } },
        update: {
          startTime: schedule.startTime,
          endTime: schedule.endTime,
          isWorking: schedule.isWorking,
        },
        create: { userId, ...schedule },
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
      uploadedByEmail: 'hr@scot.lk',
      type: LetterType.APPOINTMENT,
      title: 'Letter of Appointment — Lecturer, Mechanical Engineering',
      issuedAt: new Date('2022-02-14'),
      fileName: '167-appointment-2022.pdf',
      notes: 'Confirmed appointment as Lecturer (ME) effective 14 Feb 2022.',
    },
    {
      userEmail: 'kasun.rathnayake@scot.lk',
      uploadedByEmail: 'hr@scot.lk',
      type: LetterType.CONFIRMATION,
      title: 'Confirmation of Employment',
      issuedAt: new Date('2023-02-14'),
      fileName: '167-confirmation-2023.pdf',
    },
    {
      userEmail: 'kasun.rathnayake@scot.lk',
      uploadedByEmail: 'hr@scot.lk',
      type: LetterType.APPRECIATION,
      title: 'Letter of Appreciation — Robotics Club Mentorship',
      issuedAt: new Date('2024-12-12'),
      fileName: '167-appreciation-2024.pdf',
      notes: 'Recognised for outstanding student mentorship in 2024.',
    },
    {
      userEmail: 'kasun.rathnayake@scot.lk',
      uploadedByEmail: 'admin@scot.lk',
      type: LetterType.OTHER,
      title: 'Workshop Safety Certification',
      issuedAt: new Date('2025-03-03'),
      fileName: '167-workshop-safety-2025.pdf',
    },
    {
      userEmail: 'hr@scot.lk',
      uploadedByEmail: 'it@scot.lk',
      type: LetterType.APPOINTMENT,
      title: 'Letter of Appointment — HR Executive',
      issuedAt: new Date('2019-03-01'),
      fileName: '56-appointment-2019.pdf',
    },
    {
      userEmail: 'hr@scot.lk',
      uploadedByEmail: 'it@scot.lk',
      type: LetterType.PROMOTION,
      title: 'Promotion — Senior HR Executive',
      issuedAt: new Date('2023-04-01'),
      fileName: '56-promotion-2023.pdf',
    },
    {
      userEmail: 'it@scot.lk',
      uploadedByEmail: 'hr@scot.lk',
      type: LetterType.APPOINTMENT,
      title: 'Letter of Appointment — Head of Digital Infrastructure',
      issuedAt: new Date('2018-01-15'),
      fileName: '12-appointment-2018.pdf',
    },
    {
      userEmail: 'it@scot.lk',
      uploadedByEmail: 'hr@scot.lk',
      type: LetterType.APPRECIATION,
      title: 'Letter of Appreciation — ERP Go-Live',
      issuedAt: new Date('2025-09-20'),
      fileName: '12-appreciation-2025.pdf',
    },
    {
      userEmail: 'admin@scot.lk',
      uploadedByEmail: 'hr@scot.lk',
      type: LetterType.APPOINTMENT,
      title: 'Letter of Appointment — Manager, Admin & Logistics',
      issuedAt: new Date('2020-06-01'),
      fileName: '24-appointment-2020.pdf',
    },
    {
      userEmail: 'admin@scot.lk',
      uploadedByEmail: 'hr@scot.lk',
      type: LetterType.CONFIRMATION,
      title: 'Confirmation of Employment',
      issuedAt: new Date('2021-06-01'),
      fileName: '24-confirmation-2021.pdf',
    },
    {
      userEmail: 'hod.test@scot.lk',
      uploadedByEmail: 'hr@scot.lk',
      type: LetterType.APPOINTMENT,
      title: 'Letter of Appointment — Head of Mechanical Engineering',
      issuedAt: new Date('2016-01-04'),
      fileName: '41-appointment-2016.pdf',
    },
    {
      userEmail: 'hod.test@scot.lk',
      uploadedByEmail: 'hr@scot.lk',
      type: LetterType.PROMOTION,
      title: 'Promotion — Head of Department, Mechanical Engineering',
      issuedAt: new Date('2020-01-06'),
      fileName: '41-hod-promotion-2020.pdf',
    },
    {
      userEmail: 'sanduni.wijesinghe@scot.lk',
      uploadedByEmail: 'hr@scot.lk',
      type: LetterType.APPOINTMENT,
      title: 'Letter of Appointment — Lecturer, EEE',
      issuedAt: new Date('2021-09-01'),
      fileName: '137-appointment-2021.pdf',
    },
    {
      userEmail: 'sanduni.wijesinghe@scot.lk',
      uploadedByEmail: 'hr@scot.lk',
      type: LetterType.CONFIRMATION,
      title: 'Confirmation of Employment',
      issuedAt: new Date('2022-09-01'),
      fileName: '137-confirmation-2022.pdf',
    },
    {
      userEmail: 'tharushi.gunasekara@scot.lk',
      uploadedByEmail: 'hr@scot.lk',
      type: LetterType.APPOINTMENT,
      title: 'Letter of Appointment — Programme Coordinator',
      issuedAt: new Date('2023-01-09'),
      fileName: '201-appointment-2023.pdf',
    },
    {
      userEmail: 'isuru.bandara@scot.lk',
      uploadedByEmail: 'hr@scot.lk',
      type: LetterType.APPOINTMENT,
      title: 'Letter of Appointment — Junior Accountant (Probation)',
      issuedAt: new Date('2025-08-01'),
      fileName: '318-appointment-2025.pdf',
    },
    {
      userEmail: 'isuru.bandara@scot.lk',
      uploadedByEmail: 'hr@scot.lk',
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

  // COO is the boss of all HODs (including any HOD created outside this seed list).
  // Only one active COO is allowed (Role Limits) — coo@scot.lk is the canonical one.
  const cooId = userIdByEmail['coo@scot.lk'];
  if (cooId) {
    await prisma.user.update({
      where: { id: cooId },
      data: {
        role: Role.COO,
        status: EmploymentStatus.PERMANENT,
      },
    });
    await prisma.user.updateMany({
      where: {
        role: Role.COO,
        id: { not: cooId },
        status: {
          notIn: [
            EmploymentStatus.RESIGNED,
            EmploymentStatus.TERMINATED,
            EmploymentStatus.DISMISSED,
          ],
        },
      },
      data: { status: EmploymentStatus.RESIGNED },
    });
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
        workStart: working?.startTime ?? hours?.workStart ?? '08:00',
        workEnd: working?.endTime ?? hours?.workEnd ?? '17:00',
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
