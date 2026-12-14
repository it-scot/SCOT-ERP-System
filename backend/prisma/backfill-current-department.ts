import { PrismaPg } from '@prisma/adapter-pg';
import {
  AssetCategory,
  AssetManagedBy,
  PrismaClient,
} from '@prisma/client';

const adapter = new PrismaPg({
  connectionString:
    'postgresql://scot:scot123@localhost:5432/scot_erp?schema=public',
});
const prisma = new PrismaClient({ adapter });

async function main() {
  const diDept = await prisma.department.findFirst({
    where: { OR: [{ code: 'DI' }, { name: 'Digital Infrastructure' }] },
    select: { id: true },
  });
  const adminDept = await prisma.department.findFirst({
    where: { OR: [{ code: 'ADM-LOG' }, { name: 'Admin & Logistics' }] },
    select: { id: true },
  });
  if (!diDept || !adminDept) {
    throw new Error('Stock departments missing (DI / ADM-LOG)');
  }

  const assets = await prisma.asset.findMany({
    select: {
      id: true,
      category: true,
      managedBy: true,
      currentDepartmentId: true,
      assignments: {
        where: { returnedAt: null },
        take: 1,
        select: {
          departmentId: true,
          user: { select: { departmentId: true } },
        },
      },
    },
  });

  let updated = 0;
  for (const asset of assets) {
    const active = asset.assignments[0];
    let nextId: string | null = null;
    if (active) {
      nextId = active.departmentId ?? active.user?.departmentId ?? null;
    }
    if (!nextId) {
      nextId =
        asset.category === AssetCategory.IT ||
        asset.managedBy === AssetManagedBy.DI
          ? diDept.id
          : adminDept.id;
    }
    if (asset.currentDepartmentId === nextId) continue;
    await prisma.asset.update({
      where: { id: asset.id },
      data: { currentDepartmentId: nextId },
    });
    updated += 1;
  }

  console.log(
    JSON.stringify({
      assets: assets.length,
      updated,
      di: diDept.id,
      admin: adminDept.id,
    }),
  );
}

main()
  .catch((error) => {
    console.error(error);
    throw error;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
