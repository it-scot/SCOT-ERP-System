/**
 * Prisma seed entry — `npx prisma db seed`
 *
 * Default: departments + system admin accounts (hr@ / it@ / admin@scot.lk)
 * Optional: set SEED_TEST_USERS=1 to also seed demo staff + sample data
 */
/// <reference types="node" />
import { seedAdminAccounts } from './admin-accounts';
import { seedBookings } from './bookings';
import { prisma } from './client';
import { seedDepartments } from './departments';
import { seedDesignations } from './designations';
import { ensureSingleActiveCoo } from './ensure-single-coo';
import { seedRoleLimits } from './role-limits';
import { seedShifts } from './shifts';
import { syncAllWorkSchedulesFromShifts } from './sync-work-schedules';
import { seedTestUsers } from './test-users';

async function main(): Promise<void> {
  await seedDepartments(prisma);
  await seedDesignations(prisma);
  await seedRoleLimits(prisma);
  const shiftIds = await seedShifts(prisma);
  await seedAdminAccounts(prisma, shiftIds);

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

  await seedBookings(prisma);

  const seedTest =
    process.env.SEED_TEST_USERS === '1' ||
    process.env.SEED_TEST_USERS === 'true';

  if (seedTest) {
    const dbUrl = (process.env.DATABASE_URL ?? '').toLowerCase();
    const isLocalDb =
      dbUrl.includes('localhost') ||
      dbUrl.includes('127.0.0.1') ||
      dbUrl.includes('@postgres:') ||
      dbUrl.includes('@db:');
    if (
      process.env.NODE_ENV === 'production' ||
      (!isLocalDb && process.env.ALLOW_REMOTE_TEST_SEED !== '1')
    ) {
      throw new Error(
        'Refusing to run SEED_TEST_USERS against production or a non-local database (it wipes attendance & leave history).',
      );
    }
    await seedTestUsers(prisma, shiftIds);
  } else {
    console.log(
      'Skipped test users (set SEED_TEST_USERS=1 to include demo staff + sample data).',
    );
  }

  const synced = await syncAllWorkSchedulesFromShifts(prisma);
  console.log(`Synced work schedules from assigned shifts for ${synced} staff`);

  // Role Limits: only one active COO (prefer coo@scot.lk; resign extras).
  await ensureSingleActiveCoo(prisma);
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
