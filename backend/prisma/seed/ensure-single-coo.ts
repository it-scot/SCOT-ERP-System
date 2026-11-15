import { EmploymentStatus, PrismaClient, Role } from '@prisma/client';
import { ACTIVE_EMPLOYMENT_STATUSES } from '../../src/common/role-limits';

/** Canonical seeded COO — always preferred when present. */
export const CANONICAL_COO_EMAIL = 'coo@scot.lk';

/**
 * Role Limits allow only one active COO. Soft-delete (RESIGNED) any extras.
 * Prefer `coo@scot.lk`; otherwise keep the oldest active COO.
 */
export async function ensureSingleActiveCoo(
  prisma: PrismaClient,
): Promise<void> {
  const activeCoos = await prisma.user.findMany({
    where: {
      role: Role.COO,
      isSystemAdmin: false,
      status: { in: [...ACTIVE_EMPLOYMENT_STATUSES] },
    },
    select: { id: true, email: true, fullName: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  });

  if (activeCoos.length <= 1) {
    if (activeCoos.length === 1) {
      console.log(
        `Active COO: ${activeCoos[0].email} (${activeCoos[0].fullName}).`,
      );
    } else {
      console.log('No active COO found.');
    }
    return;
  }

  const preferred =
    activeCoos.find((user) => user.email === CANONICAL_COO_EMAIL) ??
    activeCoos[0];

  const extras = activeCoos.filter((user) => user.id !== preferred.id);
  const result = await prisma.user.updateMany({
    where: { id: { in: extras.map((user) => user.id) } },
    data: { status: EmploymentStatus.RESIGNED },
  });

  console.log(
    `Kept active COO: ${preferred.email}. Soft-deleted ${result.count} extra COO(s): ${extras
      .map((user) => user.email)
      .join(', ')}.`,
  );
}
