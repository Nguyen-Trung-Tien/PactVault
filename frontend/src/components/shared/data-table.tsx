'use client';

import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { parseAsInteger, parseAsString, useQueryState } from 'nuqs';
import { useState, type ReactNode } from 'react';
import { EmptyState } from '@/components/shared/empty-state';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/shared/lib/cn';

export interface DataTableProps<TData> {
  columns: ColumnDef<TData, unknown>[];
  data: TData[];
  isLoading?: boolean;
  totalItems?: number;
  pageSize?: number;
  searchable?: boolean;
  searchPlaceholder?: string;
  toolbarSlot?: ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  urlPrefix?: string;
  className?: string;
}

export function DataTable<TData>({
  columns,
  data,
  isLoading = false,
  totalItems,
  pageSize = 20,
  searchable = true,
  searchPlaceholder,
  toolbarSlot,
  emptyTitle,
  emptyDescription,
  emptyAction,
  urlPrefix = '',
  className,
}: DataTableProps<TData>) {
  const t = useTranslations();

  const pageKey = urlPrefix ? `${urlPrefix}_page` : 'page';
  const searchKey = urlPrefix ? `${urlPrefix}_q` : 'q';
  const sortKey = urlPrefix ? `${urlPrefix}_sort` : 'sort';

  const [page, setPage] = useQueryState(pageKey, parseAsInteger.withDefault(1));
  const [search, setSearch] = useQueryState(searchKey, parseAsString.withDefault(''));
  const [sortParam, setSortParam] = useQueryState(sortKey, parseAsString.withDefault(''));

  const [sorting, setSorting] = useState<SortingState>(() => {
    if (!sortParam) return [];
    const [id, dir] = sortParam.split(':');
    return id ? [{ id, desc: dir === 'desc' }] : [];
  });

  const handleSortingChange = (
    updater: SortingState | ((prev: SortingState) => SortingState),
  ) => {
    const next = typeof updater === 'function' ? updater(sorting) : updater;
    setSorting(next);
    const first = next[0];
    void setSortParam(first ? `${first.id}:${first.desc ? 'desc' : 'asc'}` : '');
  };

  const table = useReactTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: handleSortingChange,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    manualPagination: totalItems !== undefined,
  });

  const total = totalItems ?? data.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(Math.max(1, page), totalPages);

  return (
    <div
      className={cn(
        'min-w-0 space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4',
        className,
      )}
    >
      {searchable || toolbarSlot ? (
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          {searchable ? (
            <div className="relative w-full min-w-0 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
              <Input
                value={search}
                onChange={(e) => {
                  void setSearch(e.target.value);
                  void setPage(1);
                }}
                placeholder={searchPlaceholder ?? t('actions.search')}
                className="pl-9"
              />
            </div>
          ) : (
            <div />
          )}
          {toolbarSlot ? (
            <div className="flex shrink-0 flex-wrap items-center gap-2">{toolbarSlot}</div>
          ) : null}
        </div>
      ) : null}

      {isLoading ? (
        <div className="space-y-2.5">
          <Skeleton className="h-10 w-full rounded-xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
        </div>
      ) : data.length === 0 ? (
        <EmptyState
          title={emptyTitle ?? t('table.noResults')}
          description={emptyDescription ?? t('table.noResultsDesc')}
          action={emptyAction}
        />
      ) : (
        <div className="w-full min-w-0 overflow-x-auto rounded-xl border border-[var(--border-hairline)]">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-elevated)]/60 text-xs uppercase tracking-wider text-[var(--text-secondary)]">
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map((header) => {
                    const canSort = header.column.getCanSort();
                    const sorted = header.column.getIsSorted();
                    return (
                      <th key={header.id} className="whitespace-nowrap px-4 py-3 font-medium">
                        {header.isPlaceholder ? null : canSort ? (
                          <button
                            type="button"
                            onClick={header.column.getToggleSortingHandler()}
                            className="inline-flex items-center gap-1.5 transition-colors hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <span>
                              {flexRender(header.column.columnDef.header, header.getContext())}
                            </span>
                            {sorted === 'asc' ? (
                              <ArrowUp className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                            ) : sorted === 'desc' ? (
                              <ArrowDown className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                            ) : (
                              <ArrowUpDown className="h-3.5 w-3.5 opacity-50" />
                            )}
                          </button>
                        ) : (
                          flexRender(header.column.columnDef.header, header.getContext())
                        )}
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {table.getRowModel().rows.map((row) => (
                <tr
                  key={row.id}
                  className="transition-colors hover:bg-[var(--bg-elevated)]/40"
                >
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-4 py-3 text-[var(--text-primary)]">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!isLoading && total > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[var(--text-secondary)]">
          <span className="font-mono tabular-nums">
            {t('table.totalItems', { total })}
          </span>
          <div className="flex items-center gap-2">
            <span className="font-mono tabular-nums">
              {t('table.pageOf', { page: currentPage, totalPages })}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void setPage(Math.max(1, currentPage - 1))}
              disabled={currentPage <= 1}
              aria-label={t('table.previous')}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void setPage(Math.min(totalPages, currentPage + 1))}
              disabled={currentPage >= totalPages}
              aria-label={t('table.next')}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
