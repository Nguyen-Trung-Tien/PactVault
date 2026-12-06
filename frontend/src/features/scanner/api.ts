'use client';

import { useMutation } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/client';

export type RuleSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export interface PactTermsInput {
  objective?: string;
  evidenceSpec?: string;
  verificationMethod?: string;
  penaltyClause?: string;
  gracePeriodMinutes?: number;
  timezone?: string;
  [key: string]: unknown;
}

export interface ScanFinding {
  ruleCode: string;
  severity: RuleSeverity;
  weight: number;
  field: string;
  startOffset: number;
  endOffset: number;
  matchedText: string;
  titleVi: string;
  titleEn: string;
  messageKey: string;
  suggestedFix: {
    vi: string;
    en: string;
  };
}

export interface ScanAnalysisResult {
  pactScore: number;
  passed: boolean;
  passThreshold: number;
  findings: ScanFinding[];
  totalDeductions: number;
}

export interface ScanClausesPayload {
  pactId?: string;
  termsJson: PactTermsInput;
}

export function useScanClauses() {
  return useMutation({
    mutationFn: async (payload: ScanClausesPayload) => {
      const res = await apiClient.post<ScanAnalysisResult>('/clause-scanner/scan', payload);
      return res.data;
    },
  });
}
