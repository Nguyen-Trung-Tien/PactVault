import { createHash } from 'node:crypto';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { AppException } from '../../../../common/exceptions/app.exception';
import {
  assertBalancedLegs,
  computePoolDistribution,
  type LedgerTransactionRecord,
  type LedgerTxType,
  type TransferLeg,
} from '../../domain/ledger.types';
import {
  type ILedgerRepository,
  type ILedgerTxContext,
  LEDGER_REPOSITORY,
  type ListAdminLedgerQuery,
  type ListLedgerQuery,
  type ReconciliationSummary,
  type WalletSummary,
} from '../ports/ledger.repository.port';

export interface ExecuteTransferInput {
  idempotencyKey: string;
  txType: LedgerTxType;
  referenceType: string;
  referenceId: string;
  legs: TransferLeg[];
  metadata?: Record<string, unknown>;
}

export interface DistributePoolInput {
  idempotencyKey: string;
  txType: LedgerTxType;
  referenceType: string;
  referenceId: string;
  totalPoolVnd: number;
  sourceAccountId: string;
  winnerAccountIds: string[];
  roundingPoolAccountId?: string;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class LedgerService {
  constructor(
    @Inject(LEDGER_REPOSITORY) private readonly ledgerRepo: ILedgerRepository,
  ) {}

  async executeTransfer(
    input: ExecuteTransferInput,
    existingTx?: ILedgerTxContext,
  ): Promise<LedgerTransactionRecord> {
    if (!input.idempotencyKey || input.idempotencyKey.trim().length === 0) {
      throw new AppException('IDEMPOTENCY_KEY_REQUIRED', HttpStatus.BAD_REQUEST);
    }

    assertBalancedLegs(input.legs);
    const payloadHash = this.computePayloadHash(input);

    return this.ledgerRepo.runInTransaction(async (tx) => {
      const existing = await tx.findTransactionByIdempotencyKey(input.idempotencyKey);
      if (existing) {
        const existingHash = existing.metadata['payloadHash'];
        if (existingHash && existingHash !== payloadHash) {
          throw new AppException('IDEMPOTENCY_CONFLICT', HttpStatus.CONFLICT, {
            idempotencyKey: input.idempotencyKey,
          });
        }
        return existing;
      }

      const uniqueSortedAccountIds = [...new Set(input.legs.map((l) => l.accountId))].sort((a, b) =>
        a.localeCompare(b),
      );
      const lockedAccounts = await tx.lockAccountsAscending(uniqueSortedAccountIds);

      if (lockedAccounts.length !== uniqueSortedAccountIds.length) {
        throw new AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND, {
          entity: 'LedgerAccount',
        });
      }

      const accountMap = new Map(lockedAccounts.map((acc) => [acc.id, { ...acc }]));
      const entriesToInsert: Array<{
        accountId: string;
        direction: 'DEBIT' | 'CREDIT';
        amountVnd: number;
        balanceAfterVnd: number;
      }> = [];

      for (const leg of input.legs) {
        const account = accountMap.get(leg.accountId);
        if (!account) {
          throw new AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND, {
            entity: 'LedgerAccount',
            id: leg.accountId,
          });
        }

        const nextBalance =
          leg.direction === 'DEBIT'
            ? account.balanceVnd - leg.amountVnd
            : account.balanceVnd + leg.amountVnd;

        if (account.userId !== null && nextBalance < 0) {
          throw new AppException('LEDGER_INSUFFICIENT_FUNDS', HttpStatus.UNPROCESSABLE_ENTITY, {
            accountId: account.id,
            availableVnd: account.balanceVnd,
            requiredAmountVnd: leg.amountVnd,
          });
        }

        account.balanceVnd = nextBalance;
        entriesToInsert.push({
          accountId: account.id,
          direction: leg.direction,
          amountVnd: leg.amountVnd,
          balanceAfterVnd: nextBalance,
        });
      }

      const createdTx = await tx.insertTransaction({
        idempotencyKey: input.idempotencyKey,
        txType: input.txType,
        referenceType: input.referenceType,
        referenceId: input.referenceId,
        metadata: {
          ...(input.metadata ?? {}),
          payloadHash,
        },
      });

      await tx.insertEntries(
        entriesToInsert.map((entry) => ({
          transactionId: createdTx.id,
          ...entry,
        })),
      );

      for (const account of accountMap.values()) {
        await tx.updateAccountBalance(account.id, account.balanceVnd);
      }

      return createdTx;
    }, existingTx);
  }

  async distributePool(
    input: DistributePoolInput,
    existingTx?: ILedgerTxContext,
  ): Promise<{
    transaction: LedgerTransactionRecord;
    shareVnd: number;
    remainderVnd: number;
  }> {
    return this.ledgerRepo.runInTransaction(async (tx) => {
      let roundingPoolId = input.roundingPoolAccountId;
      if (!roundingPoolId) {
        const roundingAcc = await tx.findSystemAccount('SYSTEM_ROUNDING_POOL');
        if (!roundingAcc) {
          throw new AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND, {
            entity: 'SystemLedgerAccount',
            accountType: 'SYSTEM_ROUNDING_POOL',
          });
        }
        roundingPoolId = roundingAcc.id;
      }

      const distribution = computePoolDistribution(
        input.totalPoolVnd,
        input.sourceAccountId,
        input.winnerAccountIds,
        roundingPoolId,
      );

      const transaction = await this.executeTransfer(
        {
          idempotencyKey: input.idempotencyKey,
          txType: input.txType,
          referenceType: input.referenceType,
          referenceId: input.referenceId,
          legs: distribution.legs,
          metadata: {
            ...(input.metadata ?? {}),
            shareVnd: distribution.shareVnd,
            remainderVnd: distribution.remainderVnd,
          },
        },
        tx,
      );

      return {
        transaction,
        shareVnd: distribution.shareVnd,
        remainderVnd: distribution.remainderVnd,
      };
    }, existingTx);
  }

  async topup(
    userId: string,
    amountVnd: number,
    idempotencyKey: string,
  ): Promise<LedgerTransactionRecord> {
    return this.ledgerRepo.runInTransaction(async (tx) => {
      const [userAvailable, faucetPool] = await Promise.all([
        tx.findUserAccount(userId, 'USER_AVAILABLE'),
        tx.findSystemAccount('SYSTEM_FAUCET_POOL'),
      ]);

      if (!userAvailable || !faucetPool) {
        throw new AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND, {
          entity: 'LedgerAccount',
        });
      }

      return this.executeTransfer(
        {
          idempotencyKey,
          txType: 'FAUCET_TOPUP',
          referenceType: 'USER',
          referenceId: userId,
          legs: [
            { accountId: faucetPool.id, direction: 'DEBIT', amountVnd },
            { accountId: userAvailable.id, direction: 'CREDIT', amountVnd },
          ],
          metadata: { userId },
        },
        tx,
      );
    });
  }

  async withdraw(
    userId: string,
    amountVnd: number,
    idempotencyKey: string,
  ): Promise<LedgerTransactionRecord> {
    return this.ledgerRepo.runInTransaction(async (tx) => {
      const [userAvailable, faucetPool] = await Promise.all([
        tx.findUserAccount(userId, 'USER_AVAILABLE'),
        tx.findSystemAccount('SYSTEM_FAUCET_POOL'),
      ]);

      if (!userAvailable || !faucetPool) {
        throw new AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND, {
          entity: 'LedgerAccount',
        });
      }

      return this.executeTransfer(
        {
          idempotencyKey,
          txType: 'FAUCET_WITHDRAW',
          referenceType: 'USER',
          referenceId: userId,
          legs: [
            { accountId: userAvailable.id, direction: 'DEBIT', amountVnd },
            { accountId: faucetPool.id, direction: 'CREDIT', amountVnd },
          ],
          metadata: { userId },
        },
        tx,
      );
    });
  }

  async getWalletSummary(userId: string): Promise<WalletSummary> {
    return this.ledgerRepo.getUserWalletSummary(userId);
  }

  async getLedgerHistory(userId: string, query: ListLedgerQuery) {
    const { items, total } = await this.ledgerRepo.listUserLedgerEntries(userId, query);
    return {
      data: items,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async getReconciliation(): Promise<ReconciliationSummary> {
    return this.ledgerRepo.getReconciliationSummary();
  }

  async getAdminLedgerEntries(query: ListAdminLedgerQuery) {
    const { items, total } = await this.ledgerRepo.listAllLedgerEntries(query);
    return {
      data: items,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  private computePayloadHash(input: ExecuteTransferInput): string {
    const normalizedLegs = [...input.legs]
      .sort((a, b) =>
        `${a.accountId}:${a.direction}`.localeCompare(`${b.accountId}:${b.direction}`),
      )
      .map((l) => `${l.accountId}:${l.direction}:${l.amountVnd}`)
      .join('|');

    const raw = `${input.txType}|${input.referenceType}|${input.referenceId}|${normalizedLegs}`;
    return createHash('sha256').update(raw).digest('hex');
  }
}
