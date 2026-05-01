import { Test, TestingModule } from '@nestjs/testing';
import { describe, it, expect, beforeEach } from 'vitest';
import { AppController } from './app.controller';
import { AppService } from './app.service';

describe('AppController', () => {
  let controller: AppController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService],
    }).compile();

    controller = module.get<AppController>(AppController);
  });

  describe('getInfo', () => {
    it('returns service info with name and version', () => {
      const result = controller.getInfo();
      expect(result).toEqual({
        name: 'delivary-api',
        version: expect.any(String),
        env: expect.any(String),
      });
    });
  });
});
