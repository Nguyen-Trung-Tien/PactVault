import type {
  LedgerAccountRecord,
  LedgerAccountType,
  LedgerDirection,
  LedgerEntryRecord,
  LedgerTransactionRecord,
  LedgerTxType,
} from '../../domain/ledger.types';

export const LEDGER_REPOSITORY = Symbol('LEDGER_REPOSITORY');

export interface InsertTransactionInput {
  idempotencyKey: string;
  txType: LedgerTxType;
  referenceType: string;
  referenceId: string;
  metadata: Record<string, unknown>;
}

export interface InsertEntryInput {
  transactionId: string;
  accountId: string;
  direction: LedgerDirection;
  amountVnd: number;
  balanceAfterVnd: number;
}

export interface ILedgerTxContext {
  findTransactionByIdempotencyKey(key: string): Promise<LedgerTransactionRecord | null>;
  lockAccountsAscending(accountIds: string[]): Promise<LedgerAccountRecord[]>;
  insertTransaction(input: InsertTransactionInput): Promise<LedgerTransactionRecord>;
  insertEntries(entries: InsertEntryInput[]): Promise<LedgerEntryRecord[]>;
  updateAccountBalance(accountId: string, newBalanceVnd: number): Promise<void>;
  findUserAccount(userId: string, accountType: LedgerAccountType): Promise<LedgerAccountRecord | null>;
  findSystemAccount(accountType: LedgerAccountType): Promise<LedgerAccountRecord | null>;
}

export interface ListLedgerQuery {
  page: number;
  limit: number;
  txType?: LedgerTxType;
  from?: Date;
  to?: Date;
}

export interface ListAdminLedgerQuery extends ListLedgerQuery {
  direction?: LedgerDirection;
}

export interface LedgerEntryView {
  id: string;
  transactionId: string;
  txType: LedgerTxType;
  referenceType: string;
  referenceId: string;
  accountId: string;
  accountType: LedgerAccountType;
  direction: LedgerDirection;
  amountVnd: number;
  balanceAfterVnd: number;
  createdAt: Date;
}

export interface AdminLedgerEntryView extends LedgerEntryView {
  ownerUserId: string | null;
  ownerEmail: string | null;
}

export interface WalletSummary {
  availableVnd: number;
  escrowVnd: number;
  disputeHoldVnd: number;
}

export interface ReconciliationSummary {
  balanced: boolean;
  totalDebitsVnd: number;
  totalCreditsVnd: number;
  systemAccounts: Array<{
    accountType: LedgerAccountType;
    balanceVnd: number;
  }>;
}

export interface ILedgerRepository {
  runInTransaction<T>(
    fn: (tx: ILedgerTxContext) => Promise<T>,
    existingTx?: ILedgerTxContext,
  ): Promise<T>;
  getUserWalletSummary(userId: string): Promise<WalletSummary>;
  listUserLedgerEntries(
    userId: string,
    query: ListLedgerQuery,
  ): Promise<{ items: LedgerEntryView[]; total: number }>;
  listAllLedgerEntries(
    query: ListAdminLedgerQuery,
  ): Promise<{ items: AdminLedgerEntryView[]; total: number }>;
  getReconciliationSummary(): Promise<ReconciliationSummary>;
}
