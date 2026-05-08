import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { TenantContextService } from '../src/infrastructure/cls/tenant-context.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { SMS_ADAPTER } from '../src/modules/auth/sms/sms.token';
import { MockSmsAdapter } from '../src/modules/auth/sms/mock-sms.adapter';

process.env.THROTTLER_DISABLED = '1';

describe('QuickCommerce Inventory (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let slug: string;
  let tenantId: string;
  let adminToken: string;
  let vendorId: string;
  let branchId: string;
  let productId: string;
  let productAvailabilityId: string;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET ??=
      'change_me_in_prod_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_REFRESH_SECRET ??=
      'change_me_too_at_least_64_chars_long_random_string_for_security';
    process.env.JWT_ACCESS_TTL ??= '900';
    process.env.JWT_REFRESH_TTL ??= '2592000';

    const mockSms = new MockSmsAdapter();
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

    // 1. Tenant via SaaS signup
    slug = `qc-inv-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const signupRes = await request(app.getHttpServer())
      .post('/api/v1/saas/signup')
      .set('X-Client-App', 'admin-web')
      .send({
        slug,
        companyName: 'QC Inventory Test',
        adminEmail: `admin+${slug}@test.io`,
        adminPassword: 'StrongPass123',
      })
      .expect(201);

    tenantId = signupRes.body.data.tenant.id;
    adminToken = signupRes.body.data.accessToken;

    // 2. Vendor + branch via HTTP
    const vendorRes = await request(app.getHttpServer())
      .post('/api/v1/vendors')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Dark Store', nameAr: 'متجر مظلم', type: 'GROCERY' })
      .expect(201);
    vendorId = vendorRes.body.data.id;

    const branchRes = await request(app.getHttpServer())
      .post(`/api/v1/vendors/${vendorId}/branches`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Dark Store Branch', nameAr: 'فرع المتجر', latitude: 30.0444, longitude: 31.2357 })
      .expect(201);
    branchId = branchRes.body.data.id;

    // 3. Category + product via HTTP
    const catRes = await request(app.getHttpServer())
      .post('/api/v1/catalog/categories')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nameEn: 'Groceries', nameAr: 'بقالة', vendorId })
      .expect(201);

    const prodRes = await request(app.getHttpServer())
      .post('/api/v1/catalog/products')
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        categoryId: catRes.body.data.id,
        vendorId,
        nameEn: 'Water Bottle',
        nameAr: 'زجاجة مياه',
        basePrice: 5,
      })
      .expect(201);
    productId = prodRes.body.data.id;

    // 4. Create ProductAvailability with initial stock via Prisma
    const pa = await prisma.productAvailability.create({
      data: {
        productId,
        branchId,
        isAvailable: true,
        stockQty: 100,
        lowStockThreshold: 10,
      },
    });
    productAvailabilityId = pa.id;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('POST /receive — receive stock increases quantity', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/quick-commerce/inventory/branches/${branchId}/receive`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ productId, quantity: 50 })
      .expect(201);

    expect(res.body.data.stockQty).toBe(150);
    expect(res.body.data.availableQty).toBe(150);
  });

  it('POST /write-off — write off decreases quantity', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/quick-commerce/inventory/branches/${branchId}/write-off`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ productId, quantity: 20, reason: 'Expired' })
      .expect(201);

    expect(res.body.data.stockQty).toBe(130);
  });

  it('POST /audit — audit corrects stock', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/quick-commerce/inventory/branches/${branchId}/audit`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ productId, actualQty: 125 })
      .expect(201);

    expect(res.body.data.stockQty).toBe(125);
    expect(res.body.data.lastAuditedAt).toBeDefined();
  });

  it('GET /stock — get stock levels', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/quick-commerce/inventory/branches/${branchId}/stock`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data[0].stockQty).toBe(125);
    expect(res.body.data[0].availableQty).toBeDefined();
  });

  it('GET /stock/:productId — single product stock', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/quick-commerce/inventory/branches/${branchId}/stock/${productId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.productId).toBe(productId);
    expect(res.body.data.stockQty).toBe(125);
  });

  it('GET /low-stock — items below threshold', async () => {
    // Set stock to 8 (below threshold of 10)
    await prisma.productAvailability.update({
      where: { id: productAvailabilityId },
      data: { stockQty: 8 },
    });

    const res = await request(app.getHttpServer())
      .get(`/api/v1/quick-commerce/inventory/branches/${branchId}/low-stock`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data[0].isLowStock).toBe(true);

    // Reset stock for following tests
    await prisma.productAvailability.update({
      where: { id: productAvailabilityId },
      data: { stockQty: 125 },
    });
  });

  it('GET /adjustments — adjustment history', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/quick-commerce/inventory/adjustments?branchId=${branchId}`)
      .set('X-Tenant-Slug', slug)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.data.length).toBeGreaterThanOrEqual(3);
  });

  it('reserve — insufficient stock fails', async () => {
    const { InventoryService } = await import(
      '../src/modules/quick-commerce/services/inventory.service'
    );
    const inventoryService = app.get(InventoryService);
    const tenantCtx = app.get(TenantContextService);

    await expect(
      tenantCtx.runWithTenant(tenantId, () =>
        inventoryService.reserveStock(branchId, [{ productId, qty: 9999 }]),
      ),
    ).rejects.toThrow('Insufficient stock');
  });
});
