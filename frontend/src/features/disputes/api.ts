'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, type ApiPaginationMeta } from '@/shared/api/client';

export type DisputeStatus =
  | 'OPEN'
  | 'UNDER_REVIEW'
  | 'RESOLVED_UPHELD'
  | 'RESOLVED_PENALIZED'
  | 'RESOLVED_CANCELLED';

export interface DisputeSummaryItem {
  id: string;
  pactId: string;
  pactTitle: string;
  checkinId: string;
  raisedByUserId: string;
  accusedUserId: string;
  arbitratorId: string | null;
  status: DisputeStatus;
  flagReason: string;
  resolutionReason: string | null;
  slaDueAt: string;
  slaRemainingSeconds: number;
  resolvedAt: string | null;
  createdAt: string;
}

export interface ListDisputesParams {
  page?: number;
  limit?: number;
  status?: DisputeStatus | '';
}

export const disputeKeys = {
  all: ['disputes'] as const,
  mine: (params: ListDisputesParams) => [...disputeKeys.all, 'mine', params] as const,
};

export function useMyDisputes(params: ListDisputesParams = {}) {
  return useQuery({
    queryKey: disputeKeys.mine(params),
    queryFn: async (): Promise<{ data: DisputeSummaryItem[]; meta?: ApiPaginationMeta }> => {
      const res = await apiClient.get<DisputeSummaryItem[]>('/disputes/mine', {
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

export function useSubmitRebuttal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      disputeId,
      note,
      storageKey,
    }: {
      disputeId: string;
      note: string;
      storageKey?: string;
    }) => {
      const res = await apiClient.post(`/disputes/${disputeId}/rebuttal`, {
        note,
        storageKey: storageKey || undefined,
      });
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: disputeKeys.all });
    },
  });
}
