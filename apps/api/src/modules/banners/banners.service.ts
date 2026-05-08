import {
  Injectable,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { AuditAction, BannerStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../infrastructure/cls/tenant-context.service';
import {
  CreateBannerDto,
  UpdateBannerDto,
  ReorderBannersDto,
  BannerListQueryDto,
} from './dto/banner.dto';

@Injectable()
export class BannersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async create(dto: CreateBannerDto) {
    const tenantId = this.requireTenant();

    const maxPos = await this.prisma.banner.aggregate({
      where: { tenantId },
      _max: { position: true },
    });

    const banner = await this.prisma.banner.create({
      data: {
        tenantId,
        titleEn: dto.titleEn,
        titleAr: dto.titleAr,
        imageUrl: dto.imageUrl,
        linkUrl: dto.linkUrl ?? null,
        position: (maxPos._max.position ?? -1) + 1,
        startsAt: dto.startsAt ? new Date(dto.startsAt) : new Date(),
        endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
      },
    });

    this.prisma.logAudit('Banner', AuditAction.CREATE, banner.id);
    return banner;
  }

  async list(query: BannerListQueryDto) {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.BannerWhereInput = { tenantId };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.banner.findMany({
        where,
        orderBy: { position: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.banner.count({ where }),
    ]);

    return { data, total };
  }

  async findActive() {
    const tenantId = this.requireTenant();
    const now = new Date();

    const data = await this.prisma.banner.findMany({
      where: {
        tenantId,
        status: BannerStatus.ACTIVE,
        startsAt: { lte: now },
        OR: [
          { endsAt: null },
          { endsAt: { gt: now } },
        ],
      },
      orderBy: { position: 'asc' },
    });

    return data;
  }

  async update(id: string, dto: UpdateBannerDto) {
    const tenantId = this.requireTenant();

    const banner = await this.prisma.banner.findFirst({
      where: { id, tenantId },
    });
    if (!banner) throw new NotFoundException('Banner not found');

    const updated = await this.prisma.banner.update({
      where: { id },
      data: {
        ...(dto.titleEn !== undefined && { titleEn: dto.titleEn }),
        ...(dto.titleAr !== undefined && { titleAr: dto.titleAr }),
        ...(dto.imageUrl !== undefined && { imageUrl: dto.imageUrl }),
        ...(dto.linkUrl !== undefined && { linkUrl: dto.linkUrl }),
        ...(dto.status !== undefined && { status: dto.status }),
        ...(dto.startsAt !== undefined && { startsAt: new Date(dto.startsAt) }),
        ...(dto.endsAt !== undefined && { endsAt: new Date(dto.endsAt) }),
      },
    });

    this.prisma.logAudit('Banner', AuditAction.UPDATE, id);
    return updated;
  }

  async remove(id: string) {
    const tenantId = this.requireTenant();

    const banner = await this.prisma.banner.findFirst({
      where: { id, tenantId },
    });
    if (!banner) throw new NotFoundException('Banner not found');

    await this.prisma.banner.delete({ where: { id } });
    this.prisma.logAudit('Banner', AuditAction.DELETE, id);
    return { success: true };
  }

  async reorder(dto: ReorderBannersDto) {
    const tenantId = this.requireTenant();

    await this.prisma.$transaction(
      dto.items.map((item) =>
        this.prisma.banner.updateMany({
          where: { id: item.id, tenantId },
          data: { position: item.position },
        }),
      ),
    );

    return { success: true };
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }
}
