import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { PrismaService } from '../prisma/prisma.service';

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @SkipThrottle()
  async check() {
    const started = Date.now();
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return {
        status: 'ok',
        database: 'up',
        uptimeSeconds: Math.round(process.uptime()),
        checkedAt: new Date().toISOString(),
        latencyMs: Date.now() - started,
      };
    } catch {
      throw new ServiceUnavailableException({
        status: 'error',
        database: 'down',
        checkedAt: new Date().toISOString(),
        latencyMs: Date.now() - started,
      });
    }
  }
}
