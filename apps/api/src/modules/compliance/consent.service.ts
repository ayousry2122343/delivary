import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { ConsentType } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../infrastructure/cls/tenant-context.service';
import { AcceptConsentDto } from './dto/consent.dto';

@Injectable()
export class ConsentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async accept(userId: string, dto: AcceptConsentDto, ipAddress?: string, userAgent?: string) {
    const tenantId = this.tenantCtx.getTenantId();

    const existing = await this.prisma.consentRecord.findFirst({
      where: {
        userId,
        tenantId,
        type: dto.type,
        version: dto.version,
        revokedAt: null,
      },
    });
    if (existing) {
      throw new ConflictException(
        `Consent ${dto.type} version ${dto.version} already accepted`,
      );
    }

    return this.prisma.consentRecord.create({
      data: {
        tenantId,
        userId,
        type: dto.type,
        version: dto.version,
        ipAddress: ipAddress ?? null,
        userAgent: userAgent ?? null,
      },
    });
  }

  async revoke(userId: string, type: ConsentType) {
    const tenantId = this.tenantCtx.getTenantId();

    const record = await this.prisma.consentRecord.findFirst({
      where: { userId, tenantId, type, revokedAt: null },
    });
    if (!record) {
      throw new NotFoundException(`No active consent of type ${type} found`);
    }

    return this.prisma.consentRecord.update({
      where: { id: record.id },
      data: { revokedAt: new Date() },
    });
  }

  async listByUser(userId: string) {
    const tenantId = this.tenantCtx.getTenantId();

    const data = await this.prisma.consentRecord.findMany({
      where: { userId, tenantId },
      orderBy: { acceptedAt: 'desc' },
    });

    return { data };
  }
}
