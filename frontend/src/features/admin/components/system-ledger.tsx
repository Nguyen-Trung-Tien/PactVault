'use client';

import type { ColumnDef } from '@tanstack/react-table';
import { AlertTriangle, CheckCircle2, Scale } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { parseAsInteger, parseAsString, useQueryState } from 'nuqs';
import { useMemo } from 'react';
import { DataTable } from '@/components/shared/data-table';
import { ErrorState } from '@/components/shared/error-state';
import { MoneyDisplay } from '@/components/shared/money-display';
import { PageHeader } from '@/components/shared/page-header';
import { RoleGate } from '@/components/shared/role-gate';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
  useAdminLedgerEntries,
  useAdminReconciliation,
  type AdminLedgerEntryItem,
} from '@/features/admin/api';
import { AdminAccessDenied } from '@/features/admin/components/admin-access-denied';
import { useAuth } from '@/features/auth/auth-provider';
import type { LedgerDirection, LedgerTxType } from '@/features/wallet/api';
import { getLocalizedErrorMessage } from '@/shared/api/use-api-error';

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

export function SystemLedgerView() {
  const t = useTranslations();
  const locale = useLocale();
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  const [page, setPage] = useQueryState('page', parseAsInteger.withDefault(1));
  const [txType, setTxType] = useQueryState('txType', parseAsString.withDefault(''));
  const [direction, setDirection] = useQueryState('direction', parseAsString.withDefault(''));
  const [from, setFrom] = useQueryState('from', parseAsString.withDefault(''));
  const [to, setTo] = useQueryState('to', parseAsString.withDefault(''));

  const reconQuery = useAdminReconciliation(isSuperAdmin);
  const entriesQuery = useAdminLedgerEntries(
    {
      page,
      limit: 20,
      txType: (txType as LedgerTxType) || '',
      direction: (direction as LedgerDirection) || '',
      from: from ? new Date(`${from}T00:00:00.000Z`).toISOString() : undefined,
      to: to ? new Date(`${to}T23:59:59.999Z`).toISOString() : undefined,
    },
    isSuperAdmin,
  );

  const dateFmt = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
        dateStyle: 'short',
        timeStyle: 'medium',
      }),
    [locale],
  );

  const columns: ColumnDef<AdminLedgerEntryItem, unknown>[] = useMemo(
    () => [
      {
        accessorKey: 'createdAt',
        header: t('admin.ledger.columns.createdAt'),
        cell: ({ row }) => (
          <span className="whitespace-nowrap font-mono text-xs text-[var(--text-secondary)]">
            {dateFmt.format(new Date(row.original.createdAt))}
          </span>
        ),
      },
      {
        accessorKey: 'txType',
        header: t('admin.ledger.columns.txType'),
        cell: ({ row }) => (
          <Badge variant="outline" className="font-mono text-[11px]">
            {row.original.txType}
          </Badge>
        ),
      },
      {
        accessorKey: 'accountType',
        header: t('admin.ledger.columns.account'),
        cell: ({ row }) => (
          <div className="min-w-0 max-w-[220px]">
            <p className="truncate font-mono text-xs font-medium text-[var(--text-primary)]">
              {row.original.accountType}
            </p>
            {row.original.ownerEmail ? (
              <p className="truncate text-[11px] text-[var(--text-secondary)]">
                {row.original.ownerEmail}
              </p>
            ) : null}
          </div>
        ),
      },
      {
        accessorKey: 'direction',
        header: t('admin.ledger.columns.direction'),
        cell: ({ row }) => (
          <Badge variant={row.original.direction === 'CREDIT' ? 'verified' : 'secondary'}>
            {row.original.direction}
          </Badge>
        ),
      },
      {
        accessorKey: 'amountVnd',
        header: t('admin.ledger.columns.amount'),
        cell: ({ row }) => (
          <MoneyDisplay
            amount={row.original.amountVnd}
            className="font-semibold text-[var(--text-primary)]"
          />
        ),
      },
      {
        accessorKey: 'balanceAfterVnd',
        header: t('admin.ledger.columns.balanceAfter'),
        cell: ({ row }) => (
          <MoneyDisplay
            amount={row.original.balanceAfterVnd}
            className="text-xs text-[var(--text-secondary)]"
          />
        ),
      },
      {
        accessorKey: 'referenceId',
        header: t('admin.ledger.columns.reference'),
        cell: ({ row }) => (
          <span className="font-mono text-[11px] text-[var(--text-secondary)]">
            {row.original.referenceType}:{row.original.referenceId.slice(0, 8)}
          </span>
        ),
      },
    ],
    [dateFmt, t],
  );

  const recon = reconQuery.data;
  const variance = recon ? recon.totalDebitsVnd - recon.totalCreditsVnd : 0;

  return (
    <RoleGate
      currentRole={user?.role}
      allowedRoles={['SUPER_ADMIN']}
      fallback={<AdminAccessDenied />}
    >
      <div className="min-w-0 space-y-6">
        <PageHeader
          title={t('admin.reconciliation')}
          subtitle={t('admin.ledger.subtitle')}
          breadcrumbs={[
            { label: t('admin.title'), href: '/admin' },
            { label: t('admin.reconciliation') },
          ]}
        />

        {/* Global Reconciliation Banner */}
        {reconQuery.isLoading ? (
          <Skeleton className="h-28 w-full rounded-2xl" />
        ) : reconQuery.isError ? (
          <ErrorState
            description={getLocalizedErrorMessage(reconQuery.error, t)}
            onRetry={() => void reconQuery.refetch()}
          />
        ) : recon ? (
          <Card
            className={
              recon.balanced
                ? 'border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/5'
                : 'border-[var(--status-risk-high)]/50 bg-[var(--status-risk-high)]/10'
            }
          >
            <CardContent className="grid grid-cols-1 gap-4 p-5 md:grid-cols-4 md:items-center">
              <div className="flex items-center gap-3">
                {recon.balanced ? (
                  <CheckCircle2 className="h-7 w-7 shrink-0 text-[var(--accent-primary)]" />
                ) : (
                  <AlertTriangle className="h-7 w-7 shrink-0 text-[var(--status-risk-high)]" />
                )}
                <div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {t('admin.commandCenter.reconciliationKpi')}
                  </p>
                  <p className="text-base font-bold text-[var(--text-primary)]">
                    {recon.balanced
                      ? t('admin.commandCenter.balanced')
                      : t('admin.commandCenter.alert')}
                  </p>
                </div>
              </div>
              <div>
                <p className="text-xs text-[var(--text-secondary)]">
                  {t('admin.ledger.totalDebits')}
                </p>
                <p className="text-lg font-bold text-[var(--text-primary)]">
                  <MoneyDisplay amount={recon.totalDebitsVnd} />
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--text-secondary)]">
                  {t('admin.ledger.totalCredits')}
                </p>
                <p className="text-lg font-bold text-[var(--text-primary)]">
                  <MoneyDisplay amount={recon.totalCreditsVnd} />
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--text-secondary)]">
                  {t('admin.ledger.difference')}
                </p>
                <p className="text-lg font-bold text-[var(--text-primary)]">
                  <MoneyDisplay amount={variance} showSign />
                </p>
              </div>
            </CardContent>
          </Card>
        ) : null}

        {/* SYSTEM_* Pools */}
        {recon ? (
          <Card className="min-w-0">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Scale className="h-4 w-4 text-[var(--accent-primary)]" />
                <span>{t('admin.ledger.systemPoolsTitle')}</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {recon.systemAccounts.map((acc) => (
                <div
                  key={acc.accountType}
                  className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]/60 p-3"
                >
                  <p className="truncate font-mono text-xs text-[var(--text-secondary)]">
                    {acc.accountType}
                  </p>
                  <p className="mt-1 text-lg font-bold text-[var(--text-primary)]">
                    <MoneyDisplay amount={acc.balanceVnd} />
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
        ) : null}

        {/* System-wide Ledger Entries */}
        <div className="space-y-2">
          <CardHeader className="px-0 pb-1">
            <CardTitle className="text-base">{t('admin.ledger.entriesTitle')}</CardTitle>
            <CardDescription>{t('admin.ledger.subtitle')}</CardDescription>
          </CardHeader>

          {entriesQuery.isError ? (
            <ErrorState
              description={getLocalizedErrorMessage(entriesQuery.error, t)}
              onRetry={() => void entriesQuery.refetch()}
            />
          ) : (
            <DataTable
              columns={columns}
              data={entriesQuery.data?.data ?? []}
              isLoading={entriesQuery.isLoading}
              totalItems={entriesQuery.data?.meta?.total}
              pageSize={20}
              searchable={false}
              toolbarSlot={
                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    value={txType || 'ALL'}
                    onValueChange={(v) => {
                      void setTxType(v === 'ALL' ? '' : v);
                      void setPage(1);
                    }}
                  >
                    <SelectTrigger className="w-[190px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">{t('admin.ledger.allTxTypes')}</SelectItem>
                      {TX_TYPES.map((type) => (
                        <SelectItem key={type} value={type}>
                          {type}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select
                    value={direction || 'ALL'}
                    onValueChange={(v) => {
                      void setDirection(v === 'ALL' ? '' : v);
                      void setPage(1);
                    }}
                  >
                    <SelectTrigger className="w-[160px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">{t('admin.ledger.allDirections')}</SelectItem>
                      <SelectItem value="DEBIT">DEBIT</SelectItem>
                      <SelectItem value="CREDIT">CREDIT</SelectItem>
                    </SelectContent>
                  </Select>

                  <Input
                    type="date"
                    value={from}
                    onChange={(e) => {
                      void setFrom(e.target.value);
                      void setPage(1);
                    }}
                    className="w-[150px]"
                  />
                  <Input
                    type="date"
                    value={to}
                    onChange={(e) => {
                      void setTo(e.target.value);
                      void setPage(1);
                    }}
                    className="w-[150px]"
                  />
                </div>
              }
            />
          )}
        </div>
      </div>
    </RoleGate>
  );
}
