'use client';

import type { ColumnDef } from '@tanstack/react-table';
import { ArrowRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { parseAsInteger, parseAsString, useQueryState } from 'nuqs';
import { Suspense, useMemo } from 'react';
import { DataTable } from '@/components/shared/data-table';
import { ErrorState } from '@/components/shared/error-state';
import { MoneyDisplay } from '@/components/shared/money-display';
import { PageHeader } from '@/components/shared/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { usePactsList, type PactRecord, type PactStatus, type PactType } from '@/features/pacts/api';
import { getLocalizedErrorMessage } from '@/shared/api/use-api-error';

const PACT_STATUSES: PactStatus[] = [
  'DRAFT',
  'READY',
  'LOCKED',
  'ACTIVE',
  'DISPUTED',
  'SETTLED',
  'CANCELLED',
];

function PactsListContent() {
  const t = useTranslations();
  const [page, setPage] = useQueryState('page', parseAsInteger.withDefault(1));
  const [status, setStatus] = useQueryState('status', parseAsString.withDefault(''));
  const [pactType, setPactType] = useQueryState('type', parseAsString.withDefault(''));
  const [search, setSearch] = useQueryState('search', parseAsString.withDefault(''));

  const pactsQuery = usePactsList({
    page,
    limit: 10,
    status: (status as PactStatus) || '',
    type: (pactType as PactType) || '',
    search: search || undefined,
  });

  const columns = useMemo<ColumnDef<PactRecord, unknown>[]>(
    () => [
      {
        accessorKey: 'title',
        header: t('pacts.fields.title'),
        cell: ({ row }) => (
          <div className="min-w-0 max-w-xs">
            <p className="truncate font-medium text-[var(--text-primary)]">{row.original.title}</p>
            <p className="font-mono text-[11px] text-[var(--text-secondary)]">
              {row.original.timezone}
            </p>
          </div>
        ),
      },
      {
        accessorKey: 'pactType',
        header: t('pacts.typeLabel'),
        cell: ({ row }) => <Badge variant="outline">{t(`pacts.types.${row.original.pactType}`)}</Badge>,
      },
      {
        accessorKey: 'stakeAmountVnd',
        header: t('pacts.stakeLabel'),
        cell: ({ row }) => <MoneyDisplay amount={row.original.stakeAmountVnd} />,
      },
      {
        accessorKey: 'pactScore',
        header: t('fintech.scoreLabel'),
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold tabular-nums">
            {row.original.pactScore}%
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <Badge variant={row.original.status === 'DISPUTED' ? 'destructive' : 'secondary'}>
            {t(`pacts.status.${row.original.status}`)}
          </Badge>
        ),
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => {
          const isEditable =
            row.original.status === 'DRAFT' || row.original.status === 'READY';
          return (
            <Button asChild size="sm" variant="ghost">
              <Link href={isEditable ? `/pacts/${row.original.id}/edit` : `/pacts/${row.original.id}`}>
                <span>{isEditable ? t('pacts.edit') : t('pacts.viewDetail')}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          );
        },
      },
    ],
    [t],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('pacts.title')}
        subtitle={t('pacts.subtitle')}
        actions={
          <Button asChild size="sm">
            <Link href="/pacts/new">
              <Plus className="h-4 w-4" />
              <span>{t('pacts.create')}</span>
            </Link>
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <Input
          value={search}
          onChange={(e) => {
            void setPage(1);
            void setSearch(e.target.value || null);
          }}
          placeholder={t('pacts.searchPlaceholder')}
          className="w-full sm:w-64"
        />

        <Select
          value={status || 'ALL'}
          onValueChange={(val) => {
            void setPage(1);
            void setStatus(val === 'ALL' ? null : val);
          }}
        >
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">{t('pacts.allStatuses')}</SelectItem>
            {PACT_STATUSES.map((st) => (
              <SelectItem key={st} value={st}>
                {t(`pacts.status.${st}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={pactType || 'ALL'}
          onValueChange={(val) => {
            void setPage(1);
            void setPactType(val === 'ALL' ? null : val);
          }}
        >
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">{t('pacts.allTypes')}</SelectItem>
            <SelectItem value="SOLO">{t('pacts.types.SOLO')}</SelectItem>
            <SelectItem value="BILATERAL">{t('pacts.types.BILATERAL')}</SelectItem>
            <SelectItem value="GROUP">{t('pacts.types.GROUP')}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {pactsQuery.isError ? (
        <ErrorState
          description={getLocalizedErrorMessage(pactsQuery.error, t)}
          onRetry={() => void pactsQuery.refetch()}
        />
      ) : (
        <DataTable
          columns={columns}
          data={pactsQuery.data?.data ?? []}
          isLoading={pactsQuery.isLoading}
          totalItems={pactsQuery.data?.meta?.total}
          pageSize={10}
          searchable={false}
        />
      )}
    </div>
  );
}

export default function PactsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
      <PactsListContent />
    </Suspense>
  );
}
