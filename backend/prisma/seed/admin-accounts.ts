import {
  EmploymentStatus,
  Prisma,
  PrismaClient,
  Role,
  StaffType,
} from '@prisma/client';

type SystemAdminSeed = {
  email: string;
  role: Role;
  fullName: string;
  firstName: string;
  lastName: string;
};

/**
 * Administrator accounts only (not staff).
 * Login: hr@scot.lk → HR, it@scot.lk → DI, admin@scot.lk → Admin & Logistics.
 */
const SYSTEM_ADMINS: SystemAdminSeed[] = [
  {
    email: 'hr@scot.lk',
    role: Role.HR,
    fullName: 'HR Administrator',
    firstName: 'HR',
    lastName: 'Administrator',
  },
  {
    email: 'it@scot.lk',
    role: Role.DI,
    fullName: 'DI Administrator',
    firstName: 'DI',
    lastName: 'Administrator',
  },
  {
    email: 'admin@scot.lk',
    role: Role.ADMIN_LOGISTICS,
    fullName: 'Admin & Logistics',
    firstName: 'Admin',
    lastName: 'Logistics',
  },
];

const RESERVED_ADMIN_EMAILS = [
  'hr@scot.lk',
  'it@scot.lk',
  'admin@scot.lk',
  'di@scot.lk',
] as const;

/**
 * Staff-stripped profile for system admins.
 * `isSystemAdmin` is set separately via SQL so this stays compatible even when
 * the local TypeScript server is still on an older Prisma Client.
 */
function systemAdminBaseFields(
  overrides: Partial<{
    email: string;
    role: Role;
    fullName: string;
    firstName: string;
    lastName: string;
    status: EmploymentStatus;
    shiftId: string | null;
  }> = {},
): Prisma.UserUncheckedCreateInput {
  return {
    email: overrides.email ?? 'unused@scot.lk',
    role: overrides.role ?? Role.HR,
    fullName: overrides.fullName ?? 'Administrator',
    firstName: overrides.firstName ?? 'Admin',
    lastName: overrides.lastName ?? 'Administrator',
    personalEmail: null,
    employeeId: null,
    title: null,
    nic: null,
    dateOfBirth: null,
    maritalStatus: null,
    gender: null,
    phone: null,
    address: null,
    emergencyContactName: null,
    emergencyContactRelationship: null,
    emergencyContactPhone: null,
    emergencyContactAddress: null,
    staffType: StaffType.NON_ACADEMIC,
    status: overrides.status ?? EmploymentStatus.ACTIVE,
    joinedAt: null,
    probationEndDate: null,
    epfName: null,
    resignedAt: null,
    designation: null,
    departmentId: null,
    supervisorId: null,
    shiftId: overrides.shiftId ?? null,
    bio: null,
    profileImageUrl: null,
    bannerImageUrl: null,
    cvUrl: null,
    cvFileName: null,
  };
}

function toUpdate(
  create: Prisma.UserUncheckedCreateInput,
  options?: { includeEmail?: boolean },
): Prisma.UserUncheckedUpdateInput {
  if (options?.includeEmail) return { ...create };
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { email: _email, ...rest } = create;
  return rest;
}

async function markSystemAdmin(
  prisma: PrismaClient,
  email: string,
): Promise<void> {
  await prisma.$executeRaw`
    UPDATE users
    SET "isSystemAdmin" = true
    WHERE email = ${email}
  `;
}

async function migrateLegacyDiEmail(prisma: PrismaClient): Promise<void> {
  const legacy = await prisma.user.findUnique({
    where: { email: 'di@scot.lk' },
    select: { id: true },
  });
  if (!legacy) return;

  const target = await prisma.user.findUnique({
    where: { email: 'it@scot.lk' },
    select: { id: true },
  });

  if (!target) {
    await prisma.user.update({
      where: { email: 'di@scot.lk' },
      data: toUpdate(
        systemAdminBaseFields({
          email: 'it@scot.lk',
          role: Role.DI,
          fullName: 'DI Administrator',
          firstName: 'DI',
          lastName: 'Administrator',
        }),
        { includeEmail: true },
      ),
    });
    await markSystemAdmin(prisma, 'it@scot.lk');
    console.log('Migrated di@scot.lk → it@scot.lk (DI system admin).');
    return;
  }

  // Both exist: strip legacy and soft-delete so it never appears as staff.
  await prisma.user.update({
    where: { email: 'di@scot.lk' },
    data: toUpdate(
      systemAdminBaseFields({
        role: Role.DI,
        fullName: 'DI Administrator (legacy)',
        firstName: 'DI',
        lastName: 'Administrator',
        status: EmploymentStatus.RESIGNED,
      }),
    ),
  });
  await markSystemAdmin(prisma, 'di@scot.lk');
  console.log('Soft-deleted legacy di@scot.lk (it@scot.lk already exists).');
}

export async function seedAdminAccounts(
  prisma: PrismaClient,
  shiftIds?: { nonAcademicDefaultId: string },
): Promise<void> {
  await migrateLegacyDiEmail(prisma);

  const defaultShiftId = shiftIds?.nonAcademicDefaultId ?? null;

  for (const admin of SYSTEM_ADMINS) {
    const create = systemAdminBaseFields({ ...admin, shiftId: defaultShiftId });
    await prisma.user.upsert({
      where: { email: admin.email },
      update: toUpdate(create),
      create,
    });
    await markSystemAdmin(prisma, admin.email);

    // Drop staff-only related rows so these are login accounts, not employees.
    const saved = await prisma.user.findUnique({
      where: { email: admin.email },
      select: { id: true },
    });
    if (!saved) continue;

    await prisma.workSchedule.deleteMany({
      where: { userId: saved.id },
    });
    await prisma.leaveBalance.deleteMany({
      where: { userId: saved.id },
    });
    await prisma.compOffBalance.deleteMany({
      where: { userId: saved.id },
    });
    await prisma.employeePersonalInfo.deleteMany({
      where: { userId: saved.id },
    });
    await prisma.spouse.deleteMany({
      where: { userId: saved.id },
    });
    await prisma.child.deleteMany({
      where: { userId: saved.id },
    });
    await prisma.secondaryRole.deleteMany({
      where: { userId: saved.id },
    });
  }

  // Any other reserved emails that somehow exist as staff → force system-admin strip / resign.
  for (const email of RESERVED_ADMIN_EMAILS) {
    if (SYSTEM_ADMINS.some((a) => a.email === email)) continue;
    const extra = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (!extra) continue;
    await prisma.user.update({
      where: { email },
      data: toUpdate(
        systemAdminBaseFields({
          fullName: 'Reserved Administrator',
          firstName: 'Reserved',
          lastName: 'Administrator',
          status: EmploymentStatus.RESIGNED,
        }),
      ),
    });
    await markSystemAdmin(prisma, email);
  }

  console.log(
    'Seeded system admin accounts (hr@scot.lk, it@scot.lk, admin@scot.lk) — not staff.',
  );
}
