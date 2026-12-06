import { describe, expect, it } from 'vitest';
import { AppException } from '../../../../common/exceptions/app.exception';
import {
  type LedgerAccountRecord,
  type LedgerAccountType,
  type LedgerEntryRecord,
  type LedgerTransactionRecord,
} from '../../domain/ledger.types';
import type {
  ILedgerRepository,
  ILedgerTxContext,
  InsertEntryInput,
  InsertTransactionInput,
} from '../ports/ledger.repository.port';
import { LedgerService } from './ledger.service';

class InMemoryLedgerStore implements ILedgerRepository {
  public accounts = new Map<string, LedgerAccountRecord>();
  public transactions = new Map<string, LedgerTransactionRecord>();
  public entries: LedgerEntryRecord[] = [];
  public lastLockedOrder: string[] = [];

  seedAccount(acc: LedgerAccountRecord): void {
    this.accounts.set(acc.id, { ...acc });
  }

  async runInTransaction<T>(
    fn: (tx: ILedgerTxContext) => Promise<T>,
    existingTx?: ILedgerTxContext,
  ): Promise<T> {
    if (existingTx) {
      return fn(existingTx);
    }

    const txCtx: ILedgerTxContext = {
      findTransactionByIdempotencyKey: (key: string) => {
        for (const tx of this.transactions.values()) {
          if (tx.idempotencyKey === key) {
            return Promise.resolve(tx);
          }
        }
        return Promise.resolve(null);
      },
      lockAccountsAscending: (accountIds: string[]) => {
        this.lastLockedOrder = [...accountIds];
        return Promise.resolve(
          accountIds
            .map((id) => this.accounts.get(id))
            .filter((a): a is LedgerAccountRecord => Boolean(a)),
        );
      },
      insertTransaction: (input: InsertTransactionInput) => {
        const record: LedgerTransactionRecord = {
          id: `tx-${this.transactions.size + 1}`,
          idempotencyKey: input.idempotencyKey,
          txType: input.txType,
          status: 'POSTED',
          referenceType: input.referenceType,
          referenceId: input.referenceId,
          metadata: input.metadata,
          createdAt: new Date(),
        };
        this.transactions.set(record.id, record);
        return Promise.resolve(record);
      },
      insertEntries: (items: InsertEntryInput[]) => {
        const created = items.map((item, idx) => ({
          id: `entry-${this.entries.length + idx + 1}`,
          ...item,
          createdAt: new Date(),
        }));
        this.entries.push(...created);
        return Promise.resolve(created);
      },
      updateAccountBalance: (accountId: string, newBalanceVnd: number) => {
        const acc = this.accounts.get(accountId);
        if (acc) {
          acc.balanceVnd = newBalanceVnd;
          acc.version += 1;
        }
        return Promise.resolve();
      },
      findUserAccount: (userId: string, accountType: LedgerAccountType) => {
        for (const acc of this.accounts.values()) {
          if (acc.userId === userId && acc.accountType === accountType) {
            return Promise.resolve(acc);
          }
        }
        return Promise.resolve(null);
      },
      findSystemAccount: (accountType: LedgerAccountType) => {
        for (const acc of this.accounts.values()) {
          if (acc.userId === null && acc.accountType === accountType) {
            return Promise.resolve(acc);
          }
        }
        return Promise.resolve(null);
      },
    };

    return fn(txCtx);
  }

  getUserWalletSummary(userId: string) {
    let availableVnd = 0;
    let escrowVnd = 0;
    let disputeHoldVnd = 0;
    for (const acc of this.accounts.values()) {
      if (acc.userId !== userId) continue;
      if (acc.accountType === 'USER_AVAILABLE') availableVnd = acc.balanceVnd;
      if (acc.accountType === 'USER_ESCROW') escrowVnd = acc.balanceVnd;
      if (acc.accountType === 'USER_DISPUTE_HOLD') disputeHoldVnd = acc.balanceVnd;
    }
    return Promise.resolve({ availableVnd, escrowVnd, disputeHoldVnd });
  }

  listUserLedgerEntries() {
    return Promise.resolve({ items: [], total: 0 });
  }

  listAllLedgerEntries() {
    return Promise.resolve({ items: [], total: 0 });
  }

  getReconciliationSummary() {
    return Promise.resolve({
      balanced: true,
      totalDebitsVnd: 0,
      totalCreditsVnd: 0,
      systemAccounts: [],
    });
  }
}

describe('LedgerService', () => {
  it('executes balanced double-entry transfer and locks accounts in ascending ID order', async () => {
    const store = new InMemoryLedgerStore();
    store.seedAccount({
      id: 'acc-z',
      userId: 'user-1',
      accountType: 'USER_AVAILABLE',
      balanceVnd: 500_000,
      version: 1,
    });
    store.seedAccount({
      id: 'acc-a',
      userId: 'user-1',
      accountType: 'USER_ESCROW',
      balanceVnd: 0,
      version: 1,
    });

    const service = new LedgerService(store);
    const tx = await service.executeTransfer({
      idempotencyKey: 'idem-1',
      txType: 'ESCROW_LOCK',
      referenceType: 'PACT',
      referenceId: 'pact-1',
      legs: [
        { accountId: 'acc-z', direction: 'DEBIT', amountVnd: 200_000 },
        { accountId: 'acc-a', direction: 'CREDIT', amountVnd: 200_000 },
      ],
    });

    expect(tx.status).toBe('POSTED');
    expect(store.lastLockedOrder).toEqual(['acc-a', 'acc-z']);
    expect(store.accounts.get('acc-z')?.balanceVnd).toBe(300_000);
    expect(store.accounts.get('acc-a')?.balanceVnd).toBe(200_000);

    const debitSum = store.entries
      .filter((e) => e.direction === 'DEBIT')
      .reduce((s, e) => s + e.amountVnd, 0);
    const creditSum = store.entries
      .filter((e) => e.direction === 'CREDIT')
      .reduce((s, e) => s + e.amountVnd, 0);
    expect(debitSum).toBe(creditSum);
    expect(debitSum).toBe(200_000);
  });

  it('replays identical idempotency key without double-posting and rejects payload mismatch', async () => {
    const store = new InMemoryLedgerStore();
    store.seedAccount({
      id: 'acc-1',
      userId: 'user-1',
      accountType: 'USER_AVAILABLE',
      balanceVnd: 1_000_000,
      version: 1,
    });
    store.seedAccount({
      id: 'acc-2',
      userId: 'user-1',
      accountType: 'USER_ESCROW',
      balanceVnd: 0,
      version: 1,
    });

    const service = new LedgerService(store);
    const first = await service.executeTransfer({
      idempotencyKey: 'idem-replay',
      txType: 'ESCROW_LOCK',
      referenceType: 'PACT',
      referenceId: 'pact-1',
      legs: [
        { accountId: 'acc-1', direction: 'DEBIT', amountVnd: 100_000 },
        { accountId: 'acc-2', direction: 'CREDIT', amountVnd: 100_000 },
      ],
    });

    const replay = await service.executeTransfer({
      idempotencyKey: 'idem-replay',
      txType: 'ESCROW_LOCK',
      referenceType: 'PACT',
      referenceId: 'pact-1',
      legs: [
        { accountId: 'acc-1', direction: 'DEBIT', amountVnd: 100_000 },
        { accountId: 'acc-2', direction: 'CREDIT', amountVnd: 100_000 },
      ],
    });

    expect(replay.id).toBe(first.id);
    expect(store.accounts.get('acc-1')?.balanceVnd).toBe(900_000);

    await expect(
      service.executeTransfer({
        idempotencyKey: 'idem-replay',
        txType: 'ESCROW_LOCK',
        referenceType: 'PACT',
        referenceId: 'pact-1',
        legs: [
          { accountId: 'acc-1', direction: 'DEBIT', amountVnd: 250_000 },
          { accountId: 'acc-2', direction: 'CREDIT', amountVnd: 250_000 },
        ],
      }),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
  });

  it('blocks user account from going negative with LEDGER_INSUFFICIENT_FUNDS', async () => {
    const store = new InMemoryLedgerStore();
    store.seedAccount({
      id: 'acc-1',
      userId: 'user-1',
      accountType: 'USER_AVAILABLE',
      balanceVnd: 50_000,
      version: 1,
    });
    store.seedAccount({
      id: 'acc-2',
      userId: 'user-1',
      accountType: 'USER_ESCROW',
      balanceVnd: 0,
      version: 1,
    });

    const service = new LedgerService(store);
    await expect(
      service.executeTransfer({
        idempotencyKey: 'idem-low',
        txType: 'ESCROW_LOCK',
        referenceType: 'PACT',
        referenceId: 'pact-1',
        legs: [
          { accountId: 'acc-1', direction: 'DEBIT', amountVnd: 100_000 },
          { accountId: 'acc-2', direction: 'CREDIT', amountVnd: 100_000 },
        ],
      }),
    ).rejects.toMatchObject({ code: 'LEDGER_INSUFFICIENT_FUNDS' });
  });

  it('rejects imbalanced legs with LEDGER_IMBALANCE_DETECTED', async () => {
    const store = new InMemoryLedgerStore();
    const service = new LedgerService(store);

    await expect(
      service.executeTransfer({
        idempotencyKey: 'idem-unbalanced',
        txType: 'ESCROW_LOCK',
        referenceType: 'PACT',
        referenceId: 'pact-1',
        legs: [
          { accountId: 'acc-1', direction: 'DEBIT', amountVnd: 100_000 },
          { accountId: 'acc-2', direction: 'CREDIT', amountVnd: 99_999 },
        ],
      }),
    ).rejects.toMatchObject({ code: 'LEDGER_IMBALANCE_DETECTED' });
  });

  it('distributes 100,000 VND across 3 winners routing 1 VND remainder to SYSTEM_ROUNDING_POOL with SUM(DEBIT) === SUM(CREDIT)', async () => {
    const store = new InMemoryLedgerStore();
    store.seedAccount({
      id: 'sys-forfeit',
      userId: null,
      accountType: 'SYSTEM_FORFEIT_POOL',
      balanceVnd: 100_000,
      version: 1,
    });
    store.seedAccount({
      id: 'sys-rounding',
      userId: null,
      accountType: 'SYSTEM_ROUNDING_POOL',
      balanceVnd: 0,
      version: 1,
    });
    store.seedAccount({
      id: 'win-1',
      userId: 'u1',
      accountType: 'USER_AVAILABLE',
      balanceVnd: 0,
      version: 1,
    });
    store.seedAccount({
      id: 'win-2',
      userId: 'u2',
      accountType: 'USER_AVAILABLE',
      balanceVnd: 0,
      version: 1,
    });
    store.seedAccount({
      id: 'win-3',
      userId: 'u3',
      accountType: 'USER_AVAILABLE',
      balanceVnd: 0,
      version: 1,
    });

    const service = new LedgerService(store);
    const result = await service.distributePool({
      idempotencyKey: 'idem-pool-100k-3',
      txType: 'SETTLEMENT_REWARD',
      referenceType: 'PACT',
      referenceId: 'pact-1',
      totalPoolVnd: 100_000,
      sourceAccountId: 'sys-forfeit',
      winnerAccountIds: ['win-1', 'win-2', 'win-3'],
    });

    expect(result.shareVnd).toBe(33_333);
    expect(result.remainderVnd).toBe(1);
    expect(store.accounts.get('win-1')?.balanceVnd).toBe(33_333);
    expect(store.accounts.get('win-2')?.balanceVnd).toBe(33_333);
    expect(store.accounts.get('win-3')?.balanceVnd).toBe(33_333);
    expect(store.accounts.get('sys-rounding')?.balanceVnd).toBe(1);
    expect(store.accounts.get('sys-forfeit')?.balanceVnd).toBe(0);

    const debitSum = store.entries
      .filter((e) => e.direction === 'DEBIT')
      .reduce((s, e) => s + e.amountVnd, 0);
    const creditSum = store.entries
      .filter((e) => e.direction === 'CREDIT')
      .reduce((s, e) => s + e.amountVnd, 0);
    expect(debitSum).toBe(100_000);
    expect(creditSum).toBe(100_000);
    expect(AppException).toBeDefined();
  });
});
