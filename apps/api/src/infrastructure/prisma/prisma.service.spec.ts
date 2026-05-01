import { Test } from '@nestjs/testing';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { PrismaService } from './prisma.service';

describe('PrismaService', () => {
  let service: PrismaService;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [PrismaService],
    }).compile();

    service = module.get<PrismaService>(PrismaService);
  });

  afterEach(async () => {
    await service.$disconnect();
  });

  it('is defined', () => {
    expect(service).toBeDefined();
  });

  it('healthCheck returns true when DB is reachable', async () => {
    await service.$connect();
    const ok = await service.healthCheck();
    expect(ok).toBe(true);
  });
});
