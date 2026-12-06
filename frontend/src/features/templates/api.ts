'use client';

import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/client';
import type { PactTermsInput } from '../scanner/api';

export interface PactTemplate {
  id: string;
  slug: string;
  category: string;
  titleVi: string;
  titleEn: string;
  descriptionVi: string;
  descriptionEn: string;
  defaultTermsJson: PactTermsInput;
  recommendedStakeVnd: number;
  defaultFrequencyHours: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export const templateKeys = {
  all: ['templates'] as const,
  list: (category?: string) => [...templateKeys.all, 'list', category ?? ''] as const,
};

export function useTemplatesList(category?: string) {
  return useQuery({
    queryKey: templateKeys.list(category),
    queryFn: async () => {
      const res = await apiClient.get<PactTemplate[]>('/templates', {
        query: { category: category || undefined },
        skipAuth: true,
      });
      return res.data;
    },
  });
}
