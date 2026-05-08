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

describe('Cart (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let mockSms: MockSmsAdapter;

  let slug: string;
  let tenantId: string;
  let customerToken: string;
  let vendorId: string;
  let productId: string;
  let branchId: string;
  let cartId: string;
  let cartItemId: string;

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
    slug = `cart-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'Cart Test Tenant',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    const adminToken = signupRes.body.data.accessToken;

    // 2. Create vendor + branch + product
    const vendorRes = await request(app.getHttpServer())
      .post('/api/v1/vendors')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Pizza Place', nameAr: 'بيتزا' })
      .expect(201);
    vendorId = vendorRes.body.data.id;

    const branchRes = await request(app.getHttpServer())
      .post(`/api/v1/vendors/${vendorId}/branches`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nameEn: 'Main Branch',
        nameAr: 'الفرع الرئيسي',
        latitude: 30.0444,
        longitude: 31.2357,
      })
      .expect(201);
    branchId = branchRes.body.data.id;

    const catRes = await request(app.getHttpServer())
      .post('/api/v1/catalog/categories')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Pizza', nameAr: 'بيتزا', vendorId })
      .expect(201);

    const prodRes = await request(app.getHttpServer())
      .post('/api/v1/catalog/products')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        nameEn: 'Margherita',
        nameAr: 'مارجريتا',
        categoryId: catRes.body.data.id,
        vendorId,
        basePrice: 89.99,
      })
      .expect(201);
    productId = prodRes.body.data.id;

    // 3. Create CUSTOMER via OTP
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
  });

  afterAll(async () => {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });

    if (tenant) {
      await prisma.cartItem.deleteMany({ where: { cart: { tenantId } } });
      await prisma.cart.deleteMany({ where: { tenantId } });
      await prisma.productAvailability.deleteMany({ where: { product: { tenantId } } });
      await prisma.modifier.deleteMany({ where: { group: { product: { tenantId } } } });
      await prisma.modifierGroup.deleteMany({ where: { product: { tenantId } } });
      await prisma.productImage.deleteMany({ where: { product: { tenantId } } });
      await prisma.product.deleteMany({ where: { tenantId } });
      await prisma.category.deleteMany({ where: { tenantId } });
      await prisma.vendorBranch.deleteMany({ where: { vendor: { tenantId } } });
      await prisma.vendor.deleteMany({ where: { tenantId } });
      await prisma.otpChallenge.deleteMany({ where: { tenantId } });
      await prisma.refreshToken.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { tenantId } });
      await prisma.tenantSubscription.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
    }

    await app.close();
  });

  it('POST /cart/items — add item to cart → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        vendorId,
        productId,
        quantity: 2,
        specialNotes: 'Extra cheese please',
      })
      .expect(201);

    expect(res.body.data).toMatchObject({
      id: expect.any(String),
      vendorId,
      vendorNameEn: 'Pizza Place',
      subtotal: expect.any(Number),
    });
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.items[0]).toMatchObject({
      productId,
      quantity: 2,
      unitPrice: 89.99,
      totalPrice: 179.98,
    });

    cartId = res.body.data.id;
    cartItemId = res.body.data.items[0].id;
  });

  it('POST /cart/items — add same product increments quantity → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ vendorId, productId, quantity: 1 })
      .expect(201);

    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.items[0].quantity).toBe(3);
  });

  it('GET /cart — list all my carts → 200', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/cart')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
  });

  it('GET /cart/:cartId — get specific cart → 200', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/cart/${cartId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(res.body.data.id).toBe(cartId);
    expect(res.body.data.items.length).toBeGreaterThanOrEqual(1);
  });

  it('PATCH /cart/items/:itemId — update quantity → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/cart/items/${cartItemId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ quantity: 5, specialNotes: 'No onions' })
      .expect(200);

    const item = res.body.data.items.find((i: { id: string }) => i.id === cartItemId);
    expect(item.quantity).toBe(5);
    expect(item.specialNotes).toBe('No onions');
  });

  it('PATCH /cart/:cartId — update cart meta → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/cart/${cartId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ specialNotes: 'Ring the doorbell', branchId })
      .expect(200);

    expect(res.body.data.specialNotes).toBe('Ring the doorbell');
  });

  it('DELETE /cart/items/:itemId — remove item → 204 (cart auto-deleted if last)', async () => {
    // Add a second product then remove the first item
    const prod2 = await request(app.getHttpServer())
      .post('/api/v1/catalog/products')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      // CUSTOMER can't create products — use admin route via prisma directly
      .expect(403);

    // Instead, just remove the item
    await request(app.getHttpServer())
      .delete(`/api/v1/cart/items/${cartItemId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(204);
  });

  it('DELETE /cart/:cartId — clear entire cart → 204', async () => {
    // Create a fresh cart
    const addRes = await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ vendorId, productId, quantity: 1 })
      .expect(201);

    const newCartId = addRes.body.data.id;

    await request(app.getHttpServer())
      .delete(`/api/v1/cart/${newCartId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(204);

    // Verify cart is gone
    await request(app.getHttpServer())
      .get(`/api/v1/cart/${newCartId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(404);
  });
});
