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
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AddressesService } from './services/addresses.service';
import { FavoritesService } from './services/favorites.service';
import { CreateAddressDto, UpdateAddressDto } from './dto/address.dto';
import { CreateFavoriteDto } from './dto/favorite.dto';

@ApiTags('customers')
@ApiBearerAuth()
@Controller('customers')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CustomersController {
  constructor(
    private readonly addresses: AddressesService,
    private readonly favorites: FavoritesService,
  ) {}

  // ─── Addresses ───

  @Post('me/addresses')
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Create a new address' })
  async createAddress(
    @CurrentUser() user: { id: string },
    @Body() dto: CreateAddressDto,
  ) {
    return { data: await this.addresses.create(user.id, dto) };
  }

  @Get('me/addresses')
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'List my addresses' })
  async listAddresses(@CurrentUser() user: { id: string }) {
    const data = await this.addresses.listByUser(user.id);
    return { data, meta: { total: data.length } };
  }

  @Patch('me/addresses/:id')
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Update an address' })
  async updateAddress(
    @CurrentUser() user: { id: string },
    @Param('id') id: string,
    @Body() dto: UpdateAddressDto,
  ) {
    return { data: await this.addresses.update(user.id, id, dto) };
  }

  @Delete('me/addresses/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Soft-delete an address' })
  async deleteAddress(
    @CurrentUser() user: { id: string },
    @Param('id') id: string,
  ) {
    await this.addresses.softDelete(user.id, id);
  }

  // ─── Favorites ───

  @Post('me/favorites')
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Add a favorite (vendor or product)' })
  async createFavorite(
    @CurrentUser() user: { id: string },
    @Body() dto: CreateFavoriteDto,
  ) {
    return { data: await this.favorites.create(user.id, dto) };
  }

  @Get('me/favorites')
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'List my favorites' })
  async listFavorites(@CurrentUser() user: { id: string }) {
    const data = await this.favorites.listByUser(user.id);
    return { data, meta: { total: data.length } };
  }

  @Delete('me/favorites/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Remove a favorite' })
  async deleteFavorite(
    @CurrentUser() user: { id: string },
    @Param('id') id: string,
  ) {
    await this.favorites.remove(user.id, id);
  }
}
