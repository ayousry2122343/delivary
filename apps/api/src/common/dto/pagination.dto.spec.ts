import { describe, it, expect } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PaginationDto, buildPageMeta } from './pagination.dto';

describe('PaginationDto', () => {
  it('applies defaults when no query is given', async () => {
    const dto = plainToInstance(PaginationDto, {});
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
    expect(dto.page ?? 1).toBe(1);
    expect(dto.limit ?? 20).toBe(20);
  });

  it('parses string query params to numbers', async () => {
    const dto = plainToInstance(PaginationDto, { page: '3', limit: '50' });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
    expect(dto.page).toBe(3);
    expect(dto.limit).toBe(50);
  });

  it('rejects limit greater than 100', async () => {
    const dto = plainToInstance(PaginationDto, { page: 1, limit: 500 });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('rejects page less than 1', async () => {
    const dto = plainToInstance(PaginationDto, { page: 0, limit: 10 });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('computes offset correctly', () => {
    const dto = plainToInstance(PaginationDto, { page: 3, limit: 20 });
    expect(dto.offset).toBe(40);
  });

  it('offset uses defaults when page/limit are undefined', () => {
    const dto = plainToInstance(PaginationDto, {});
    expect(dto.offset).toBe(0);
  });
});

describe('buildPageMeta', () => {
  it('computes totalPages with ceiling', () => {
    const dto = plainToInstance(PaginationDto, { page: 1, limit: 10 });
    const meta = buildPageMeta(25, dto);
    expect(meta).toEqual({ page: 1, limit: 10, total: 25, totalPages: 3 });
  });

  it('returns at least 1 totalPages even when total is 0', () => {
    const dto = plainToInstance(PaginationDto, { page: 1, limit: 10 });
    const meta = buildPageMeta(0, dto);
    expect(meta.totalPages).toBe(1);
  });
});
