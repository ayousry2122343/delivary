import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import {
  UpdateZoneExpressDto,
  UpdateBranchExpressDto,
  EligibilityResult,
  ExpressZoneResponseDto,
} from '../dto/express-config.dto';

@Injectable()
export class ExpressConfigService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async updateZoneExpressConfig(
    zoneId: string,
    dto: UpdateZoneExpressDto,
  ): Promise<ExpressZoneResponseDto> {
    const zone = await this.prisma.deliveryZone.findUnique({ where: { id: zoneId } });
    if (!zone) throw new NotFoundException(`Zone ${zoneId} not found`);

    const updated = await this.prisma.deliveryZone.update({
      where: { id: zoneId },
      data: {
        isExpressEnabled: dto.isExpressEnabled,
        ...(dto.expressMaxRadiusKm !== undefined && { expressMaxRadiusKm: dto.expressMaxRadiusKm }),
        ...(dto.expressFeeOverride !== undefined && { expressFeeOverride: dto.expressFeeOverride }),
      },
    });

    return this.toZoneDto(updated);
  }

  async getExpressZones(cityId: string): Promise<ExpressZoneResponseDto[]> {
    const zones = await this.prisma.deliveryZone.findMany({
      where: { cityId, isExpressEnabled: true, status: 'ACTIVE' },
      orderBy: { code: 'asc' },
    });
    return zones.map((z) => this.toZoneDto(z));
  }

  async updateBranchExpressConfig(
    branchId: string,
    dto: UpdateBranchExpressDto,
  ) {
    const branch = await this.prisma.vendorBranch.findUnique({
      where: { id: branchId },
      include: { zone: { select: { isExpressEnabled: true } } },
    });
    if (!branch) throw new NotFoundException(`Branch ${branchId} not found`);

    if (dto.isExpressEnabled && (!branch.zone || !branch.zone.isExpressEnabled)) {
      throw new BadRequestException(
        'Cannot enable express on a branch whose delivery zone is not express-enabled',
      );
    }

    const updated = await this.prisma.vendorBranch.update({
      where: { id: branchId },
      data: {
        isExpressEnabled: dto.isExpressEnabled,
        ...(dto.expressDeliveryMins !== undefined && { expressDeliveryMins: dto.expressDeliveryMins }),
        ...(dto.expressSurcharge !== undefined && { expressSurcharge: dto.expressSurcharge }),
      },
    });

    return {
      id: updated.id,
      isExpressEnabled: updated.isExpressEnabled,
      expressDeliveryMins: updated.expressDeliveryMins,
      expressSurcharge: updated.expressSurcharge ? Number(updated.expressSurcharge) : null,
    };
  }

  async checkExpressEligibility(
    branchId: string,
    customerLat: number,
    customerLng: number,
  ): Promise<EligibilityResult> {
    const branch = await this.prisma.vendorBranch.findUnique({
      where: { id: branchId },
      include: { zone: true },
    });
    if (!branch) throw new NotFoundException(`Branch ${branchId} not found`);

    if (!branch.isExpressEnabled) {
      return { eligible: false, reason: 'Branch does not support express delivery' };
    }

    if (!branch.zone || !branch.zone.isExpressEnabled) {
      return { eligible: false, reason: 'Delivery zone does not support express' };
    }

    const inZone = await this.prisma.$queryRaw<{ found: boolean }[]>`
      SELECT EXISTS(
        SELECT 1 FROM delivery_zones
        WHERE id = ${branch.zone.id}
        AND status = 'ACTIVE'
        AND ST_Contains(polygon, ST_SetSRID(ST_MakePoint(${customerLng}::float8, ${customerLat}::float8), 4326))
      ) AS found
    `;

    if (!inZone[0]?.found) {
      return { eligible: false, reason: 'Express delivery not available at this location' };
    }

    if (branch.zone.expressMaxRadiusKm) {
      const distResult = await this.prisma.$queryRaw<{ distance_km: number }[]>`
        SELECT ST_Distance(
          ST_SetSRID(ST_MakePoint(${Number(branch.longitude)}::float8, ${Number(branch.latitude)}::float8), 4326)::geography,
          ST_SetSRID(ST_MakePoint(${customerLng}::float8, ${customerLat}::float8), 4326)::geography
        ) / 1000.0 AS distance_km
      `;

      if (distResult[0]?.distance_km > Number(branch.zone.expressMaxRadiusKm)) {
        return { eligible: false, reason: 'Customer is outside express delivery radius' };
      }
    }

    const surcharge = branch.zone.expressFeeOverride
      ? Number(branch.zone.expressFeeOverride)
      : branch.expressSurcharge
        ? Number(branch.expressSurcharge)
        : 0;

    return {
      eligible: true,
      surcharge,
      estimatedMins: branch.expressDeliveryMins,
    };
  }

  private toZoneDto(zone: {
    id: string;
    code: string;
    nameEn: string;
    nameAr: string;
    isExpressEnabled: boolean;
    expressMaxRadiusKm: any;
    expressFeeOverride: any;
    baseDeliveryFee: any;
  }): ExpressZoneResponseDto {
    return {
      id: zone.id,
      code: zone.code,
      nameEn: zone.nameEn,
      nameAr: zone.nameAr,
      isExpressEnabled: zone.isExpressEnabled,
      expressMaxRadiusKm: zone.expressMaxRadiusKm ? Number(zone.expressMaxRadiusKm) : null,
      expressFeeOverride: zone.expressFeeOverride ? Number(zone.expressFeeOverride) : null,
      baseDeliveryFee: Number(zone.baseDeliveryFee),
    };
  }
}
