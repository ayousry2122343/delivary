import { Test } from '@nestjs/testing';
import { TerminusModule, HealthCheckService, PrismaHealthIndicator } from '@nestjs/terminus';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { HealthController } from './health.controller';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

describe('HealthController', () => {
  let controller: HealthController;
  let healthService: HealthCheckService;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      imports: [TerminusModule],
      controllers: [HealthController],
      providers: [
        {
          provide: PrismaService,
          useValue: { healthCheck: vi.fn().mockResolvedValue(true) },
        },
      ],
    }).compile();

    controller = module.get(HealthController);
    healthService = module.get(HealthCheckService);
  });

  it('check returns ok status when DB healthy', async () => {
    const result = await controller.check();
    expect(result.status).toBe('ok');
    expect(result.info).toHaveProperty('database');
  });
});
