'use client';

import type { ColumnDef } from '@tanstack/react-table';
import { Eye, ScrollText } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { parseAsInteger, parseAsString, useQueryState } from 'nuqs';
import { useMemo, useState } from 'react';
import { DataTable } from '@/components/shared/data-table';
import { ErrorState } from '@/components/shared/error-state';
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
import {
  Sheet,
  SheetContent,
  SheetTitle,
} from '@/components/ui/sheet';
import { useAdminAuditLogs, type AuditLogItem } from '@/features/admin/api';
import { getLocalizedErrorMessage } from '@/shared/api/use-api-error';

const ENTITY_TYPES = ['PACT', 'CHECKIN', 'DISPUTE', 'CLAUSE_RULE', 'USER', 'LEDGER'];

export function AuditLogsView() {
  const t = useTranslations();
  const locale = useLocale();

  const [page, setPage] = useQueryState('page', parseAsInteger.withDefault(1));
  const [actorId, setActorId] = useQueryState('actorId', parseAsString.withDefault(''));
  const [entityType, setEntityType] = useQueryState('entityType', parseAsString.withDefault(''));
  const [from, setFrom] = useQueryState('from', parseAsString.withDefault(''));
  const [to, setTo] = useQueryState('to', parseAsString.withDefault(''));

  const [selectedLog, setSelectedLog] = useState<AuditLogItem | null>(null);

  const uuidValid =
    !actorId.trim() ||
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(actorId.trim());

  const logsQuery = useAdminAuditLogs({
    page,
    limit: 20,
    actorId: uuidValid && actorId.trim() ? actorId.trim() : undefined,
    entityType: entityType || undefined,
    from: from ? new Date(`${from}T00:00:00.000Z`).toISOString() : undefined,
    to: to ? new Date(`${to}T23:59:59.999Z`).toISOString() : undefined,
  });

  const dateFmt = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
        dateStyle: 'short',
        timeStyle: 'medium',
      }),
    [locale],
  );

  const columns: ColumnDef<AuditLogItem, unknown>[] = useMemo(
    () => [
      {
        accessorKey: 'createdAt',
        header: t('admin.audit.columns.createdAt'),
        cell: ({ row }) => (
          <span className="whitespace-nowrap font-mono text-xs text-[var(--text-secondary)]">
            {dateFmt.format(new Date(row.original.createdAt))}
          </span>
        ),
      },
      {
        accessorKey: 'actorId',
        header: t('admin.audit.columns.actor'),
        cell: ({ row }) => (
          <div className="min-w-0 max-w-[180px]">
            <p className="truncate font-mono text-xs text-[var(--text-primary)]">
              {row.original.actorId ?? 'SYSTEM'}
            </p>
            {row.original.actorRole ? (
              <Badge variant="outline" className="mt-0.5 text-[10px]">
                {row.original.actorRole}
              </Badge>
            ) : null}
          </div>
        ),
      },
      {
        accessorKey: 'action',
        header: t('admin.audit.columns.action'),
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-[var(--accent-primary)]">
            {row.original.action}
          </span>
        ),
      },
      {
        accessorKey: 'entityType',
        header: t('admin.audit.columns.entity'),
        cell: ({ row }) => (
          <div className="min-w-0 max-w-[180px]">
            <p className="font-mono text-xs text-[var(--text-primary)]">
              {row.original.entityType}
            </p>
            {row.original.entityId ? (
              <p className="truncate font-mono text-[11px] text-[var(--text-secondary)]">
                {row.original.entityId}
              </p>
            ) : null}
          </div>
        ),
      },
      {
        accessorKey: 'requestId',
        header: t('admin.audit.columns.requestId'),
        cell: ({ row }) => (
          <span className="font-mono text-[11px] text-[var(--text-secondary)]">
            {row.original.requestId}
          </span>
        ),
      },
      {
        id: 'diff',
        header: t('admin.audit.columns.diff'),
        cell: ({ row }) => (
          <Button
            size="sm"
            variant="secondary"
            className="gap-1.5"
            onClick={() => setSelectedLog(row.original)}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>{t('admin.audit.viewDiff')}</span>
          </Button>
        ),
      },
    ],
    [dateFmt, t],
  );

  const metaObj = selectedLog?.metadata ?? {};
  const beforeJson = metaObj.before ?? metaObj.beforeJson ?? null;
  const afterJson = metaObj.after ?? metaObj.afterJson ?? null;

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        title={t('admin.auditLogs')}
        subtitle={t('admin.audit.subtitle')}
        breadcrumbs={[
          { label: t('admin.title'), href: '/admin' },
          { label: t('admin.auditLogs') },
        ]}
      />

      {logsQuery.isError ? (
        <ErrorState
          description={getLocalizedErrorMessage(logsQuery.error, t)}
          onRetry={() => void logsQuery.refetch()}
        />
      ) : (
        <DataTable
          columns={columns}
          data={logsQuery.data?.data ?? []}
          isLoading={logsQuery.isLoading}
          totalItems={logsQuery.data?.meta?.total}
          pageSize={20}
          searchable={false}
          toolbarSlot={
            <div className="flex flex-wrap items-center gap-2">
              <Input
                value={actorId}
                onChange={(e) => {
                  void setActorId(e.target.value);
                  void setPage(1);
                }}
                placeholder={t('admin.audit.actorPlaceholder')}
                className="w-[220px] font-mono text-xs"
              />

              <Select
                value={entityType || 'ALL'}
                onValueChange={(v) => {
                  void setEntityType(v === 'ALL' ? '' : v);
                  void setPage(1);
                }}
              >
                <SelectTrigger className="w-[170px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">{t('admin.audit.allEntities')}</SelectItem>
                  {ENTITY_TYPES.map((ent) => (
                    <SelectItem key={ent} value={ent}>
                      {ent}
                    </SelectItem>
                  ))}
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

      {/* JSON Diff Drawer */}
      <Sheet
        open={Boolean(selectedLog)}
        onOpenChange={(open) => {
          if (!open) setSelectedLog(null);
        }}
      >
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
          <div className="space-y-1.5 pr-6">
            <SheetTitle className="flex items-center gap-2">
              <ScrollText className="h-4 w-4 text-[var(--accent-primary)]" />
              <span>{t('admin.audit.drawer.title')}</span>
            </SheetTitle>
            <p className="font-mono text-xs text-[var(--text-secondary)]">
              {selectedLog?.action} — {selectedLog?.entityType}
            </p>
          </div>

          {selectedLog ? (
            <div className="mt-5 space-y-4">
              {beforeJson ? (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[var(--status-risk-high)]">
                    {t('admin.audit.drawer.before')}
                  </p>
                  <pre className="max-h-56 overflow-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 font-mono text-xs text-[var(--text-primary)]">
                    {JSON.stringify(beforeJson, null, 2)}
                  </pre>
                </div>
              ) : null}

              {afterJson ? (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[var(--accent-primary)]">
                    {t('admin.audit.drawer.after')}
                  </p>
                  <pre className="max-h-56 overflow-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 font-mono text-xs text-[var(--text-primary)]">
                    {JSON.stringify(afterJson, null, 2)}
                  </pre>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[var(--text-secondary)]">
                  {t('admin.audit.drawer.metadata')}
                </p>
                <pre className="max-h-72 overflow-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 font-mono text-xs text-[var(--text-primary)]">
                  {JSON.stringify(
                    {
                      id: selectedLog.id,
                      actorId: selectedLog.actorId,
                      actorRole: selectedLog.actorRole,
                      requestId: selectedLog.requestId,
                      ipAddress: selectedLog.ipAddress,
                      metadata: selectedLog.metadata,
                    },
                    null,
                    2,
                  )}
                </pre>
              </div>
            </div>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}
