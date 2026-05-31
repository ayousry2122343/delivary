import { PrismaClient, TenantStatus, TenantPlanTier } from '@prisma/client';
import { createId } from '@paralleldrive/cuid2';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  // Seed countries
  const countries = [
    { code: 'EG', nameEn: 'Egypt',         nameAr: 'مصر',     currency: 'EGP', vatPercent: 14.0, phonePrefix: '+20'  },
    { code: 'SA', nameEn: 'Saudi Arabia',  nameAr: 'السعودية', currency: 'SAR', vatPercent: 15.0, phonePrefix: '+966' },
    { code: 'AE', nameEn: 'UAE',           nameAr: 'الإمارات', currency: 'AED', vatPercent: 5.0,  phonePrefix: '+971' },
  ];
  for (const c of countries) {
    await prisma.country.upsert({
      where: { code: c.code },
      update: c,
      create: c,
    });
  }

  // ───── Seed default tenant plans ─────
  const plans: Array<{
    tier: TenantPlanTier;
    name: string;
    monthlyPriceUsd: number;
    commissionPercent: number;
    maxVendors: number;
    maxDrivers: number;
    maxOrdersPerMonth: number;
    maxAdminUsers: number;
    features: Record<string, boolean>;
  }> = [
    {
      tier: 'STARTER',
      name: 'Starter',
      monthlyPriceUsd: 99,
      commissionPercent: 5,
      maxVendors: 50,
      maxDrivers: 100,
      maxOrdersPerMonth: 5_000,
      maxAdminUsers: 3,
      features: {
        multi_country: false,
        quick_commerce: false,
        pharmacy: false,
        corporate_accounts: false,
        custom_mobile_app: false,
        api_access: false,
        bidding_system: false,
        sponsored_listings: false,
      },
    },
    {
      tier: 'GROWTH',
      name: 'Growth',
      monthlyPriceUsd: 299,
      commissionPercent: 3,
      maxVendors: 200,
      maxDrivers: 500,
      maxOrdersPerMonth: 25_000,
      maxAdminUsers: 10,
      features: {
        multi_country: false,
        quick_commerce: false,
        pharmacy: true,
        corporate_accounts: false,
        custom_mobile_app: false,
        api_access: false,
        bidding_system: false,
        sponsored_listings: false,
      },
    },
    {
      tier: 'PRO',
      name: 'Pro',
      monthlyPriceUsd: 799,
      commissionPercent: 2,
      maxVendors: -1,
      maxDrivers: -1,
      maxOrdersPerMonth: -1,
      maxAdminUsers: 50,
      features: {
        multi_country: true,
        quick_commerce: true,
        pharmacy: true,
        corporate_accounts: false,
        custom_mobile_app: false,
        api_access: true,
        bidding_system: true,
        sponsored_listings: true,
      },
    },
    {
      tier: 'ENTERPRISE',
      name: 'Enterprise',
      monthlyPriceUsd: 0, // negotiated
      commissionPercent: 0, // negotiated
      maxVendors: -1,
      maxDrivers: -1,
      maxOrdersPerMonth: -1,
      maxAdminUsers: -1,
      features: {
        multi_country: true,
        quick_commerce: true,
        pharmacy: true,
        corporate_accounts: true,
        custom_mobile_app: true,
        api_access: true,
        bidding_system: true,
        sponsored_listings: true,
      },
    },
  ];

  for (const p of plans) {
    await prisma.tenantPlan.upsert({
      where: { tier: p.tier },
      update: p,
      create: p,
    });
  }
  console.log(`Seeded ${plans.length} tenant plans`);

  // Seed default demo tenant
  const slug = process.env.DEFAULT_TENANT_SLUG ?? 'demo';
  const name = process.env.DEFAULT_TENANT_NAME ?? 'Demo Delivery';
  const trialEndsAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  const tenant = await prisma.tenant.upsert({
    where: { slug },
    update: {},
    create: {
      slug,
      name,
      status: TenantStatus.TRIAL,
      planTier: TenantPlanTier.STARTER,
      trialEndsAt,
      brandingJson: {
        logo_url: null,
        primary_color: '#FF5E1F',
        accent_color: '#1E5A8C',
      },
      configJson: {
        default_language: 'ar',
        default_country: 'EG',
      },
    },
  });

  // Enable Egypt for demo tenant
  const eg = await prisma.country.findUnique({ where: { code: 'EG' } });
  if (eg) {
    await prisma.tenantCountry.upsert({
      where: { tenantId_countryId: { tenantId: tenant.id, countryId: eg.id } },
      update: { isDefault: true },
      create: { tenantId: tenant.id, countryId: eg.id, isDefault: true },
    });
  }

  // Create a TenantSubscription for demo tenant (Starter plan, trialing)
  const starterPlan = await prisma.tenantPlan.findUnique({ where: { tier: 'STARTER' } });
  if (starterPlan) {
    const oneMonthFromNow = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    await prisma.tenantSubscription.upsert({
      where: { tenantId: tenant.id },
      update: {},
      create: {
        tenantId: tenant.id,
        planId: starterPlan.id,
        status: 'TRIALING',
        currentPeriodStart: new Date(),
        currentPeriodEnd: oneMonthFromNow,
        trialEndsAt: oneMonthFromNow,
      },
    });
    console.log(`Seeded subscription for tenant: ${tenant.slug}`);
  }

  console.log(`Seeded ${countries.length} countries`);
  console.log(`Seeded tenant: ${tenant.slug} (id: ${tenant.id})`);

  await seedCities();
  await seedZones();
  await seedVendorsAndCatalog(tenant.id);
}

// ───── Seed sample cities ─────
async function seedCities() {
  const eg = await prisma.country.findUnique({ where: { code: 'EG' } });
  const sa = await prisma.country.findUnique({ where: { code: 'SA' } });
  const ae = await prisma.country.findUnique({ where: { code: 'AE' } });

  const cities = [
    { country: eg, code: 'CAI', nameEn: 'Cairo',       nameAr: 'القاهرة',     centerLat: 30.0444, centerLng: 31.2357 },
    { country: eg, code: 'ALX', nameEn: 'Alexandria',  nameAr: 'الإسكندرية', centerLat: 31.2001, centerLng: 29.9187 },
    { country: sa, code: 'RUH', nameEn: 'Riyadh',      nameAr: 'الرياض',     centerLat: 24.7136, centerLng: 46.6753 },
    { country: sa, code: 'JED', nameEn: 'Jeddah',      nameAr: 'جدة',        centerLat: 21.4858, centerLng: 39.1925 },
    { country: ae, code: 'DXB', nameEn: 'Dubai',       nameAr: 'دبي',        centerLat: 25.2048, centerLng: 55.2708 },
    { country: ae, code: 'AUH', nameEn: 'Abu Dhabi',   nameAr: 'أبوظبي',     centerLat: 24.4539, centerLng: 54.3773 },
  ];

  for (const c of cities) {
    if (!c.country) continue;
    await prisma.city.upsert({
      where: { countryId_code: { countryId: c.country.id, code: c.code } },
      update: {
        nameEn: c.nameEn,
        nameAr: c.nameAr,
        centerLat: c.centerLat,
        centerLng: c.centerLng,
      },
      create: {
        countryId: c.country.id,
        code: c.code,
        nameEn: c.nameEn,
        nameAr: c.nameAr,
        centerLat: c.centerLat,
        centerLng: c.centerLng,
      },
    });
  }
  console.log(`Seeded ${cities.length} cities`);
}

// ───── Seed sample delivery zones (small box around each city center) ─────
async function seedZones() {
  const cairoCity = await prisma.city.findFirst({ where: { code: 'CAI' } });
  const riyadhCity = await prisma.city.findFirst({ where: { code: 'RUH' } });
  const dubaiCity = await prisma.city.findFirst({ where: { code: 'DXB' } });

  const zones = [
    {
      city: cairoCity, code: 'CAI-CENTER',  nameEn: 'Cairo Center',
      nameAr: 'وسط القاهرة', center: [31.2357, 30.0444] as [number, number],
      fee: 25, minOrder: 50,
    },
    {
      city: riyadhCity, code: 'RUH-OLAYA', nameEn: 'Olaya',
      nameAr: 'العليا', center: [46.6753, 24.7136] as [number, number],
      fee: 15, minOrder: 30,
    },
    {
      city: dubaiCity, code: 'DXB-MARINA', nameEn: 'Dubai Marina',
      nameAr: 'دبي مارينا', center: [55.2708, 25.2048] as [number, number],
      fee: 20, minOrder: 40,
    },
  ];

  let created = 0;
  for (const z of zones) {
    if (!z.city) continue;
    const existing = await prisma.deliveryZone.findFirst({
      where: { cityId: z.city.id, code: z.code },
    });
    if (existing) continue;

    const [cx, cy] = z.center;
    const d = 0.025;
    const polygon = JSON.stringify({
      type: 'Polygon',
      coordinates: [
        [
          [cx - d, cy - d],
          [cx + d, cy - d],
          [cx + d, cy + d],
          [cx - d, cy + d],
          [cx - d, cy - d],
        ],
      ],
    });
    const id = createId();
    await prisma.$executeRawUnsafe(
      `INSERT INTO delivery_zones (
         id, "cityId", code, "nameEn", "nameAr", status,
         "baseDeliveryFee", "minOrderValue", "surgeMultiplier",
         polygon, "createdAt", "updatedAt"
       ) VALUES (
         $1, $2, $3, $4, $5, 'ACTIVE',
         $6, $7, 1.0,
         ST_SetSRID(ST_GeomFromGeoJSON($8), 4326), now(), now()
       )`,
      id,
      z.city.id,
      z.code,
      z.nameEn,
      z.nameAr,
      z.fee,
      z.minOrder,
      polygon,
    );
    created++;
  }
  console.log(`Seeded ${created} delivery zones (${zones.length} configured)`);
}

// ───── Seed sample vendors, categories, and products ─────
async function seedVendorsAndCatalog(tenantId: string) {
  const vendors = [
    {
      slug: 'shawarma-house',
      nameEn: 'Shawarma House',
      nameAr: 'بيت الشاورما',
      type: 'RESTAURANT' as const,
      status: 'ACTIVE' as const,
      isHalal: true,
      commissionPct: 15,
      categories: [
        {
          nameEn: 'Shawarma',
          nameAr: 'شاورما',
          products: [
            {
              nameEn: 'Chicken Shawarma',
              nameAr: 'شاورما دجاج',
              basePrice: 45,
              descriptionEn: 'Grilled chicken shawarma with garlic sauce',
              descriptionAr: 'شاورما دجاج مشوية مع صوص ثوم',
              modifierGroups: [
                {
                  nameEn: 'Size', nameAr: 'الحجم', isRequired: true, minSelections: 1, maxSelections: 1,
                  modifiers: [
                    { nameEn: 'Regular', nameAr: 'عادي', priceAdjustment: 0, isDefault: true },
                    { nameEn: 'Large', nameAr: 'كبير', priceAdjustment: 20 },
                  ],
                },
                {
                  nameEn: 'Extras', nameAr: 'إضافات', isRequired: false, minSelections: 0, maxSelections: 3,
                  modifiers: [
                    { nameEn: 'Extra Garlic', nameAr: 'ثوم إضافي', priceAdjustment: 5 },
                    { nameEn: 'Fries', nameAr: 'بطاطس', priceAdjustment: 15 },
                    { nameEn: 'Cheese', nameAr: 'جبنة', priceAdjustment: 10 },
                  ],
                },
              ],
            },
            {
              nameEn: 'Meat Shawarma',
              nameAr: 'شاورما لحمة',
              basePrice: 55,
              modifierGroups: [],
            },
          ],
        },
        {
          nameEn: 'Drinks',
          nameAr: 'مشروبات',
          products: [
            { nameEn: 'Ayran', nameAr: 'عيران', basePrice: 15, modifierGroups: [] },
            { nameEn: 'Pepsi', nameAr: 'بيبسي', basePrice: 12, modifierGroups: [] },
          ],
        },
      ],
    },
    {
      slug: 'fresh-market',
      nameEn: 'Fresh Market',
      nameAr: 'سوق فريش',
      type: 'GROCERY' as const,
      status: 'ACTIVE' as const,
      isHalal: false,
      commissionPct: 10,
      categories: [
        {
          nameEn: 'Fruits',
          nameAr: 'فواكه',
          products: [
            { nameEn: 'Mangoes (1kg)', nameAr: 'مانجو (كيلو)', basePrice: 60, modifierGroups: [] },
            { nameEn: 'Bananas (1kg)', nameAr: 'موز (كيلو)', basePrice: 25, modifierGroups: [] },
          ],
        },
        {
          nameEn: 'Dairy',
          nameAr: 'ألبان',
          products: [
            { nameEn: 'Fresh Milk 1L', nameAr: 'لبن طازج ١ لتر', basePrice: 30, modifierGroups: [] },
          ],
        },
      ],
    },
  ];

  let vendorCount = 0;
  let categoryCount = 0;
  let productCount = 0;

  for (const v of vendors) {
    const existing = await prisma.vendor.findFirst({
      where: { tenantId, slug: v.slug },
    });
    if (existing) continue;

    const vendor = await prisma.vendor.create({
      data: {
        tenantId,
        slug: v.slug,
        nameEn: v.nameEn,
        nameAr: v.nameAr,
        type: v.type,
        status: v.status,
        isHalal: v.isHalal,
        commissionPct: v.commissionPct,
      },
    });
    vendorCount++;

    // Create a default branch for each vendor (Cairo center)
    await prisma.vendorBranch.create({
      data: {
        tenantId,
        vendorId: vendor.id,
        nameEn: 'Main Branch',
        nameAr: 'الفرع الرئيسي',
        latitude: 30.0444,
        longitude: 31.2357,
        isDefault: true,
        avgPrepTimeMins: 25,
        workingHours: {
          createMany: {
            data: ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY'].map((day) => ({
              day: day as never,
              openTime: '09:00',
              closeTime: '23:00',
              isClosed: false,
            })),
          },
        },
      },
    });

    for (const cat of v.categories) {
      const category = await prisma.category.create({
        data: {
          tenantId,
          vendorId: vendor.id,
          nameEn: cat.nameEn,
          nameAr: cat.nameAr,
        },
      });
      categoryCount++;

      for (const prod of cat.products) {
        await prisma.product.create({
          data: {
            tenantId,
            vendorId: vendor.id,
            categoryId: category.id,
            nameEn: prod.nameEn,
            nameAr: prod.nameAr,
            basePrice: prod.basePrice,
            descriptionEn: (prod as Record<string, unknown>).descriptionEn as string | undefined,
            descriptionAr: (prod as Record<string, unknown>).descriptionAr as string | undefined,
            status: 'ACTIVE',
            isHalal: v.isHalal,
            ...(prod.modifierGroups.length > 0 && {
              modifierGroups: {
                create: prod.modifierGroups.map((mg) => ({
                  nameEn: mg.nameEn,
                  nameAr: mg.nameAr,
                  isRequired: mg.isRequired,
                  minSelections: mg.minSelections,
                  maxSelections: mg.maxSelections,
                  modifiers: {
                    create: mg.modifiers.map((m) => ({
                      nameEn: m.nameEn,
                      nameAr: m.nameAr,
                      priceAdjustment: m.priceAdjustment,
                      isDefault: (m as Record<string, unknown>).isDefault as boolean | undefined ?? false,
                    })),
                  },
                })),
              },
            }),
          },
        });
        productCount++;
      }
    }
  }
  console.log(`Seeded ${vendorCount} vendors, ${categoryCount} categories, ${productCount} products`);

  // ───── Seed a demo VENDOR_OWNER that OWNS the first demo vendor ─────
  // Vendor-scoped endpoints (analytics/dashboard/vendor, orders/vendor, vendors/me)
  // resolve the vendor via `ownerId === user.id`, so the demo vendor needs an owner
  // for the vendor-web app to load real data. Idempotent: upsert user, set ownerId once.
  const ownerEmail = process.env.DEMO_VENDOR_OWNER_EMAIL ?? 'owner@shawarma-house.demo';
  const ownerPassword = process.env.DEMO_VENDOR_OWNER_PASSWORD ?? 'VendorOwner123!';
  const vendorOwner = await prisma.user.upsert({
    where: { tenantId_email: { tenantId, email: ownerEmail } },
    update: {},
    create: {
      tenantId,
      role: 'VENDOR_OWNER',
      email: ownerEmail,
      emailVerified: true,
      passwordHash: await bcrypt.hash(ownerPassword, 10),
      fullName: 'Shawarma House Owner',
      status: 'ACTIVE',
    },
  });
  const primaryVendor = await prisma.vendor.findFirst({
    where: { tenantId, slug: 'shawarma-house' },
  });
  if (primaryVendor && !primaryVendor.ownerId) {
    await prisma.vendor.update({
      where: { id: primaryVendor.id },
      data: { ownerId: vendorOwner.id },
    });
  }
  console.log(
    `Seeded demo VENDOR_OWNER ${ownerEmail} (password: ${ownerPassword}) → owns vendor "shawarma-house"`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
