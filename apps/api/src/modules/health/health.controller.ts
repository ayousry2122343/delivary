import { Controller, Get } from '@nestjs/common';
import { HealthCheck, HealthCheckService } from '@nestjs/terminus';
import { ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { RedisService } from '../../infrastructure/redis/redis.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    private health: HealthCheckService,
    private prisma: PrismaService,
    private redis: RedisService,
  ) {}

  @Get()
  @HealthCheck()
  async check() {
    return this.health.check([
      async () => {
        const ok = await this.prisma.healthCheck();
        if (!ok) throw new Error('Database unreachable');
        return { database: { status: 'up' } };
      },
      async () => {
        const ok = await this.redis.healthCheck();
        if (!ok) throw new Error('Redis unreachable');
        return { redis: { status: 'up' } };
      },
    ]);
  }
}
