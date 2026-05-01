import { PrismaClient, TenantStatus, TenantPlanTier } from '@prisma/client';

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

  console.log(`Seeded ${countries.length} countries`);
  console.log(`Seeded tenant: ${tenant.slug} (id: ${tenant.id})`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
