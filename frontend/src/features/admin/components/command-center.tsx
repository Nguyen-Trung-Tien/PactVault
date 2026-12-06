'use client';

import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Gavel,
  Play,
  Scale,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { CountdownBadge } from '@/components/shared/countdown-badge';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorState } from '@/components/shared/error-state';
import { MoneyDisplay } from '@/components/shared/money-display';
import { PageHeader } from '@/components/shared/page-header';
import { RoleGate } from '@/components/shared/role-gate';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  useAdminReconciliation,
  useArbitrationQueue,
  useTriggerScheduler,
} from '@/features/admin/api';
import { useAuth } from '@/features/auth/auth-provider';
import { getLocalizedErrorMessage } from '@/shared/api/use-api-error';

export function CommandCenter() {
  const t = useTranslations();
  const locale = useLocale();
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  const queueQuery = useArbitrationQueue({ page: 1, limit: 20 });
  const reconQuery = useAdminReconciliation(isSuperAdmin);
  const triggerMutation = useTriggerScheduler();

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [lastRunAt, setLastRunAt] = useState<string | null>(null);

  const openDisputes = useMemo(
    () =>
      (queueQuery.data?.data ?? []).filter(
        (d) => d.status === 'OPEN' || d.status === 'UNDER_REVIEW',
      ),
    [queueQuery.data?.data],
  );

  const urgentSlaCount = useMemo(
    () => openDisputes.filter((d) => d.slaRemainingSeconds < 6 * 3600).length,
    [openDisputes],
  );

  const escrowHoldBalance = useMemo(() => {
    const found = reconQuery.data?.systemAccounts.find(
      (a) => a.accountType === 'SYSTEM_ESCROW_HOLD',
    );
    return found?.balanceVnd ?? 0;
  }, [reconQuery.data?.systemAccounts]);

  const handleTriggerScheduler = async () => {
    try {
      const result = await triggerMutation.mutateAsync();
      setLastRunAt(new Date().toISOString());
      setConfirmOpen(false);
      toast.success(
        t('admin.commandCenter.triggerSuccess', {
          activated: result.activatedCount,
          missed: result.missedCheckinsCount,
          verified: result.verifiedCheckinsCount,
          settled: result.settledPactIds.length,
        }),
      );
    } catch (error) {
      toast.error(getLocalizedErrorMessage(error, t));
    }
  };

  const formattedLastRun = useMemo(() => {
    if (!lastRunAt) return t('admin.commandCenter.neverRun');
    return new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
      dateStyle: 'short',
      timeStyle: 'medium',
    }).format(new Date(lastRunAt));
  }, [lastRunAt, locale, t]);

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        title={t('admin.title')}
        subtitle={t('admin.commandCenter.subtitle')}
        actions={
          <RoleGate currentRole={user?.role} allowedRoles={['SUPER_ADMIN']}>
            <Button
              onClick={() => setConfirmOpen(true)}
              disabled={triggerMutation.isPending}
              className="gap-2"
            >
              <Play className="h-4 w-4" />
              <span>{t('admin.commandCenter.triggerSchedulerBtn')}</span>
            </Button>
          </RoleGate>
        }
      />

      {queueQuery.isError ? (
        <ErrorState
          description={getLocalizedErrorMessage(queueQuery.error, t)}
          onRetry={() => void queueQuery.refetch()}
        />
      ) : (
        <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {/* KPI 1: Open Disputes & SLA Breaches */}
          <Card className="min-w-0">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between gap-2">
                <CardDescription className="truncate">
                  {t('admin.commandCenter.slaAlertsKpi')}
                </CardDescription>
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--status-risk-medium)]/15 text-[var(--status-risk-medium)]">
                  <Gavel className="h-4 w-4" />
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              {queueQuery.isLoading ? (
                <Skeleton className="h-8 w-24" />
              ) : (
                <>
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                      {urgentSlaCount}
                    </span>
                    <span className="text-xs text-[var(--text-secondary)]">
                      {t('admin.commandCenter.openDisputesCount', {
                        count: openDisputes.length,
                      })}
                    </span>
                  </div>
                  <Link
                    href="/admin/arbitration"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-primary)] hover:underline"
                  >
                    <span>{t('admin.commandCenter.viewAllQueue')}</span>
                  </Link>
                </>
              )}
            </CardContent>
          </Card>

          {/* KPI 2: Total System Escrow (SUPER_ADMIN) */}
          <RoleGate currentRole={user?.role} allowedRoles={['SUPER_ADMIN']}>
            <Card className="min-w-0">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <CardDescription className="truncate">
                    {t('admin.commandCenter.totalEscrowKpi')}
                  </CardDescription>
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]">
                    <Wallet className="h-4 w-4" />
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-1.5">
                {reconQuery.isLoading ? (
                  <Skeleton className="h-8 w-36" />
                ) : reconQuery.isError ? (
                  <p className="text-xs text-[var(--status-risk-high)]">
                    {getLocalizedErrorMessage(reconQuery.error, t)}
                  </p>
                ) : (
                  <>
                    <div className="text-2xl font-bold text-[var(--text-primary)]">
                      <MoneyDisplay amount={escrowHoldBalance} />
                    </div>
                    <p className="font-mono text-xs text-[var(--text-secondary)]">
                      {t('admin.commandCenter.escrowHoldLabel')}
                    </p>
                  </>
                )}
              </CardContent>
            </Card>
          </RoleGate>

          {/* KPI 3: Ledger Reconciliation Status (SUPER_ADMIN) */}
          <RoleGate currentRole={user?.role} allowedRoles={['SUPER_ADMIN']}>
            <Card className="min-w-0">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <CardDescription className="truncate">
                    {t('admin.commandCenter.reconciliationKpi')}
                  </CardDescription>
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-secondary)]/15 text-[var(--accent-secondary)]">
                    <Scale className="h-4 w-4" />
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                {reconQuery.isLoading ? (
                  <Skeleton className="h-8 w-32" />
                ) : reconQuery.isError ? (
                  <p className="text-xs text-[var(--status-risk-high)]">
                    {getLocalizedErrorMessage(reconQuery.error, t)}
                  </p>
                ) : (
                  <>
                    <div className="flex items-center gap-2">
                      {reconQuery.data?.balanced ? (
                        <Badge variant="verified" className="gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>{t('admin.commandCenter.balanced')}</span>
                        </Badge>
                      ) : (
                        <Badge variant="destructive" className="gap-1">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>{t('admin.commandCenter.alert')}</span>
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {reconQuery.data?.balanced
                        ? t('admin.commandCenter.debitCreditMatch')
                        : t('admin.commandCenter.debitCreditMismatch')}
                    </p>
                  </>
                )}
              </CardContent>
            </Card>
          </RoleGate>

          {/* KPI 4: Settlement Scheduler (SUPER_ADMIN) */}
          <RoleGate currentRole={user?.role} allowedRoles={['SUPER_ADMIN']}>
            <Card className="min-w-0">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <CardDescription className="truncate">
                    {t('admin.commandCenter.schedulerKpi')}
                  </CardDescription>
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                    <Clock className="h-4 w-4" />
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-1.5">
                <p className="text-xs text-[var(--text-secondary)]">
                  {t('admin.commandCenter.lastRunLabel')}
                </p>
                <p className="truncate font-mono text-xs font-medium text-[var(--text-primary)]">
                  {formattedLastRun}
                </p>
              </CardContent>
            </Card>
          </RoleGate>
        </div>
      )}

      {/* Urgent SLA Preview Table */}
      <Card className="min-w-0">
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-4 w-4 text-[var(--accent-primary)]" />
              <span>{t('admin.commandCenter.urgentQueueTitle')}</span>
            </CardTitle>
            <CardDescription>{t('admin.commandCenter.urgentQueueDesc')}</CardDescription>
          </div>
          <Button asChild variant="secondary" size="sm">
            <Link href="/admin/arbitration">{t('admin.commandCenter.viewAllQueue')}</Link>
          </Button>
        </CardHeader>
        <CardContent>
          {queueQuery.isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full rounded-xl" />
              ))}
            </div>
          ) : openDisputes.length === 0 ? (
            <EmptyState
              icon={Gavel}
              title={t('admin.commandCenter.emptyQueue')}
              description={t('admin.commandCenter.noSlaBreach')}
            />
          ) : (
            <div className="space-y-2">
              {openDisputes.slice(0, 5).map((item) => (
                <div
                  key={item.id}
                  className="flex min-w-0 flex-col gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]/60 p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {item.pactTitle}
                      </span>
                      <Badge variant="outline">
                        {t(`admin.arbitration.statuses.${item.status}`)}
                      </Badge>
                    </div>
                    <p className="truncate text-xs text-[var(--text-secondary)]">
                      {item.flagReason}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <CountdownBadge targetIso={item.slaDueAt} urgentThresholdHours={6} />
                    <Button asChild size="sm" variant="secondary">
                      <Link href={`/admin/arbitration/${item.id}`}>
                        {t('admin.arbitration.openWarRoom')}
                      </Link>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t('admin.commandCenter.triggerConfirmTitle')}
        description={t('admin.commandCenter.triggerConfirmDesc')}
        isPending={triggerMutation.isPending}
        onConfirm={handleTriggerScheduler}
      />
    </div>
  );
}
