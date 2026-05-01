import { Injectable, Logger } from '@nestjs/common';
import { TenantPlanTier, TenantStatus, UserRole, UserStatus } from '@prisma/client';
import { createId } from '@paralleldrive/cuid2';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { PasswordService } from '../auth/services/password.service';
import { JwtTokenService } from '../auth/services/jwt-token.service';
import { RefreshTokenRepository } from '../auth/repositories/refresh-token.repository';
import { SaasSignupDto } from './dto/signup.dto';
import {
  PlanNotConfiguredException,
  ReservedSlugException,
  SlugTakenException,
  WeakPasswordException,
} from './exceptions/saas.exceptions';

const RESERVED_SLUGS = [
  'www',
  'api',
  'admin',
  'app',
  'demo',
  'platform',
  'support',
  'help',
  'docs',
  'status',
  'mail',
];

const TRIAL_DAYS = 30;

export interface SignupContext {
  ipAddress?: string;
  userAgent?: string;
  clientApp: string;
}

export interface SignupResult {
  tenant: { id: string; slug: string; name: string; status: string; trialEndsAt: Date };
  admin: { id: string; email: string; role: string };
  accessToken: string;
  refreshToken: string;
}

@Injectable()
export class SaasService {
  private readonly logger = new Logger(SaasService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly jwt: JwtTokenService,
    private readonly refreshRepo: RefreshTokenRepository,
  ) {}

  /**
   * List active subscription plans (public catalog), sorted by price ascending.
   */
  listPlans() {
    return this.prisma.tenantPlan.findMany({
      where: { isActive: true },
      orderBy: { monthlyPriceUsd: 'asc' },
    });
  }

  async signup(dto: SaasSignupDto, ctx: SignupContext): Promise<SignupResult> {
    const slug = dto.slug.toLowerCase();
    if (RESERVED_SLUGS.includes(slug)) {
      throw new ReservedSlugException(slug);
    }

    const passwordCheck = this.passwords.validateStrength(dto.adminPassword);
    if (!passwordCheck.valid) {
      throw new WeakPasswordException(
        passwordCheck.reason ?? 'Password does not meet strength requirements',
      );
    }

    const existing = await this.prisma.tenant.findUnique({ where: { slug } });
    if (existing) throw new SlugTakenException();

    const planTier = dto.planTier ?? TenantPlanTier.STARTER;
    const plan = await this.prisma.tenantPlan.findUnique({ where: { tier: planTier } });
    if (!plan) throw new PlanNotConfiguredException(planTier);

    const trialEndsAt = new Date(Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000);
    const passwordHash = await this.passwords.hash(dto.adminPassword);

    const result = await this.prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          slug,
          name: dto.companyName,
          status: TenantStatus.TRIAL,
          planTier,
          trialEndsAt,
          brandingJson: {
            logo_url: null,
            primary_color: '#FF5E1F',
            accent_color: '#1E5A8C',
          },
          configJson: { default_language: 'ar', default_country: 'EG' },
        },
      });

      await tx.tenantSubscription.create({
        data: {
          tenantId: tenant.id,
          planId: plan.id,
          status: 'TRIALING',
          currentPeriodStart: new Date(),
          currentPeriodEnd: trialEndsAt,
          trialEndsAt,
        },
      });

      const admin = await tx.user.create({
        data: {
          tenantId: tenant.id,
          role: UserRole.TENANT_ADMIN,
          email: dto.adminEmail.toLowerCase(),
          emailVerified: false,
          passwordHash,
          fullName: dto.adminFullName ?? null,
          status: UserStatus.ACTIVE,
          locale: 'ar',
          lastLoginAt: new Date(),
        },
      });

      return { tenant, admin };
    });

    const jti = createId();
    const accessToken = await this.jwt.signAccessToken({
      sub: result.admin.id,
      tenantId: result.tenant.id,
      role: result.admin.role,
      clientApp: ctx.clientApp,
    });
    const refreshToken = await this.jwt.signRefreshToken({
      sub: result.admin.id,
      tenantId: result.tenant.id,
      clientApp: ctx.clientApp,
      jti,
    });
    await this.refreshRepo.create({
      id: jti,
      tenantId: result.tenant.id,
      userId: result.admin.id,
      plainToken: refreshToken,
      clientApp: ctx.clientApp,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      expiresAt: this.jwt.refreshExpiryDate(),
    });

    this.logger.log(`Tenant signed up: ${result.tenant.slug} (admin=${result.admin.email})`);

    return {
      tenant: {
        id: result.tenant.id,
        slug: result.tenant.slug,
        name: result.tenant.name,
        status: result.tenant.status,
        trialEndsAt,
      },
      admin: {
        id: result.admin.id,
        email: result.admin.email!,
        role: result.admin.role,
      },
      accessToken,
      refreshToken,
    };
  }
}
