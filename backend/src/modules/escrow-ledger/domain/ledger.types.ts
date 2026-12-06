import { DomainError } from '../../../common/exceptions/domain.error';

export type LedgerAccountType =
  | 'USER_AVAILABLE'
  | 'USER_ESCROW'
  | 'USER_DISPUTE_HOLD'
  | 'SYSTEM_FAUCET_POOL'
  | 'SYSTEM_ESCROW_HOLD'
  | 'SYSTEM_FORFEIT_POOL'
  | 'SYSTEM_ROUNDING_POOL';

export type LedgerTxType =
  | 'FAUCET_TOPUP'
  | 'FAUCET_WITHDRAW'
  | 'ESCROW_LOCK'
  | 'DISPUTE_FREEZE'
  | 'DISPUTE_UNFREEZE'
  | 'SETTLEMENT_REFUND'
  | 'SETTLEMENT_REWARD'
  | 'SETTLEMENT_FORFEIT'
  | 'ROUNDING_ADJUSTMENT';

export type LedgerTxStatus = 'PENDING' | 'POSTED' | 'REVERSED';

export type LedgerDirection = 'DEBIT' | 'CREDIT';

export interface TransferLeg {
  accountId: string;
  direction: LedgerDirection;
  amountVnd: number;
}

export interface LedgerAccountRecord {
  id: string;
  userId: string | null;
  accountType: LedgerAccountType;
  balanceVnd: number;
  version: number;
}

export interface LedgerTransactionRecord {
  id: string;
  idempotencyKey: string;
  txType: LedgerTxType;
  status: LedgerTxStatus;
  referenceType: string;
  referenceId: string;
  metadata: Record<string, unknown>;
  createdAt: Date;
}

export interface LedgerEntryRecord {
  id: string;
  transactionId: string;
  accountId: string;
  direction: LedgerDirection;
  amountVnd: number;
  balanceAfterVnd: number;
  createdAt: Date;
}

export interface PoolDistributionResult {
  shareVnd: number;
  remainderVnd: number;
  legs: TransferLeg[];
}

export function assertBalancedLegs(legs: TransferLeg[]): void {
  if (legs.length < 2) {
    throw new DomainError('LEDGER_IMBALANCE_DETECTED', 500, {
      reason: 'AT_LEAST_TWO_LEGS_REQUIRED',
    });
  }

  let totalDebit = 0n;
  let totalCredit = 0n;

  for (const leg of legs) {
    if (!Number.isSafeInteger(leg.amountVnd) || leg.amountVnd <= 0) {
      throw new DomainError('VALIDATION_FAILED', 400, {
        fields: ['amountVnd'],
        reason: 'AMOUNT_MUST_BE_POSITIVE_INTEGER',
      });
    }
    const amt = BigInt(leg.amountVnd);
    if (leg.direction === 'DEBIT') {
      totalDebit += amt;
    } else {
      totalCredit += amt;
    }
  }

  if (totalDebit !== totalCredit || totalDebit === 0n) {
    throw new DomainError('LEDGER_IMBALANCE_DETECTED', 500, {
      totalDebit: totalDebit.toString(),
      totalCredit: totalCredit.toString(),
    });
  }
}

/**
 * Splits an integer VND pool evenly across winners using BigInt division.
 * Any indivisible remainder is routed to SYSTEM_ROUNDING_POOL so SUM(DEBIT) === SUM(CREDIT).
 */
export function computePoolDistribution(
  totalPoolVnd: number,
  sourceAccountId: string,
  winnerAccountIds: string[],
  roundingPoolAccountId: string,
): PoolDistributionResult {
  if (!Number.isSafeInteger(totalPoolVnd) || totalPoolVnd <= 0) {
    throw new DomainError('VALIDATION_FAILED', 400, {
      fields: ['totalPoolVnd'],
    });
  }
  if (winnerAccountIds.length === 0) {
    throw new DomainError('VALIDATION_FAILED', 400, {
      fields: ['winnerAccountIds'],
    });
  }

  const totalBig = BigInt(totalPoolVnd);
  const countBig = BigInt(winnerAccountIds.length);
  const shareBig = totalBig / countBig;
  const remainderBig = totalBig % countBig;

  const legs: TransferLeg[] = [
    {
      accountId: sourceAccountId,
      direction: 'DEBIT',
      amountVnd: totalPoolVnd,
    },
  ];

  if (shareBig > 0n) {
    const shareNumber = Number(shareBig);
    for (const winnerId of winnerAccountIds) {
      legs.push({
        accountId: winnerId,
        direction: 'CREDIT',
        amountVnd: shareNumber,
      });
    }
  }

  if (remainderBig > 0n) {
    legs.push({
      accountId: roundingPoolAccountId,
      direction: 'CREDIT',
      amountVnd: Number(remainderBig),
    });
  }

  assertBalancedLegs(legs);

  return {
    shareVnd: Number(shareBig),
    remainderVnd: Number(remainderBig),
    legs,
  };
}
