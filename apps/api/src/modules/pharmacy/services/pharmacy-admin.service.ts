import { Injectable, ForbiddenException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../../infrastructure/cls/tenant-context.service';
import { PrescriptionListQueryDto, PrescriptionResponseDto } from '../dto/prescription.dto';
import { ControlledReportQueryDto } from '../dto/pharmacy-order.dto';

@Injectable()
export class PharmacyAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async listAllPrescriptions(
    query: PrescriptionListQueryDto,
  ): Promise<{ data: PrescriptionResponseDto[]; total: number }> {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.PrescriptionWhereInput = {
      tenantId,
      ...(query.status && { status: query.status }),
      ...(query.vendorId && { vendorId: query.vendorId }),
    };

    const [prescriptions, total] = await Promise.all([
      this.prisma.prescription.findMany({
        where,
        include: {
          images: { orderBy: { sortOrder: 'asc' } },
          customer: { select: { fullName: true, phone: true } },
          vendor: { select: { nameEn: true, nameAr: true } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.prescription.count({ where }),
    ]);

    return {
      data: prescriptions.map((p) => ({
        id: p.id,
        tenantId: p.tenantId,
        customerId: p.customerId,
        vendorId: p.vendorId,
        status: p.status,
        doctorName: p.doctorName,
        patientName: p.patientName,
        notes: p.notes,
        rejectionReason: p.rejectionReason,
        rejectionCount: p.rejectionCount,
        verifiedAt: p.verifiedAt?.toISOString() ?? null,
        verifiedBy: p.verifiedBy,
        images: p.images.map((img) => ({
          id: img.id,
          url: img.url,
          sortOrder: img.sortOrder,
        })),
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
        customer: { fullName: p.customer.fullName, phone: p.customer.phone },
        vendor: { nameEn: p.vendor.nameEn, nameAr: p.vendor.nameAr },
      })),
      total,
    };
  }

  async controlledSubstanceReport(query: ControlledReportQueryDto) {
    const tenantId = this.requireTenant();

    const dateFilter: Prisma.OrderWhereInput = {};
    if (query.startDate || query.endDate) {
      dateFilter.createdAt = {
        ...(query.startDate && { gte: new Date(query.startDate) }),
        ...(query.endDate && { lte: new Date(query.endDate) }),
      };
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.OrderWhereInput = {
      tenantId,
      ...dateFilter,
      items: {
        some: {
          product: { controlledSubstanceSchedule: { not: 'NONE' } },
        },
      },
    };

    const [orders, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          vendor: { select: { nameEn: true } },
          items: {
            where: { product: { controlledSubstanceSchedule: { not: 'NONE' } } },
            include: {
              product: {
                select: {
                  id: true,
                  nameEn: true,
                  nameAr: true,
                  controlledSubstanceSchedule: true,
                },
              },
            },
          },
          prescriptions: {
            include: {
              prescription: {
                select: {
                  id: true,
                  status: true,
                  verifiedBy: true,
                  verifiedAt: true,
                  patientName: true,
                },
              },
            },
          },
        },
      }),
      this.prisma.order.count({ where }),
    ]);

    return {
      data: orders.map((order) => ({
        orderId: order.id,
        orderNumber: order.orderNumber,
        vendorId: order.vendorId,
        vendor: { nameEn: order.vendor.nameEn },
        status: order.status,
        createdAt: order.createdAt.toISOString(),
        controlledItems: order.items.map((item) => ({
          productId: item.product.id,
          nameEn: item.product.nameEn,
          nameAr: item.product.nameAr,
          schedule: item.product.controlledSubstanceSchedule,
          quantity: item.quantity,
        })),
        prescriptions: order.prescriptions.map((op) => ({
          prescriptionId: op.prescription.id,
          status: op.prescription.status,
          patientName: op.prescription.patientName,
          verifiedBy: op.prescription.verifiedBy,
          verifiedAt: op.prescription.verifiedAt?.toISOString() ?? null,
        })),
      })),
      total,
    };
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }
}
