import { PrismaClient } from '@prisma/client';
import { DEFAULT_ROLE_LIMITS } from '../../src/common/role-limits';

export async function seedRoleLimits(prisma: PrismaClient): Promise<void> {
  for (const row of DEFAULT_ROLE_LIMITS) {
    await prisma.roleLimit.upsert({
      where: { role: row.role },
      update: {},
      create: {
        role: row.role,
        maxCount: row.maxCount,
      },
    });
  }
  console.log(`Seeded ${DEFAULT_ROLE_LIMITS.length} role limits.`);
}
