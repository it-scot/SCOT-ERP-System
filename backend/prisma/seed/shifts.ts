import { PrismaClient, ShiftStaffType, StaffType } from '@prisma/client';

/** Stable seed names — upserted by name. */
export const DEFAULT_SHIFTS = [
  {
    name: 'Standard 8-5',
    startTime: '08:00',
    endTime: '17:00',
    offDays: [6, 7], // Sat, Sun
    staffType: ShiftStaffType.NON_ACADEMIC,
  },
  {
    name: 'Standard 8:30-5:30',
    startTime: '08:30',
    endTime: '17:30',
    offDays: [6, 7],
    staffType: ShiftStaffType.NON_ACADEMIC,
  },
  {
    name: 'Academic 8-5',
    startTime: '08:00',
    endTime: '17:00',
    offDays: [2, 3], // Tue, Wed
    staffType: ShiftStaffType.ACADEMIC,
  },
  {
    name: 'Academic 8:30-5:30',
    startTime: '08:30',
    endTime: '17:30',
    offDays: [2, 3],
    staffType: ShiftStaffType.ACADEMIC,
  },
] as const;

export async function seedShifts(prisma: PrismaClient): Promise<{
  academicDefaultId: string;
  nonAcademicDefaultId: string;
}> {
  const byName = new Map<string, string>();

  for (const shift of DEFAULT_SHIFTS) {
    const row = await prisma.shift.upsert({
      where: { name: shift.name },
      update: {
        startTime: shift.startTime,
        endTime: shift.endTime,
        offDays: [...shift.offDays],
        staffType: shift.staffType,
        isActive: true,
      },
      create: {
        name: shift.name,
        startTime: shift.startTime,
        endTime: shift.endTime,
        offDays: [...shift.offDays],
        staffType: shift.staffType,
        isActive: true,
      },
      select: { id: true, name: true },
    });
    byName.set(row.name, row.id);
  }

  const nonAcademicDefaultId = byName.get('Standard 8-5');
  const academicDefaultId = byName.get('Academic 8:30-5:30');
  if (!nonAcademicDefaultId || !academicDefaultId) {
    throw new Error('Default shifts failed to seed');
  }

  // Assign defaults to any user still missing a shift (staff + system admins).
  const unassigned = await prisma.user.findMany({
    where: { shiftId: null },
    select: { id: true, staffType: true },
  });

  for (const user of unassigned) {
    const shiftId =
      user.staffType === StaffType.ACADEMIC
        ? academicDefaultId
        : nonAcademicDefaultId;
    await prisma.user.update({
      where: { id: user.id },
      data: { shiftId },
    });
  }

  console.log(
    `Shifts: ${DEFAULT_SHIFTS.length} defaults (assigned ${unassigned.length} users without a shift)`,
  );

  return { academicDefaultId, nonAcademicDefaultId };
}

export function defaultShiftIdForStaffType(
  staffType: StaffType,
  ids: { academicDefaultId: string; nonAcademicDefaultId: string },
): string {
  return staffType === StaffType.ACADEMIC
    ? ids.academicDefaultId
    : ids.nonAcademicDefaultId;
}
