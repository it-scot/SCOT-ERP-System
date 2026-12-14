import { PrismaClient } from '@prisma/client';
import { buildWorkSchedulesFromShift } from '../../src/hr/work-schedule.util';

/** Align every staff work_schedules row with the assigned Shift hours/offDays. */
export async function syncAllWorkSchedulesFromShifts(
  prisma: PrismaClient,
): Promise<number> {
  const shifts = await prisma.shift.findMany({
    select: { id: true, startTime: true, endTime: true, offDays: true },
  });

  let usersSynced = 0;
  for (const shift of shifts) {
    const schedules = buildWorkSchedulesFromShift(shift);
    const users = await prisma.user.findMany({
      where: { shiftId: shift.id, isSystemAdmin: false },
      select: { id: true },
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
    }
  }

  return usersSynced;
}
