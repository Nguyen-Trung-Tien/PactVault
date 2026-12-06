'use client';

import { useQueries } from '@tanstack/react-query';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Clock,
  FileSignature,
  Plus,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { motion } from 'motion/react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { CountdownBadge } from '@/components/shared/countdown-badge';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorState } from '@/components/shared/error-state';
import { MoneyDisplay } from '@/components/shared/money-display';
import { PactScoreGauge } from '@/components/shared/pact-score-gauge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/features/auth/auth-provider';
import { checkinKeys, type CheckinRecord } from '@/features/checkins/api';
import { usePactsList, type PactStatus } from '@/features/pacts/api';
import { useWalletLedger, useWalletSummary } from '@/features/wallet/api';
import { apiClient } from '@/shared/api/client';
import { getLocalizedErrorMessage } from '@/shared/api/use-api-error';
import { cn } from '@/shared/lib/cn';
import { bentoItem, bentoStagger } from '@/shared/lib/motion';

function getPactStatusVariant(
  status: PactStatus,
): 'default' | 'secondary' | 'verified' | 'warning' | 'destructive' {
  switch (status) {
    case 'ACTIVE':
    case 'LOCKED':
    case 'SETTLED':
      return 'verified';
    case 'READY':
      return 'default';
    case 'DISPUTED':
      return 'destructive';
    case 'CANCELLED':
      return 'secondary';
    default:
      return 'warning';
  }
}

export function DashboardBento() {
  const t = useTranslations();
  const locale = useLocale();
  const { user } = useAuth();

  const walletSummaryQuery = useWalletSummary();
  const pactsQuery = usePactsList({ page: 1, limit: 10 });
  const ledgerQuery = useWalletLedger({ page: 1, limit: 5 });

  const activePacts = useMemo(
    () =>
      (pactsQuery.data?.data ?? []).filter((p) =>
        ['ACTIVE', 'LOCKED', 'DISPUTED', 'READY', 'DRAFT'].includes(p.status),
      ),
    [pactsQuery.data],
  );

  const checkinsPacts = useMemo(
    () => activePacts.filter((p) => p.status === 'ACTIVE' || p.status === 'LOCKED').slice(0, 5),
    [activePacts],
  );

  const checkinsQueries = useQueries({
    queries: checkinsPacts.map((pact) => ({
      queryKey: checkinKeys.byPact(pact.id, 'PENDING'),
      queryFn: async () => {
        const res = await apiClient.get<CheckinRecord[]>(`/pacts/${pact.id}/checkins`, {
          query: { status: 'PENDING' },
        });
        return { pact, checkins: res.data };
      },
      staleTime: 30_000,
    })),
  });

  const nearestCheckin = useMemo(() => {
    const candidates: Array<{
      pactId: string;
      pactTitle: string;
      timezone: string;
      checkin: CheckinRecord;
      dueMs: number;
    }> = [];

    for (const q of checkinsQueries) {
      if (!q.data) continue;
      for (const c of q.data.checkins) {
        if (c.userId !== user?.id) continue;
        candidates.push({
          pactId: q.data.pact.id,
          pactTitle: q.data.pact.title,
          timezone: q.data.pact.timezone,
          checkin: c,
          dueMs: new Date(c.dueAt).getTime(),
        });
      }
    }

    candidates.sort((a, b) => a.dueMs - b.dueMs);
    return candidates[0] ?? null;
  }, [checkinsQueries, user?.id]);

  const isNearestUrgentRed = useMemo(() => {
    if (!nearestCheckin) return false;
    const diffHours = (nearestCheckin.dueMs - Date.now()) / 3_600_000;
    return diffHours < 3;
  }, [nearestCheckin]);

  const isLoading =
    walletSummaryQuery.isLoading || pactsQuery.isLoading || ledgerQuery.isLoading;

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Skeleton className="h-44 rounded-2xl" />
        <Skeleton className="h-44 rounded-2xl" />
        <Skeleton className="h-80 rounded-2xl md:col-span-2 xl:row-span-2" />
        <Skeleton className="h-64 rounded-2xl md:col-span-2" />
      </div>
    );
  }

  const firstError = walletSummaryQuery.error ?? pactsQuery.error ?? ledgerQuery.error;
  if (firstError) {
    return (
      <ErrorState
        description={getLocalizedErrorMessage(firstError, t)}
        onRetry={() => {
          void walletSummaryQuery.refetch();
          void pactsQuery.refetch();
          void ledgerQuery.refetch();
        }}
      />
    );
  }

  const summary = walletSummaryQuery.data;
  const ledgerEntries = ledgerQuery.data?.data ?? [];

  return (
    <motion.div
      variants={bentoStagger}
      initial="hidden"
      animate="visible"
      className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4"
    >
      {/* Block 1: Escrow Summary */}
      <motion.div variants={bentoItem} className="min-w-0">
        <Card className="flex h-full flex-col justify-between border-[var(--border-hairline)] bg-[var(--bg-card)]">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-[var(--text-secondary)]">
              {t('dashboard.escrowCardTitle')}
            </CardTitle>
            <Wallet className="h-4 w-4 text-[var(--status-escrow)]" />
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                {t('dashboard.escrowLockedLabel')}
              </p>
              <p className="mt-0.5 text-2xl font-bold text-[var(--status-escrow)]">
                <MoneyDisplay amount={summary?.escrowVnd ?? 0} />
              </p>
            </div>
            <div className="flex items-center justify-between border-t border-[var(--border-hairline)] pt-2.5 text-xs">
              <span className="text-[var(--text-secondary)]">{t('dashboard.availableLabel')}</span>
              <MoneyDisplay
                amount={summary?.availableVnd ?? 0}
                className="font-semibold text-[var(--text-primary)]"
              />
            </div>
            <Button asChild variant="outline" size="sm" className="w-full">
              <Link href="/wallet">
                <span>{t('dashboard.openWallet')}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </motion.div>

      {/* Block 2: Nearest Check-in Countdown */}
      <motion.div variants={bentoItem} className="min-w-0">
        <Card
          className={cn(
            'flex h-full flex-col justify-between border-[var(--border-hairline)] bg-[var(--bg-card)]',
            isNearestUrgentRed && 'border-[var(--status-risk-high)]/60 bg-[var(--status-risk-high)]/5',
          )}
        >
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-[var(--text-secondary)]">
              {t('dashboard.urgentCardTitle')}
            </CardTitle>
            <Clock
              className={cn(
                'h-4 w-4',
                isNearestUrgentRed
                  ? 'text-[var(--status-risk-high)]'
                  : 'text-[var(--status-risk-medium)]',
              )}
            />
          </CardHeader>
          <CardContent className="space-y-3">
            {nearestCheckin ? (
              <>
                <div className="min-w-0 space-y-1.5">
                  <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                    {nearestCheckin.pactTitle}
                  </p>
                  <CountdownBadge
                    targetIso={nearestCheckin.checkin.dueAt}
                    urgentThresholdHours={3}
                  />
                </div>
                <Button asChild size="sm" className="w-full">
                  <Link href={`/pacts/${nearestCheckin.pactId}`}>
                    <span>{t('dashboard.urgentCta')}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </>
            ) : (
              <div className="space-y-1 py-2">
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  {t('dashboard.urgentEmptyTitle')}
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  {t('dashboard.urgentEmptyDesc')}
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>

      {/* Block 3: Active Pacts Grid (Span 2, Row 2) */}
      <motion.div variants={bentoItem} className="min-w-0 md:col-span-2 xl:row-span-2">
        <Card className="flex h-full flex-col border-[var(--border-hairline)] bg-[var(--bg-card)]">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <div className="flex items-center gap-2">
              <FileSignature className="h-4 w-4 text-[var(--accent-primary)]" />
              <CardTitle className="text-base">{t('dashboard.activePactsTitle')}</CardTitle>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/pacts">{t('actions.viewAll')}</Link>
            </Button>
          </CardHeader>
          <CardContent className="flex-1">
            {activePacts.length === 0 ? (
              <EmptyState
                icon={ShieldCheck}
                title={t('dashboard.activePactsEmptyTitle')}
                description={t('dashboard.activePactsEmptyDesc')}
                action={
                  <Button asChild size="sm">
                    <Link href="/pacts/new">
                      <Plus className="h-4 w-4" />
                      <span>{t('dashboard.createFirstPact')}</span>
                    </Link>
                  </Button>
                }
              />
            ) : (
              <div className="space-y-3">
                {activePacts.slice(0, 4).map((pact) => (
                  <Link
                    key={pact.id}
                    href={
                      pact.status === 'DRAFT' || pact.status === 'READY'
                        ? `/pacts/${pact.id}/edit`
                        : `/pacts/${pact.id}`
                    }
                    className="block rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]/40 p-3.5 transition-colors hover:bg-[var(--bg-elevated)]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                          {pact.title}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                          <MoneyDisplay amount={pact.stakeAmountVnd} />
                          <span>•</span>
                          <span>{t(`pacts.types.${pact.pactType}`)}</span>
                        </div>
                      </div>
                      <Badge variant={getPactStatusVariant(pact.status)} className="shrink-0">
                        {t(`pacts.status.${pact.status}`)}
                      </Badge>
                    </div>
                    <div className="mt-3">
                      <PactScoreGauge score={pact.pactScore} />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>

      {/* Block 4: Mini Ledger Tape (Span 2) */}
      <motion.div variants={bentoItem} className="min-w-0 md:col-span-2">
        <Card className="flex h-full flex-col border-[var(--border-hairline)] bg-[var(--bg-card)]">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-base">{t('dashboard.ledgerTapeTitle')}</CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link href="/wallet">{t('actions.viewAll')}</Link>
            </Button>
          </CardHeader>
          <CardContent className="flex-1">
            {ledgerEntries.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
                <p className="text-xs text-[var(--text-secondary)]">
                  {t('dashboard.ledgerEmpty')}
                </p>
                <Button asChild size="sm" variant="outline">
                  <Link href="/pacts/new">
                    <Plus className="h-3.5 w-3.5" />
                    <span>{t('pacts.create')}</span>
                  </Link>
                </Button>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--border-hairline)]">
                {ledgerEntries.map((entry) => {
                  const isCredit = entry.direction === 'CREDIT';
                  return (
                    <li
                      key={entry.id}
                      className="flex items-center justify-between gap-3 py-2.5 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div
                          className={cn(
                            'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
                            isCredit
                              ? 'bg-[var(--status-verified)]/12 text-[var(--status-verified)]'
                              : 'bg-[var(--status-risk-medium)]/12 text-[var(--status-risk-medium)]',
                          )}
                        >
                          {isCredit ? (
                            <ArrowDownLeft className="h-3.5 w-3.5" />
                          ) : (
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[var(--text-primary)]">
                            {t(`wallet.txTypes.${entry.txType}`)}
                          </p>
                          <p className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                            {new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
                              dateStyle: 'short',
                              timeStyle: 'short',
                            }).format(new Date(entry.createdAt))}
                          </p>
                        </div>
                      </div>
                      <MoneyDisplay
                        amount={isCredit ? entry.amountVnd : -entry.amountVnd}
                        showSign
                        className={cn(
                          'shrink-0 font-semibold',
                          isCredit
                            ? 'text-[var(--status-verified)]'
                            : 'text-[var(--text-primary)]',
                        )}
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </motion.div>
    </motion.div>
  );
}
