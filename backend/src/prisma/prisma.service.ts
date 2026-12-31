import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { pgPoolConfig, readDatabaseSchema } from '../config/database-url';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    const connectionString = process.env.DATABASE_URL?.trim();
    if (!connectionString) {
      throw new Error('Missing required environment variable: DATABASE_URL');
    }
    const logger = new Logger(PrismaService.name);
    const adapter = new PrismaPg(pgPoolConfig(connectionString), {
      schema: readDatabaseSchema(connectionString),
      onPoolError: (err) => {
        logger.error(`Primary PG pool error: ${err.message}`);
      },
      onConnectionError: (err) => {
        logger.error(`Primary PG connection error: ${err.message}`);
      },
    });
    super({ adapter });
  }

  async onModuleInit() {
    try {
      await this.$connect();
      await this.$queryRaw`SELECT 1`;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Database connection failed: ${message}`);
      throw error;
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
