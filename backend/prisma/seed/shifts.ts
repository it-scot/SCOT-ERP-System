import { PrismaClient, ShiftStaffType, StaffType } from '@prisma/client';

/** Stable seed names — upserted by name. */
export const DEFAULT_SHIFTS = [
  {
    name: 'Non-Academic 1',
    startTime: '08:00',
    endTime: '17:00',
    offDays: [6, 7], // Sat, Sun
    staffType: ShiftStaffType.NON_ACADEMIC,
  },
  {
    name: 'Non-Academic 2',
    startTime: '08:30',
    endTime: '17:30',
    offDays: [6, 7],
    staffType: ShiftStaffType.NON_ACADEMIC,
  },
  {
    name: 'Academic 1',
    startTime: '08:00',
    endTime: '17:00',
    offDays: [2, 3], // Tue, Wed
    staffType: ShiftStaffType.ACADEMIC,
  },
  {
    name: 'Academic 2',
    startTime: '08:30',
    endTime: '17:30',
    offDays: [2, 3],
    staffType: ShiftStaffType.ACADEMIC,
  },
] as const;

/** Old seed names → current names. Applied in place so assigned staff keep their shift. */
const LEGACY_SHIFT_RENAMES: ReadonlyArray<readonly [string, string]> = [
  ['Standard 8-5', 'Non-Academic 1'],
  ['Standard 8:30-5:30', 'Non-Academic 2'],
  ['Non-Academic 8-5', 'Non-Academic 1'],
  ['Non-Academic 8:30-5:30', 'Non-Academic 2'],
  ['Academic 8-5', 'Academic 1'],
  ['Academic 8:30-5:30', 'Academic 2'],
];

export async function seedShifts(prisma: PrismaClient): Promise<{
  academicDefaultId: string;
  nonAcademicDefaultId: string;
}> {
  // Rename legacy "Standard ..." shift rows in place so existing staff keep their shiftId.
  for (const [oldName, newName] of LEGACY_SHIFT_RENAMES) {
    const legacy = await prisma.shift.findUnique({ where: { name: oldName }, select: { id: true } });
    if (!legacy) continue;
    const target = await prisma.shift.findUnique({ where: { name: newName }, select: { id: true } });
    if (!target) {
      await prisma.shift.update({ where: { id: legacy.id }, data: { name: newName } });
    } else {
      await prisma.user.updateMany({ where: { shiftId: legacy.id }, data: { shiftId: target.id } });
      await prisma.shift.delete({ where: { id: legacy.id } });
    }
  }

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

  const nonAcademicDefaultId = byName.get('Non-Academic 1');
  const academicDefaultId = byName.get('Academic 2');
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
