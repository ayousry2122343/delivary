import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { SMS_ADAPTER } from '../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../src/modules/auth/sms/mock-sms.adapter';

process.env.THROTTLER_DISABLED = '1';

describe('Corporate Departments (e2e)', () => {
  let app: INestApplication;
  let slug: string;
  let adminToken: string;
  let accountId: string;
  let deptId: string;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET ??= 'change_me_in_prod_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_REFRESH_SECRET ??= 'change_me_too_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_ACCESS_TTL ??= '900';
    process.env.JWT_REFRESH_TTL ??= '2592000';

    const mockSms = new MockSmsAdapter();
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SMS_ADAPTER).useValue(mockSms).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    app.useGlobalFilters(new AllExceptionsFilter());
    app.setGlobalPrefix('api/v1', { exclude: ['/'] });
    await app.init();

    slug = `corp-dept-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({ slug, companyName: 'Corp Dept Test', adminEmail: `admin+${slug}@test.io`, adminPassword: 'StrongPass123' })
      .expect(201);
    adminToken = signupRes.body.data.accessToken;

    const acctRes = await request(app.getHttpServer())
      .post('/api/v1/corporate/accounts')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Dept Test Corp', billingEmail: 'billing@dept.com', contactPerson: 'Jane', contactEmail: 'jane@dept.com' })
      .expect(201);
    accountId = acctRes.body.data.id;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('POST /corporate/accounts/:id/departments — creates department', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/corporate/accounts/${accountId}/departments`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Engineering', code: 'ENG', monthlyBudget: 10000 })
      .expect(201);

    expect(res.body.data).toMatchObject({ name: 'Engineering', code: 'ENG', isActive: true });
    expect(res.body.data.monthlyBudget).toBe(10000);
    deptId = res.body.data.id;
  });

  it('GET /corporate/accounts/:id/departments — lists departments', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/corporate/accounts/${accountId}/departments`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBe(1);
    expect(res.body.data[0].code).toBe('ENG');
  });

  it('PATCH /corporate/accounts/:id/departments/:deptId — updates department', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/corporate/accounts/${accountId}/departments/${deptId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Engineering Team', monthlyBudget: 15000 })
      .expect(200);

    expect(res.body.data.name).toBe('Engineering Team');
    expect(res.body.data.monthlyBudget).toBe(15000);
  });

  it('POST — duplicate code returns conflict', async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/corporate/accounts/${accountId}/departments`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Engineering Dupe', code: 'ENG' })
      .expect(409);
  });

  it('DELETE /corporate/accounts/:id/departments/:deptId — deactivates department', async () => {
    const res = await request(app.getHttpServer())
      .delete(`/api/v1/corporate/accounts/${accountId}/departments/${deptId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.isActive).toBe(false);
  });

  it('GET — deactivated department still appears in list', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/corporate/accounts/${accountId}/departments`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBe(1);
    expect(res.body.data[0].isActive).toBe(false);
  });
});
