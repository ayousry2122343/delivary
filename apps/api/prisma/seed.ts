import { PrismaClient, TenantStatus, TenantPlanTier } from '@prisma/client';
import { createId } from '@paralleldrive/cuid2';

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

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
