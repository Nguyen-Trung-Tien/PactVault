'use client';

import { AlertTriangle, CheckCircle2, Loader2, ShieldAlert, Sparkles } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { ErrorState } from '@/components/shared/error-state';
import { PactScoreGauge } from '@/components/shared/pact-score-gauge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { getLocalizedErrorMessage } from '@/shared/api/use-api-error';
import { useScanClauses, type RuleSeverity, type ScanAnalysisResult } from '../api';

interface SamplePreset {
  key: 'sampleVague' | 'sampleNoProof' | 'sampleStrong';
  vi: { objective: string; evidenceSpec: string; penaltyClause: string };
  en: { objective: string; evidenceSpec: string; penaltyClause: string };
}

const SAMPLE_PRESETS: SamplePreset[] = [
  {
    key: 'sampleVague',
    vi: {
      objective: 'Tôi sẽ cố gắng chạy bộ hết sức mỗi khi có thời gian rảnh.',
      evidenceSpec: '',
      penaltyClause: 'Phạt tùy tâm.',
    },
    en: {
      objective: 'I will try my best to run as much as possible when free.',
      evidenceSpec: '',
      penaltyClause: 'Optional penalty.',
    },
  },
  {
    key: 'sampleNoProof',
    vi: {
      objective: 'Chạy bộ 5 km mỗi ngày liên tục trong 14 ngày.',
      evidenceSpec: 'Tự ghi nhớ kết quả sau khi chạy.',
      penaltyClause: 'Mất 100% tiền cọc nếu bỏ lỡ quá 1 lần check-in.',
    },
    en: {
      objective: 'Run 5 km daily for 14 consecutive days.',
      evidenceSpec: 'Self-reported memory log.',
      penaltyClause: 'Forfeit 100% stake if missing more than 1 check-in.',
    },
  },
  {
    key: 'sampleStrong',
    vi: {
      objective: 'Chạy bộ ngoài trời tối thiểu 5 km mỗi ngày trong 14 ngày.',
      evidenceSpec: 'Ảnh chụp màn hình Strava có GPS, ngày giờ và quãng đường >= 5 km.',
      penaltyClause: 'Bỏ lỡ quá 1 check-in sẽ mất 100% tiền cọc vào quỹ hoàn thành.',
    },
    en: {
      objective: 'Run outdoors at least 5 km daily for 14 days.',
      evidenceSpec: 'Strava GPS screenshot showing date, timestamp, and distance >= 5 km.',
      penaltyClause: 'Missing more than 1 check-in forfeits 100% of stake to completers.',
    },
  },
];

function getSeverityVariant(severity: RuleSeverity): 'destructive' | 'warning' | 'secondary' {
  if (severity === 'CRITICAL' || severity === 'HIGH') return 'destructive';
  if (severity === 'MEDIUM') return 'warning';
  return 'secondary';
}

export function MiniClauseScanner() {
  const t = useTranslations();
  const locale = useLocale() === 'en' ? 'en' : 'vi';
  const scanMutation = useScanClauses();

  const [objective, setObjective] = useState<string>(SAMPLE_PRESETS[0]?.vi.objective ?? '');
  const [evidenceSpec, setEvidenceSpec] = useState<string>('');
  const [penaltyClause, setPenaltyClause] = useState<string>('');
  const [result, setResult] = useState<ScanAnalysisResult | null>(null);

  const runScan = (nextObjective = objective, nextEvidence = evidenceSpec, nextPenalty = penaltyClause) => {
    scanMutation.mutate(
      {
        termsJson: {
          objective: nextObjective,
          evidenceSpec: nextEvidence,
          penaltyClause: nextPenalty,
          gracePeriodMinutes: 30,
          timezone: 'Asia/Ho_Chi_Minh',
        },
      },
      {
        onSuccess: (data) => {
          setResult(data);
        },
      },
    );
  };

  const handleSelectSample = (preset: SamplePreset) => {
    const copy = preset[locale];
    setObjective(copy.objective);
    setEvidenceSpec(copy.evidenceSpec);
    setPenaltyClause(copy.penaltyClause);
    runScan(copy.objective, copy.evidenceSpec, copy.penaltyClause);
  };

  return (
    <Card className="border-[var(--border-hairline)] bg-[var(--bg-card)] shadow-lg">
      <CardHeader className="space-y-1.5">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]">
            <Sparkles className="h-4 w-4" />
          </div>
          <CardTitle className="text-base">{t('landing.scannerTitle')}</CardTitle>
        </div>
        <CardDescription className="text-xs leading-relaxed">
          {t('landing.scannerSubtitle')}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="space-y-2">
          <span className="text-xs font-medium text-[var(--text-secondary)]">
            {t('landing.samplesLabel')}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_PRESETS.map((preset) => (
              <Button
                key={preset.key}
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                onClick={() => handleSelectSample(preset)}
                disabled={scanMutation.isPending}
              >
                {t(`landing.${preset.key}`)}
              </Button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <label
            htmlFor="mini-scanner-objective"
            className="text-xs font-medium text-[var(--text-secondary)]"
          >
            {t('landing.scannerLabel')}
          </label>
          <Textarea
            id="mini-scanner-objective"
            rows={3}
            value={objective}
            onChange={(e) => setObjective(e.target.value)}
            placeholder={t('landing.scannerPlaceholder')}
            className="resize-none text-sm"
          />
        </div>

        <Button
          type="button"
          className="w-full"
          disabled={scanMutation.isPending || objective.trim().length === 0}
          onClick={() => runScan()}
        >
          {scanMutation.isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{t('landing.scanningButton')}</span>
            </>
          ) : (
            <span>{t('landing.scanButton')}</span>
          )}
        </Button>

        {scanMutation.isError ? (
          <ErrorState
            description={getLocalizedErrorMessage(scanMutation.error, t)}
            onRetry={() => runScan()}
            className="py-5"
          />
        ) : null}

        {result ? (
          <div className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]/60 p-3.5">
            <PactScoreGauge score={result.pactScore} threshold={result.passThreshold} />

            {result.findings.length === 0 ? (
              <div className="flex items-center gap-2 rounded-lg bg-[var(--status-verified)]/10 px-3 py-2 text-xs font-medium text-[var(--status-verified)]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{t('landing.noFindings')}</span>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  {t('landing.findingsTitle', { count: result.findings.length })}
                </p>
                <ul className="space-y-2">
                  {result.findings.slice(0, 4).map((finding) => (
                    <li
                      key={`${finding.ruleCode}-${finding.field}`}
                      className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                          {finding.severity === 'CRITICAL' ? (
                            <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[var(--status-risk-high)]" />
                          ) : (
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[var(--status-risk-medium)]" />
                          )}
                          <span>{locale === 'vi' ? finding.titleVi : finding.titleEn}</span>
                        </span>
                        <Badge variant={getSeverityVariant(finding.severity)} className="shrink-0">
                          {finding.severity}
                        </Badge>
                      </div>
                      <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                        {locale === 'vi' ? finding.suggestedFix.vi : finding.suggestedFix.en}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
