'use client';

import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Database, RefreshCw, Server, ShieldCheck } from 'lucide-react';
import { motion } from 'motion/react';
import { useTranslations } from 'next-intl';

interface HealthApiResponse {
  success: true;
  data: {
    status: string;
    db: string;
    timestamp: string;
  };
  meta: {
    requestId: string;
  };
}

async function fetchHealth(): Promise<HealthApiResponse> {
  const baseUrl = process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:4000/api/v1';
  const res = await fetch(`${baseUrl}/health`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(`Health check failed with status ${res.status}`);
  }

  return (await res.json()) as HealthApiResponse;
}

export function HealthStatusCard() {
  const t = useTranslations();

  const { data, isPending, isError, refetch, isFetching } = useQuery({
    queryKey: ['system', 'health'],
    queryFn: fetchHealth,
    refetchInterval: 30_000,
  });

  const isHealthy = Boolean(data?.success && data.data.status === 'ok' && data.data.db === 'connected');

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="w-full max-w-2xl min-w-0 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-6 shadow-2xl"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold text-[var(--text-primary)]">
              {t('brand.name')}
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">{t('brand.tagline')}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void refetch()}
          disabled={isFetching}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-indigo-400/50 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
          <span>{t('health.retry')}</span>
        </button>
      </div>

      <div className="my-5 h-px bg-[var(--border-hairline)]" />

      <div className="space-y-4">
        <div>
          <h2 className="text-sm font-medium text-[var(--text-primary)]">{t('health.title')}</h2>
          <p className="text-xs text-[var(--text-secondary)]">{t('health.subtitle')}</p>
        </div>

        {isPending ? (
          <div className="space-y-3">
            <div className="h-14 animate-pulse rounded-xl bg-[var(--bg-elevated)]" />
            <div className="h-14 animate-pulse rounded-xl bg-[var(--bg-elevated)]" />
          </div>
        ) : isError || !isHealthy ? (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-4">
            <div className="flex min-w-0 items-center gap-3">
              <AlertTriangle className="h-5 w-5 shrink-0 text-[var(--status-risk-high)]" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-[var(--status-risk-high)]">
                  {t('health.disconnected')}
                </p>
                <p className="text-xs text-[var(--text-secondary)]">{t('errors.common.network')}</p>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex min-w-0 items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]/60 p-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <Server className="h-4 w-4 shrink-0 text-indigo-400" />
                <span className="truncate text-sm text-[var(--text-primary)]">
                  {t('health.backendLabel')}
                </span>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-[var(--status-verified)]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {t('health.connected')}
              </span>
            </div>

            <div className="flex min-w-0 items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]/60 p-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <Database className="h-4 w-4 shrink-0 text-sky-400" />
                <span className="truncate text-sm text-[var(--text-primary)]">
                  {t('health.databaseLabel')}
                </span>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-[var(--status-verified)]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {t('health.connected')}
              </span>
            </div>
          </div>
        )}

        {data?.success ? (
          <div className="grid gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 p-3 text-xs text-[var(--text-secondary)] sm:grid-cols-2">
            <div className="min-w-0">
              <span className="block text-[11px] uppercase tracking-wider opacity-70">
                {t('health.requestIdLabel')}
              </span>
              <span className="block truncate font-mono tabular-nums text-[var(--text-primary)]">
                {data.meta.requestId}
              </span>
            </div>
            <div className="min-w-0">
              <span className="block text-[11px] uppercase tracking-wider opacity-70">
                {t('health.timestampLabel')}
              </span>
              <span className="block truncate font-mono tabular-nums text-[var(--text-primary)]">
                {data.data.timestamp}
              </span>
            </div>
          </div>
        ) : null}
      </div>
    </motion.section>
  );
}
