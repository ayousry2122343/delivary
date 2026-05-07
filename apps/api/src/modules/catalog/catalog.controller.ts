import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CategoriesService } from './services/categories.service';
import { ProductsService } from './services/products.service';
import { CreateCategoryDto, UpdateCategoryDto } from './dto/category.dto';
import {
  CreateProductDto,
  UpdateProductDto,
  ProductListQueryDto,
  ToggleAvailabilityDto,
} from './dto/product.dto';

@ApiTags('catalog')
@Controller('catalog')
export class CatalogController {
  constructor(
    private readonly categories: CategoriesService,
    private readonly products: ProductsService,
  ) {}

  // ─── Categories ───

  @Post('categories')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN, UserRole.VENDOR_OWNER)
  @ApiOperation({ summary: 'Create a category' })
  async createCategory(@Body() dto: CreateCategoryDto) {
    return { data: await this.categories.create(dto) };
  }

  @Get('vendors/:vendorId/categories')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    UserRole.TENANT_ADMIN,
    UserRole.PLATFORM_SUPER_ADMIN,
    UserRole.VENDOR_OWNER,
    UserRole.VENDOR_STAFF,
    UserRole.CUSTOMER,
  )
  @ApiOperation({ summary: 'List categories for a vendor' })
  async listCategories(@Param('vendorId') vendorId: string) {
    return { data: await this.categories.listByVendor(vendorId) };
  }

  @Get('categories/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Get category by ID' })
  async getCategory(@Param('id') id: string) {
    return { data: await this.categories.findById(id) };
  }

  @Patch('categories/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN, UserRole.VENDOR_OWNER)
  @ApiOperation({ summary: 'Update category' })
  async updateCategory(@Param('id') id: string, @Body() dto: UpdateCategoryDto) {
    return { data: await this.categories.update(id, dto) };
  }

  @Delete('categories/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN, UserRole.VENDOR_OWNER)
  @ApiOperation({ summary: 'Soft-delete category' })
  async deleteCategory(@Param('id') id: string) {
    await this.categories.softDelete(id);
  }

  // ─── Products ───

  @Post('products')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN, UserRole.VENDOR_OWNER)
  @ApiOperation({ summary: 'Create a product with optional modifier groups' })
  async createProduct(@Body() dto: CreateProductDto) {
    return { data: await this.products.create(dto) };
  }

  @Get('products')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiOperation({ summary: 'List products (paginated, filterable)' })
  async listProducts(@Query() query: ProductListQueryDto) {
    const result = await this.products.list(query);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get('products/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Get product by ID with modifiers and images' })
  async getProduct(@Param('id') id: string) {
    return { data: await this.products.findById(id) };
  }

  @Patch('products/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN, UserRole.VENDOR_OWNER)
  @ApiOperation({ summary: 'Update product' })
  async updateProduct(@Param('id') id: string, @Body() dto: UpdateProductDto) {
    return { data: await this.products.update(id, dto) };
  }

  @Delete('products/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN, UserRole.VENDOR_OWNER)
  @ApiOperation({ summary: 'Soft-delete product' })
  async deleteProduct(@Param('id') id: string) {
    await this.products.softDelete(id);
  }

  @Put('products/:id/availability')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN, UserRole.VENDOR_OWNER, UserRole.VENDOR_STAFF)
  @ApiOperation({ summary: 'Toggle product availability for a branch' })
  async toggleAvailability(@Param('id') id: string, @Body() dto: ToggleAvailabilityDto) {
    await this.products.toggleAvailability(id, dto);
    return { data: { success: true } };
  }
}
