'use client';

import {
  ArrowLeft,
  CheckCircle2,
  FileText,
  Gavel,
  Loader2,
  MessageSquare,
  Scale,
  ShieldAlert,
  ZoomIn,
} from 'lucide-react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { CountdownBadge } from '@/components/shared/countdown-badge';
import { ErrorState } from '@/components/shared/error-state';
import { HashChip } from '@/components/shared/hash-chip';
import { MoneyDisplay } from '@/components/shared/money-display';
import { PageHeader } from '@/components/shared/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  useDryRunVerdict,
  useResolveDispute,
  useWarRoomDetail,
  type DisputeVerdict,
  type DryRunPayoutPreview,
} from '@/features/admin/api';
import { getAccessToken } from '@/shared/api/token-store';
import { getLocalizedErrorMessage } from '@/shared/api/use-api-error';
import { cn } from '@/shared/lib/cn';

const VERDICT_OPTIONS: DisputeVerdict[] = [
  'RESOLVED_UPHELD',
  'RESOLVED_PENALIZED',
  'RESOLVED_CANCELLED',
];

function useAuthenticatedEvidenceUrl(storageKey: string | null, mimeType: string | null) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const isImage = Boolean(
    mimeType?.startsWith('image/') ||
      (storageKey && /\.(png|jpe?g|webp)$/i.test(storageKey)),
  );

  useEffect(() => {
    if (!storageKey || !isImage) {
      setObjectUrl(null);
      return;
    }

    let cancelled = false;
    let createdUrl: string | null = null;
    const baseUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';
    const token = getAccessToken();

    setIsLoading(true);
    fetch(`${baseUrl}/uploads/view?key=${encodeURIComponent(storageKey)}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      credentials: 'include',
    })
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load evidence');
        return res.blob();
      })
      .then((blob) => {
        if (cancelled) return;
        createdUrl = URL.createObjectURL(blob);
        setObjectUrl(createdUrl);
      })
      .catch(() => {
        if (!cancelled) setObjectUrl(null);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [isImage, storageKey]);

  return { objectUrl, isLoading, isImage };
}

export function ArbitrationWarRoom({ disputeId }: { disputeId: string }) {
  const t = useTranslations();
  const locale = useLocale();

  const detailQuery = useWarRoomDetail(disputeId);
  const dryRunMutation = useDryRunVerdict(disputeId);
  const resolveMutation = useResolveDispute(disputeId);

  const [selectedVerdict, setSelectedVerdict] = useState<DisputeVerdict | null>(null);
  const [dryRunPreview, setDryRunPreview] = useState<DryRunPayoutPreview | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);

  const detail = detailQuery.data;
  const evidenceAuth = useAuthenticatedEvidenceUrl(
    detail?.evidenceBlock.evidenceStorageKey ?? null,
    detail?.evidenceBlock.evidenceMimeType ?? null,
  );

  const dateFmt = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
    [locale],
  );

  const handleSelectVerdict = async (verdict: DisputeVerdict) => {
    setSelectedVerdict(verdict);
    try {
      const preview = await dryRunMutation.mutateAsync(verdict);
      setDryRunPreview(preview);
    } catch (error) {
      toast.error(getLocalizedErrorMessage(error, t));
    }
  };

  const handleConfirmResolve = async (reason?: string) => {
    if (!selectedVerdict) return;
    const trimmed = reason?.trim() ?? '';
    if (trimmed.length < 20) {
      toast.error(t('admin.arbitration.warRoom.reasonTooShort'));
      return;
    }

    try {
      await resolveMutation.mutateAsync({
        verdict: selectedVerdict,
        resolutionReason: trimmed,
        idempotencyKey: crypto.randomUUID(),
      });
      setConfirmOpen(false);
      toast.success(t('admin.arbitration.warRoom.resolveSuccess'));
    } catch (error) {
      toast.error(getLocalizedErrorMessage(error, t));
    }
  };

  if (detailQuery.isLoading) {
    return (
      <div className="min-w-0 space-y-6">
        <Skeleton className="h-12 w-72" />
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <Skeleton className="h-[540px] rounded-2xl xl:col-span-4" />
          <Skeleton className="h-[540px] rounded-2xl xl:col-span-4" />
          <Skeleton className="h-[540px] rounded-2xl xl:col-span-4" />
        </div>
      </div>
    );
  }

  if (detailQuery.isError || !detail) {
    return (
      <div className="min-w-0 space-y-4">
        <Button asChild variant="secondary" size="sm" className="gap-1.5">
          <Link href="/admin/arbitration">
            <ArrowLeft className="h-4 w-4" />
            <span>{t('admin.arbitration.warRoom.backToQueue')}</span>
          </Link>
        </Button>
        <ErrorState
          description={getLocalizedErrorMessage(detailQuery.error, t)}
          onRetry={() => void detailQuery.refetch()}
        />
      </div>
    );
  }

  const isResolved = detail.dispute.status.startsWith('RESOLVED_');
  const snapshot = detail.termsBlock.termsSnapshot ?? {};

  const renderTermsColumn = () => (
    <Card className="min-w-0">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Scale className="h-4 w-4 text-[var(--accent-primary)]" />
          <span>{t('admin.arbitration.warRoom.col1Title')}</span>
        </CardTitle>
        <CardDescription className="truncate">{detail.termsBlock.title}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {detail.termsBlock.termsHash ? (
          <div className="space-y-1">
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              {t('admin.arbitration.warRoom.termsHashLabel')}
            </p>
            <HashChip hash={detail.termsBlock.termsHash} />
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
          <div>
            <p className="text-[var(--text-secondary)]">
              {t('admin.arbitration.warRoom.stakeLabel')}
            </p>
            <p className="mt-0.5 font-semibold text-[var(--text-primary)]">
              <MoneyDisplay amount={detail.termsBlock.stakeAmountVnd} />
            </p>
          </div>
          <div>
            <p className="text-[var(--text-secondary)]">
              {t('admin.arbitration.warRoom.timezoneLabel')}
            </p>
            <p className="mt-0.5 font-mono text-[var(--text-primary)]">
              {detail.termsBlock.timezone}
            </p>
          </div>
          <div>
            <p className="text-[var(--text-secondary)]">
              {t('admin.arbitration.warRoom.graceLabel')}
            </p>
            <p className="mt-0.5 font-mono text-[var(--text-primary)]">
              {String(snapshot.gracePeriodMinutes ?? 30)} min
            </p>
          </div>
          <div>
            <p className="text-[var(--text-secondary)]">Pact Type</p>
            <p className="mt-0.5 font-mono text-[var(--text-primary)]">
              {detail.termsBlock.pactType}
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <div className="rounded-xl border border-[var(--border-hairline)] p-3">
            <p className="text-xs font-semibold text-[var(--accent-primary)]">
              {t('admin.arbitration.warRoom.objectiveLabel')}
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--text-primary)]">
              {String(snapshot.objective ?? '—')}
            </p>
          </div>

          <div className="rounded-xl border border-[var(--accent-primary)]/30 bg-[var(--accent-primary)]/5 p-3">
            <p className="text-xs font-semibold text-[var(--accent-primary)]">
              {t('admin.arbitration.warRoom.evidenceSpecLabel')}
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--text-primary)]">
              {String(snapshot.evidenceSpec ?? '—')}
            </p>
          </div>

          <div className="rounded-xl border border-[var(--status-risk-medium)]/30 bg-[var(--status-risk-medium)]/5 p-3">
            <p className="text-xs font-semibold text-[var(--status-risk-medium)]">
              {t('admin.arbitration.warRoom.penaltyLabel')}
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--text-primary)]">
              {String(snapshot.penaltyClause ?? '—')}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );

  const renderEvidenceColumn = () => (
    <Card className="min-w-0">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <FileText className="h-4 w-4 text-[var(--accent-secondary)]" />
          <span>{t('admin.arbitration.warRoom.col2Title')}</span>
        </CardTitle>
        <CardDescription>
          Check-in #{detail.evidenceBlock.sequenceNo} —{' '}
          {dateFmt.format(new Date(detail.evidenceBlock.dueAt))}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Submitted Evidence */}
        <div className="space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]/50 p-3">
          <p className="text-xs font-semibold text-[var(--text-primary)]">
            {t('admin.arbitration.warRoom.submittedEvidence')}
          </p>
          {detail.evidenceBlock.evidenceNote ? (
            <p className="text-sm text-[var(--text-primary)]">
              {detail.evidenceBlock.evidenceNote}
            </p>
          ) : null}

          {detail.evidenceBlock.evidenceStorageKey ? (
            evidenceAuth.isLoading ? (
              <Skeleton className="h-44 w-full rounded-xl" />
            ) : evidenceAuth.objectUrl ? (
              <div className="group relative overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-black/40">
                <img
                  src={evidenceAuth.objectUrl}
                  alt="Submitted evidence"
                  className="max-h-56 w-full cursor-zoom-in object-contain"
                  onClick={() => setZoomOpen(true)}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="absolute bottom-2 right-2 gap-1.5 opacity-90"
                  onClick={() => setZoomOpen(true)}
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                  <span>{t('admin.arbitration.warRoom.zoomImage')}</span>
                </Button>
              </div>
            ) : (
              <div className="rounded-xl border border-[var(--border-hairline)] p-3 text-xs text-[var(--text-secondary)]">
                <p>{t('admin.arbitration.warRoom.pdfOrFileHint')}</p>
                <p className="mt-1 truncate font-mono text-[11px]">
                  {detail.evidenceBlock.evidenceStorageKey}
                </p>
              </div>
            )
          ) : (
            <p className="text-xs text-[var(--text-secondary)]">
              {t('admin.arbitration.warRoom.noEvidenceFile')}
            </p>
          )}
        </div>

        {/* Peer Flag Reason */}
        <div className="space-y-1.5 rounded-xl border border-[var(--status-risk-high)]/30 bg-[var(--status-risk-high)]/8 p-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--status-risk-high)]">
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>{t('admin.arbitration.warRoom.flagReasonTitle')}</span>
          </div>
          <p className="whitespace-pre-wrap text-sm text-[var(--text-primary)]">
            {detail.evidenceBlock.flagReason}
          </p>
        </div>

        {/* Two-Party Rebuttals */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
            <MessageSquare className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span>{t('admin.arbitration.warRoom.rebuttalsTitle')}</span>
          </div>
          {detail.evidenceBlock.rebuttals.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--border-hairline)] p-3 text-xs text-[var(--text-secondary)]">
              {t('admin.arbitration.warRoom.noRebuttals')}
            </p>
          ) : (
            <div className="space-y-2">
              {detail.evidenceBlock.rebuttals.map((reb) => (
                <div
                  key={reb.id}
                  className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]/60 p-3"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {reb.submittedByName}
                    </span>
                    <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                      {dateFmt.format(new Date(reb.createdAt))}
                    </span>
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap text-sm text-[var(--text-primary)]">
                    {reb.note}
                  </p>
                  {reb.storageKey ? (
                    <p className="mt-1 truncate font-mono text-[11px] text-[var(--text-secondary)]">
                      {reb.storageKey}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );

  const renderVerdictColumn = () => (
    <Card className="min-w-0">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Gavel className="h-4 w-4 text-[var(--accent-primary)]" />
          <span>{t('admin.arbitration.warRoom.col3Title')}</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {isResolved ? (
          <div className="space-y-3 rounded-xl border border-[var(--accent-primary)]/30 bg-[var(--accent-primary)]/10 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-primary)]">
              <CheckCircle2 className="h-4 w-4" />
              <span>{t('admin.arbitration.warRoom.alreadyResolved')}</span>
            </div>
            <Badge variant="outline">
              {t(`admin.arbitration.statuses.${detail.dispute.status}`)}
            </Badge>
            {detail.dispute.resolutionReason ? (
              <div className="space-y-1 pt-1">
                <p className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('admin.arbitration.warRoom.resolutionReasonLabel')}
                </p>
                <p className="whitespace-pre-wrap text-sm text-[var(--text-primary)]">
                  {detail.dispute.resolutionReason}
                </p>
              </div>
            ) : null}
          </div>
        ) : (
          <>
            <div className="space-y-2">
              {VERDICT_OPTIONS.map((verdict) => {
                const isSelected = selectedVerdict === verdict;
                return (
                  <button
                    key={verdict}
                    type="button"
                    disabled={dryRunMutation.isPending || resolveMutation.isPending}
                    onClick={() => void handleSelectVerdict(verdict)}
                    className={cn(
                      'w-full rounded-xl border p-3 text-left transition-all',
                      isSelected
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/10'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)]/40 hover:border-[var(--accent-primary)]/50',
                    )}
                  >
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      {t(`admin.arbitration.warRoom.verdicts.${verdict}.title`)}
                    </p>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      {t(`admin.arbitration.warRoom.verdicts.${verdict}.desc`)}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Dry-Run Payout Preview */}
            <div className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]/60 p-3">
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                {t('admin.arbitration.warRoom.dryRunTitle')}
              </p>

              {dryRunMutation.isPending ? (
                <div className="flex items-center gap-2 py-4 text-xs text-[var(--text-secondary)]">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{t('admin.arbitration.warRoom.dryRunLoading')}</span>
                </div>
              ) : dryRunPreview ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[var(--text-secondary)]">
                      {t('admin.arbitration.warRoom.nextPactStatus')}:
                    </span>
                    <Badge variant="outline">{dryRunPreview.projectedPactStatus}</Badge>
                  </div>

                  {dryRunPreview.forfeitPoolDeltaVnd !== 0 ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[var(--text-secondary)]">
                        {t('admin.arbitration.warRoom.roundingRemainder')}:
                      </span>
                      <MoneyDisplay amount={dryRunPreview.forfeitPoolDeltaVnd} showSign />
                    </div>
                  ) : null}

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[var(--border-hairline)] text-[var(--text-secondary)]">
                          <th className="py-1.5 pr-2">
                            {t('admin.arbitration.warRoom.payoutColumns.participant')}
                          </th>
                          <th className="py-1.5 pr-2 text-right">
                            {t('admin.arbitration.warRoom.payoutColumns.credit')}
                          </th>
                          <th className="py-1.5 pr-2 text-right">
                            {t('admin.arbitration.warRoom.payoutColumns.debit')}
                          </th>
                          <th className="py-1.5 text-right">
                            {t('admin.arbitration.warRoom.payoutColumns.nextStatus')}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-hairline)]">
                        {dryRunPreview.participants.map((p) => {
                          const totalEscrowDelta = p.escrowDeltaVnd + p.disputeHoldDeltaVnd;
                          return (
                            <tr key={p.userId}>
                              <td className="py-2 pr-2 font-medium text-[var(--text-primary)]">
                                <span className="block max-w-[110px] truncate">{p.fullName}</span>
                              </td>
                              <td className="py-2 pr-2 text-right text-[var(--accent-primary)]">
                                <MoneyDisplay amount={p.availableDeltaVnd} showSign />
                              </td>
                              <td className="py-2 pr-2 text-right text-[var(--status-risk-high)]">
                                <MoneyDisplay amount={totalEscrowDelta} showSign />
                              </td>
                              <td className="py-2 text-right font-mono text-[11px] text-[var(--text-secondary)]">
                                {p.projectedStatus}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[var(--text-secondary)]">
                  {t('admin.arbitration.warRoom.dryRunHint')}
                </p>
              )}
            </div>

            <Button
              type="button"
              className="w-full gap-2"
              disabled={
                !selectedVerdict ||
                dryRunMutation.isPending ||
                resolveMutation.isPending
              }
              onClick={() => setConfirmOpen(true)}
            >
              <Gavel className="h-4 w-4" />
              <span>{t('admin.arbitration.warRoom.issueVerdictBtn')}</span>
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );

  return (
    <div className="min-w-0 space-y-4">
      <PageHeader
        title={t('admin.arbitration.warRoom.title')}
        subtitle={detail.termsBlock.title}
        breadcrumbs={[
          { label: t('admin.title'), href: '/admin' },
          { label: t('admin.arbitrationQueue'), href: '/admin/arbitration' },
          { label: disputeId.slice(0, 8) },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {!isResolved ? (
              <CountdownBadge targetIso={detail.dispute.slaDueAt} urgentThresholdHours={6} />
            ) : (
              <Badge variant="outline">
                {t(`admin.arbitration.statuses.${detail.dispute.status}`)}
              </Badge>
            )}
            <Button asChild variant="secondary" size="sm" className="gap-1.5">
              <Link href="/admin/arbitration">
                <ArrowLeft className="h-4 w-4" />
                <span>{t('admin.arbitration.warRoom.backToQueue')}</span>
              </Link>
            </Button>
          </div>
        }
      />

      {/* Mobile & Tablet (< xl): Smooth Tabs */}
      <div className="xl:hidden">
        <Tabs defaultValue="evidence" className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="terms">{t('admin.arbitration.warRoom.tabs.terms')}</TabsTrigger>
            <TabsTrigger value="evidence">
              {t('admin.arbitration.warRoom.tabs.evidence')}
            </TabsTrigger>
            <TabsTrigger value="verdict">
              {t('admin.arbitration.warRoom.tabs.verdict')}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="terms">{renderTermsColumn()}</TabsContent>
          <TabsContent value="evidence">{renderEvidenceColumn()}</TabsContent>
          <TabsContent value="verdict">{renderVerdictColumn()}</TabsContent>
        </Tabs>
      </div>

      {/* Desktop (xl+): 3-Column Independent Scroll War Room */}
      <div className="hidden min-w-0 gap-4 xl:grid xl:grid-cols-12">
        <div className="min-w-0 xl:col-span-4 xl:max-h-[calc(100vh-12rem)] xl:overflow-y-auto xl:pr-1">
          {renderTermsColumn()}
        </div>
        <div className="min-w-0 xl:col-span-4 xl:max-h-[calc(100vh-12rem)] xl:overflow-y-auto xl:pr-1">
          {renderEvidenceColumn()}
        </div>
        <div className="min-w-0 xl:col-span-4 xl:max-h-[calc(100vh-12rem)] xl:overflow-y-auto xl:pr-1">
          {renderVerdictColumn()}
        </div>
      </div>

      {/* Zoom Evidence Image Modal */}
      <Dialog open={zoomOpen} onOpenChange={setZoomOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{t('admin.arbitration.warRoom.submittedEvidence')}</DialogTitle>
          </DialogHeader>
          {evidenceAuth.objectUrl ? (
            <div className="flex max-h-[75vh] items-center justify-center overflow-auto rounded-xl bg-black/60 p-2">
              <img
                src={evidenceAuth.objectUrl}
                alt="Zoomed evidence"
                className="max-h-[70vh] w-auto object-contain"
              />
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Confirm Verdict Dialog */}
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t('admin.arbitration.warRoom.confirmTitle')}
        description={t('admin.arbitration.warRoom.confirmDesc')}
        variant={selectedVerdict === 'RESOLVED_PENALIZED' ? 'destructive' : 'default'}
        requireReason
        reasonLabel={t('admin.arbitration.warRoom.reasonLabel')}
        reasonPlaceholder={t('admin.arbitration.warRoom.reasonPlaceholder')}
        isPending={resolveMutation.isPending}
        onConfirm={handleConfirmResolve}
      />
    </div>
  );
}
