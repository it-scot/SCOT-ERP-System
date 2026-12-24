import { Role, type PrismaClient } from '@prisma/client';
import { ACTIVE_EMPLOYMENT_STATUSES } from './role-limits';

type Db = Pick<PrismaClient, 'user'>;

/** Roles that report to the department HOD (not COO / not themselves as HOD). */
export function reportsToDepartmentHod(role: Role) {
  return role !== Role.HOD && role !== Role.COO;
}

export async function findActiveDepartmentHodId(
  db: Db,
  departmentId: string | null | undefined,
  excludeUserId?: string,
): Promise<string | null> {
  if (!departmentId) return null;
  const hod = await db.user.findFirst({
    where: {
      departmentId,
      role: Role.HOD,
      isSystemAdmin: false,
      status: { in: ACTIVE_EMPLOYMENT_STATUSES },
      ...(excludeUserId ? { id: { not: excludeUserId } } : {}),
    },
    select: { id: true },
    orderBy: { createdAt: 'asc' },
  });
  return hod?.id ?? null;
}

/**
 * Link active non-HOD staff in a department to that department's HOD
 * when they have no supervisor yet (import / create heal path).
 */
export async function linkUnassignedStaffToDepartmentHod(
  db: Db,
  departmentId: string,
  hodUserId: string,
) {
  await db.user.updateMany({
    where: {
      departmentId,
      id: { not: hodUserId },
      role: { notIn: [Role.HOD, Role.COO] },
      isSystemAdmin: false,
      status: { in: ACTIVE_EMPLOYMENT_STATUSES },
      OR: [
        { supervisorId: null },
        {
          supervisor: {
            status: { notIn: ACTIVE_EMPLOYMENT_STATUSES },
          },
        },
      ],
    },
    data: { supervisorId: hodUserId },
  });
}

/** For every active HOD, attach department staff that still have no supervisor. */
export async function syncAllDepartmentSupervisorLinks(db: Db) {
  const hods = await db.user.findMany({
    where: {
      role: Role.HOD,
      isSystemAdmin: false,
      departmentId: { not: null },
      status: { in: ACTIVE_EMPLOYMENT_STATUSES },
    },
    select: { id: true, departmentId: true },
    orderBy: { createdAt: 'asc' },
  });

  // First HOD per department wins if duplicates exist.
  const seen = new Set<string>();
  for (const hod of hods) {
    if (!hod.departmentId || seen.has(hod.departmentId)) continue;
    seen.add(hod.departmentId);
    await linkUnassignedStaffToDepartmentHod(db, hod.departmentId, hod.id);
  }
}
