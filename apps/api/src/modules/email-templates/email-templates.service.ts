import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  ConflictException,
  Inject,
} from '@nestjs/common';
import { AuditAction, Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../infrastructure/cls/tenant-context.service';
import { EmailAdapter } from './email.adapter';
import { EMAIL_ADAPTER } from './email.token';
import {
  CreateEmailTemplateDto,
  UpdateEmailTemplateDto,
  PreviewEmailTemplateDto,
  EmailTemplateListQueryDto,
} from './dto/email-template.dto';

@Injectable()
export class EmailTemplatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
    @Inject(EMAIL_ADAPTER) private readonly emailAdapter: EmailAdapter,
  ) {}

  async create(dto: CreateEmailTemplateDto) {
    const tenantId = this.requireTenant();

    const existing = await this.prisma.emailTemplate.findUnique({
      where: { tenantId_name: { tenantId, name: dto.name } },
    });
    if (existing) {
      throw new ConflictException('Template with this name already exists');
    }

    const template = await this.prisma.emailTemplate.create({
      data: {
        tenantId,
        name: dto.name,
        subjectEn: dto.subjectEn,
        subjectAr: dto.subjectAr,
        bodyHtmlEn: dto.bodyHtmlEn,
        bodyHtmlAr: dto.bodyHtmlAr,
        variables: (dto.variables ?? []) as Prisma.InputJsonValue,
      },
    });

    this.prisma.logAudit('EmailTemplate', AuditAction.CREATE, template.id);
    return template;
  }

  async list(query: EmailTemplateListQueryDto) {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.EmailTemplateWhereInput = { tenantId };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.emailTemplate.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.emailTemplate.count({ where }),
    ]);

    return { data, total };
  }

  async findOne(id: string) {
    const tenantId = this.requireTenant();

    const template = await this.prisma.emailTemplate.findFirst({
      where: { id, tenantId },
    });
    if (!template) throw new NotFoundException('Email template not found');
    return template;
  }

  async update(id: string, dto: UpdateEmailTemplateDto) {
    const tenantId = this.requireTenant();
    await this.findOne(id);

    if (dto.name) {
      const existing = await this.prisma.emailTemplate.findFirst({
        where: { tenantId, name: dto.name, NOT: { id } },
      });
      if (existing) {
        throw new ConflictException('Template with this name already exists');
      }
    }

    const updated = await this.prisma.emailTemplate.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.subjectEn !== undefined && { subjectEn: dto.subjectEn }),
        ...(dto.subjectAr !== undefined && { subjectAr: dto.subjectAr }),
        ...(dto.bodyHtmlEn !== undefined && { bodyHtmlEn: dto.bodyHtmlEn }),
        ...(dto.bodyHtmlAr !== undefined && { bodyHtmlAr: dto.bodyHtmlAr }),
        ...(dto.variables !== undefined && { variables: dto.variables as Prisma.InputJsonValue }),
      },
    });

    this.prisma.logAudit('EmailTemplate', AuditAction.UPDATE, id);
    return updated;
  }

  async remove(id: string) {
    await this.findOne(id);

    await this.prisma.emailTemplate.delete({ where: { id } });
    this.prisma.logAudit('EmailTemplate', AuditAction.DELETE, id);
    return { success: true };
  }

  async preview(id: string, dto: PreviewEmailTemplateDto) {
    const template = await this.findOne(id);
    return {
      subjectEn: this.substituteVariables(template.subjectEn, dto.variables),
      subjectAr: this.substituteVariables(template.subjectAr, dto.variables),
      bodyHtmlEn: this.substituteVariables(template.bodyHtmlEn, dto.variables),
      bodyHtmlAr: this.substituteVariables(template.bodyHtmlAr, dto.variables),
    };
  }

  async sendBulk(
    templateId: string,
    recipients: { email: string; variables: Record<string, string> }[],
  ) {
    const template = await this.findOne(templateId);

    for (const recipient of recipients) {
      const subject = this.substituteVariables(template.subjectEn, recipient.variables);
      const body = this.substituteVariables(template.bodyHtmlEn, recipient.variables);
      await this.emailAdapter.sendEmail(recipient.email, subject, body);
    }

    return { count: recipients.length };
  }

  private substituteVariables(text: string, variables: Record<string, string>): string {
    return text.replace(/\{\{(\w+)\}\}/g, (_, key) => variables[key] ?? `{{${key}}}`);
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }
}
