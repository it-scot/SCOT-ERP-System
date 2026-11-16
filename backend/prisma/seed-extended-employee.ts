import { Gender, PrismaClient } from '@prisma/client';

type ExtendedSeed = {
  email: string;
  epfName: string;
  designation: string;
  personalInfo: {
    passportNumber: string;
    permanentAddress: string;
    temporaryAddress: string;
    landline: string;
    personalMobile1: string;
    personalMobile2: string;
    personalEmail: string;
    medicalConditions: string;
    allergies: string;
    doctorName: string;
    doctorPhone: string;
    bankName: string;
    bankAccountNumber: string;
    bankBranch: string;
  };
  spouse?: {
    name: string;
    nic: string;
    dateOfBirth: Date;
    workplace: string;
    designation: string;
    workplaceAddress: string;
    mobile: string;
    relationship: string;
  };
  children?: Array<{
    name: string;
    dateOfBirth: Date;
    gender: Gender;
    order: number;
  }>;
  secondaryRole: {
    role: string;
    effectiveDate: Date;
    endDate?: Date | null;
  };
};

/** Sample extended profile data for demo staff (Kasun, Nimal, Tharushi). */
const EXTENDED_PROFILES: ExtendedSeed[] = [
  {
    email: 'kasun.rathnayake@scot.lk',
    epfName: 'RATHNAYAKE Mudiyanselage Kasun',
    designation: 'Lecturer — Mechanical Engineering',
    personalInfo: {
      passportNumber: 'N7123456',
      permanentAddress: '19 Peradeniya Road, Kandy',
      temporaryAddress: 'ME Staff Quarters, SCOT Campus',
      landline: '+94 81 222 3344',
      personalMobile1: '+94 71 234 5611',
      personalMobile2: '+94 77 888 1167',
      personalEmail: 'kasun.rath@gmail.com',
      medicalConditions: 'None reported',
      allergies: 'Penicillin',
      doctorName: 'Dr. Anura Jayasinghe',
      doctorPhone: '+94 81 555 2211',
      bankName: 'Bank of Ceylon',
      bankAccountNumber: '8001234567',
      bankBranch: 'Kandy',
    },
    secondaryRole: {
      role: 'Robotics Club Mentor',
      effectiveDate: new Date('2023-03-01'),
      endDate: null,
    },
  },
  {
    email: 'hod.test@scot.lk',
    epfName: 'SENANAYAKE Nimal',
    designation: 'Head of Mechanical Engineering',
    personalInfo: {
      passportNumber: 'N1987456',
      permanentAddress: '12 Gregory Road, Colombo 07',
      temporaryAddress: '12 Gregory Road, Colombo 07',
      landline: '+94 11 267 8841',
      personalMobile1: '+94 77 123 4541',
      personalMobile2: '+94 71 999 0041',
      personalEmail: 'nimal.senanayake@gmail.com',
      medicalConditions: 'Mild hypertension (controlled)',
      allergies: 'None',
      doctorName: 'Dr. Chamari Perera',
      doctorPhone: '+94 11 555 3341',
      bankName: 'Commercial Bank',
      bankAccountNumber: '8001987456',
      bankBranch: 'Colombo 07',
    },
    spouse: {
      name: 'Kumari Senanayake',
      nic: '198256789012',
      dateOfBirth: new Date('1982-11-03'),
      workplace: 'Ministry of Education',
      designation: 'Education Officer',
      workplaceAddress: 'Isurupaya, Battaramulla',
      mobile: '+94 77 555 1241',
      relationship: 'Spouse',
    },
    children: [
      {
        name: 'Tharindu Senanayake',
        dateOfBirth: new Date('2008-04-12'),
        gender: Gender.MALE,
        order: 1,
      },
      {
        name: 'Nethmi Senanayake',
        dateOfBirth: new Date('2012-09-21'),
        gender: Gender.FEMALE,
        order: 2,
      },
    ],
    secondaryRole: {
      role: 'Campus Health & Safety Committee Member',
      effectiveDate: new Date('2020-01-15'),
      endDate: null,
    },
  },
  {
    email: 'tharushi.gunasekara@scot.lk',
    epfName: 'GUNASEKARA Tharushi',
    designation: 'Head of Business Studies',
    personalInfo: {
      passportNumber: 'N1991567',
      permanentAddress: '5A Nawala Road, Rajagiriya',
      temporaryAddress: '5A Nawala Road, Rajagiriya',
      landline: '+94 11 288 7720',
      personalMobile1: '+94 76 345 6720',
      personalMobile2: '+94 71 444 2020',
      personalEmail: 'tharushi.g@hotmail.com',
      medicalConditions: 'None',
      allergies: 'Seafood',
      doctorName: 'Dr. Ruvini Silva',
      doctorPhone: '+94 11 555 7720',
      bankName: 'Hatton National Bank',
      bankAccountNumber: '069201234567',
      bankBranch: 'Rajagiriya',
    },
    spouse: {
      name: 'Pradeep Gunasekara',
      nic: '198867890123',
      dateOfBirth: new Date('1988-03-14'),
      workplace: 'Dialog Axiata',
      designation: 'Senior Manager — Enterprise Sales',
      workplaceAddress: 'Dialog HQ, Union Place, Colombo 02',
      mobile: '+94 76 555 3320',
      relationship: 'Spouse',
    },
    children: [
      {
        name: 'Diyana Gunasekara',
        dateOfBirth: new Date('2018-07-08'),
        gender: Gender.FEMALE,
        order: 1,
      },
    ],
    secondaryRole: {
      role: 'Industry Visit Coordinator',
      effectiveDate: new Date('2024-02-01'),
      endDate: new Date('2026-12-31'),
    },
  },
];

export async function seedExtendedEmployeeData(
  prisma: PrismaClient,
  userIdByEmail: Record<string, string>,
): Promise<{
  usersUpdated: number;
  personalInfo: number;
  spouses: number;
  children: number;
  secondaryRoles: number;
}> {
  let usersUpdated = 0;
  let personalInfo = 0;
  let spouses = 0;
  let children = 0;
  let secondaryRoles = 0;

  for (const profile of EXTENDED_PROFILES) {
    const userId = userIdByEmail[profile.email];
    if (!userId) continue;

    await prisma.user.update({
      where: { id: userId },
      data: {
        epfName: profile.epfName,
        designation: profile.designation,
        // Active demo staff — leave resignedAt unset
        resignedAt: null,
      },
    });
    usersUpdated += 1;

    await prisma.employeePersonalInfo.upsert({
      where: { userId },
      update: { ...profile.personalInfo },
      create: { userId, ...profile.personalInfo },
    });
    personalInfo += 1;

    if (profile.spouse) {
      await prisma.spouse.upsert({
        where: { userId },
        update: { ...profile.spouse },
        create: { userId, ...profile.spouse },
      });
      spouses += 1;
    }

    if (profile.children?.length) {
      for (const child of profile.children) {
        await prisma.child.upsert({
          where: {
            userId_order: { userId, order: child.order },
          },
          update: {
            name: child.name,
            dateOfBirth: child.dateOfBirth,
            gender: child.gender,
          },
          create: {
            userId,
            name: child.name,
            dateOfBirth: child.dateOfBirth,
            gender: child.gender,
            order: child.order,
          },
        });
        children += 1;
      }
    }

    const existingRole = await prisma.secondaryRole.findFirst({
      where: { userId, role: profile.secondaryRole.role },
      select: { id: true },
    });
    if (existingRole) {
      await prisma.secondaryRole.update({
        where: { id: existingRole.id },
        data: {
          effectiveDate: profile.secondaryRole.effectiveDate,
          endDate: profile.secondaryRole.endDate ?? null,
        },
      });
    } else {
      await prisma.secondaryRole.create({
        data: {
          userId,
          role: profile.secondaryRole.role,
          effectiveDate: profile.secondaryRole.effectiveDate,
          endDate: profile.secondaryRole.endDate ?? null,
        },
      });
    }
    secondaryRoles += 1;
  }

  return { usersUpdated, personalInfo, spouses, children, secondaryRoles };
}
