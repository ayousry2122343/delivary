import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { SMS_ADAPTER } from '../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../src/modules/auth/sms/mock-sms.adapter';

process.env.THROTTLER_DISABLED = '1';

function extractCode(body: string): string {
  const match = body.match(/code is (\d{6})/);
  if (!match) throw new Error(`Could not extract OTP code from: ${body}`);
  return match[1];
}

describe('Notifications (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let customerToken: string;
  let customerId: string;
  let notificationId: string;
  let notification2Id: string;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET ??=
      'change_me_in_prod_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_REFRESH_SECRET ??=
      'change_me_too_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_ACCESS_TTL ??= '900';
    process.env.JWT_REFRESH_TTL ??= '2592000';

    mockSms = new MockSmsAdapter();
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SMS_ADAPTER)
      .useValue(mockSms)
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    app.setGlobalPrefix('api/v1', { exclude: ['/'] });
    await app.init();

    prisma = app.get(PrismaService);

    // 1. Create tenant
    slug = `notif-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Notifications Test Tenant',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    // 2. Create customer via OTP
    const phone = `+2012${Date.now().toString().slice(-8)}`;
    const otpRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/send-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ phone, countryCode: 'EG' })
      .expect(202);

    const code = extractCode(mockSms.sentMessages[mockSms.sentMessages.length - 1].body);
    const verifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/phone/verify-otp')
      .set('X-Tenant-Slug', slug)
      .set('X-Client-App', 'customer-mobile')
      .send({ challengeId: otpRes.body.data.challengeId, code })
      .expect(200);
    customerToken = verifyRes.body.data.accessToken;

    // 3. Get customer user ID
    const customer = await prisma.user.findFirst({
      where: { tenantId, role: 'CUSTOMER' },
    });
    customerId = customer!.id;
  });

  afterAll(async () => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });

    if (tenant) {
      await prisma.notification.deleteMany({ where: { tenantId } });
      await prisma.otpChallenge.deleteMany({ where: { tenantId } });
      await prisma.refreshToken.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { tenantId } });
      await prisma.tenantSubscription.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
    }

    await app.close();
  });

  it('POST /notifications/admin/send — admin sends notification → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/notifications/admin/send')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        userId: customerId,
        type: 'ORDER_STATUS',
        titleEn: 'Order Update',
        titleAr: 'تحديث الطلب',
        bodyEn: 'Your order is ready',
        bodyAr: 'طلبك جاهز',
      })
      .expect(201);

    expect(res.body.data).toMatchObject({
      id: expect.any(String),
      type: 'ORDER_STATUS',
      isRead: false,
    });

    notificationId = res.body.data.id;
  });

  it('POST /notifications/admin/send — send second notification → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/notifications/admin/send')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        userId: customerId,
        type: 'PROMOTION',
        titleEn: 'New Promo',
        titleAr: 'عرض جديد',
        bodyEn: 'Check out our deals',
        bodyAr: 'اطلع على عروضنا',
      })
      .expect(201);

    expect(res.body.data.id).toBeTruthy();
    notification2Id = res.body.data.id;
  });

  it('GET /notifications — customer lists notifications → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/notifications')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(2);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(2);
  });

  it('GET /notifications/unread-count — unread count → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/notifications/unread-count')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data.count).toBeGreaterThanOrEqual(2);
  });

  it('PATCH /notifications/:id/read — mark as read → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/notifications/${notificationId}/read`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data.isRead).toBe(true);
    expect(res.body.data.readAt).toBeTruthy();
  });

  it('GET /notifications/unread-count — count decreased → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/notifications/unread-count')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data.count).toBeGreaterThanOrEqual(1);
  });

  it('PATCH /notifications/read-all — mark all read → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch('/api/v1/notifications/read-all')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data).toHaveProperty('count');
  });

  it('DELETE /notifications/:id — delete notification → 200', async () => {
    const res = await request(app.getHttpServer())
      .delete(`/api/v1/notifications/${notification2Id}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data.success).toBe(true);
  });
});
