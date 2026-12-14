/**
 * One-shot: rewrite every staff member's work_schedules from their assigned Shift.
 * Usage (from backend/): node scripts/sync-work-schedules-from-shifts.mjs
 */
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const adapter = new PrismaPg({
  connectionString:
    process.env.DATABASE_URL ??
    'postgresql://scot:scot123@localhost:5432/scot_erp?schema=public',
});
const prisma = new PrismaClient({ adapter });

function buildWorkSchedulesFromShift(shift) {
  const off = new Set(shift.offDays);
  return [1, 2, 3, 4, 5, 6, 7].map((dayOfWeek) => ({
    dayOfWeek,
    startTime: shift.startTime,
    endTime: shift.endTime,
    isWorking: !off.has(dayOfWeek),
  }));
}

async function main() {
  const shifts = await prisma.shift.findMany({
    select: { id: true, name: true, startTime: true, endTime: true, offDays: true },
  });

  let usersSynced = 0;
  for (const shift of shifts) {
    const schedules = buildWorkSchedulesFromShift(shift);
    const users = await prisma.user.findMany({
      where: { shiftId: shift.id, isSystemAdmin: false },
      select: { id: true, email: true, fullName: true },
    });

    for (const user of users) {
      for (const schedule of schedules) {
        await prisma.workSchedule.upsert({
          where: {
            userId_dayOfWeek: {
              userId: user.id,
              dayOfWeek: schedule.dayOfWeek,
            },
          },
          update: {
            startTime: schedule.startTime,
            endTime: schedule.endTime,
            isWorking: schedule.isWorking,
          },
          create: { userId: user.id, ...schedule },
        });
      }
      usersSynced += 1;
      console.log(
        `Synced ${user.fullName} (${user.email}) → ${shift.name} ${shift.startTime}-${shift.endTime}`,
      );
    }
  }

  console.log(`Done. Synced schedules for ${usersSynced} staff across ${shifts.length} shifts.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
