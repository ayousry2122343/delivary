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

describe('Catalog (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let slug: string;
  let tenantId: string;
  let accessToken: string;

  let vendorId: string;
  let branchId: string;
  let categoryId: string;
  let productId: string;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET ??=
      'change_me_in_prod_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_REFRESH_SECRET ??=
      'change_me_too_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_ACCESS_TTL ??= '900';
    process.env.JWT_REFRESH_TTL ??= '2592000';

    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SMS_ADAPTER)
      .useValue(new MockSmsAdapter())
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    app.setGlobalPrefix('api/v1', { exclude: ['/'] });
    await app.init();

    prisma = app.get(PrismaService);

    // Sign up a tenant to get TENANT_ADMIN token
    slug = `catalog-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: `Catalog Test Tenant`,
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    accessToken = signupRes.body.data.accessToken;

    // Create a vendor (prerequisite for categories and products)
    const vendorRes = await request(app.getHttpServer())
      .post('/api/v1/vendors')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        nameEn: 'Burger Palace',
        nameAr: 'قصر البرجر',
      })
      .expect(201);

    vendorId = vendorRes.body.data.id;

    // Create a branch (needed for availability toggle test)
    const branchRes = await request(app.getHttpServer())
      .post(`/api/v1/vendors/${vendorId}/branches`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        nameEn: 'Test Branch',
        nameAr: 'فرع اختبار',
        latitude: 30.0444,
        longitude: 31.2357,
      })
      .expect(201);

    branchId = branchRes.body.data.id;
  });

  afterAll(async () => {
    // Clean up in reverse dependency order
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });

    if (tenant) {
      await prisma.productAvailability.deleteMany({ where: { product: { tenantId } } });
      await prisma.modifier.deleteMany({ where: { group: { product: { tenantId } } } });
      await prisma.modifierGroup.deleteMany({ where: { product: { tenantId } } });
      await prisma.productImage.deleteMany({ where: { product: { tenantId } } });
      await prisma.product.deleteMany({ where: { tenantId } });
      await prisma.category.deleteMany({ where: { tenantId } });
      await prisma.vendorBranch.deleteMany({ where: { vendor: { tenantId } } });
      await prisma.vendor.deleteMany({ where: { tenantId } });
      await prisma.refreshToken.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { tenantId } });
      await prisma.tenantSubscription.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
    }

    await app.close();
  });

  // ─── Categories ───

  it('POST /catalog/categories — create category → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/catalog/categories')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        nameEn: 'Burgers',
        nameAr: 'برجر',
        vendorId,
      })
      .expect(201);

    expect(res.body.data).toMatchObject({
      id: expect.any(String),
      tenantId,
      vendorId,
      nameEn: 'Burgers',
      nameAr: 'برجر',
      isActive: true,
      productCount: 0,
    });

    categoryId = res.body.data.id;
  });

  it('GET /catalog/vendors/:vendorId/categories — list categories → 200', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/catalog/vendors/${vendorId}/categories`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data[0].vendorId).toBe(vendorId);
  });

  it('PATCH /catalog/categories/:id — update category → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/catalog/categories/${categoryId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ nameEn: 'Gourmet Burgers' })
      .expect(200);

    expect(res.body.data.id).toBe(categoryId);
    expect(res.body.data.nameEn).toBe('Gourmet Burgers');
  });

  it('DELETE /catalog/categories/:id — soft delete → 204', async () => {
    // Create a throwaway category to delete
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/catalog/categories')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        nameEn: 'Temp Category',
        nameAr: 'تصنيف مؤقت',
        vendorId,
      })
      .expect(201);

    const tempId = createRes.body.data.id;

    await request(app.getHttpServer())
      .delete(`/api/v1/catalog/categories/${tempId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(204);

    // Verify soft-deleted — should not appear in list
    const listRes = await request(app.getHttpServer())
      .get(`/api/v1/catalog/vendors/${vendorId}/categories`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    const ids = (listRes.body.data as Array<{ id: string }>).map((c) => c.id);
    expect(ids).not.toContain(tempId);
  });

  // ─── Products ───

  it('POST /catalog/products — create product with modifier groups → 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/catalog/products')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        nameEn: 'Classic Burger',
        nameAr: 'برجر كلاسيك',
        categoryId,
        vendorId,
        basePrice: 49.99,
        modifierGroups: [
          {
            nameEn: 'Size',
            nameAr: 'الحجم',
            isRequired: true,
            minSelections: 1,
            maxSelections: 1,
            modifiers: [
              { nameEn: 'Regular', nameAr: 'عادي', priceAdjustment: 0, isDefault: true },
              { nameEn: 'Large', nameAr: 'كبير', priceAdjustment: 15 },
            ],
          },
        ],
      })
      .expect(201);

    expect(res.body.data).toMatchObject({
      id: expect.any(String),
      tenantId,
      vendorId,
      categoryId,
      nameEn: 'Classic Burger',
      nameAr: 'برجر كلاسيك',
      basePrice: 49.99,
      currency: 'EGP',
      status: 'DRAFT',
    });

    expect(res.body.data.modifierGroups).toHaveLength(1);
    expect(res.body.data.modifierGroups[0]).toMatchObject({
      nameEn: 'Size',
      isRequired: true,
      minSelections: 1,
      maxSelections: 1,
    });
    expect(res.body.data.modifierGroups[0].modifiers).toHaveLength(2);

    productId = res.body.data.id;
  });

  it('GET /catalog/products — list products → 200, paginated', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/catalog/products')
      .query({ vendorId })
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.meta).toMatchObject({ total: expect.any(Number) });
  });

  it('GET /catalog/products/:id — get product with modifiers → 200', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/catalog/products/${productId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(res.body.data.id).toBe(productId);
    expect(res.body.data.nameEn).toBe('Classic Burger');
    expect(Array.isArray(res.body.data.modifierGroups)).toBe(true);
    expect(res.body.data.modifierGroups.length).toBeGreaterThanOrEqual(1);
    expect(Array.isArray(res.body.data.modifierGroups[0].modifiers)).toBe(true);
  });

  it('PATCH /catalog/products/:id — update product → 200', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/catalog/products/${productId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ nameEn: 'Classic Beef Burger', basePrice: 59.99 })
      .expect(200);

    expect(res.body.data.id).toBe(productId);
    expect(res.body.data.nameEn).toBe('Classic Beef Burger');
    expect(res.body.data.basePrice).toBe(59.99);
  });

  it('DELETE /catalog/products/:id — soft delete → 204', async () => {
    // Create a throwaway product to delete
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/catalog/products')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        nameEn: 'Temp Product',
        nameAr: 'منتج مؤقت',
        categoryId,
        vendorId,
        basePrice: 10,
      })
      .expect(201);

    const tempId = createRes.body.data.id;

    await request(app.getHttpServer())
      .delete(`/api/v1/catalog/products/${tempId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(204);

    // Verify soft-deleted — should not appear in list
    const listRes = await request(app.getHttpServer())
      .get('/api/v1/catalog/products')
      .query({ vendorId })
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    const ids = (listRes.body.data as Array<{ id: string }>).map((p) => p.id);
    expect(ids).not.toContain(tempId);
  });

  it('PUT /catalog/products/:id/availability — toggle availability → 200', async () => {
    const res = await request(app.getHttpServer())
      .put(`/api/v1/catalog/products/${productId}/availability`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        branchId,
        isAvailable: false,
      })
      .expect(200);

    expect(res.body.data).toMatchObject({ success: true });

    // Toggle back to available
    const res2 = await request(app.getHttpServer())
      .put(`/api/v1/catalog/products/${productId}/availability`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        branchId,
        isAvailable: true,
        stockQty: 50,
      })
      .expect(200);

    expect(res2.body.data).toMatchObject({ success: true });
  });
});
