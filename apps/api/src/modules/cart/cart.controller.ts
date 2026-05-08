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
import { CartService } from './cart.service';
import { AddToCartDto, UpdateCartItemDto, UpdateCartDto } from './dto/cart.dto';

@ApiTags('cart')
@ApiBearerAuth()
@Controller('cart')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CartController {
  constructor(private readonly cartService: CartService) {}

  @Post('items')
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Add item to cart' })
  async addItem(
    @CurrentUser() user: { id: string; tenantId: string | null; role: string },
    @Body() dto: AddToCartDto,
  ) {
    return { data: await this.cartService.addItem(user.id, dto) };
  }

  @Get()
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Get all my carts' })
  async getMyCarts(
    @CurrentUser() user: { id: string; tenantId: string | null; role: string },
  ) {
    return { data: await this.cartService.getMyCarts(user.id) };
  }

  @Get(':cartId')
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Get specific cart with items' })
  async getCart(
    @CurrentUser() user: { id: string; tenantId: string | null; role: string },
    @Param('cartId') cartId: string,
  ) {
    return { data: await this.cartService.getCartById(user.id, cartId) };
  }

  @Patch('items/:itemId')
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Update cart item quantity or notes' })
  async updateItem(
    @CurrentUser() user: { id: string; tenantId: string | null; role: string },
    @Param('itemId') itemId: string,
    @Body() dto: UpdateCartItemDto,
  ) {
    return { data: await this.cartService.updateItem(user.id, itemId, dto) };
  }

  @Delete('items/:itemId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Remove item from cart' })
  async removeItem(
    @CurrentUser() user: { id: string; tenantId: string | null; role: string },
    @Param('itemId') itemId: string,
  ) {
    await this.cartService.removeItem(user.id, itemId);
  }

  @Delete(':cartId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Clear entire cart' })
  async clearCart(
    @CurrentUser() user: { id: string; tenantId: string | null; role: string },
    @Param('cartId') cartId: string,
  ) {
    await this.cartService.clearCart(user.id, cartId);
  }

  @Patch(':cartId')
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Update cart meta (notes, scheduledAt, branchId)' })
  async updateCart(
    @CurrentUser() user: { id: string; tenantId: string | null; role: string },
    @Param('cartId') cartId: string,
    @Body() dto: UpdateCartDto,
  ) {
    return { data: await this.cartService.updateCart(user.id, cartId, dto) };
  }
}
