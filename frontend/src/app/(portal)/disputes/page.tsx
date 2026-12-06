'use client';

import { Loader2, MessageSquarePlus, ShieldAlert } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { parseAsInteger, parseAsString, useQueryState } from 'nuqs';
import { Suspense, useState } from 'react';
import { toast } from 'sonner';
import { CountdownBadge } from '@/components/shared/countdown-badge';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorState } from '@/components/shared/error-state';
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
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  useMyDisputes,
  useSubmitRebuttal,
  type DisputeStatus,
  type DisputeSummaryItem,
} from '@/features/disputes/api';
import { getLocalizedErrorMessage } from '@/shared/api/use-api-error';

const DISPUTE_STATUSES: DisputeStatus[] = [
  'OPEN',
  'UNDER_REVIEW',
  'RESOLVED_UPHELD',
  'RESOLVED_PENALIZED',
  'RESOLVED_CANCELLED',
];

function getDisputeBadgeVariant(
  status: DisputeStatus,
): 'default' | 'secondary' | 'verified' | 'warning' | 'destructive' {
  switch (status) {
    case 'RESOLVED_UPHELD':
      return 'verified';
    case 'RESOLVED_PENALIZED':
      return 'destructive';
    case 'RESOLVED_CANCELLED':
      return 'secondary';
    case 'UNDER_REVIEW':
      return 'default';
    default:
      return 'warning';
  }
}

function DisputesContent() {
  const t = useTranslations();
  const locale = useLocale();
  const [page, setPage] = useQueryState('page', parseAsInteger.withDefault(1));
  const [status, setStatus] = useQueryState('status', parseAsString.withDefault(''));

  const [selectedDispute, setSelectedDispute] = useState<DisputeSummaryItem | null>(null);
  const [rebuttalNote, setRebuttalNote] = useState('');
  const [rebuttalStorageKey, setRebuttalStorageKey] = useState('');

  const disputesQuery = useMyDisputes({
    page,
    limit: 20,
    status: (status as DisputeStatus) || '',
  });

  const rebuttalMutation = useSubmitRebuttal();

  const handleSubmitRebuttal = async () => {
    if (!selectedDispute || rebuttalNote.trim().length === 0) return;
    try {
      await rebuttalMutation.mutateAsync({
        disputeId: selectedDispute.id,
        note: rebuttalNote.trim(),
        storageKey: rebuttalStorageKey.trim() || undefined,
      });
      toast.success(t('disputes.rebuttalSuccess'));
      setRebuttalNote('');
      setRebuttalStorageKey('');
      setSelectedDispute(null);
    } catch (error) {
      toast.error(getLocalizedErrorMessage(error, t));
    }
  };

  const disputes = disputesQuery.data?.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title={t('disputes.title')} subtitle={t('disputes.subtitle')} />

      <div className="flex flex-wrap items-center gap-3">
        <Select
          value={status || 'ALL'}
          onValueChange={(val) => {
            void setPage(1);
            void setStatus(val === 'ALL' ? null : val);
          }}
        >
          <SelectTrigger className="w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">{t('disputes.allStatuses')}</SelectItem>
            {DISPUTE_STATUSES.map((st) => (
              <SelectItem key={st} value={st}>
                {t(`disputes.status.${st}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {disputesQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-32 rounded-2xl" />
          <Skeleton className="h-32 rounded-2xl" />
        </div>
      ) : disputesQuery.isError ? (
        <ErrorState
          description={getLocalizedErrorMessage(disputesQuery.error, t)}
          onRetry={() => void disputesQuery.refetch()}
        />
      ) : disputes.length === 0 ? (
        <EmptyState
          icon={ShieldAlert}
          title={t('disputes.emptyTitle')}
          description={t('disputes.emptyDesc')}
        />
      ) : (
        <div className="space-y-3">
          {disputes.map((item) => (
            <Card key={item.id} className="border-[var(--border-hairline)] bg-[var(--bg-card)]">
              <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 pb-2">
                <div className="min-w-0 space-y-1">
                  <CardTitle className="truncate text-base">{item.pactTitle}</CardTitle>
                  <p className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                    {new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    }).format(new Date(item.createdAt))}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge variant={getDisputeBadgeVariant(item.status)}>
                    {t(`disputes.status.${item.status}`)}
                  </Badge>
                  {(item.status === 'OPEN' || item.status === 'UNDER_REVIEW') && (
                    <CountdownBadge targetIso={item.slaDueAt} />
                  )}
                </div>
              </CardHeader>

              <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1 text-xs">
                  <p className="font-medium text-[var(--text-secondary)]">
                    {t('disputes.flagReasonLabel')}:
                  </p>
                  <p className="text-[var(--text-primary)]">{item.flagReason}</p>
                  {item.resolutionReason ? (
                    <p className="pt-1 text-[var(--text-secondary)]">
                      <span className="font-medium">{t('disputes.resolutionLabel')}: </span>
                      {item.resolutionReason}
                    </p>
                  ) : null}
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="shrink-0"
                  onClick={() => {
                    setSelectedDispute(item);
                    setRebuttalNote('');
                    setRebuttalStorageKey('');
                  }}
                >
                  <MessageSquarePlus className="h-3.5 w-3.5" />
                  <span>{t('disputes.openDetail')}</span>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Rebuttal Sheet Drawer */}
      <Sheet
        open={Boolean(selectedDispute)}
        onOpenChange={(open) => {
          if (!open) setSelectedDispute(null);
        }}
      >
        <SheetContent side="right" className="w-full max-w-md space-y-5 overflow-y-auto p-6">
          <SheetTitle>{t('disputes.drawerTitle')}</SheetTitle>

          {selectedDispute ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]/40 p-3.5 text-xs">
                <p className="font-semibold text-[var(--text-primary)]">
                  {selectedDispute.pactTitle}
                </p>
                <p className="mt-1 text-[var(--text-secondary)]">{selectedDispute.flagReason}</p>
              </div>

              {selectedDispute.status === 'OPEN' || selectedDispute.status === 'UNDER_REVIEW' ? (
                <div className="space-y-3 border-t border-[var(--border-hairline)] pt-4">
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    {t('disputes.rebuttalFormTitle')}
                  </p>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-[var(--text-secondary)]">
                      {t('disputes.rebuttalNoteLabel')}
                    </label>
                    <Textarea
                      rows={4}
                      value={rebuttalNote}
                      onChange={(e) => setRebuttalNote(e.target.value)}
                      placeholder={t('disputes.rebuttalNotePlaceholder')}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-[var(--text-secondary)]">
                      {t('disputes.rebuttalFileLabel')}
                    </label>
                    <Input
                      value={rebuttalStorageKey}
                      onChange={(e) => setRebuttalStorageKey(e.target.value)}
                      placeholder="checkins/.../rebuttal.png"
                    />
                  </div>

                  <Button
                    type="button"
                    className="w-full"
                    disabled={rebuttalMutation.isPending || rebuttalNote.trim().length === 0}
                    onClick={handleSubmitRebuttal}
                  >
                    {rebuttalMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <MessageSquarePlus className="h-4 w-4" />
                    )}
                    <span>{t('disputes.submitRebuttal')}</span>
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}

export default function DisputesPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
      <DisputesContent />
    </Suspense>
  );
}
