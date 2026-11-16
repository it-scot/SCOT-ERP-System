import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const adapter = new PrismaPg({
  connectionString:
    process.env.DATABASE_URL ??
    'postgresql://scot:scot123@localhost:5432/scot_erp?schema=public',
});

export const prisma = new PrismaClient({ adapter });
