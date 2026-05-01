import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { RedisService } from './redis.service';

describe('RedisService', () => {
  let service: RedisService;

  beforeAll(async () => {
    service = new RedisService();
    await service.onModuleInit();
  });

  afterAll(async () => {
    await service.onModuleDestroy();
  });

  it('set and get a key', async () => {
    await service.client.set('test:key', 'hello', 'EX', 10);
    const value = await service.client.get('test:key');
    expect(value).toBe('hello');
    await service.client.del('test:key');
  });

  it('healthCheck returns true', async () => {
    const ok = await service.healthCheck();
    expect(ok).toBe(true);
  });
});
