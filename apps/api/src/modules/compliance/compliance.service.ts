import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import {
  AuditAction,
  DataRequestStatus,
  DataRequestType,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../infrastructure/cls/tenant-context.service';
import { DataRequestListQueryDto } from './dto/data-request.dto';

@Injectable()
export class ComplianceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async requestExport(userId: string) {
    const tenantId = this.tenantCtx.getTenantId();

    const pending = await this.prisma.dataRequest.findFirst({
      where: {
        userId,
        tenantId,
        type: DataRequestType.EXPORT,
        status: { in: [DataRequestStatus.PENDING, DataRequestStatus.PROCESSING] },
      },
    });
    if (pending) {
      throw new ConflictException('An export request is already in progress');
    }

    return this.prisma.dataRequest.create({
      data: { tenantId, userId, type: DataRequestType.EXPORT },
    });
  }

  async requestDeletion(userId: string) {
    const tenantId = this.tenantCtx.getTenantId();

    const pending = await this.prisma.dataRequest.findFirst({
      where: {
        userId,
        tenantId,
        type: DataRequestType.DELETION,
        status: { in: [DataRequestStatus.PENDING, DataRequestStatus.PROCESSING] },
      },
    });
    if (pending) {
      throw new ConflictException('A deletion request is already in progress');
    }

    return this.prisma.dataRequest.create({
      data: { tenantId, userId, type: DataRequestType.DELETION },
    });
  }

  async listRequests(query: DataRequestListQueryDto) {
    const tenantId = this.requireTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.DataRequestWhereInput = { tenantId };
    if (query.status) where.status = query.status;
    if (query.type) where.type = query.type;

    const [data, total] = await this.prisma.$transaction([
      this.prisma.dataRequest.findMany({
        where,
        orderBy: { requestedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.dataRequest.count({ where }),
    ]);

    return { data, total };
  }

  async processRequest(requestId: string, adminId: string) {
    const tenantId = this.requireTenant();

    const request = await this.prisma.dataRequest.findFirst({
      where: { id: requestId, tenantId, status: DataRequestStatus.PENDING },
    });
    if (!request) {
      throw new NotFoundException('Pending data request not found');
    }

    await this.prisma.dataRequest.update({
      where: { id: requestId },
      data: {
        status: DataRequestStatus.PROCESSING,
        processedAt: new Date(),
        processedBy: adminId,
      },
    });

    try {
      if (request.type === DataRequestType.EXPORT) {
        const exportData = await this.collectUserData(request.userId);
        return this.prisma.dataRequest.update({
          where: { id: requestId },
          data: {
            status: DataRequestStatus.COMPLETED,
            completedAt: new Date(),
            resultUrl: JSON.stringify(exportData),
          },
        });
      }

      await this.anonymizeUser(request.userId);
      return this.prisma.dataRequest.update({
        where: { id: requestId },
        data: {
          status: DataRequestStatus.COMPLETED,
          completedAt: new Date(),
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      return this.prisma.dataRequest.update({
        where: { id: requestId },
        data: {
          status: DataRequestStatus.FAILED,
          errorMessage: message,
        },
      });
    }
  }

  private async collectUserData(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        addresses: true,
        orders: true,
        reviews: true,
        consentRecords: true,
      },
    });
    return user;
  }

  private async anonymizeUser(userId: string) {
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          fullName: '[DELETED]',
          email: null,
          phone: null,
          passwordHash: null,
          status: 'SUSPENDED',
          deletedAt: new Date(),
        },
      });

      await tx.customerAddress.deleteMany({ where: { userId } });
      await tx.customerFavorite.deleteMany({ where: { userId } });
      await tx.cart.deleteMany({ where: { userId } });
      await tx.deviceToken.deleteMany({ where: { userId } });
      await tx.refreshToken.deleteMany({ where: { userId } });
    });

    this.prisma.logAudit('User', AuditAction.DELETE, userId);
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }
}
