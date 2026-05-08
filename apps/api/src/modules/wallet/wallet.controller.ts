import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole, WalletType } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { WalletService } from './wallet.service';
import {
  CreateWalletDto,
  TopUpDto,
  CreditDto,
  DebitDto,
  TransactionListQueryDto,
} from './dto/wallet.dto';

@ApiTags('wallet')
@ApiBearerAuth()
@Controller('wallet')
@UseGuards(JwtAuthGuard, RolesGuard)
export class WalletController {
  constructor(private readonly wallet: WalletService) {}

  // ─── Customer / Driver endpoints ───

  @Get()
  @Roles(UserRole.CUSTOMER, UserRole.DRIVER, UserRole.VENDOR_OWNER)
  @ApiOperation({ summary: 'List my wallets' })
  async listMyWallets(@CurrentUser() user: { id: string }) {
    const data = await this.wallet.listMyWallets(user.id);
    return { data };
  }

  @Post()
  @Roles(UserRole.CUSTOMER, UserRole.DRIVER, UserRole.VENDOR_OWNER)
  @ApiOperation({ summary: 'Create or get wallet' })
  async createWallet(
    @CurrentUser() user: { id: string },
    @Body() dto: CreateWalletDto,
  ) {
    return { data: await this.wallet.getOrCreateWallet(user.id, dto.type, dto.currency) };
  }

  @Get(':type')
  @Roles(UserRole.CUSTOMER, UserRole.DRIVER, UserRole.VENDOR_OWNER)
  @ApiOperation({ summary: 'Get specific wallet by type' })
  async getWallet(
    @CurrentUser() user: { id: string },
    @Param('type') type: WalletType,
  ) {
    return { data: await this.wallet.getBalance(user.id, type) };
  }

  @Post('top-up')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.CUSTOMER, UserRole.DRIVER)
  @ApiOperation({ summary: 'Top up my wallet' })
  async topUp(
    @CurrentUser() user: { id: string },
    @Body() dto: TopUpDto,
  ) {
    return { data: await this.wallet.topUp(user.id, dto) };
  }

  @Get(':type/transactions')
  @Roles(UserRole.CUSTOMER, UserRole.DRIVER, UserRole.VENDOR_OWNER)
  @ApiOperation({ summary: 'Transaction history for a wallet type' })
  async getTransactions(
    @CurrentUser() user: { id: string },
    @Param('type') type: WalletType,
    @Query() query: TransactionListQueryDto,
  ) {
    const walletDto = await this.wallet.getBalance(user.id, type);
    const result = await this.wallet.getTransactions(walletDto.id, query);
    return { data: result.data, meta: { total: result.total } };
  }

  // ─── Admin endpoints ───

  @Get('admin/user/:userId')
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Get wallets for a specific user (admin)' })
  async getUserWallets(@Param('userId') userId: string) {
    const data = await this.wallet.listMyWallets(userId);
    return { data };
  }

  @Post('admin/credit')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Credit a wallet (admin adjustment)' })
  async adminCredit(@Body() dto: CreditDto) {
    return { data: await this.wallet.credit(dto) };
  }

  @Post('admin/debit')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.TENANT_ADMIN, UserRole.PLATFORM_SUPER_ADMIN)
  @ApiOperation({ summary: 'Debit a wallet (admin adjustment)' })
  async adminDebit(@Body() dto: DebitDto) {
    return { data: await this.wallet.debit(dto) };
  }
}
