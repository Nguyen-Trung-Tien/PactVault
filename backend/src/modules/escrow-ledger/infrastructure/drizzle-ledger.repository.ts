import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, gte, inArray, isNull, lte, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DrizzleService } from '../../../infrastructure/database/drizzle.service';
import * as schema from '../../../infrastructure/database/schema';
import {
  ledgerAccounts,
  ledgerEntries,
  ledgerTransactions,
  users,
} from '../../../infrastructure/database/schema';
import type {
  LedgerAccountRecord,
  LedgerAccountType,
  LedgerEntryRecord,
  LedgerTransactionRecord,
} from '../domain/ledger.types';
import type {
  AdminLedgerEntryView,
  ILedgerRepository,
  ILedgerTxContext,
  InsertEntryInput,
  InsertTransactionInput,
  LedgerEntryView,
  ListAdminLedgerQuery,
  ListLedgerQuery,
  ReconciliationSummary,
  WalletSummary,
} from '../application/ports/ledger.repository.port';

type DbOrTx = NodePgDatabase<typeof schema>;

export class DrizzleLedgerTxContext implements ILedgerTxContext {
  constructor(public readonly tx: DbOrTx) {}

  async findTransactionByIdempotencyKey(key: string): Promise<LedgerTransactionRecord | null> {
    const [row] = await this.tx
      .select()
      .from(ledgerTransactions)
      .where(eq(ledgerTransactions.idempotencyKey, key))
      .limit(1);

    if (!row) {
      return null;
    }

    return {
      ...row,
      metadata: (row.metadata as Record<string, unknown>) ?? {},
    };
  }

  async lockAccountsAscending(accountIds: string[]): Promise<LedgerAccountRecord[]> {
    if (accountIds.length === 0) {
      return [];
    }
    return this.tx
      .select({
        id: ledgerAccounts.id,
        userId: ledgerAccounts.userId,
        accountType: ledgerAccounts.accountType,
        balanceVnd: ledgerAccounts.balanceVnd,
        version: ledgerAccounts.version,
      })
      .from(ledgerAccounts)
      .where(inArray(ledgerAccounts.id, accountIds))
      .orderBy(asc(ledgerAccounts.id))
      .for('update');
  }

  async insertTransaction(input: InsertTransactionInput): Promise<LedgerTransactionRecord> {
    const [created] = await this.tx
      .insert(ledgerTransactions)
      .values({
        idempotencyKey: input.idempotencyKey,
        txType: input.txType,
        status: 'POSTED',
        referenceType: input.referenceType,
        referenceId: input.referenceId,
        metadata: input.metadata,
      })
      .returning();

    if (!created) {
      throw new Error('Failed to insert ledger transaction');
    }

    return {
      ...created,
      metadata: (created.metadata as Record<string, unknown>) ?? {},
    };
  }

  async insertEntries(entries: InsertEntryInput[]): Promise<LedgerEntryRecord[]> {
    return this.tx
      .insert(ledgerEntries)
      .values(
        entries.map((entry) => ({
          transactionId: entry.transactionId,
          accountId: entry.accountId,
          direction: entry.direction,
          amountVnd: entry.amountVnd,
          balanceAfterVnd: entry.balanceAfterVnd,
        })),
      )
      .returning();
  }

  async updateAccountBalance(accountId: string, newBalanceVnd: number): Promise<void> {
    await this.tx
      .update(ledgerAccounts)
      .set({
        balanceVnd: newBalanceVnd,
        version: sql`${ledgerAccounts.version} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(ledgerAccounts.id, accountId));
  }

  async findUserAccount(
    userId: string,
    accountType: LedgerAccountType,
  ): Promise<LedgerAccountRecord | null> {
    const [row] = await this.tx
      .select({
        id: ledgerAccounts.id,
        userId: ledgerAccounts.userId,
        accountType: ledgerAccounts.accountType,
        balanceVnd: ledgerAccounts.balanceVnd,
        version: ledgerAccounts.version,
      })
      .from(ledgerAccounts)
      .where(and(eq(ledgerAccounts.userId, userId), eq(ledgerAccounts.accountType, accountType)))
      .limit(1);
    return row ?? null;
  }

  async findSystemAccount(accountType: LedgerAccountType): Promise<LedgerAccountRecord | null> {
    const [row] = await this.tx
      .select({
        id: ledgerAccounts.id,
        userId: ledgerAccounts.userId,
        accountType: ledgerAccounts.accountType,
        balanceVnd: ledgerAccounts.balanceVnd,
        version: ledgerAccounts.version,
      })
      .from(ledgerAccounts)
      .where(and(isNull(ledgerAccounts.userId), eq(ledgerAccounts.accountType, accountType)))
      .limit(1);
    return row ?? null;
  }
}

@Injectable()
export class DrizzleLedgerRepository implements ILedgerRepository {
  constructor(private readonly drizzle: DrizzleService) {}

  async runInTransaction<T>(
    fn: (tx: ILedgerTxContext) => Promise<T>,
    existingTx?: ILedgerTxContext,
  ): Promise<T> {
    if (existingTx) {
      return fn(existingTx);
    }
    return this.drizzle.db.transaction(async (tx) => {
      return fn(new DrizzleLedgerTxContext(tx));
    });
  }

  async getUserWalletSummary(userId: string): Promise<WalletSummary> {
    const rows = await this.drizzle.db
      .select({
        accountType: ledgerAccounts.accountType,
        balanceVnd: ledgerAccounts.balanceVnd,
      })
      .from(ledgerAccounts)
      .where(eq(ledgerAccounts.userId, userId));

    let availableVnd = 0;
    let escrowVnd = 0;
    let disputeHoldVnd = 0;

    for (const row of rows) {
      if (row.accountType === 'USER_AVAILABLE') {
        availableVnd = row.balanceVnd;
      } else if (row.accountType === 'USER_ESCROW') {
        escrowVnd = row.balanceVnd;
      } else if (row.accountType === 'USER_DISPUTE_HOLD') {
        disputeHoldVnd = row.balanceVnd;
      }
    }

    return { availableVnd, escrowVnd, disputeHoldVnd };
  }

  async listUserLedgerEntries(
    userId: string,
    query: ListLedgerQuery,
  ): Promise<{ items: LedgerEntryView[]; total: number }> {
    const conditions = [eq(ledgerAccounts.userId, userId)];
    if (query.txType) {
      conditions.push(eq(ledgerTransactions.txType, query.txType));
    }
    if (query.from) {
      conditions.push(gte(ledgerEntries.createdAt, query.from));
    }
    if (query.to) {
      conditions.push(lte(ledgerEntries.createdAt, query.to));
    }

    const whereClause = and(...conditions);
    const offset = (query.page - 1) * query.limit;

    const [items, totalRows] = await Promise.all([
      this.drizzle.db
        .select({
          id: ledgerEntries.id,
          transactionId: ledgerEntries.transactionId,
          txType: ledgerTransactions.txType,
          referenceType: ledgerTransactions.referenceType,
          referenceId: ledgerTransactions.referenceId,
          accountId: ledgerEntries.accountId,
          accountType: ledgerAccounts.accountType,
          direction: ledgerEntries.direction,
          amountVnd: ledgerEntries.amountVnd,
          balanceAfterVnd: ledgerEntries.balanceAfterVnd,
          createdAt: ledgerEntries.createdAt,
        })
        .from(ledgerEntries)
        .innerJoin(ledgerAccounts, eq(ledgerEntries.accountId, ledgerAccounts.id))
        .innerJoin(ledgerTransactions, eq(ledgerEntries.transactionId, ledgerTransactions.id))
        .where(whereClause)
        .orderBy(desc(ledgerEntries.createdAt))
        .limit(query.limit)
        .offset(offset),
      this.drizzle.db
        .select({ total: count() })
        .from(ledgerEntries)
        .innerJoin(ledgerAccounts, eq(ledgerEntries.accountId, ledgerAccounts.id))
        .innerJoin(ledgerTransactions, eq(ledgerEntries.transactionId, ledgerTransactions.id))
        .where(whereClause),
    ]);

    return {
      items,
      total: Number(totalRows[0]?.total ?? 0),
    };
  }

  async listAllLedgerEntries(
    query: ListAdminLedgerQuery,
  ): Promise<{ items: AdminLedgerEntryView[]; total: number }> {
    const conditions = [];
    if (query.txType) {
      conditions.push(eq(ledgerTransactions.txType, query.txType));
    }
    if (query.direction) {
      conditions.push(eq(ledgerEntries.direction, query.direction));
    }
    if (query.from) {
      conditions.push(gte(ledgerEntries.createdAt, query.from));
    }
    if (query.to) {
      conditions.push(lte(ledgerEntries.createdAt, query.to));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const offset = (query.page - 1) * query.limit;

    const [items, totalRows] = await Promise.all([
      this.drizzle.db
        .select({
          id: ledgerEntries.id,
          transactionId: ledgerEntries.transactionId,
          txType: ledgerTransactions.txType,
          referenceType: ledgerTransactions.referenceType,
          referenceId: ledgerTransactions.referenceId,
          accountId: ledgerEntries.accountId,
          accountType: ledgerAccounts.accountType,
          direction: ledgerEntries.direction,
          amountVnd: ledgerEntries.amountVnd,
          balanceAfterVnd: ledgerEntries.balanceAfterVnd,
          createdAt: ledgerEntries.createdAt,
          ownerUserId: ledgerAccounts.userId,
          ownerEmail: users.email,
        })
        .from(ledgerEntries)
        .innerJoin(ledgerAccounts, eq(ledgerEntries.accountId, ledgerAccounts.id))
        .innerJoin(ledgerTransactions, eq(ledgerEntries.transactionId, ledgerTransactions.id))
        .leftJoin(users, eq(ledgerAccounts.userId, users.id))
        .where(whereClause)
        .orderBy(desc(ledgerEntries.createdAt))
        .limit(query.limit)
        .offset(offset),
      this.drizzle.db
        .select({ total: count() })
        .from(ledgerEntries)
        .innerJoin(ledgerAccounts, eq(ledgerEntries.accountId, ledgerAccounts.id))
        .innerJoin(ledgerTransactions, eq(ledgerEntries.transactionId, ledgerTransactions.id))
        .where(whereClause),
    ]);

    return {
      items,
      total: Number(totalRows[0]?.total ?? 0),
    };
  }

  async getReconciliationSummary(): Promise<ReconciliationSummary> {
    const [totalsRows, systemAccounts] = await Promise.all([
      this.drizzle.db
        .select({
          direction: ledgerEntries.direction,
          total: sql<string>`COALESCE(SUM(${ledgerEntries.amountVnd}), 0)`,
        })
        .from(ledgerEntries)
        .groupBy(ledgerEntries.direction),
      this.drizzle.db
        .select({
          accountType: ledgerAccounts.accountType,
          balanceVnd: ledgerAccounts.balanceVnd,
        })
        .from(ledgerAccounts)
        .where(isNull(ledgerAccounts.userId))
        .orderBy(asc(ledgerAccounts.accountType)),
    ]);

    let totalDebitsVnd = 0;
    let totalCreditsVnd = 0;
    for (const row of totalsRows) {
      if (row.direction === 'DEBIT') {
        totalDebitsVnd = Number(row.total);
      } else {
        totalCreditsVnd = Number(row.total);
      }
    }

    return {
      balanced: totalDebitsVnd === totalCreditsVnd,
      totalDebitsVnd,
      totalCreditsVnd,
      systemAccounts,
    };
  }
}
