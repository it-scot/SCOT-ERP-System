import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import {
  pgPoolConfig,
  readDatabaseSchema,
} from '../../src/config/database-url';

const connectionString =
  process.env.DATABASE_URL ??
  'postgresql://scot:scot123@localhost:5432/scot_erp?schema=public';

const adapter = new PrismaPg(pgPoolConfig(connectionString), {
  schema: readDatabaseSchema(connectionString),
});

export const prisma = new PrismaClient({ adapter });
