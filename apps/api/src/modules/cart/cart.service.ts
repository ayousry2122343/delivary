import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../infrastructure/cls/tenant-context.service';
import {
  AddToCartDto,
  UpdateCartItemDto,
  UpdateCartDto,
  CartResponseDto,
  CartItemResponseDto,
} from './dto/cart.dto';

@Injectable()
export class CartService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  // ─── Add item to cart ───

  async addItem(userId: string, dto: AddToCartDto): Promise<CartResponseDto> {
    const tenantId = this.requireTenant();
    const quantity = dto.quantity ?? 1;

    // 1. Validate product exists and belongs to the vendor
    const product = await this.prisma.product.findFirst({
      where: { id: dto.productId, vendorId: dto.vendorId, tenantId, deletedAt: null },
    });
    if (!product) {
      throw new NotFoundException(
        `Product ${dto.productId} not found for vendor ${dto.vendorId}`,
      );
    }

    // 2. Determine base unit price from variant or product
    let baseUnitPrice: Prisma.Decimal;
    if (dto.variantId) {
      const variant = await this.prisma.productVariant.findFirst({
        where: { id: dto.variantId, productId: dto.productId },
      });
      if (!variant) {
        throw new NotFoundException(`Variant ${dto.variantId} not found`);
      }
      baseUnitPrice = variant.price;
    } else {
      baseUnitPrice = product.basePrice;
    }

    // 3. Resolve modifiers and compute price adjustment
    let modifiersJson: Prisma.InputJsonValue = [];
    let modifierAdjustment = new Prisma.Decimal(0);

    if (dto.modifiers && dto.modifiers.length > 0) {
      const modifierIds = dto.modifiers.map((m) => m.modifierId);
      const modifiers = await this.prisma.modifier.findMany({
        where: {
          id: { in: modifierIds },
          isAvailable: true,
          group: { product: { vendorId: dto.vendorId, tenantId } },
        },
      });

      if (modifiers.length !== modifierIds.length) {
        const foundIds = new Set(modifiers.map((m) => m.id));
        const missing = modifierIds.filter((id) => !foundIds.has(id));
        throw new BadRequestException(`Modifiers not found or unavailable: ${missing.join(', ')}`);
      }

      modifiersJson = modifiers.map((m) => ({
        modifierId: m.id,
        nameEn: m.nameEn,
        nameAr: m.nameAr,
        price: Number(m.priceAdjustment),
      }));

      modifierAdjustment = modifiers.reduce(
        (sum, m) => sum.add(m.priceAdjustment),
        new Prisma.Decimal(0),
      );
    }

    const unitPrice = baseUnitPrice.add(modifierAdjustment);

    // 4. Find or create cart for (tenantId, userId, vendorId)
    let cart = await this.prisma.cart.findUnique({
      where: { tenantId_userId_vendorId: { tenantId, userId, vendorId: dto.vendorId } },
    });

    if (!cart) {
      cart = await this.prisma.cart.create({
        data: { tenantId, userId, vendorId: dto.vendorId },
      });
    }

    // 5. If product (+ variant) already in cart, increment quantity
    const existingItem = await this.prisma.cartItem.findFirst({
      where: {
        cartId: cart.id,
        productId: dto.productId,
        variantId: dto.variantId ?? null,
      },
    });

    if (existingItem) {
      await this.prisma.cartItem.update({
        where: { id: existingItem.id },
        data: {
          quantity: existingItem.quantity + quantity,
          unitPrice,
          modifiersJson: (modifiersJson as Prisma.JsonArray).length > 0
            ? modifiersJson
            : (existingItem.modifiersJson as Prisma.InputJsonValue),
          specialNotes: dto.specialNotes ?? existingItem.specialNotes,
        },
      });
    } else {
      await this.prisma.cartItem.create({
        data: {
          cartId: cart.id,
          productId: dto.productId,
          variantId: dto.variantId,
          quantity,
          unitPrice,
          specialNotes: dto.specialNotes,
          modifiersJson: modifiersJson,
        },
      });
    }

    // 6. Return the full cart
    return this.getCartById(userId, cart.id);
  }

  // ─── Get all carts for current user ───

  async getMyCarts(userId: string): Promise<CartResponseDto[]> {
    const tenantId = this.requireTenant();

    const carts = await this.prisma.cart.findMany({
      where: { tenantId, userId },
      include: {
        vendor: true,
        items: { include: { product: true }, orderBy: { createdAt: 'asc' } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return carts.map((cart) => this.toCartDto(cart));
  }

  // ─── Get specific cart by ID ───

  async getCartById(userId: string, cartId: string): Promise<CartResponseDto> {
    const tenantId = this.requireTenant();

    const cart = await this.prisma.cart.findFirst({
      where: { id: cartId, tenantId, userId },
      include: {
        vendor: true,
        items: { include: { product: true }, orderBy: { createdAt: 'asc' } },
      },
    });
    if (!cart) throw new NotFoundException(`Cart ${cartId} not found`);

    return this.toCartDto(cart);
  }

  // ─── Update cart item ───

  async updateItem(
    userId: string,
    itemId: string,
    dto: UpdateCartItemDto,
  ): Promise<CartResponseDto> {
    const tenantId = this.requireTenant();

    const item = await this.prisma.cartItem.findUnique({
      where: { id: itemId },
      include: { cart: true },
    });
    if (!item || item.cart.tenantId !== tenantId || item.cart.userId !== userId) {
      throw new NotFoundException(`Cart item ${itemId} not found`);
    }

    const data: Prisma.CartItemUpdateInput = {};
    if (dto.quantity !== undefined) data.quantity = dto.quantity;
    if (dto.specialNotes !== undefined) data.specialNotes = dto.specialNotes;

    await this.prisma.cartItem.update({ where: { id: itemId }, data });

    return this.getCartById(userId, item.cartId);
  }

  // ─── Remove item from cart ───

  async removeItem(userId: string, itemId: string): Promise<void> {
    const tenantId = this.requireTenant();

    const item = await this.prisma.cartItem.findUnique({
      where: { id: itemId },
      include: { cart: true },
    });
    if (!item || item.cart.tenantId !== tenantId || item.cart.userId !== userId) {
      throw new NotFoundException(`Cart item ${itemId} not found`);
    }

    await this.prisma.cartItem.delete({ where: { id: itemId } });

    // If last item, delete the cart too
    const remaining = await this.prisma.cartItem.count({
      where: { cartId: item.cartId },
    });
    if (remaining === 0) {
      await this.prisma.cart.delete({ where: { id: item.cartId } });
    }
  }

  // ─── Clear entire cart ───

  async clearCart(userId: string, cartId: string): Promise<void> {
    const tenantId = this.requireTenant();

    const cart = await this.prisma.cart.findFirst({
      where: { id: cartId, tenantId, userId },
    });
    if (!cart) throw new NotFoundException(`Cart ${cartId} not found`);

    await this.prisma.cart.delete({ where: { id: cartId } });
  }

  // ─── Update cart meta ───

  async updateCart(
    userId: string,
    cartId: string,
    dto: UpdateCartDto,
  ): Promise<CartResponseDto> {
    const tenantId = this.requireTenant();

    const cart = await this.prisma.cart.findFirst({
      where: { id: cartId, tenantId, userId },
    });
    if (!cart) throw new NotFoundException(`Cart ${cartId} not found`);

    const data: Prisma.CartUpdateInput = {};
    if (dto.specialNotes !== undefined) data.specialNotes = dto.specialNotes;
    if (dto.scheduledAt !== undefined) data.scheduledAt = new Date(dto.scheduledAt);
    if (dto.branchId !== undefined) data.branch = { connect: { id: dto.branchId } };

    await this.prisma.cart.update({ where: { id: cartId }, data });

    return this.getCartById(userId, cartId);
  }

  // ─── Private helpers ───

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }

  private toCartDto(cart: {
    id: string;
    vendorId: string;
    specialNotes: string | null;
    scheduledAt: Date | null;
    vendor: { nameEn: string; nameAr: string };
    items: Array<{
      id: string;
      productId: string;
      variantId: string | null;
      quantity: number;
      unitPrice: Prisma.Decimal;
      specialNotes: string | null;
      modifiersJson: unknown;
      product: { nameEn: string; nameAr: string };
    }>;
  }): CartResponseDto {
    const items: CartItemResponseDto[] = cart.items.map((item) => {
      const unitPrice = Number(item.unitPrice);
      return {
        id: item.id,
        productId: item.productId,
        productNameEn: item.product.nameEn,
        productNameAr: item.product.nameAr,
        variantId: item.variantId,
        quantity: item.quantity,
        unitPrice,
        totalPrice: unitPrice * item.quantity,
        specialNotes: item.specialNotes,
        modifiers: Array.isArray(item.modifiersJson) ? item.modifiersJson : [],
      };
    });

    const subtotal = items.reduce((sum, i) => sum + i.totalPrice, 0);

    return {
      id: cart.id,
      vendorId: cart.vendorId,
      vendorNameEn: cart.vendor.nameEn,
      vendorNameAr: cart.vendor.nameAr,
      specialNotes: cart.specialNotes,
      scheduledAt: cart.scheduledAt ? cart.scheduledAt.toISOString() : null,
      items,
      subtotal,
    };
  }
}
