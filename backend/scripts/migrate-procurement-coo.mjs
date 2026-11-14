import 'dotenv/config';
import { PrismaClient, ProcurementStatus } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const result = await prisma.procurementRequest.updateMany({
  where: { status: ProcurementStatus.VERIFIED_BY_DI },
  data: { status: ProcurementStatus.PENDING_COO },
});

console.log(`Migrated ${result.count} request(s) VERIFIED_BY_DI → PENDING_COO`);
await prisma.$disconnect();
