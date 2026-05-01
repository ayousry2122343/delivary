import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Prisma, UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { SkipTenantContext } from '../../common/decorators/skip-tenant-context.decorator';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TenantsService } from '../tenants/tenants.service';
import { buildPageMeta } from '../../common/dto/pagination.dto';
import { ListTenantsQuery, UpdateTenantAdminDto } from './dto/admin-tenant.dto';

@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin/tenants')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.PLATFORM_SUPER_ADMIN)
@SkipTenantContext()
export class AdminTenantsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenants: TenantsService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List all tenants (super-admin only)' })
  async list(@Query() query: ListTenantsQuery) {
    const where: Prisma.TenantWhereInput = { deletedAt: null };
    if (query.status) where.status = query.status;
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { slug: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    const limit = query.limit ?? 20;
    const [items, total] = await Promise.all([
      this.prisma.tenant.findMany({
        where,
        include: { subscription: { include: { plan: true } } },
        orderBy: { createdAt: 'desc' },
        skip: query.offset,
        take: limit,
      }),
      this.prisma.tenant.count({ where }),
    ]);
    return { items, meta: buildPageMeta(total, query) };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a tenant by id (super-admin only)' })
  async getOne(@Param('id') id: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id },
      include: { subscription: { include: { plan: true } }, usage: true },
    });
    if (!tenant) throw new NotFoundException(`Tenant ${id} not found`);
    return tenant;
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a tenant\'s status (super-admin only)' })
  async update(@Param('id') id: string, @Body() dto: UpdateTenantAdminDto) {
    const tenant = await this.prisma.tenant.findUnique({ where: { id } });
    if (!tenant) throw new NotFoundException(`Tenant ${id} not found`);
    const data: Prisma.TenantUpdateInput = {};
    if (dto.status !== undefined) data.status = dto.status;
    const updated = await this.prisma.tenant.update({ where: { id }, data });

    // Invalidate cache so the next request to TenantResolverMiddleware sees the new state.
    await this.tenants.invalidateCache(updated.slug);
    if (updated.customDomain) {
      await this.tenants.invalidateCache(updated.customDomain);
    }
    return updated;
  }
}
