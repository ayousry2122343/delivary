import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import {
  Prisma,
  WalletType,
  WalletTransactionType,
  WalletTransactionReason,
} from '@prisma/client';
import type { WalletAccount, WalletTransaction } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { TenantContextService } from '../../infrastructure/cls/tenant-context.service';
import {
  TopUpDto,
  CreditDto,
  DebitDto,
  TransactionListQueryDto,
  WalletResponseDto,
  WalletTransactionResponseDto,
} from './dto/wallet.dto';

@Injectable()
export class WalletService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  async getOrCreateWallet(
    userId: string,
    type: WalletType,
    currency: string = 'EGP',
  ): Promise<WalletResponseDto> {
    const tenantId = this.requireTenant();

    let wallet = await this.prisma.walletAccount.findUnique({
      where: { tenantId_userId_type: { tenantId, userId, type } },
    });

    if (!wallet) {
      wallet = await this.prisma.walletAccount.create({
        data: { tenantId, userId, type, currency },
      });
    }

    return this.toWalletDto(wallet);
  }

  async getBalance(userId: string, type?: WalletType): Promise<WalletResponseDto> {
    const tenantId = this.requireTenant();

    const where: Prisma.WalletAccountWhereInput = { tenantId, userId };
    if (type) where.type = type;

    const wallet = await this.prisma.walletAccount.findFirst({ where });
    if (!wallet) throw new NotFoundException('Wallet not found');

    return this.toWalletDto(wallet);
  }

  async listMyWallets(userId: string): Promise<WalletResponseDto[]> {
    const tenantId = this.requireTenant();

    const wallets = await this.prisma.walletAccount.findMany({
      where: { tenantId, userId },
      orderBy: { type: 'asc' },
    });

    return wallets.map((w) => this.toWalletDto(w));
  }

  async topUp(userId: string, dto: TopUpDto): Promise<WalletTransactionResponseDto> {
    const tenantId = this.requireTenant();

    const wallet = await this.prisma.walletAccount.findFirst({
      where: { tenantId, userId, type: WalletType.CUSTOMER },
    });

    if (!wallet) {
      throw new NotFoundException(
        'Wallet not found. Create a wallet first.',
      );
    }

    return this.creditInternal(wallet.id, {
      amount: dto.amount,
      reason: WalletTransactionReason.TOP_UP,
      note: dto.note,
    });
  }

  async credit(dto: CreditDto): Promise<WalletTransactionResponseDto> {
    return this.creditInternal(dto.walletId, {
      amount: dto.amount,
      reason: dto.reason,
      referenceId: dto.referenceId,
      referenceType: dto.referenceType,
      note: dto.note,
    });
  }

  async debit(dto: DebitDto): Promise<WalletTransactionResponseDto> {
    return this.debitInternal(dto.walletId, {
      amount: dto.amount,
      reason: dto.reason,
      referenceId: dto.referenceId,
      referenceType: dto.referenceType,
      note: dto.note,
    });
  }

  async payWithWallet(
    userId: string,
    orderId: string,
    amount: number,
    currency: string = 'EGP',
  ): Promise<WalletTransactionResponseDto> {
    const tenantId = this.requireTenant();

    const wallet = await this.prisma.walletAccount.findFirst({
      where: { tenantId, userId, type: WalletType.CUSTOMER, currency },
    });
    if (!wallet) throw new NotFoundException('Customer wallet not found');

    return this.debitInternal(wallet.id, {
      amount,
      reason: WalletTransactionReason.ORDER_PAYMENT,
      referenceId: orderId,
      referenceType: 'order',
      note: `Payment for order`,
    });
  }

  async refundToWallet(
    userId: string,
    orderId: string,
    amount: number,
    currency: string = 'EGP',
  ): Promise<WalletTransactionResponseDto> {
    const tenantId = this.requireTenant();

    const wallet = await this.prisma.walletAccount.findFirst({
      where: { tenantId, userId, type: WalletType.CUSTOMER, currency },
    });
    if (!wallet) throw new NotFoundException('Customer wallet not found');

    return this.creditInternal(wallet.id, {
      amount,
      reason: WalletTransactionReason.ORDER_REFUND,
      referenceId: orderId,
      referenceType: 'order',
      note: `Refund for order`,
    });
  }

  async getTransactions(
    walletId: string,
    query: TransactionListQueryDto,
  ): Promise<{ data: WalletTransactionResponseDto[]; total: number }> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.WalletTransactionWhereInput = {
      walletId,
      ...(query.type && { type: query.type }),
    };

    const [txns, total] = await Promise.all([
      this.prisma.walletTransaction.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.walletTransaction.count({ where }),
    ]);

    return { data: txns.map((t) => this.toTxnDto(t)), total };
  }

  // ─── Internal helpers ───

  private async creditInternal(
    walletId: string,
    params: {
      amount: number;
      reason: WalletTransactionReason;
      referenceId?: string;
      referenceType?: string;
      note?: string;
    },
  ): Promise<WalletTransactionResponseDto> {
    const txn = await this.prisma.$transaction(async (tx) => {
      const wallet = await tx.walletAccount.findUnique({
        where: { id: walletId },
      });
      if (!wallet) throw new NotFoundException('Wallet not found');
      if (!wallet.isActive) throw new BadRequestException('Wallet is inactive');

      const balanceBefore = wallet.balance;
      const balanceAfter = balanceBefore.add(new Prisma.Decimal(params.amount));

      await tx.walletAccount.update({
        where: { id: walletId },
        data: { balance: balanceAfter },
      });

      return tx.walletTransaction.create({
        data: {
          walletId,
          type: WalletTransactionType.CREDIT,
          reason: params.reason,
          amount: params.amount,
          balanceBefore,
          balanceAfter,
          referenceId: params.referenceId ?? null,
          referenceType: params.referenceType ?? null,
          note: params.note ?? null,
        },
      });
    });

    return this.toTxnDto(txn);
  }

  private async debitInternal(
    walletId: string,
    params: {
      amount: number;
      reason: WalletTransactionReason;
      referenceId?: string;
      referenceType?: string;
      note?: string;
    },
  ): Promise<WalletTransactionResponseDto> {
    const txn = await this.prisma.$transaction(async (tx) => {
      const wallet = await tx.walletAccount.findUnique({
        where: { id: walletId },
      });
      if (!wallet) throw new NotFoundException('Wallet not found');
      if (!wallet.isActive) throw new BadRequestException('Wallet is inactive');

      const balanceBefore = wallet.balance;
      const balanceAfter = balanceBefore.sub(new Prisma.Decimal(params.amount));

      if (balanceAfter.lessThan(0)) {
        throw new BadRequestException('Insufficient balance');
      }

      await tx.walletAccount.update({
        where: { id: walletId },
        data: { balance: balanceAfter },
      });

      return tx.walletTransaction.create({
        data: {
          walletId,
          type: WalletTransactionType.DEBIT,
          reason: params.reason,
          amount: params.amount,
          balanceBefore,
          balanceAfter,
          referenceId: params.referenceId ?? null,
          referenceType: params.referenceType ?? null,
          note: params.note ?? null,
        },
      });
    });

    return this.toTxnDto(txn);
  }

  private requireTenant(): string {
    const tenantId = this.tenantCtx.getTenantId();
    if (!tenantId) throw new ForbiddenException('Tenant context required');
    return tenantId;
  }

  private toWalletDto(wallet: WalletAccount): WalletResponseDto {
    return {
      id: wallet.id,
      tenantId: wallet.tenantId,
      userId: wallet.userId,
      type: wallet.type,
      balance: Number(wallet.balance),
      currency: wallet.currency,
      isActive: wallet.isActive,
      createdAt: wallet.createdAt.toISOString(),
      updatedAt: wallet.updatedAt.toISOString(),
    };
  }

  private toTxnDto(txn: WalletTransaction): WalletTransactionResponseDto {
    return {
      id: txn.id,
      walletId: txn.walletId,
      type: txn.type,
      reason: txn.reason,
      amount: Number(txn.amount),
      balanceBefore: Number(txn.balanceBefore),
      balanceAfter: Number(txn.balanceAfter),
      referenceId: txn.referenceId,
      referenceType: txn.referenceType,
      note: txn.note,
      createdAt: txn.createdAt.toISOString(),
    };
  }
}
