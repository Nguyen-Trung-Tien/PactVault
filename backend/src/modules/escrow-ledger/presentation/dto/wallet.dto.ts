import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import type { LedgerDirection, LedgerTxType } from '../../domain/ledger.types';

const LEDGER_TX_TYPES: LedgerTxType[] = [
  'FAUCET_TOPUP',
  'FAUCET_WITHDRAW',
  'ESCROW_LOCK',
  'DISPUTE_FREEZE',
  'DISPUTE_UNFREEZE',
  'SETTLEMENT_REFUND',
  'SETTLEMENT_REWARD',
  'SETTLEMENT_FORFEIT',
  'ROUNDING_ADJUSTMENT',
];

export class WalletMutationDto {
  @ApiProperty({ example: 500000, minimum: 10000, maximum: 500000000 })
  @IsInt()
  @Min(10_000)
  @Max(500_000_000)
  amountVnd!: number;
}

export class ListLedgerQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;

  @ApiPropertyOptional({ enum: LEDGER_TX_TYPES })
  @IsOptional()
  @IsIn(LEDGER_TX_TYPES)
  txType?: LedgerTxType;

  @ApiPropertyOptional({ example: '2026-01-01T00:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-31T23:59:59.999Z' })
  @IsOptional()
  @IsDateString()
  to?: string;
}

const LEDGER_DIRECTIONS: LedgerDirection[] = ['DEBIT', 'CREDIT'];

export class ListAdminLedgerQueryDto extends ListLedgerQueryDto {
  @ApiPropertyOptional({ enum: LEDGER_DIRECTIONS })
  @IsOptional()
  @IsIn(LEDGER_DIRECTIONS)
  direction?: LedgerDirection;
}
