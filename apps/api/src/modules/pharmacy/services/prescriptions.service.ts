import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import type { Prisma, Prescription, PrescriptionImage } from '@prisma/client';
import { PrescriptionStatus } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import {
  CreatePrescriptionDto,
  ResubmitPrescriptionDto,
  RejectPrescriptionDto,
  PrescriptionListQueryDto,
  PrescriptionResponseDto,
  PrescriptionImageResponseDto,
} from '../dto/prescription.dto';

const PRESCRIPTION_INCLUDE = {
  images: { orderBy: { sortOrder: 'asc' as const } },
} satisfies Prisma.PrescriptionInclude;

type PrescriptionWithImages = Prescription & { images: PrescriptionImage[] };

@Injectable()
export class PrescriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async create(customerId: string, dto: CreatePrescriptionDto): Promise<PrescriptionResponseDto> {
    const tenantId = this.requireTenant();

    const vendor = await this.prisma.vendor.findFirst({
      where: { id: dto.vendorId, tenantId, deletedAt: null, type: 'PHARMACY' },
    });
    if (!vendor) throw new NotFoundException(`Pharmacy vendor ${dto.vendorId} not found`);

    const prescription = await this.prisma.prescription.create({
      data: {
        tenantId,
        customerId,
        vendorId: dto.vendorId,
        patientName: dto.patientName,
        doctorName: dto.doctorName,
        notes: dto.notes,
        images: {
          create: dto.images.map((img) => ({
            url: img.url,
            sortOrder: img.sortOrder ?? 0,
          })),
        },
      },
      include: PRESCRIPTION_INCLUDE,
    });

    return this.toDto(prescription);
  }

  async findById(id: string): Promise<PrescriptionResponseDto> {
    const prescription = await this.prisma.prescription.findFirst({
      where: { id, tenantId: this.requireTenant() },
      include: PRESCRIPTION_INCLUDE,
    });
    if (!prescription) throw new NotFoundException(`Prescription ${id} not found`);
    return this.toDto(prescription);
  }

  async listByCustomer(
    customerId: string,
    query: PrescriptionListQueryDto,
  ): Promise<{ data: PrescriptionResponseDto[]; total: number }> {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.PrescriptionWhereInput = {
      tenantId,
      customerId,
      ...(query.status && { status: query.status }),
      ...(query.vendorId && { vendorId: query.vendorId }),
    };

    const [prescriptions, total] = await Promise.all([
      this.prisma.prescription.findMany({
        where,
        include: PRESCRIPTION_INCLUDE,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.prescription.count({ where }),
    ]);

    return { data: prescriptions.map((p) => this.toDto(p)), total };
  }

  async listByVendor(
    vendorIds: string[],
    query: PrescriptionListQueryDto,
  ): Promise<{ data: PrescriptionResponseDto[]; total: number }> {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.PrescriptionWhereInput = {
      tenantId,
      vendorId: { in: vendorIds },
      ...(query.status && { status: query.status }),
    };

    const [prescriptions, total] = await Promise.all([
      this.prisma.prescription.findMany({
        where,
        include: PRESCRIPTION_INCLUDE,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.prescription.count({ where }),
    ]);

    return { data: prescriptions.map((p) => this.toDto(p)), total };
  }

  async verify(id: string, pharmacistId: string): Promise<PrescriptionResponseDto> {
    const tenantId = this.requireTenant();

    const prescription = await this.prisma.prescription.findFirst({
      where: { id, tenantId },
    });
    if (!prescription) throw new NotFoundException(`Prescription ${id} not found`);
    if (prescription.status !== PrescriptionStatus.PENDING_VERIFICATION) {
      throw new BadRequestException(`Prescription is ${prescription.status}, not PENDING_VERIFICATION`);
    }

    const updated = await this.prisma.prescription.update({
      where: { id },
      data: {
        status: PrescriptionStatus.VERIFIED,
        verifiedAt: new Date(),
        verifiedBy: pharmacistId,
      },
      include: PRESCRIPTION_INCLUDE,
    });

    this.prisma.logAudit('Prescription', 'UPDATE', id);
    return this.toDto(updated);
  }

  async reject(
    id: string,
    dto: RejectPrescriptionDto,
  ): Promise<PrescriptionResponseDto> {
    const tenantId = this.requireTenant();

    const prescription = await this.prisma.prescription.findFirst({
      where: { id, tenantId },
    });
    if (!prescription) throw new NotFoundException(`Prescription ${id} not found`);
    if (prescription.status !== PrescriptionStatus.PENDING_VERIFICATION) {
      throw new BadRequestException(`Prescription is ${prescription.status}, not PENDING_VERIFICATION`);
    }

    const updated = await this.prisma.prescription.update({
      where: { id },
      data: {
        status: PrescriptionStatus.REJECTED,
        rejectionReason: dto.reason,
        rejectionCount: { increment: 1 },
      },
      include: PRESCRIPTION_INCLUDE,
    });

    this.prisma.logAudit('Prescription', 'UPDATE', id);
    return this.toDto(updated);
  }

  async resubmit(
    id: string,
    customerId: string,
    dto: ResubmitPrescriptionDto,
  ): Promise<PrescriptionResponseDto> {
    const tenantId = this.requireTenant();

    const prescription = await this.prisma.prescription.findFirst({
      where: { id, tenantId, customerId },
    });
    if (!prescription) throw new NotFoundException(`Prescription ${id} not found`);
    if (prescription.status !== PrescriptionStatus.REJECTED) {
      throw new BadRequestException('Only rejected prescriptions can be resubmitted');
    }
    if (prescription.rejectionCount >= 3) {
      throw new BadRequestException('Maximum resubmission attempts (3) exceeded');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.images && dto.images.length > 0) {
        await tx.prescriptionImage.deleteMany({ where: { prescriptionId: id } });
        await tx.prescriptionImage.createMany({
          data: dto.images.map((img) => ({
            prescriptionId: id,
            url: img.url,
            sortOrder: img.sortOrder ?? 0,
          })),
        });
      }

      return tx.prescription.update({
        where: { id },
        data: {
          status: PrescriptionStatus.PENDING_VERIFICATION,
          rejectionReason: null,
          ...(dto.notes !== undefined && { notes: dto.notes }),
        },
        include: PRESCRIPTION_INCLUDE,
      });
    });

    return this.toDto(updated);
  }

  async validateForOrder(prescriptionId: string, tenantId: string): Promise<void> {
    const prescription = await this.prisma.prescription.findFirst({
      where: { id: prescriptionId, tenantId, status: PrescriptionStatus.VERIFIED },
    });
    if (!prescription) {
      throw new BadRequestException('A verified prescription is required for this order');
    }
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }

  private toDto(prescription: PrescriptionWithImages): PrescriptionResponseDto {
    return {
      id: prescription.id,
      tenantId: prescription.tenantId,
      customerId: prescription.customerId,
      vendorId: prescription.vendorId,
      status: prescription.status,
      doctorName: prescription.doctorName,
      patientName: prescription.patientName,
      notes: prescription.notes,
      rejectionReason: prescription.rejectionReason,
      rejectionCount: prescription.rejectionCount,
      verifiedAt: prescription.verifiedAt?.toISOString() ?? null,
      verifiedBy: prescription.verifiedBy,
      images: prescription.images.map((img): PrescriptionImageResponseDto => ({
        id: img.id,
        url: img.url,
        sortOrder: img.sortOrder,
      })),
      createdAt: prescription.createdAt.toISOString(),
      updatedAt: prescription.updatedAt.toISOString(),
    };
  }
}
