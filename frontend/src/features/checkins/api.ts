'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { pactKeys } from '@/features/pacts/api';
import { walletKeys } from '@/features/wallet/api';
import { apiClient } from '@/shared/api/client';

export type CheckinStatus =
  | 'PENDING'
  | 'SUBMITTED'
  | 'VERIFIED'
  | 'FLAGGED'
  | 'REJECTED'
  | 'MISSED';

export interface CheckinRecord {
  id: string;
  pactId: string;
  participantId: string;
  userId: string;
  sequenceNo: number;
  dueAt: string;
  status: CheckinStatus;
  evidenceStorageKey: string | null;
  evidenceMimeType: string | null;
  evidenceNote: string | null;
  submittedAt: string | null;
  verifiedAt: string | null;
}

export interface PresignedUploadResult {
  uploadUrl: string;
  storageKey: string;
  expiresAt: string;
}

export const checkinKeys = {
  all: ['checkins'] as const,
  byPact: (pactId: string, status?: CheckinStatus | '') =>
    [...checkinKeys.all, 'pact', pactId, status ?? ''] as const,
};

export function usePactCheckins(pactId: string | undefined, status?: CheckinStatus | '') {
  return useQuery({
    queryKey: checkinKeys.byPact(pactId ?? '', status),
    queryFn: async () => {
      const res = await apiClient.get<CheckinRecord[]>(`/pacts/${pactId}/checkins`, {
        query: { status: status || undefined },
      });
      return res.data;
    },
    enabled: Boolean(pactId),
  });
}

function uploadBinaryWithProgress(
  uploadUrl: string,
  file: File,
  onProgress?: (percent: number) => void,
): Promise<void> {
  const apiBase = (
    process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:4000/api/v1'
  ).replace(/\/+$/, '');
  const resolvedUrl = uploadUrl.startsWith('http')
    ? uploadUrl
    : uploadUrl.startsWith('/api/v1')
      ? `${apiBase.replace(/\/api\/v1$/, '')}${uploadUrl}`
      : `${apiBase}${uploadUrl.startsWith('/') ? '' : '/'}${uploadUrl}`;

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', resolvedUrl);
    xhr.withCredentials = true;
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve();
      } else {
        reject(new Error(`UPLOAD_FAILED_${xhr.status}`));
      }
    };

    xhr.onerror = () => reject(new Error('UPLOAD_NETWORK_ERROR'));
    xhr.send(file);
  });
}

export function useSubmitCheckinEvidence(pactId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      checkinId,
      file,
      note,
      onProgress,
    }: {
      checkinId: string;
      file: File;
      note?: string;
      onProgress?: (percent: number) => void;
    }) => {
      const presigned = await apiClient.post<PresignedUploadResult>(
        `/checkins/${checkinId}/upload-url`,
        {
          mimeType: file.type,
          sizeBytes: file.size,
        },
      );

      await uploadBinaryWithProgress(presigned.data.uploadUrl, file, onProgress);

      const submitted = await apiClient.post<CheckinRecord>(`/checkins/${checkinId}/submit`, {
        storageKey: presigned.data.storageKey,
        mimeType: file.type,
        note: note?.trim() ? note.trim() : undefined,
      });

      return submitted.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: checkinKeys.byPact(pactId) });
      void queryClient.invalidateQueries({ queryKey: pactKeys.detail(pactId) });
    },
  });
}

export function useFlagCheckin(pactId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ checkinId, reason }: { checkinId: string; reason: string }) => {
      const res = await apiClient.post(`/checkins/${checkinId}/flag`, { reason });
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: checkinKeys.byPact(pactId) });
      void queryClient.invalidateQueries({ queryKey: pactKeys.detail(pactId) });
      void queryClient.invalidateQueries({ queryKey: walletKeys.all });
    },
  });
}
