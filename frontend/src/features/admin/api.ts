'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DisputeStatus, DisputeSummaryItem } from '@/features/disputes/api';
import type { PactTermsInput, RuleSeverity, ScanAnalysisResult } from '@/features/scanner/api';
import type { LedgerDirection, LedgerTxType } from '@/features/wallet/api';
import type { PactVaultRole } from '@/components/shared/role-gate';
import { apiClient, type ApiPaginationMeta } from '@/shared/api/client';

export type DisputeVerdict = 'RESOLVED_UPHELD' | 'RESOLVED_PENALIZED' | 'RESOLVED_CANCELLED';

export type RuleType =
  | 'REGEX_FORBIDDEN'
  | 'KEYWORD_AMBIGUOUS'
  | 'REQUIRED_METRIC'
  | 'TIMEZONE_MISSING'
  | 'ASYMMETRIC_PENALTY';

export interface ReconciliationSummary {
  balanced: boolean;
  totalDebitsVnd: number;
  totalCreditsVnd: number;
  systemAccounts: Array<{
    accountType: string;
    balanceVnd: number;
  }>;
}

export interface AdminLedgerEntryItem {
  id: string;
  transactionId: string;
  txType: LedgerTxType;
  referenceType: string;
  referenceId: string;
  accountId: string;
  accountType: string;
  direction: LedgerDirection;
  amountVnd: number;
  balanceAfterVnd: number;
  createdAt: string;
  ownerUserId: string | null;
  ownerEmail: string | null;
}

export interface ListAdminLedgerParams {
  page?: number;
  limit?: number;
  txType?: LedgerTxType | '';
  direction?: LedgerDirection | '';
  from?: string;
  to?: string;
}

export interface SchedulerCycleResult {
  activatedCount: number;
  missedCheckinsCount: number;
  verifiedCheckinsCount: number;
  settledPactIds: string[];
}

export interface WarRoomParticipantItem {
  participantId: string;
  userId: string;
  fullName: string;
  email: string;
  status: string;
  stakedAmountVnd: number;
  missedCount: number;
  trustScore: number;
  escrowBalanceVnd: number;
  disputeHoldBalanceVnd: number;
}

export interface WarRoomDetail {
  dispute: DisputeSummaryItem;
  termsBlock: {
    pactId: string;
    title: string;
    pactType: string;
    status: string;
    stakeAmountVnd: number;
    timezone: string;
    startsAt: string;
    endsAt: string;
    termsSnapshot: Record<string, unknown> | null;
    termsHash: string | null;
  };
  evidenceBlock: {
    checkinId: string;
    sequenceNo: number;
    dueAt: string;
    checkinStatus: string;
    evidenceStorageKey: string | null;
    evidenceMimeType: string | null;
    evidenceNote: string | null;
    submittedAt: string | null;
    flagReason: string;
    rebuttals: Array<{
      id: string;
      submittedByUserId: string;
      submittedByName: string;
      storageKey: string | null;
      note: string;
      createdAt: string;
    }>;
  };
  participants: WarRoomParticipantItem[];
  otherOpenDisputesCount: number;
}

export interface DryRunParticipantDelta {
  userId: string;
  fullName: string;
  currentStatus: string;
  projectedStatus: string;
  availableDeltaVnd: number;
  escrowDeltaVnd: number;
  disputeHoldDeltaVnd: number;
  trustScoreDelta: number;
}

export interface DryRunPayoutPreview {
  disputeId: string;
  pactId: string;
  verdict: DisputeVerdict;
  projectedPactStatus: string;
  forfeitPoolDeltaVnd: number;
  participants: DryRunParticipantDelta[];
}

export interface ClauseRuleItem {
  id: string;
  code: string;
  ruleType: RuleType;
  severity: RuleSeverity;
  weight: number;
  pattern: string;
  targetField: string;
  titleVi: string;
  titleEn: string;
  descriptionVi: string;
  descriptionEn: string;
  suggestionVi: string;
  suggestionEn: string;
  isActive: boolean;
}

export interface CreateClauseRulePayload {
  code: string;
  ruleType: RuleType;
  severity: RuleSeverity;
  weight: number;
  pattern: string;
  targetField: string;
  titleVi: string;
  titleEn: string;
  descriptionVi: string;
  descriptionEn: string;
  suggestionVi: string;
  suggestionEn: string;
  isActive?: boolean;
}

export type UpdateClauseRulePayload = Partial<Omit<CreateClauseRulePayload, 'code'>>;

export interface AuditLogItem {
  id: string;
  actorId: string | null;
  actorRole: PactVaultRole | null;
  action: string;
  entityType: string;
  entityId: string | null;
  requestId: string;
  ipAddress: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface ListAuditLogsParams {
  page?: number;
  limit?: number;
  actorId?: string;
  entityType?: string;
  from?: string;
  to?: string;
}

export interface AdminUserItem {
  id: string;
  email: string;
  fullName: string;
  role: PactVaultRole;
  trustScore: number;
  timezone: string;
  locale: 'vi' | 'en';
  isActive: boolean;
  createdAt: string;
}

export interface ListAdminUsersParams {
  page?: number;
  limit?: number;
  search?: string;
  role?: PactVaultRole | '';
}

export const adminKeys = {
  all: ['admin'] as const,
  reconciliation: () => [...adminKeys.all, 'reconciliation'] as const,
  ledgerEntries: (params: ListAdminLedgerParams) => [...adminKeys.all, 'ledgerEntries', params] as const,
  arbitrationQueue: (params: { page?: number; limit?: number; status?: DisputeStatus | '' }) =>
    [...adminKeys.all, 'arbitrationQueue', params] as const,
  warRoom: (id: string) => [...adminKeys.all, 'warRoom', id] as const,
  clauseRules: (activeOnly: boolean) => [...adminKeys.all, 'clauseRules', activeOnly] as const,
  auditLogs: (params: ListAuditLogsParams) => [...adminKeys.all, 'auditLogs', params] as const,
  users: (params: ListAdminUsersParams) => [...adminKeys.all, 'users', params] as const,
};

export function useAdminReconciliation(enabled = true) {
  return useQuery({
    queryKey: adminKeys.reconciliation(),
    enabled,
    queryFn: async () => {
      const res = await apiClient.get<ReconciliationSummary>('/admin/ledger/reconciliation');
      return res.data;
    },
  });
}

export function useAdminLedgerEntries(params: ListAdminLedgerParams, enabled = true) {
  return useQuery({
    queryKey: adminKeys.ledgerEntries(params),
    enabled,
    queryFn: async (): Promise<{ data: AdminLedgerEntryItem[]; meta?: ApiPaginationMeta }> => {
      const res = await apiClient.get<AdminLedgerEntryItem[]>('/admin/ledger/entries', {
        query: {
          page: params.page ?? 1,
          limit: params.limit ?? 20,
          txType: params.txType || undefined,
          direction: params.direction || undefined,
          from: params.from || undefined,
          to: params.to || undefined,
        },
      });
      return { data: res.data, meta: res.meta };
    },
  });
}

export function useTriggerScheduler() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const res = await apiClient.post<SchedulerCycleResult>('/admin/scheduler/trigger');
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminKeys.all });
    },
  });
}

export function useArbitrationQueue(
  params: { page?: number; limit?: number; status?: DisputeStatus | '' } = {},
) {
  return useQuery({
    queryKey: adminKeys.arbitrationQueue(params),
    queryFn: async (): Promise<{ data: DisputeSummaryItem[]; meta?: ApiPaginationMeta }> => {
      const res = await apiClient.get<DisputeSummaryItem[]>('/admin/arbitration/queue', {
        query: {
          page: params.page ?? 1,
          limit: params.limit ?? 20,
          status: params.status || undefined,
        },
      });
      return { data: res.data, meta: res.meta };
    },
  });
}

export function useWarRoomDetail(disputeId: string) {
  return useQuery({
    queryKey: adminKeys.warRoom(disputeId),
    enabled: Boolean(disputeId),
    queryFn: async () => {
      const res = await apiClient.get<WarRoomDetail>(`/admin/arbitration/${disputeId}`);
      return res.data;
    },
  });
}

export function useDryRunVerdict(disputeId: string) {
  return useMutation({
    mutationFn: async (verdict: DisputeVerdict) => {
      const res = await apiClient.post<DryRunPayoutPreview>(
        `/admin/arbitration/${disputeId}/dry-run`,
        { verdict },
      );
      return res.data;
    },
  });
}

export function useResolveDispute(disputeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      verdict,
      resolutionReason,
      idempotencyKey,
    }: {
      verdict: DisputeVerdict;
      resolutionReason: string;
      idempotencyKey: string;
    }) => {
      const res = await apiClient.post(
        `/admin/arbitration/${disputeId}/resolve`,
        { verdict, resolutionReason },
        { idempotencyKey },
      );
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminKeys.all });
    },
  });
}

export function useAdminClauseRules(activeOnly = false, enabled = true) {
  return useQuery({
    queryKey: adminKeys.clauseRules(activeOnly),
    enabled,
    queryFn: async () => {
      const res = await apiClient.get<ClauseRuleItem[]>('/clause-rules', {
        query: { activeOnly },
      });
      return res.data;
    },
  });
}

export function useCreateClauseRule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: CreateClauseRulePayload) => {
      const res = await apiClient.post<ClauseRuleItem>('/admin/clause-rules', payload);
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminKeys.all });
    },
  });
}

export function useUpdateClauseRule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, payload }: { id: string; payload: UpdateClauseRulePayload }) => {
      const res = await apiClient.patch<ClauseRuleItem>(`/admin/clause-rules/${id}`, payload);
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminKeys.all });
    },
  });
}

export function useSandboxClauseRule() {
  return useMutation({
    mutationFn: async (payload: {
      termsJson: PactTermsInput;
      rule?: CreateClauseRulePayload;
    }) => {
      const res = await apiClient.post<ScanAnalysisResult>('/admin/clause-rules/sandbox', payload);
      return res.data;
    },
  });
}

export function useAdminAuditLogs(params: ListAuditLogsParams) {
  return useQuery({
    queryKey: adminKeys.auditLogs(params),
    queryFn: async (): Promise<{ data: AuditLogItem[]; meta?: ApiPaginationMeta }> => {
      const res = await apiClient.get<AuditLogItem[]>('/admin/audit-logs', {
        query: {
          page: params.page ?? 1,
          limit: params.limit ?? 20,
          actorId: params.actorId || undefined,
          entityType: params.entityType || undefined,
          from: params.from || undefined,
          to: params.to || undefined,
        },
      });
      return { data: res.data, meta: res.meta };
    },
  });
}

export function useAdminUsers(params: ListAdminUsersParams, enabled = true) {
  return useQuery({
    queryKey: adminKeys.users(params),
    enabled,
    queryFn: async (): Promise<{ data: AdminUserItem[]; meta?: ApiPaginationMeta }> => {
      const res = await apiClient.get<AdminUserItem[]>('/admin/users', {
        query: {
          page: params.page ?? 1,
          limit: params.limit ?? 20,
          search: params.search || undefined,
          role: params.role || undefined,
        },
      });
      return { data: res.data, meta: res.meta };
    },
  });
}

export function useUpdateUserRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      userId,
      role,
      isActive,
    }: {
      userId: string;
      role: PactVaultRole;
      isActive?: boolean;
    }) => {
      const res = await apiClient.patch<AdminUserItem>(`/admin/users/${userId}/role`, {
        role,
        isActive,
      });
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminKeys.all });
    },
  });
}
