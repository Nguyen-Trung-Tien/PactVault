'use client';

import {
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Flag,
  Loader2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { CountdownBadge } from '@/components/shared/countdown-badge';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorState } from '@/components/shared/error-state';
import { HashChip } from '@/components/shared/hash-chip';
import { MoneyDisplay } from '@/components/shared/money-display';
import { PageHeader } from '@/components/shared/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/features/auth/auth-provider';
import {
  useFlagCheckin,
  usePactCheckins,
  useSubmitCheckinEvidence,
  type CheckinRecord,
  type CheckinStatus,
} from '@/features/checkins/api';
import { useAcceptPact, useInviteParticipants, usePactDetail } from '@/features/pacts/api';
import { getLocalizedErrorMessage } from '@/shared/api/use-api-error';

function getCheckinBadgeVariant(
  status: CheckinStatus,
): 'default' | 'secondary' | 'verified' | 'warning' | 'destructive' {
  switch (status) {
    case 'VERIFIED':
      return 'verified';
    case 'SUBMITTED':
      return 'default';
    case 'FLAGGED':
    case 'REJECTED':
    case 'MISSED':
      return 'destructive';
    default:
      return 'warning';
  }
}

export function PactRoom({ pactId }: { pactId: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const { user } = useAuth();

  const pactQuery = usePactDetail(pactId);
  const checkinsQuery = usePactCheckins(pactId);
  const inviteMutation = useInviteParticipants(pactId);
  const acceptMutation = useAcceptPact(pactId);
  const submitMutation = useSubmitCheckinEvidence(pactId);
  const flagMutation = useFlagCheckin(pactId);

  const [snapshotOpen, setSnapshotOpen] = useState(false);
  const [inviteInput, setInviteInput] = useState('');
  const [activeCheckin, setActiveCheckin] = useState<CheckinRecord | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [evidenceNote, setEvidenceNote] = useState('');
  const [flagTarget, setFlagTarget] = useState<CheckinRecord | null>(null);

  useEffect(() => {
    if (!selectedFile || !selectedFile.type.startsWith('image/')) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  if (pactQuery.isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-14 w-80" />
        <Skeleton className="h-44 rounded-2xl" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    );
  }

  if (pactQuery.isError || !pactQuery.data) {
    return (
      <ErrorState
        description={getLocalizedErrorMessage(pactQuery.error, t)}
        onRetry={() => void pactQuery.refetch()}
      />
    );
  }

  const pact = pactQuery.data;
  const checkins = checkinsQuery.data ?? [];
  const isCreator = pact.creatorId === user?.id;
  const myParticipant = pact.participants.find((p) => p.userId === user?.id);
  const canInvite =
    isCreator &&
    pact.pactType !== 'SOLO' &&
    (pact.status === 'DRAFT' || pact.status === 'READY');

  const handleInvite = async () => {
    const emails = inviteInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (emails.length === 0) return;

    try {
      await inviteMutation.mutateAsync(emails);
      setInviteInput('');
      toast.success(t('pacts.room.inviteSuccess'));
    } catch (error) {
      toast.error(getLocalizedErrorMessage(error, t));
    }
  };

  const handleAccept = async () => {
    try {
      await acceptMutation.mutateAsync();
      toast.success(t('pacts.room.acceptSuccess'));
    } catch (error) {
      toast.error(getLocalizedErrorMessage(error, t));
    }
  };

  const handleSubmitEvidence = async () => {
    if (!activeCheckin || !selectedFile) return;
    setUploadProgress(0);
    try {
      await submitMutation.mutateAsync({
        checkinId: activeCheckin.id,
        file: selectedFile,
        note: evidenceNote,
        onProgress: setUploadProgress,
      });
      toast.success(t('pacts.room.submitSuccess'));
      setActiveCheckin(null);
      setSelectedFile(null);
      setEvidenceNote('');
      setUploadProgress(0);
    } catch (error) {
      toast.error(getLocalizedErrorMessage(error, t));
    }
  };

  const handleConfirmFlag = async (reason?: string) => {
    if (!flagTarget || !reason || reason.trim().length < 10) return;
    try {
      await flagMutation.mutateAsync({
        checkinId: flagTarget.id,
        reason: reason.trim(),
      });
      toast.success(t('pacts.room.flagSuccess'));
      setFlagTarget(null);
    } catch (error) {
      toast.error(getLocalizedErrorMessage(error, t));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={pact.title}
        subtitle={`${t(`pacts.types.${pact.pactType}`)} • ${pact.timezone}`}
        breadcrumbs={[
          { label: t('nav.pacts'), href: '/pacts' },
          { label: pact.title },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={pact.status === 'DISPUTED' ? 'destructive' : 'verified'}>
              {t(`pacts.status.${pact.status}`)}
            </Badge>
            <MoneyDisplay
              amount={pact.stakeAmountVnd}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1 text-xs font-semibold text-[var(--status-escrow)]"
            />
            {pact.termsHash ? <HashChip hash={pact.termsHash} /> : null}
            {pact.termsSnapshot ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSnapshotOpen(true)}
              >
                <Eye className="h-3.5 w-3.5" />
                <span>{t('pacts.room.viewSnapshot')}</span>
              </Button>
            ) : null}
          </div>
        }
      />

      {/* Participants Roster */}
      <Card className="border-[var(--border-hairline)] bg-[var(--bg-card)]">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[var(--accent-primary)]" />
            <CardTitle className="text-base">{t('pacts.room.participantsTitle')}</CardTitle>
          </div>
          {myParticipant?.status === 'INVITED' ? (
            <Button
              type="button"
              size="sm"
              disabled={acceptMutation.isPending}
              onClick={handleAccept}
            >
              {acceptMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              <span>{t('pacts.room.acceptButton')}</span>
            </Button>
          ) : null}
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {pact.participants.map((p) => (
              <div
                key={p.id}
                className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]/40 p-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-[var(--text-primary)]">
                    {p.fullName ?? p.email ?? p.userId}
                  </p>
                  {p.email ? (
                    <p className="truncate text-[11px] text-[var(--text-secondary)]">{p.email}</p>
                  ) : null}
                </div>
                <Badge variant="outline" className="shrink-0">
                  {t(`pacts.participantStatus.${p.status}`)}
                </Badge>
              </div>
            ))}
          </div>

          {canInvite ? (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Input
                value={inviteInput}
                onChange={(e) => setInviteInput(e.target.value)}
                placeholder={t('pacts.room.invitePlaceholder')}
                className="max-w-md"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={inviteMutation.isPending || inviteInput.trim().length === 0}
                onClick={handleInvite}
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>{t('pacts.room.inviteButton')}</span>
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Check-in Timeline */}
      <Card className="border-[var(--border-hairline)] bg-[var(--bg-card)]">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-[var(--accent-primary)]" />
            <CardTitle className="text-base">{t('pacts.room.timelineTitle')}</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          {checkinsQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-20 rounded-xl" />
              <Skeleton className="h-20 rounded-xl" />
            </div>
          ) : checkinsQuery.isError ? (
            <ErrorState
              description={getLocalizedErrorMessage(checkinsQuery.error, t)}
              onRetry={() => void checkinsQuery.refetch()}
            />
          ) : checkins.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title={t('pacts.room.timelineTitle')}
              description={t('pacts.room.timelineEmpty')}
            />
          ) : (
            <div className="space-y-3">
              {checkins.map((c) => {
                const isMine = c.userId === user?.id;
                const canSubmit = isMine && c.status === 'PENDING' && pact.status === 'ACTIVE';
                const canFlag = !isMine && c.status === 'SUBMITTED';

                return (
                  <div
                    key={c.id}
                    className="flex flex-col gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]/40 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">
                          #{c.sequenceNo}
                        </span>
                        <Badge variant={getCheckinBadgeVariant(c.status)}>
                          {t(`pacts.checkinStatus.${c.status}`)}
                        </Badge>
                        {c.status === 'PENDING' ? (
                          <CountdownBadge targetIso={c.dueAt} urgentThresholdHours={3} />
                        ) : null}
                      </div>
                      <p className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                        {t('pacts.room.dueAt')}:{' '}
                        {new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                          timeZone: pact.timezone,
                        }).format(new Date(c.dueAt))}
                      </p>
                      {c.evidenceNote ? (
                        <p className="text-xs text-[var(--text-primary)]">{c.evidenceNote}</p>
                      ) : null}
                      {c.evidenceStorageKey ? (
                        <p className="flex items-center gap-1 font-mono text-[11px] text-[var(--text-secondary)]">
                          <FileText className="h-3 w-3 shrink-0" />
                          <span className="truncate">{c.evidenceStorageKey}</span>
                        </p>
                      ) : null}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {canSubmit ? (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => {
                            setActiveCheckin(c);
                            setSelectedFile(null);
                            setEvidenceNote('');
                            setUploadProgress(0);
                          }}
                        >
                          <Upload className="h-3.5 w-3.5" />
                          <span>{t('pacts.room.submitEvidence')}</span>
                        </Button>
                      ) : null}

                      {canFlag ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          onClick={() => setFlagTarget(c)}
                        >
                          <Flag className="h-3.5 w-3.5" />
                          <span>{t('pacts.room.flagFraud')}</span>
                        </Button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Immutable terms_snapshot Modal */}
      <Dialog open={snapshotOpen} onOpenChange={setSnapshotOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t('pacts.room.snapshotTitle')}</DialogTitle>
            <DialogDescription className="font-mono text-xs">
              {pact.termsHash ?? ''}
            </DialogDescription>
          </DialogHeader>
          <pre className="max-h-[60dvh] overflow-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 font-mono text-xs text-[var(--text-primary)]">
            {JSON.stringify(pact.termsSnapshot, null, 2)}
          </pre>
        </DialogContent>
      </Dialog>

      {/* Submit Evidence Sheet Drawer */}
      <Sheet
        open={Boolean(activeCheckin)}
        onOpenChange={(open) => {
          if (!open) setActiveCheckin(null);
        }}
      >
        <SheetContent side="right" className="w-full max-w-md space-y-5 overflow-y-auto p-6">
          <SheetTitle>{t('pacts.room.drawerTitle')}</SheetTitle>

          <div className="space-y-4">
            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-elevated)]/40 p-6 text-center transition-colors hover:bg-[var(--bg-elevated)]">
              <Upload className="h-6 w-6 text-[var(--accent-primary)]" />
              <span className="text-xs font-medium text-[var(--text-primary)]">
                {selectedFile ? selectedFile.name : t('pacts.room.dropzoneLabel')}
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,application/pdf"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  setSelectedFile(file);
                }}
              />
            </label>

            {previewUrl ? (
              <div className="overflow-hidden rounded-xl border border-[var(--border-hairline)]">
                <img src={previewUrl} alt="Evidence preview" className="max-h-56 w-full object-contain" />
              </div>
            ) : null}

            {submitMutation.isPending ? (
              <div className="space-y-1.5">
                <p className="text-xs text-[var(--text-secondary)]">{t('pacts.room.uploading')}</p>
                <Progress value={uploadProgress} />
              </div>
            ) : null}

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                {t('pacts.room.noteLabel')}
              </label>
              <Textarea
                rows={3}
                value={evidenceNote}
                onChange={(e) => setEvidenceNote(e.target.value)}
                placeholder={t('pacts.room.notePlaceholder')}
              />
            </div>

            <Button
              type="button"
              className="w-full"
              disabled={!selectedFile || submitMutation.isPending}
              onClick={handleSubmitEvidence}
            >
              {submitMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              <span>{t('pacts.room.submitEvidence')}</span>
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      {/* Flag Fraud ConfirmDialog */}
      <ConfirmDialog
        open={Boolean(flagTarget)}
        onOpenChange={(open) => {
          if (!open) setFlagTarget(null);
        }}
        variant="destructive"
        requireReason
        title={t('pacts.room.flagConfirmTitle')}
        description={t('pacts.room.flagConfirmDesc')}
        isPending={flagMutation.isPending}
        onConfirm={handleConfirmFlag}
      />
    </div>
  );
}
