import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import type { DriverDocument } from '@prisma/client';
import { DocumentStatus, DriverDocumentType, DriverStatus } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import { UploadDocumentDto, ReviewDocumentDto, DocumentResponseDto } from '../dto/document.dto';

const REQUIRED_DOCS: DriverDocumentType[] = [
  DriverDocumentType.NATIONAL_ID,
  DriverDocumentType.DRIVERS_LICENSE,
];

@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async upload(driverId: string, dto: UploadDocumentDto): Promise<DocumentResponseDto> {
    const tenantId = this.requireTenant();
    await this.ensureDriverExists(driverId, tenantId);

    const doc = await this.prisma.driverDocument.upsert({
      where: { driverId_type: { driverId, type: dto.type } },
      update: {
        fileUrl: dto.fileUrl,
        status: DocumentStatus.PENDING,
        reviewedBy: null,
        reviewNote: null,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
      },
      create: {
        driverId,
        type: dto.type,
        fileUrl: dto.fileUrl,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
      },
    });

    await this.checkAndUpdateDriverStatus(driverId);

    return this.toDto(doc);
  }

  async review(documentId: string, dto: ReviewDocumentDto, reviewerId: string): Promise<DocumentResponseDto> {
    this.requireTenant();
    const existing = await this.prisma.driverDocument.findUnique({
      where: { id: documentId },
    });
    if (!existing) throw new NotFoundException(`Document ${documentId} not found`);

    const doc = await this.prisma.driverDocument.update({
      where: { id: documentId },
      data: {
        status: dto.status,
        reviewedBy: reviewerId,
        reviewNote: dto.reviewNote ?? null,
      },
    });

    await this.checkAndUpdateDriverStatus(doc.driverId);

    return this.toDto(doc);
  }

  async listByDriver(driverId: string): Promise<DocumentResponseDto[]> {
    this.requireTenant();
    const docs = await this.prisma.driverDocument.findMany({
      where: { driverId },
      orderBy: { createdAt: 'desc' },
    });
    return docs.map((d) => this.toDto(d));
  }

  private async checkAndUpdateDriverStatus(driverId: string): Promise<void> {
    const docs = await this.prisma.driverDocument.findMany({
      where: { driverId },
    });

    const hasAllRequired = REQUIRED_DOCS.every((type) =>
      docs.some((d) => d.type === type),
    );

    const allRequiredApproved = REQUIRED_DOCS.every((type) =>
      docs.some((d) => d.type === type && d.status === DocumentStatus.APPROVED),
    );

    const driver = await this.prisma.driverProfile.findUnique({
      where: { id: driverId },
    });
    if (!driver) return;

    if (allRequiredApproved && driver.status !== DriverStatus.APPROVED) {
      await this.prisma.driverProfile.update({
        where: { id: driverId },
        data: { status: DriverStatus.APPROVED, onboardedAt: driver.onboardedAt ?? new Date() },
      });
    } else if (hasAllRequired && !allRequiredApproved && driver.status === DriverStatus.PENDING_ONBOARDING) {
      await this.prisma.driverProfile.update({
        where: { id: driverId },
        data: { status: DriverStatus.DOCUMENTS_SUBMITTED },
      });
    }
  }

  private async ensureDriverExists(driverId: string, tenantId: string): Promise<void> {
    const driver = await this.prisma.driverProfile.findFirst({
      where: { id: driverId, tenantId },
    });
    if (!driver) throw new NotFoundException(`Driver profile ${driverId} not found`);
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }

  private toDto(doc: DriverDocument): DocumentResponseDto {
    return {
      id: doc.id,
      driverId: doc.driverId,
      type: doc.type,
      fileUrl: doc.fileUrl,
      status: doc.status,
      reviewedBy: doc.reviewedBy,
      reviewNote: doc.reviewNote,
      expiresAt: doc.expiresAt?.toISOString() ?? null,
      createdAt: doc.createdAt.toISOString(),
      updatedAt: doc.updatedAt.toISOString(),
    };
  }
}
