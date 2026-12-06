import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { IdempotencyKey } from '../../../common/decorators/idempotency-key.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { ScopeGuard } from '../../../common/guards/scope.guard';
import type { AuthUser } from '../../../common/types/auth-user.type';
import { LedgerService } from '../application/use-cases/ledger.service';
import { ListAdminLedgerQueryDto, ListLedgerQueryDto, WalletMutationDto } from './dto/wallet.dto';

@ApiTags('Wallet & Ledger')
@ApiBearerAuth()
@Controller()
@UseGuards(JwtAuthGuard, RolesGuard, ScopeGuard)
export class WalletController {
  constructor(private readonly ledgerService: LedgerService) {}

  @Get('wallet/summary')
  @ApiOperation({ summary: 'Get authenticated user 3-wallet VND balances' })
  async getSummary(@CurrentUser() user: AuthUser) {
    return this.ledgerService.getWalletSummary(user.userId);
  }

  @Get('wallet/ledger')
  @ApiOperation({ summary: 'List paginated ledger entries for the authenticated user' })
  async getLedger(@CurrentUser() user: AuthUser, @Query() query: ListLedgerQueryDto) {
    return this.ledgerService.getLedgerHistory(user.userId, {
      page: query.page,
      limit: query.limit,
      txType: query.txType,
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
    });
  }

  @Post('wallet/topup')
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @ApiOperation({ summary: 'Simulated VND wallet topup (Double-Entry FAUCET_TOPUP)' })
  async topup(
    @CurrentUser() user: AuthUser,
    @IdempotencyKey() idempotencyKey: string,
    @Body() dto: WalletMutationDto,
  ) {
    return this.ledgerService.topup(user.userId, dto.amountVnd, idempotencyKey);
  }

  @Post('wallet/withdraw')
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @ApiOperation({ summary: 'Simulated VND wallet withdrawal (Double-Entry FAUCET_WITHDRAW)' })
  async withdraw(
    @CurrentUser() user: AuthUser,
    @IdempotencyKey() idempotencyKey: string,
    @Body() dto: WalletMutationDto,
  ) {
    return this.ledgerService.withdraw(user.userId, dto.amountVnd, idempotencyKey);
  }

  @Get('admin/ledger/reconciliation')
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'Global double-entry ledger reconciliation (SUPER_ADMIN only)' })
  async getReconciliation() {
    return this.ledgerService.getReconciliation();
  }

  @Get('admin/ledger/entries')
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'List all system-wide ledger entries (SUPER_ADMIN only)' })
  async getAdminEntries(@Query() query: ListAdminLedgerQueryDto) {
    return this.ledgerService.getAdminLedgerEntries({
      page: query.page,
      limit: query.limit,
      txType: query.txType,
      direction: query.direction,
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
    });
  }
}
