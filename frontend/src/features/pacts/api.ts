'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PactTermsInput, ScanFinding } from '@/features/scanner/api';
import { walletKeys } from '@/features/wallet/api';
import { apiClient, type ApiPaginationMeta } from '@/shared/api/client';

export type PactType = 'SOLO' | 'BILATERAL' | 'GROUP';
export type PactStatus =
  | 'DRAFT'
  | 'SCANNING'
  | 'READY'
  | 'LOCKED'
  | 'ACTIVE'
  | 'DISPUTED'
  | 'SETTLING'
  | 'SETTLED'
  | 'CANCELLED';

export type ParticipantStatus =
  | 'INVITED'
  | 'ACCEPTED'
  | 'STAKED'
  | 'COMPLETED'
  | 'FORFEITED';

export interface PactParticipant {
  id: string;
  pactId: string;
  userId: string;
  email?: string;
  fullName?: string;
  status: ParticipantStatus;
  stakedAmountVnd: number;
  missedCount: number;
  signedAt: string | null;
  stakedAt: string | null;
  payoutAmountVnd: number;
}

export interface PactRecord {
  id: string;
  creatorId: string;
  templateId: string | null;
  title: string;
  pactType: PactType;
  status: PactStatus;
  stakeAmountVnd: number;
  timezone: string;
  checkinFrequencyHours: number;
  maxMissedCheckins: number;
  startsAt: string;
  endsAt: string;
  termsJson: PactTermsInput;
  pactScore: number;
  lastScanFindings: ScanFinding[];
  termsSnapshot: Record<string, unknown> | null;
  termsHash: string | null;
  lockedAt: string | null;
  settledAt: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface PactDetail extends PactRecord {
  participants: PactParticipant[];
}

export interface ListPactsParams {
  page?: number;
  limit?: number;
  status?: PactStatus | '';
  type?: PactType | '';
  search?: string;
}

export interface CreatePactPayload {
  templateId?: string;
  title: string;
  pactType: PactType;
  stakeAmountVnd: number;
  timezone: string;
  checkinFrequencyHours: number;
  maxMissedCheckins: number;
  startsAt: string;
  endsAt: string;
  termsJson: PactTermsInput;
}

export interface UpdatePactPayload {
  title?: string;
  stakeAmountVnd?: number;
  timezone?: string;
  checkinFrequencyHours?: number;
  maxMissedCheckins?: number;
  startsAt?: string;
  endsAt?: string;
  termsJson?: PactTermsInput;
}

export const pactKeys = {
  all: ['pacts'] as const,
  list: (params: ListPactsParams) => [...pactKeys.all, 'list', params] as const,
  detail: (id: string) => [...pactKeys.all, 'detail', id] as const,
};

export function usePactsList(params: ListPactsParams = {}) {
  return useQuery({
    queryKey: pactKeys.list(params),
    queryFn: async (): Promise<{ data: PactRecord[]; meta?: ApiPaginationMeta }> => {
      const res = await apiClient.get<PactRecord[]>('/pacts', {
        query: {
          page: params.page ?? 1,
          limit: params.limit ?? 20,
          status: params.status || undefined,
          type: params.type || undefined,
          search: params.search || undefined,
        },
      });
      return { data: res.data, meta: res.meta };
    },
  });
}

export function usePactDetail(pactId: string | undefined) {
  return useQuery({
    queryKey: pactKeys.detail(pactId ?? ''),
    queryFn: async () => {
      const res = await apiClient.get<PactDetail>(`/pacts/${pactId}`);
      return res.data;
    },
    enabled: Boolean(pactId),
  });
}

export function useCreatePact() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: CreatePactPayload) => {
      const res = await apiClient.post<PactDetail>('/pacts', payload);
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: pactKeys.all });
    },
  });
}

export function useUpdatePact(pactId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: UpdatePactPayload) => {
      const res = await apiClient.patch<PactDetail>(`/pacts/${pactId}`, payload);
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: pactKeys.all });
      void queryClient.invalidateQueries({ queryKey: pactKeys.detail(pactId) });
    },
  });
}

export function useLockPact() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      pactId,
      idempotencyKey,
    }: {
      pactId: string;
      idempotencyKey: string;
    }) => {
      const res = await apiClient.post<PactDetail>(
        `/pacts/${pactId}/lock`,
        undefined,
        { idempotencyKey },
      );
      return res.data;
    },
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: pactKeys.all });
      void queryClient.invalidateQueries({ queryKey: pactKeys.detail(variables.pactId) });
      void queryClient.invalidateQueries({ queryKey: walletKeys.all });
    },
  });
}

export function useCancelPact() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (pactId: string) => {
      const res = await apiClient.post<PactDetail>(`/pacts/${pactId}/cancel`);
      return res.data;
    },
    onSuccess: (_data, pactId) => {
      void queryClient.invalidateQueries({ queryKey: pactKeys.all });
      void queryClient.invalidateQueries({ queryKey: pactKeys.detail(pactId) });
    },
  });
}

export function useInviteParticipants(pactId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (emails: string[]) => {
      const res = await apiClient.post<PactDetail>(`/pacts/${pactId}/invite`, { emails });
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: pactKeys.detail(pactId) });
    },
  });
}

export function useAcceptPact(pactId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const res = await apiClient.post<PactDetail>(`/pacts/${pactId}/accept`);
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: pactKeys.all });
      void queryClient.invalidateQueries({ queryKey: pactKeys.detail(pactId) });
    },
  });
}
