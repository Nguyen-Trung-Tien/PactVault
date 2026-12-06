'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Lock,
  Save,
  ShieldAlert,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { ErrorState } from '@/components/shared/error-state';
import { PactScoreGauge } from '@/components/shared/pact-score-gauge';
import { PageHeader } from '@/components/shared/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  useCancelPact,
  useCreatePact,
  useLockPact,
  usePactDetail,
  useUpdatePact,
} from '@/features/pacts/api';
import { pactStudioSchema, type PactStudioFormValues } from '@/features/pacts/schemas';
import {
  useScanClauses,
  type RuleSeverity,
  type ScanAnalysisResult,
  type ScanFinding,
} from '@/features/scanner/api';
import { useTemplatesList } from '@/features/templates/api';
import { getLocalizedErrorMessage } from '@/shared/api/use-api-error';
import { flawPulse } from '@/shared/lib/motion';

const TIMEZONES = [
  'Asia/Ho_Chi_Minh',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Europe/London',
  'America/New_York',
  'UTC',
];

const SEVERITY_ORDER: RuleSeverity[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

function toLocalDateTimeInputValue(isoOrDate: Date | string): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function getDefaultDates() {
  const now = new Date();
  const starts = new Date(now.getTime() + 60 * 60 * 1000);
  const ends = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  return {
    startsAt: toLocalDateTimeInputValue(starts),
    endsAt: toLocalDateTimeInputValue(ends),
  };
}

function getSeverityBadgeVariant(severity: RuleSeverity): 'destructive' | 'warning' | 'secondary' {
  if (severity === 'CRITICAL' || severity === 'HIGH') return 'destructive';
  if (severity === 'MEDIUM') return 'warning';
  return 'secondary';
}

export interface PactStudioProps {
  mode: 'create' | 'edit';
  pactId?: string;
  templateId?: string;
}

export function PactStudio({ mode, pactId, templateId }: PactStudioProps) {
  const t = useTranslations();
  const locale = useLocale() === 'en' ? 'en' : 'vi';
  const router = useRouter();

  const pactDetailQuery = usePactDetail(mode === 'edit' ? pactId : undefined);
  const templatesQuery = useTemplatesList();

  const createMutation = useCreatePact();
  const updateMutation = useUpdatePact(pactId ?? '');
  const lockMutation = useLockPact();
  const cancelMutation = useCancelPact();
  const scanMutation = useScanClauses();

  const [scanResult, setScanResult] = useState<ScanAnalysisResult | null>(null);
  const [lockOpen, setLockOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [activePactId, setActivePactId] = useState<string | undefined>(pactId);
  const initializedRef = useRef(false);

  const defaultDates = useMemo(() => getDefaultDates(), []);

  const form = useForm<PactStudioFormValues>({
    resolver: zodResolver(pactStudioSchema),
    defaultValues: {
      title: '',
      pactType: 'SOLO',
      stakeAmountVnd: 500_000,
      timezone: 'Asia/Ho_Chi_Minh',
      checkinFrequencyHours: 24,
      maxMissedCheckins: 1,
      startsAt: defaultDates.startsAt,
      endsAt: defaultDates.endsAt,
      objective: '',
      evidenceSpec: '',
      penaltyClause: '',
      gracePeriodMinutes: 30,
    },
  });

  // Pre-fill from existing pact in edit mode
  useEffect(() => {
    if (mode !== 'edit' || !pactDetailQuery.data || initializedRef.current) return;
    const pact = pactDetailQuery.data;
    initializedRef.current = true;
    setActivePactId(pact.id);
    form.reset({
      title: pact.title,
      pactType: pact.pactType,
      stakeAmountVnd: pact.stakeAmountVnd,
      timezone: pact.timezone,
      checkinFrequencyHours: pact.checkinFrequencyHours,
      maxMissedCheckins: pact.maxMissedCheckins,
      startsAt: toLocalDateTimeInputValue(pact.startsAt),
      endsAt: toLocalDateTimeInputValue(pact.endsAt),
      objective: typeof pact.termsJson?.objective === 'string' ? pact.termsJson.objective : '',
      evidenceSpec:
        typeof pact.termsJson?.evidenceSpec === 'string' ? pact.termsJson.evidenceSpec : '',
      penaltyClause:
        typeof pact.termsJson?.penaltyClause === 'string' ? pact.termsJson.penaltyClause : '',
      gracePeriodMinutes:
        typeof pact.termsJson?.gracePeriodMinutes === 'number'
          ? pact.termsJson.gracePeriodMinutes
          : 30,
    });
  }, [form, mode, pactDetailQuery.data]);

  // Pre-fill from templateId in create mode
  useEffect(() => {
    if (mode !== 'create' || !templateId || !templatesQuery.data || initializedRef.current) return;
    const tpl = templatesQuery.data.find((item) => item.id === templateId);
    if (!tpl) return;
    initializedRef.current = true;
    form.reset({
      title: locale === 'vi' ? tpl.titleVi : tpl.titleEn,
      pactType: 'SOLO',
      stakeAmountVnd: tpl.recommendedStakeVnd,
      timezone:
        typeof tpl.defaultTermsJson?.timezone === 'string'
          ? tpl.defaultTermsJson.timezone
          : 'Asia/Ho_Chi_Minh',
      checkinFrequencyHours: tpl.defaultFrequencyHours,
      maxMissedCheckins: 1,
      startsAt: defaultDates.startsAt,
      endsAt: defaultDates.endsAt,
      objective:
        typeof tpl.defaultTermsJson?.objective === 'string' ? tpl.defaultTermsJson.objective : '',
      evidenceSpec:
        typeof tpl.defaultTermsJson?.evidenceSpec === 'string'
          ? tpl.defaultTermsJson.evidenceSpec
          : '',
      penaltyClause:
        typeof tpl.defaultTermsJson?.penaltyClause === 'string'
          ? tpl.defaultTermsJson.penaltyClause
          : '',
      gracePeriodMinutes:
        typeof tpl.defaultTermsJson?.gracePeriodMinutes === 'number'
          ? tpl.defaultTermsJson.gracePeriodMinutes
          : 30,
    });
  }, [defaultDates.endsAt, defaultDates.startsAt, form, locale, mode, templateId, templatesQuery.data]);

  // Watch clause fields and debounce Live Clause Scanner (400ms)
  const watchedObjective = form.watch('objective');
  const watchedEvidenceSpec = form.watch('evidenceSpec');
  const watchedPenaltyClause = form.watch('penaltyClause');
  const watchedGracePeriod = form.watch('gracePeriodMinutes');
  const watchedTimezone = form.watch('timezone');
  const watchedStake = form.watch('stakeAmountVnd');

  useEffect(() => {
    const timer = setTimeout(() => {
      scanMutation.mutate(
        {
          pactId: activePactId,
          termsJson: {
            objective: watchedObjective,
            evidenceSpec: watchedEvidenceSpec,
            penaltyClause: watchedPenaltyClause,
            gracePeriodMinutes: Number(watchedGracePeriod) || 30,
            timezone: watchedTimezone || 'Asia/Ho_Chi_Minh',
          },
        },
        {
          onSuccess: (data) => {
            setScanResult(data);
          },
        },
      );
    }, 400);

    return () => clearTimeout(timer);
  }, [
    activePactId,
    watchedObjective,
    watchedEvidenceSpec,
    watchedPenaltyClause,
    watchedGracePeriod,
    watchedTimezone,
  ]);

  const groupedFindings = useMemo(() => {
    const findings = scanResult?.findings ?? [];
    const groups: Record<RuleSeverity, ScanFinding[]> = {
      CRITICAL: [],
      HIGH: [],
      MEDIUM: [],
      LOW: [],
    };
    for (const f of findings) {
      groups[f.severity].push(f);
    }
    return groups;
  }, [scanResult]);

  const pactScore = scanResult?.pactScore ?? 0;
  const hasCritical = groupedFindings.CRITICAL.length > 0;
  const canLock = pactScore >= 80 && !hasCritical;

  const handleApplySuggestion = (finding: ScanFinding) => {
    const suggestionText = locale === 'vi' ? finding.suggestedFix.vi : finding.suggestedFix.en;
    const fieldName = finding.field;
    if (
      fieldName === 'objective' ||
      fieldName === 'evidenceSpec' ||
      fieldName === 'penaltyClause'
    ) {
      const current = form.getValues(fieldName);
      const nextVal = current ? `${current.trim()} ${suggestionText}`.trim() : suggestionText;
      form.setValue(fieldName, nextVal, { shouldDirty: true, shouldValidate: true });
      toast.success(t('pacts.fixApplied'));
    } else if (fieldName === 'timezone') {
      form.setValue('timezone', 'Asia/Ho_Chi_Minh', { shouldDirty: true, shouldValidate: true });
      toast.success(t('pacts.fixApplied'));
    }
  };

  const persistDraft = async (values: PactStudioFormValues): Promise<string> => {
    const payload = {
      title: values.title,
      pactType: values.pactType,
      stakeAmountVnd: Number(values.stakeAmountVnd),
      timezone: values.timezone,
      checkinFrequencyHours: Number(values.checkinFrequencyHours),
      maxMissedCheckins: Number(values.maxMissedCheckins),
      startsAt: new Date(values.startsAt).toISOString(),
      endsAt: new Date(values.endsAt).toISOString(),
      termsJson: {
        objective: values.objective,
        evidenceSpec: values.evidenceSpec,
        penaltyClause: values.penaltyClause,
        gracePeriodMinutes: Number(values.gracePeriodMinutes),
        timezone: values.timezone,
      },
    };

    if (activePactId) {
      const updated = await updateMutation.mutateAsync(payload);
      return updated.id;
    }

    const created = await createMutation.mutateAsync({
      ...payload,
      templateId: templateId || undefined,
    });
    setActivePactId(created.id);
    return created.id;
  };

  const handleSaveDraft = form.handleSubmit(async (values) => {
    try {
      const id = await persistDraft(values);
      toast.success(t('pacts.saveSuccess'));
      if (mode === 'create') {
        router.replace(`/pacts/${id}/edit`);
      }
    } catch (error) {
      toast.error(getLocalizedErrorMessage(error, t));
    }
  });

  const handleOpenLockDialog = form.handleSubmit(() => {
    if (!canLock) return;
    setLockOpen(true);
  });

  const handleConfirmLock = async () => {
    try {
      const values = form.getValues();
      const id = await persistDraft(values);
      await lockMutation.mutateAsync({
        pactId: id,
        idempotencyKey: crypto.randomUUID(),
      });
      toast.success(t('pacts.lockSuccess'));
      setLockOpen(false);
      router.push(`/pacts/${id}`);
    } catch (error) {
      toast.error(getLocalizedErrorMessage(error, t));
    }
  };

  const handleConfirmCancel = async () => {
    if (!activePactId) return;
    try {
      await cancelMutation.mutateAsync(activePactId);
      toast.success(t('pacts.cancelSuccess'));
      setCancelOpen(false);
      router.push('/pacts');
    } catch (error) {
      toast.error(getLocalizedErrorMessage(error, t));
    }
  };

  if (mode === 'edit' && pactDetailQuery.isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-72" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Skeleton className="h-[560px] rounded-2xl lg:col-span-7" />
          <Skeleton className="h-[460px] rounded-2xl lg:col-span-5" />
        </div>
      </div>
    );
  }

  if (mode === 'edit' && pactDetailQuery.isError) {
    return (
      <ErrorState
        description={getLocalizedErrorMessage(pactDetailQuery.error, t)}
        onRetry={() => void pactDetailQuery.refetch()}
      />
    );
  }

  const isBusy =
    createMutation.isPending ||
    updateMutation.isPending ||
    lockMutation.isPending ||
    cancelMutation.isPending;

  return (
    <TooltipProvider>
      <div className="space-y-6">
        <PageHeader
          title={mode === 'edit' ? t('pacts.studioTitleEdit') : t('pacts.studioTitleNew')}
          subtitle={t('pacts.studioSubtitle')}
          breadcrumbs={[
            { label: t('nav.pacts'), href: '/pacts' },
            { label: mode === 'edit' ? t('pacts.edit') : t('pacts.create') },
          ]}
          actions={
            activePactId ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCancelOpen(true)}
                disabled={isBusy}
              >
                {t('pacts.cancelPact')}
              </Button>
            ) : null
          }
        />

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Left Pane (7 cols): Structured Form */}
          <Card className="min-w-0 border-[var(--border-hairline)] bg-[var(--bg-card)] lg:col-span-7">
            <CardContent className="p-6">
              <form onSubmit={handleSaveDraft} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    {t('pacts.fields.title')}
                  </label>
                  <Input {...form.register('title')} />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      {t('pacts.fields.pactType')}
                    </span>
                    <Controller
                      control={form.control}
                      name="pactType"
                      render={({ field }) => (
                        <Select value={field.value} onValueChange={field.onChange}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="SOLO">{t('pacts.types.SOLO')}</SelectItem>
                            <SelectItem value="BILATERAL">{t('pacts.types.BILATERAL')}</SelectItem>
                            <SelectItem value="GROUP">{t('pacts.types.GROUP')}</SelectItem>
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-[var(--text-secondary)]">
                      {t('pacts.fields.stakeAmountVnd')}
                    </label>
                    <Input type="number" min={10000} step={10000} {...form.register('stakeAmountVnd')} />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      {t('pacts.fields.timezone')}
                    </span>
                    <Controller
                      control={form.control}
                      name="timezone"
                      render={({ field }) => (
                        <Select value={field.value} onValueChange={field.onChange}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {TIMEZONES.map((tz) => (
                              <SelectItem key={tz} value={tz}>
                                {tz}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-[var(--text-secondary)]">
                      {t('pacts.fields.checkinFrequencyHours')}
                    </label>
                    <Input type="number" min={1} {...form.register('checkinFrequencyHours')} />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-[var(--text-secondary)]">
                      {t('pacts.fields.gracePeriodMinutes')}
                    </label>
                    <Input type="number" min={0} max={720} {...form.register('gracePeriodMinutes')} />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-[var(--text-secondary)]">
                      {t('pacts.fields.maxMissedCheckins')}
                    </label>
                    <Input type="number" min={0} {...form.register('maxMissedCheckins')} />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-[var(--text-secondary)]">
                      {t('pacts.fields.startsAt')}
                    </label>
                    <Input type="datetime-local" {...form.register('startsAt')} />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-[var(--text-secondary)]">
                      {t('pacts.fields.endsAt')}
                    </label>
                    <Input type="datetime-local" {...form.register('endsAt')} />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    {t('pacts.fields.objective')}
                  </label>
                  <Textarea rows={3} {...form.register('objective')} />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    {t('pacts.fields.evidenceSpec')}
                  </label>
                  <Textarea rows={2} {...form.register('evidenceSpec')} />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    {t('pacts.fields.penaltyClause')}
                  </label>
                  <Textarea rows={2} {...form.register('penaltyClause')} />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[var(--border-hairline)] pt-4">
                  <Button type="submit" variant="outline" disabled={isBusy}>
                    {createMutation.isPending || updateMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    <span>{t('pacts.saveDraft')}</span>
                  </Button>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="inline-flex">
                        <Button
                          type="button"
                          disabled={!canLock || isBusy}
                          onClick={handleOpenLockDialog}
                        >
                          {lockMutation.isPending ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Lock className="h-4 w-4" />
                          )}
                          <span>{t('pacts.lockPact')}</span>
                        </Button>
                      </span>
                    </TooltipTrigger>
                    {!canLock ? (
                      <TooltipContent>{t('pacts.lockDisabledHint')}</TooltipContent>
                    ) : null}
                  </Tooltip>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Right Pane (5 cols, sticky): Live Clause Scanner */}
          <Card className="min-w-0 border-[var(--border-hairline)] bg-[var(--bg-card)] lg:sticky lg:top-20 lg:col-span-5">
            <CardHeader className="space-y-2 pb-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[var(--accent-primary)]" />
                  <CardTitle className="text-base">{t('pacts.scannerTitle')}</CardTitle>
                </div>
                {scanMutation.isPending ? (
                  <span className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    {t('pacts.scannerScanning')}
                  </span>
                ) : canLock ? (
                  <Badge variant="verified">{t('pacts.scannerReady')}</Badge>
                ) : (
                  <Badge variant="warning">{t('pacts.scannerBlocked')}</Badge>
                )}
              </div>
              <PactScoreGauge score={pactScore} threshold={scanResult?.passThreshold ?? 80} />
            </CardHeader>

            <CardContent className="space-y-3">
              {scanResult && scanResult.findings.length === 0 ? (
                <div className="flex items-center gap-2 rounded-xl bg-[var(--status-verified)]/10 p-3 text-xs font-medium text-[var(--status-verified)]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{t('landing.noFindings')}</span>
                </div>
              ) : (
                SEVERITY_ORDER.map((severity) => {
                  const items = groupedFindings[severity];
                  if (items.length === 0) return null;
                  return (
                    <div key={severity} className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Badge variant={getSeverityBadgeVariant(severity)}>
                          {t(`pacts.severity.${severity}`)}
                        </Badge>
                        <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                          {items.length}
                        </span>
                      </div>
                      {items.map((finding) => (
                        <motion.div
                          key={`${finding.ruleCode}-${finding.field}`}
                          variants={flawPulse}
                          initial="idle"
                          animate={severity === 'CRITICAL' ? 'pulse' : 'idle'}
                          className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]/50 p-3 text-xs"
                        >
                          <div className="flex items-start gap-2">
                            {severity === 'CRITICAL' ? (
                              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--status-risk-high)]" />
                            ) : (
                              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--status-risk-medium)]" />
                            )}
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <p className="font-semibold text-[var(--text-primary)]">
                                {locale === 'vi' ? finding.titleVi : finding.titleEn}
                              </p>
                              <p className="text-[11px] text-[var(--text-secondary)]">
                                {locale === 'vi'
                                  ? finding.suggestedFix.vi
                                  : finding.suggestedFix.en}
                              </p>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 gap-1.5 text-[11px]"
                                onClick={() => handleApplySuggestion(finding)}
                              >
                                <Wand2 className="h-3 w-3" />
                                <span>{t('pacts.applyFix')}</span>
                              </Button>
                            </div>
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>

        <ConfirmDialog
          open={lockOpen}
          onOpenChange={setLockOpen}
          title={t('pacts.lockConfirmTitle')}
          description={t('pacts.lockConfirmDesc', {
            amount: new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
              style: 'currency',
              currency: 'VND',
              maximumFractionDigits: 0,
            }).format(Number(watchedStake) || 0),
          })}
          isPending={lockMutation.isPending}
          onConfirm={handleConfirmLock}
        />

        <ConfirmDialog
          open={cancelOpen}
          onOpenChange={setCancelOpen}
          variant="destructive"
          title={t('pacts.cancelConfirmTitle')}
          description={t('pacts.cancelConfirmDesc')}
          isPending={cancelMutation.isPending}
          onConfirm={handleConfirmCancel}
        />
      </div>
    </TooltipProvider>
  );
}
