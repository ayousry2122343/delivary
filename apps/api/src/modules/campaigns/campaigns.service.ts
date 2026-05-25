import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import {
  AuditAction,
  CampaignAudience,
  CampaignChannel,
  CampaignStatus,
  NotificationType,
  Prisma,
  UserRole,
} from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../infrastructure/cls/tenant-context.service';
import { NotificationsService } from '../notifications/notifications.service';
import { EmailTemplatesService } from '../email-templates/email-templates.service';
import {
  CreateCampaignDto,
  UpdateCampaignDto,
  ScheduleCampaignDto,
  CampaignListQueryDto,
} from './dto/campaign.dto';

const AUDIENCE_ROLE_MAP: Record<string, UserRole | null> = {
  ALL_USERS: null,
  ALL_CUSTOMERS: UserRole.CUSTOMER,
  ALL_DRIVERS: UserRole.DRIVER,
  ALL_VENDOR_OWNERS: UserRole.VENDOR_OWNER,
};

@Injectable()
export class CampaignsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
    private readonly notifications: NotificationsService,
    private readonly emailTemplates: EmailTemplatesService,
  ) {}

  async create(userId: string, dto: CreateCampaignDto) {
    const tenantId = this.requireTenant();

    if (dto.channel === CampaignChannel.EMAIL && !dto.emailTemplateId) {
      throw new BadRequestException('emailTemplateId is required for EMAIL campaigns');
    }

    if (dto.emailTemplateId) {
      const template = await this.prisma.emailTemplate.findFirst({
        where: { id: dto.emailTemplateId, tenantId },
      });
      if (!template) throw new NotFoundException('Email template not found');
    }

    const campaign = await this.prisma.campaign.create({
      data: {
        tenantId,
        name: dto.name,
        channel: dto.channel,
        audience: dto.audience,
        titleEn: dto.titleEn,
        titleAr: dto.titleAr,
        bodyEn: dto.bodyEn,
        bodyAr: dto.bodyAr,
        emailTemplateId: dto.emailTemplateId ?? null,
        createdById: userId,
      },
    });

    this.prisma.logAudit('Campaign', AuditAction.CREATE, campaign.id);
    return campaign;
  }

  async list(query: CampaignListQueryDto) {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.CampaignWhereInput = { tenantId };
    if (query.status) where.status = query.status;
    if (query.channel) where.channel = query.channel;

    const [data, total] = await this.prisma.$transaction([
      this.prisma.campaign.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          createdBy: { select: { id: true, fullName: true } },
        },
      }),
      this.prisma.campaign.count({ where }),
    ]);

    return { data, total };
  }

  async findOne(id: string) {
    const tenantId = this.requireTenant();

    const campaign = await this.prisma.campaign.findFirst({
      where: { id, tenantId },
      include: {
        createdBy: { select: { id: true, fullName: true } },
        emailTemplate: { select: { id: true, name: true } },
      },
    });
    if (!campaign) throw new NotFoundException('Campaign not found');
    return campaign;
  }

  async update(id: string, dto: UpdateCampaignDto) {
    const campaign = await this.findOne(id);

    if (campaign.status !== CampaignStatus.DRAFT) {
      throw new BadRequestException('Only DRAFT campaigns can be updated');
    }

    const updated = await this.prisma.campaign.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.channel !== undefined && { channel: dto.channel }),
        ...(dto.audience !== undefined && { audience: dto.audience }),
        ...(dto.titleEn !== undefined && { titleEn: dto.titleEn }),
        ...(dto.titleAr !== undefined && { titleAr: dto.titleAr }),
        ...(dto.bodyEn !== undefined && { bodyEn: dto.bodyEn }),
        ...(dto.bodyAr !== undefined && { bodyAr: dto.bodyAr }),
        ...(dto.emailTemplateId !== undefined && { emailTemplateId: dto.emailTemplateId }),
      },
    });

    this.prisma.logAudit('Campaign', AuditAction.UPDATE, id);
    return updated;
  }

  async schedule(id: string, dto: ScheduleCampaignDto) {
    const campaign = await this.findOne(id);

    if (campaign.status !== CampaignStatus.DRAFT) {
      throw new BadRequestException('Only DRAFT campaigns can be scheduled');
    }

    const scheduledAt = new Date(dto.scheduledAt);
    if (scheduledAt <= new Date()) {
      throw new BadRequestException('scheduledAt must be in the future');
    }

    const updated = await this.prisma.campaign.update({
      where: { id },
      data: {
        status: CampaignStatus.SCHEDULED,
        scheduledAt,
      },
    });

    this.prisma.logAudit('Campaign', AuditAction.UPDATE, id);
    return updated;
  }

  async send(id: string) {
    const campaign = await this.findOne(id);

    if (
      campaign.status !== CampaignStatus.DRAFT &&
      campaign.status !== CampaignStatus.SCHEDULED
    ) {
      throw new BadRequestException('Only DRAFT or SCHEDULED campaigns can be sent');
    }

    await this.prisma.campaign.update({
      where: { id },
      data: { status: CampaignStatus.SENDING },
    });

    const count = await this.executeCampaign(campaign);

    const updated = await this.prisma.campaign.update({
      where: { id },
      data: {
        status: CampaignStatus.SENT,
        sentAt: new Date(),
        recipientCount: count,
      },
    });

    this.prisma.logAudit('Campaign', AuditAction.UPDATE, id);
    return updated;
  }

  async cancel(id: string) {
    const campaign = await this.findOne(id);

    if (campaign.status !== CampaignStatus.SCHEDULED) {
      throw new BadRequestException('Only SCHEDULED campaigns can be cancelled');
    }

    const updated = await this.prisma.campaign.update({
      where: { id },
      data: {
        status: CampaignStatus.CANCELLED,
        cancelledAt: new Date(),
      },
    });

    this.prisma.logAudit('Campaign', AuditAction.UPDATE, id);
    return updated;
  }

  async executeScheduledCampaigns() {
    const now = new Date();

    const campaigns = await this.prisma.campaign.findMany({
      where: {
        status: CampaignStatus.SCHEDULED,
        scheduledAt: { lte: now },
      },
    });

    for (const campaign of campaigns) {
      await this.tenantCtx.runWithTenant(campaign.tenantId, async () => {
        await this.send(campaign.id);
      });
    }

    return { processed: campaigns.length };
  }

  private async executeCampaign(campaign: {
    id: string;
    tenantId: string;
    channel: CampaignChannel;
    audience: CampaignAudience;
    titleEn: string;
    titleAr: string;
    bodyEn: string;
    bodyAr: string;
    emailTemplateId: string | null;
  }): Promise<number> {
    const role = AUDIENCE_ROLE_MAP[campaign.audience];
    const userWhere: Prisma.UserWhereInput = {
      tenantId: campaign.tenantId,
      status: 'ACTIVE',
    };
    if (role) userWhere.role = role;

    const users = await this.prisma.user.findMany({
      where: userWhere,
      select: { id: true, email: true },
    });

    if (users.length === 0) return 0;

    const { count: newDeliveries } = await this.prisma.campaignDelivery.createMany({
      data: users.map((u) => ({
        campaignId: campaign.id,
        userId: u.id,
        channel: campaign.channel,
      })),
      skipDuplicates: true,
    });

    if (newDeliveries === 0) return 0;

    const deliveredUserIds = new Set(
      (await this.prisma.campaignDelivery.findMany({
        where: { campaignId: campaign.id },
        select: { userId: true },
      })).map((d) => d.userId),
    );
    const targetUsers = users.filter((u) => deliveredUserIds.has(u.id));

    if (campaign.channel === CampaignChannel.PUSH) {
      await this.notifications.createBulk({
        userIds: targetUsers.map((u) => u.id),
        type: NotificationType.PROMOTION,
        titleEn: campaign.titleEn,
        titleAr: campaign.titleAr,
        bodyEn: campaign.bodyEn,
        bodyAr: campaign.bodyAr,
      });
    } else if (campaign.channel === CampaignChannel.EMAIL && campaign.emailTemplateId) {
      const recipients = targetUsers
        .filter((u) => u.email)
        .map((u) => ({
          email: u.email!,
          variables: { title: campaign.titleEn, body: campaign.bodyEn },
        }));

      if (recipients.length > 0) {
        await this.emailTemplates.sendBulk(campaign.emailTemplateId, recipients);
      }
    }

    return targetUsers.length;
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }
}
