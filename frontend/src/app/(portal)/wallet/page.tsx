'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { ColumnDef } from '@tanstack/react-table';
import { ArrowDownLeft, ArrowUpRight, Lock, Plus, ShieldAlert, Wallet } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { parseAsInteger, parseAsString, useQueryState } from 'nuqs';
import { Suspense, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { DataTable } from '@/components/shared/data-table';
import { ErrorState } from '@/components/shared/error-state';
import { FormModal } from '@/components/shared/form-modal';
import { MoneyDisplay } from '@/components/shared/money-display';
import { PageHeader } from '@/components/shared/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  useWalletLedger,
  useWalletSummary,
  useWalletTopup,
  useWalletWithdraw,
  type LedgerEntryItem,
  type LedgerTxType,
} from '@/features/wallet/api';
import { walletMutationSchema, type WalletMutationFormValues } from '@/features/wallet/schemas';
import { getLocalizedErrorMessage } from '@/shared/api/use-api-error';
import { cn } from '@/shared/lib/cn';

const TX_TYPES: LedgerTxType[] = [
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

function WalletContent() {
  const t = useTranslations();
  const locale = useLocale();

  const [page, setPage] = useQueryState('page', parseAsInteger.withDefault(1));
  const [limit] = useQueryState('limit', parseAsInteger.withDefault(20));
  const [txType, setTxType] = useQueryState('txType', parseAsString.withDefault(''));
  const [from, setFrom] = useQueryState('from', parseAsString.withDefault(''));
  const [to, setTo] = useQueryState('to', parseAsString.withDefault(''));

  const [topupOpen, setTopupOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);

  const summaryQuery = useWalletSummary();
  const ledgerQuery = useWalletLedger({
    page,
    limit,
    txType: (txType as LedgerTxType) || '',
    from: from || undefined,
    to: to || undefined,
  });

  const topupMutation = useWalletTopup();
  const withdrawMutation = useWalletWithdraw();

  const topupForm = useForm<WalletMutationFormValues>({
    resolver: zodResolver(walletMutationSchema),
    defaultValues: { amountVnd: 500_000 },
  });

  const withdrawForm = useForm<WalletMutationFormValues>({
    resolver: zodResolver(walletMutationSchema),
    defaultValues: { amountVnd: 100_000 },
  });

  const handleTopup = topupForm.handleSubmit(async (values) => {
    try {
      await topupMutation.mutateAsync({
        amountVnd: Number(values.amountVnd),
        idempotencyKey: crypto.randomUUID(),
      });
      toast.success(t('wallet.topupSuccess'));
      setTopupOpen(false);
    } catch (error) {
      toast.error(getLocalizedErrorMessage(error, t));
    }
  });

  const handleWithdraw = withdrawForm.handleSubmit(async (values) => {
    try {
      await withdrawMutation.mutateAsync({
        amountVnd: Number(values.amountVnd),
        idempotencyKey: crypto.randomUUID(),
      });
      toast.success(t('wallet.withdrawSuccess'));
      setWithdrawOpen(false);
    } catch (error) {
      toast.error(getLocalizedErrorMessage(error, t));
    }
  });

  const columns = useMemo<ColumnDef<LedgerEntryItem, unknown>[]>(
    () => [
      {
        accessorKey: 'createdAt',
        header: t('wallet.columns.time'),
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
            {new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
              dateStyle: 'short',
              timeStyle: 'short',
            }).format(new Date(row.original.createdAt))}
          </span>
        ),
      },
      {
        accessorKey: 'txType',
        header: t('wallet.columns.txType'),
        cell: ({ row }) => (
          <Badge variant="outline">{t(`wallet.txTypes.${row.original.txType}`)}</Badge>
        ),
      },
      {
        accessorKey: 'direction',
        header: t('wallet.columns.direction'),
        cell: ({ row }) => {
          const isCredit = row.original.direction === 'CREDIT';
          return (
            <span
              className={cn(
                'inline-flex items-center gap-1 font-mono text-xs font-medium',
                isCredit ? 'text-[var(--status-verified)]' : 'text-[var(--status-risk-medium)]',
              )}
            >
              {isCredit ? (
                <ArrowDownLeft className="h-3.5 w-3.5" />
              ) : (
                <ArrowUpRight className="h-3.5 w-3.5" />
              )}
              {row.original.direction}
            </span>
          );
        },
      },
      {
        accessorKey: 'amountVnd',
        header: t('wallet.columns.amount'),
        cell: ({ row }) => {
          const isCredit = row.original.direction === 'CREDIT';
          return (
            <MoneyDisplay
              amount={isCredit ? row.original.amountVnd : -row.original.amountVnd}
              showSign
              className={cn(
                'font-semibold',
                isCredit ? 'text-[var(--status-verified)]' : 'text-[var(--text-primary)]',
              )}
            />
          );
        },
      },
      {
        accessorKey: 'balanceAfterVnd',
        header: t('wallet.columns.balanceAfter'),
        cell: ({ row }) => <MoneyDisplay amount={row.original.balanceAfterVnd} />,
      },
      {
        accessorKey: 'referenceType',
        header: t('wallet.columns.reference'),
        cell: ({ row }) => (
          <span className="font-mono text-[11px] text-[var(--text-secondary)]">
            {row.original.referenceType}
          </span>
        ),
      },
    ],
    [locale, t],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('wallet.title')}
        subtitle={t('wallet.subtitle')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" onClick={() => setTopupOpen(true)}>
              <Plus className="h-4 w-4" />
              <span>{t('wallet.topup')}</span>
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setWithdrawOpen(true)}>
              <ArrowUpRight className="h-4 w-4" />
              <span>{t('wallet.withdraw')}</span>
            </Button>
          </div>
        }
      />

      {/* 3 Balance KPI Cards */}
      {summaryQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Skeleton className="h-32 rounded-2xl" />
          <Skeleton className="h-32 rounded-2xl" />
          <Skeleton className="h-32 rounded-2xl" />
        </div>
      ) : summaryQuery.isError ? (
        <ErrorState
          description={getLocalizedErrorMessage(summaryQuery.error, t)}
          onRetry={() => void summaryQuery.refetch()}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Card className="border-[var(--border-hairline)] bg-[var(--bg-card)]">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-[var(--text-secondary)]">
                {t('wallet.available')}
              </CardTitle>
              <Wallet className="h-4 w-4 text-[var(--status-verified)]" />
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-[var(--status-verified)]">
                <MoneyDisplay amount={summaryQuery.data?.availableVnd ?? 0} />
              </p>
            </CardContent>
          </Card>

          <Card className="border-[var(--border-hairline)] bg-[var(--bg-card)]">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-[var(--text-secondary)]">
                {t('wallet.escrow')}
              </CardTitle>
              <Lock className="h-4 w-4 text-[var(--status-escrow)]" />
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-[var(--status-escrow)]">
                <MoneyDisplay amount={summaryQuery.data?.escrowVnd ?? 0} />
              </p>
            </CardContent>
          </Card>

          <Card className="border-[var(--border-hairline)] bg-[var(--bg-card)]">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-[var(--text-secondary)]">
                {t('wallet.disputeHold')}
              </CardTitle>
              <ShieldAlert className="h-4 w-4 text-[var(--status-risk-medium)]" />
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-[var(--status-risk-medium)]">
                <MoneyDisplay amount={summaryQuery.data?.disputeHoldVnd ?? 0} />
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Ledger Filters + DataTable */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              {t('wallet.columns.txType')}
            </span>
            <Select
              value={txType || 'ALL'}
              onValueChange={(val) => {
                void setPage(1);
                void setTxType(val === 'ALL' ? null : val);
              }}
            >
              <SelectTrigger className="w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{t('wallet.allTxTypes')}</SelectItem>
                {TX_TYPES.map((type) => (
                  <SelectItem key={type} value={type}>
                    {t(`wallet.txTypes.${type}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              {t('wallet.fromDate')}
            </span>
            <Input
              type="date"
              value={from ? from.slice(0, 10) : ''}
              onChange={(e) => {
                void setPage(1);
                void setFrom(e.target.value ? `${e.target.value}T00:00:00.000Z` : null);
              }}
              className="w-40"
            />
          </div>

          <div className="space-y-1">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              {t('wallet.toDate')}
            </span>
            <Input
              type="date"
              value={to ? to.slice(0, 10) : ''}
              onChange={(e) => {
                void setPage(1);
                void setTo(e.target.value ? `${e.target.value}T23:59:59.999Z` : null);
              }}
              className="w-40"
            />
          </div>

          {txType || from || to ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                void setPage(1);
                void setTxType(null);
                void setFrom(null);
                void setTo(null);
              }}
            >
              {t('wallet.clearFilters')}
            </Button>
          ) : null}
        </div>

        {ledgerQuery.isError ? (
          <ErrorState
            description={getLocalizedErrorMessage(ledgerQuery.error, t)}
            onRetry={() => void ledgerQuery.refetch()}
          />
        ) : (
          <DataTable
            columns={columns}
            data={ledgerQuery.data?.data ?? []}
            isLoading={ledgerQuery.isLoading}
            totalItems={ledgerQuery.data?.meta?.total}
            pageSize={limit}
            searchable={false}
          />
        )}
      </div>

      {/* Simulated Top-up Modal */}
      <FormModal
        open={topupOpen}
        onOpenChange={setTopupOpen}
        title={t('wallet.topup')}
        description={t('wallet.topupDesc')}
        submitLabel={t('wallet.topup')}
        isPending={topupMutation.isPending}
        onSubmit={handleTopup}
      >
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[var(--text-secondary)]">
            {t('wallet.amountLabel')}
          </label>
          <Input
            type="number"
            min={10000}
            max={500000000}
            step={10000}
            placeholder={t('wallet.amountPlaceholder')}
            {...topupForm.register('amountVnd')}
          />
          {topupForm.formState.errors.amountVnd?.message ? (
            <p className="text-xs text-[var(--status-risk-high)]">
              {t(topupForm.formState.errors.amountVnd.message)}
            </p>
          ) : null}
        </div>
      </FormModal>

      {/* Simulated Withdraw Modal */}
      <FormModal
        open={withdrawOpen}
        onOpenChange={setWithdrawOpen}
        title={t('wallet.withdraw')}
        description={t('wallet.withdrawDesc')}
        submitLabel={t('wallet.withdraw')}
        isPending={withdrawMutation.isPending}
        onSubmit={handleWithdraw}
      >
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[var(--text-secondary)]">
            {t('wallet.amountLabel')}
          </label>
          <Input
            type="number"
            min={10000}
            max={500000000}
            step={10000}
            placeholder={t('wallet.amountPlaceholder')}
            {...withdrawForm.register('amountVnd')}
          />
          {withdrawForm.formState.errors.amountVnd?.message ? (
            <p className="text-xs text-[var(--status-risk-high)]">
              {t(withdrawForm.formState.errors.amountVnd.message)}
            </p>
          ) : null}
        </div>
      </FormModal>
    </div>
  );
}

export default function WalletPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
      <WalletContent />
    </Suspense>
  );
}
