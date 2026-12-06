'use client';

import type { ColumnDef } from '@tanstack/react-table';
import { ShieldCheck, Users } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { parseAsInteger, parseAsString, useQueryState } from 'nuqs';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { DataTable } from '@/components/shared/data-table';
import { ErrorState } from '@/components/shared/error-state';
import { PageHeader } from '@/components/shared/page-header';
import { RoleGate, type PactVaultRole } from '@/components/shared/role-gate';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
  useAdminUsers,
  useUpdateUserRole,
  type AdminUserItem,
} from '@/features/admin/api';
import { AdminAccessDenied } from '@/features/admin/components/admin-access-denied';
import { useAuth } from '@/features/auth/auth-provider';
import { getLocalizedErrorMessage } from '@/shared/api/use-api-error';

const ROLES: PactVaultRole[] = ['USER', 'ARBITRATOR', 'SUPER_ADMIN'];

type PendingUserAction =
  | { type: 'role'; user: AdminUserItem; nextRole: PactVaultRole }
  | { type: 'status'; user: AdminUserItem; nextActive: boolean };

export function UsersDirectory() {
  const t = useTranslations();
  const locale = useLocale();
  const { user: currentUser } = useAuth();
  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';

  const [page, setPage] = useQueryState('page', parseAsInteger.withDefault(1));
  const [search] = useQueryState('q', parseAsString.withDefault(''));
  const [roleFilter, setRoleFilter] = useQueryState('role', parseAsString.withDefault(''));

  const [pendingAction, setPendingAction] = useState<PendingUserAction | null>(null);

  const usersQuery = useAdminUsers(
    {
      page,
      limit: 20,
      search: search.trim() || undefined,
      role: (roleFilter as PactVaultRole) || '',
    },
    isSuperAdmin,
  );

  const updateMutation = useUpdateUserRole();

  const dateFmt = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
        dateStyle: 'short',
      }),
    [locale],
  );

  const handleConfirmAction = async () => {
    if (!pendingAction) return;
    try {
      if (pendingAction.type === 'role') {
        await updateMutation.mutateAsync({
          userId: pendingAction.user.id,
          role: pendingAction.nextRole,
        });
      } else {
        await updateMutation.mutateAsync({
          userId: pendingAction.user.id,
          role: pendingAction.user.role,
          isActive: pendingAction.nextActive,
        });
      }
      setPendingAction(null);
      toast.success(t('admin.users.updateSuccess'));
    } catch (error) {
      toast.error(getLocalizedErrorMessage(error, t));
    }
  };

  const columns: ColumnDef<AdminUserItem, unknown>[] = useMemo(
    () => [
      {
        accessorKey: 'email',
        header: t('admin.users.columns.user'),
        cell: ({ row }) => (
          <div className="min-w-0 max-w-[240px]">
            <p className="truncate font-medium text-[var(--text-primary)]">
              {row.original.fullName}
            </p>
            <p className="truncate font-mono text-xs text-[var(--text-secondary)]">
              {row.original.email}
            </p>
          </div>
        ),
      },
      {
        accessorKey: 'role',
        header: t('admin.users.columns.role'),
        cell: ({ row }) => (
          <Badge
            variant={
              row.original.role === 'SUPER_ADMIN'
                ? 'destructive'
                : row.original.role === 'ARBITRATOR'
                  ? 'warning'
                  : 'outline'
            }
          >
            {row.original.role}
          </Badge>
        ),
      },
      {
        accessorKey: 'trustScore',
        header: t('admin.users.columns.trustScore'),
        cell: ({ row }) => (
          <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            {row.original.trustScore}
          </span>
        ),
      },
      {
        accessorKey: 'isActive',
        header: t('admin.users.columns.status'),
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <Switch
              checked={row.original.isActive}
              disabled={updateMutation.isPending}
              onCheckedChange={(checked) =>
                setPendingAction({
                  type: 'status',
                  user: row.original,
                  nextActive: checked,
                })
              }
            />
            <span className="text-xs text-[var(--text-secondary)]">
              {row.original.isActive ? t('admin.users.active') : t('admin.users.suspended')}
            </span>
          </div>
        ),
      },
      {
        accessorKey: 'createdAt',
        header: t('admin.users.columns.createdAt'),
        cell: ({ row }) => (
          <span className="whitespace-nowrap font-mono text-xs text-[var(--text-secondary)]">
            {dateFmt.format(new Date(row.original.createdAt))}
          </span>
        ),
      },
      {
        id: 'actions',
        header: t('admin.users.columns.actions'),
        cell: ({ row }) => (
          <Select
            value={row.original.role}
            disabled={updateMutation.isPending}
            onValueChange={(nextRole) => {
              if (nextRole !== row.original.role) {
                setPendingAction({
                  type: 'role',
                  user: row.original,
                  nextRole: nextRole as PactVaultRole,
                });
              }
            }}
          >
            <SelectTrigger className="h-8 w-[150px] text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ROLES.map((r) => (
                <SelectItem key={r} value={r}>
                  {r}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ),
      },
    ],
    [dateFmt, t, updateMutation.isPending],
  );

  return (
    <RoleGate
      currentRole={currentUser?.role}
      allowedRoles={['SUPER_ADMIN']}
      fallback={<AdminAccessDenied />}
    >
      <div className="min-w-0 space-y-6">
        <PageHeader
          title={t('nav.adminUsers')}
          subtitle={t('admin.users.subtitle')}
          breadcrumbs={[
            { label: t('admin.title'), href: '/admin' },
            { label: t('nav.adminUsers') },
          ]}
        />

        {usersQuery.isError ? (
          <ErrorState
            description={getLocalizedErrorMessage(usersQuery.error, t)}
            onRetry={() => void usersQuery.refetch()}
          />
        ) : (
          <DataTable
            columns={columns}
            data={usersQuery.data?.data ?? []}
            isLoading={usersQuery.isLoading}
            totalItems={usersQuery.data?.meta?.total}
            pageSize={20}
            searchPlaceholder={t('admin.users.searchPlaceholder')}
            toolbarSlot={
              <Select
                value={roleFilter || 'ALL'}
                onValueChange={(v) => {
                  void setRoleFilter(v === 'ALL' ? '' : v);
                  void setPage(1);
                }}
              >
                <SelectTrigger className="w-[170px]">
                  <Users className="mr-2 h-3.5 w-3.5 text-[var(--text-secondary)]" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">{t('admin.users.allRoles')}</SelectItem>
                  {ROLES.map((r) => (
                    <SelectItem key={r} value={r}>
                      {r}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            }
          />
        )}

        <ConfirmDialog
          open={Boolean(pendingAction)}
          onOpenChange={(open) => {
            if (!open) setPendingAction(null);
          }}
          variant="destructive"
          title={
            pendingAction?.type === 'role'
              ? t('admin.users.roleConfirmTitle')
              : t('admin.users.statusConfirmTitle')
          }
          description={
            pendingAction?.type === 'role'
              ? t('admin.users.roleConfirmDesc', {
                  email: pendingAction.user.email,
                  role: pendingAction.nextRole,
                })
              : pendingAction?.type === 'status'
                ? t('admin.users.statusConfirmDesc', {
                    email: pendingAction.user.email,
                    action: pendingAction.nextActive
                      ? t('admin.users.activate')
                      : t('admin.users.deactivate'),
                  })
                : undefined
          }
          isPending={updateMutation.isPending}
          onConfirm={handleConfirmAction}
        />
      </div>
    </RoleGate>
  );
}
