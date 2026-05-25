import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Body,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Prisma, UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../infrastructure/cls/tenant-context.service';
import { ListCustomersQuery } from './dto/admin-customer.dto';

@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin/customers')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
export class AdminCustomersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List customers (paginated, searchable)' })
  async list(@Query() query: ListCustomersQuery) {
    const tenantId = this.tenantCtx.getTenantId();
    const where: Prisma.UserWhereInput = {
      tenantId,
      role: UserRole.CUSTOMER,
      deletedAt: null,
    };

    if (query.status) {
      where.status = query.status as any;
    }

    if (query.search) {
      where.OR = [
        { fullName: { contains: query.search, mode: 'insensitive' } },
        { phone: { contains: query.search } },
        { email: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: {
          id: true,
          fullName: true,
          phone: true,
          email: true,
          status: true,
          lastLoginAt: true,
          createdAt: true,
          _count: { select: { orders: true, addresses: true, favorites: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: query.offset,
        take: query.limit ?? 20,
      }),
      this.prisma.user.count({ where }),
    ]);

    return { data: items, meta: { total } };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get customer detail with addresses and recent orders' })
  async getOne(@Param('id') id: string) {
    const tenantId = this.tenantCtx.getTenantId();
    const customer = await this.prisma.user.findFirst({
      where: { id, tenantId, role: UserRole.CUSTOMER, deletedAt: null },
      include: {
        addresses: { where: { deletedAt: null }, orderBy: { isDefault: 'desc' } },
        orders: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          select: {
            id: true,
            orderNumber: true,
            status: true,
            total: true,
            createdAt: true,
            vendor: { select: { id: true, nameEn: true, nameAr: true } },
          },
        },
        favorites: {
          include: {
            vendor: { select: { id: true, nameEn: true, nameAr: true, logoUrl: true } },
          },
        },
        _count: { select: { orders: true } },
      },
    });

    if (!customer) throw new NotFoundException(`Customer ${id} not found`);
    return { data: customer };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update customer status' })
  async updateStatus(
    @Param('id') id: string,
    @Body() body: { status: string },
  ) {
    const tenantId = this.tenantCtx.getTenantId();
    const customer = await this.prisma.user.findFirst({
      where: { id, tenantId, role: UserRole.CUSTOMER, deletedAt: null },
    });
    if (!customer) throw new NotFoundException(`Customer ${id} not found`);

    const updated = await this.prisma.user.update({
      where: { id },
      data: { status: body.status as any },
    });
    return { data: updated };
  }
}
