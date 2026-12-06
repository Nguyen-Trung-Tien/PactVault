'use client';

import type { ColumnDef } from '@tanstack/react-table';
import { ArrowRight, Gavel } from 'lucide-react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { parseAsInteger, parseAsString, useQueryState } from 'nuqs';
import { useMemo } from 'react';
import { CountdownBadge } from '@/components/shared/countdown-badge';
import { DataTable } from '@/components/shared/data-table';
import { ErrorState } from '@/components/shared/error-state';
import { PageHeader } from '@/components/shared/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useArbitrationQueue } from '@/features/admin/api';
import type { DisputeStatus, DisputeSummaryItem } from '@/features/disputes/api';
import { getLocalizedErrorMessage } from '@/shared/api/use-api-error';

const STATUS_OPTIONS: DisputeStatus[] = [
  'OPEN',
  'UNDER_REVIEW',
  'RESOLVED_UPHELD',
  'RESOLVED_PENALIZED',
  'RESOLVED_CANCELLED',
];

function getStatusVariant(status: DisputeStatus) {
  switch (status) {
    case 'OPEN':
      return 'destructive';
    case 'UNDER_REVIEW':
      return 'warning';
    case 'RESOLVED_UPHELD':
      return 'verified';
    case 'RESOLVED_PENALIZED':
      return 'destructive';
    case 'RESOLVED_CANCELLED':
      return 'secondary';
  }
}

export function ArbitrationQueue() {
  const t = useTranslations();
  const locale = useLocale();

  const [page, setPage] = useQueryState('page', parseAsInteger.withDefault(1));
  const [status, setStatus] = useQueryState('status', parseAsString.withDefault(''));
  const [search] = useQueryState('q', parseAsString.withDefault(''));

  const queueQuery = useArbitrationQueue({
    page,
    limit: 20,
    status: (status as DisputeStatus) || '',
  });

  const filteredData = useMemo(() => {
    const items = queueQuery.data?.data ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.pactTitle.toLowerCase().includes(q) ||
        item.flagReason.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q),
    );
  }, [queueQuery.data?.data, search]);

  const dateFmt = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
        dateStyle: 'short',
        timeStyle: 'short',
      }),
    [locale],
  );

  const columns: ColumnDef<DisputeSummaryItem, unknown>[] = useMemo(
    () => [
      {
        accessorKey: 'pactTitle',
        header: t('admin.arbitration.columns.pact'),
        cell: ({ row }) => (
          <div className="min-w-0 max-w-[260px]">
            <p className="truncate font-medium text-[var(--text-primary)]">
              {row.original.pactTitle}
            </p>
            <p className="truncate font-mono text-[11px] text-[var(--text-secondary)]">
              {row.original.id}
            </p>
          </div>
        ),
      },
      {
        accessorKey: 'status',
        header: t('admin.arbitration.columns.status'),
        cell: ({ row }) => (
          <Badge variant={getStatusVariant(row.original.status)}>
            {t(`admin.arbitration.statuses.${row.original.status}`)}
          </Badge>
        ),
      },
      {
        accessorKey: 'slaDueAt',
        header: t('admin.arbitration.columns.sla'),
        cell: ({ row }) => {
          const isResolved = row.original.status.startsWith('RESOLVED_');
          if (isResolved) {
            return (
              <span className="font-mono text-xs text-[var(--text-secondary)]">
                {dateFmt.format(new Date(row.original.slaDueAt))}
              </span>
            );
          }
          return <CountdownBadge targetIso={row.original.slaDueAt} urgentThresholdHours={6} />;
        },
      },
      {
        accessorKey: 'flagReason',
        header: t('admin.arbitration.columns.flagReason'),
        cell: ({ row }) => (
          <p className="max-w-[300px] truncate text-xs text-[var(--text-secondary)]">
            {row.original.flagReason}
          </p>
        ),
      },
      {
        accessorKey: 'createdAt',
        header: t('admin.arbitration.columns.createdAt'),
        cell: ({ row }) => (
          <span className="whitespace-nowrap font-mono text-xs text-[var(--text-secondary)]">
            {dateFmt.format(new Date(row.original.createdAt))}
          </span>
        ),
      },
      {
        id: 'actions',
        header: t('admin.arbitration.columns.action'),
        cell: ({ row }) => (
          <Button asChild size="sm" variant="secondary" className="gap-1.5">
            <Link href={`/admin/arbitration/${row.original.id}`}>
              <span>{t('admin.arbitration.openWarRoom')}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        ),
      },
    ],
    [dateFmt, t],
  );

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        title={t('admin.arbitrationQueue')}
        subtitle={t('admin.arbitration.subtitle')}
        breadcrumbs={[
          { label: t('admin.title'), href: '/admin' },
          { label: t('admin.arbitrationQueue') },
        ]}
      />

      {queueQuery.isError ? (
        <ErrorState
          description={getLocalizedErrorMessage(queueQuery.error, t)}
          onRetry={() => void queueQuery.refetch()}
        />
      ) : (
        <DataTable
          columns={columns}
          data={filteredData}
          isLoading={queueQuery.isLoading}
          totalItems={queueQuery.data?.meta?.total}
          pageSize={20}
          emptyTitle={t('admin.commandCenter.emptyQueue')}
          emptyDescription={t('admin.commandCenter.noSlaBreach')}
          toolbarSlot={
            <div className="flex items-center gap-2">
              <Select
                value={status || 'ALL'}
                onValueChange={(val) => {
                  void setStatus(val === 'ALL' ? '' : val);
                  void setPage(1);
                }}
              >
                <SelectTrigger className="w-[200px]">
                  <Gavel className="mr-2 h-3.5 w-3.5 text-[var(--text-secondary)]" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">{t('admin.arbitration.allStatuses')}</SelectItem>
                  {STATUS_OPTIONS.map((opt) => (
                    <SelectItem key={opt} value={opt}>
                      {t(`admin.arbitration.statuses.${opt}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          }
        />
      )}
    </div>
  );
}
