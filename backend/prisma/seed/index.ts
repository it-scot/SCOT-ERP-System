/**
 * Prisma seed entry — `npx prisma db seed`
 *
 * Default: departments + system admin accounts (hr@ / it@ / admin@scot.lk)
 * Optional: set SEED_TEST_USERS=1 to also seed demo staff + sample data
 */
/// <reference types="node" />
import { seedAdminAccounts } from './admin-accounts';
import { seedClassroomBookings } from './classroom-bookings';
import { seedClassroomRooms } from './classroom-rooms';
import { prisma } from './client';
import { seedDepartments } from './departments';
import { seedDesignations } from './designations';
import { ensureSingleActiveCoo } from './ensure-single-coo';
import { seedRoleLimits } from './role-limits';
import { seedTestUsers } from './test-users';

async function main(): Promise<void> {
  await seedDepartments(prisma);
  await seedDesignations(prisma);
  await seedRoleLimits(prisma);
  await seedAdminAccounts(prisma);
  await seedClassroomRooms(prisma);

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

  const seedTest =
    process.env.SEED_TEST_USERS === '1' ||
    process.env.SEED_TEST_USERS === 'true';

  if (seedTest) {
    await seedTestUsers(prisma);
  } else {
    console.log(
      'Skipped test users (set SEED_TEST_USERS=1 to include demo staff + sample data).',
    );
  }

  // Sample classroom bookings need department-linked staff (demo users or prior seed).
  await seedClassroomBookings(prisma);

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
