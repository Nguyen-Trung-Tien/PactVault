'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, type ApiPaginationMeta } from '@/shared/api/client';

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

export type LedgerDirection = 'DEBIT' | 'CREDIT';

export interface WalletSummary {
  availableVnd: number;
  escrowVnd: number;
  disputeHoldVnd: number;
}

export interface LedgerEntryItem {
  id: string;
  transactionId: string;
  txType: LedgerTxType;
  referenceType: string;
  referenceId: string;
  accountId: string;
  accountType: string;
  direction: LedgerDirection;
  amountVnd: number;
  balanceAfterVnd: number;
  createdAt: string;
}

export interface ListLedgerParams {
  page?: number;
  limit?: number;
  txType?: LedgerTxType | '';
  from?: string;
  to?: string;
}

export const walletKeys = {
  all: ['wallet'] as const,
  summary: () => [...walletKeys.all, 'summary'] as const,
  ledger: (params: ListLedgerParams) => [...walletKeys.all, 'ledger', params] as const,
};

export function useWalletSummary() {
  return useQuery({
    queryKey: walletKeys.summary(),
    queryFn: async () => {
      const res = await apiClient.get<WalletSummary>('/wallet/summary');
      return res.data;
    },
  });
}

export function useWalletLedger(params: ListLedgerParams) {
  return useQuery({
    queryKey: walletKeys.ledger(params),
    queryFn: async (): Promise<{ data: LedgerEntryItem[]; meta?: ApiPaginationMeta }> => {
      const res = await apiClient.get<LedgerEntryItem[]>('/wallet/ledger', {
        query: {
          page: params.page ?? 1,
          limit: params.limit ?? 20,
          txType: params.txType || undefined,
          from: params.from || undefined,
          to: params.to || undefined,
        },
      });
      return { data: res.data, meta: res.meta };
    },
  });
}

export function useWalletTopup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      amountVnd,
      idempotencyKey,
    }: {
      amountVnd: number;
      idempotencyKey: string;
    }) => {
      const res = await apiClient.post('/wallet/topup', { amountVnd }, { idempotencyKey });
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: walletKeys.all });
    },
  });
}

export function useWalletWithdraw() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      amountVnd,
      idempotencyKey,
    }: {
      amountVnd: number;
      idempotencyKey: string;
    }) => {
      const res = await apiClient.post('/wallet/withdraw', { amountVnd }, { idempotencyKey });
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: walletKeys.all });
    },
  });
}
