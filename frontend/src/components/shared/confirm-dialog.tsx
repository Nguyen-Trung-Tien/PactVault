'use client';

import { AlertTriangle, ShieldAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'default' | 'destructive';
  requireReason?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  isPending?: boolean;
  onConfirm: (reason?: string) => void | Promise<void>;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  variant = 'default',
  requireReason = false,
  reasonLabel,
  reasonPlaceholder,
  isPending = false,
  onConfirm,
}: ConfirmDialogProps) {
  const t = useTranslations();
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState(false);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setReason('');
      setReasonError(false);
    }
    onOpenChange(nextOpen);
  };

  const handleConfirm = async () => {
    const trimmed = reason.trim();
    if (requireReason && trimmed.length === 0) {
      setReasonError(true);
      return;
    }
    await onConfirm(requireReason ? trimmed : undefined);
    setReason('');
    setReasonError(false);
  };

  const Icon = variant === 'destructive' ? ShieldAlert : AlertTriangle;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <div
              className={
                variant === 'destructive'
                  ? 'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--status-risk-high)]/15 text-[var(--status-risk-high)]'
                  : 'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]'
              }
            >
              <Icon className="h-4 w-4" />
            </div>
            <DialogTitle>{title}</DialogTitle>
          </div>
          {description ? <DialogDescription className="pt-1">{description}</DialogDescription> : null}
        </DialogHeader>

        {requireReason ? (
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--text-primary)]">
              {reasonLabel ?? t('confirm.reasonLabel')}
            </label>
            <Textarea
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (reasonError && e.target.value.trim().length > 0) {
                  setReasonError(false);
                }
              }}
              placeholder={reasonPlaceholder ?? t('confirm.reasonPlaceholder')}
              disabled={isPending}
              aria-invalid={reasonError}
            />
            {reasonError ? (
              <p className="text-xs text-[var(--status-risk-high)]">
                {t('confirm.reasonRequired')}
              </p>
            ) : null}
          </div>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="secondary"
            onClick={() => handleOpenChange(false)}
            disabled={isPending}
          >
            {cancelLabel ?? t('actions.cancel')}
          </Button>
          <Button
            type="button"
            variant={variant === 'destructive' ? 'destructive' : 'default'}
            onClick={() => void handleConfirm()}
            disabled={isPending}
          >
            {confirmLabel ?? t('actions.confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export interface UseConfirmOptions {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'default' | 'destructive';
  requireReason?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
}

export interface UseConfirmResult {
  confirmed: boolean;
  reason?: string;
}

export function useConfirm() {
  const [options, setOptions] = useState<UseConfirmOptions | null>(null);
  const resolverRef = useRef<((result: UseConfirmResult) => void) | null>(null);

  const confirm = useCallback((opts: UseConfirmOptions): Promise<UseConfirmResult> => {
    setOptions(opts);
    return new Promise<UseConfirmResult>((resolve) => {
      resolverRef.current = resolve;
    });
  }, []);

  const handleOpenChange = useCallback((open: boolean) => {
    if (!open && resolverRef.current) {
      resolverRef.current({ confirmed: false });
      resolverRef.current = null;
      setOptions(null);
    }
  }, []);

  const handleConfirm = useCallback((reason?: string) => {
    if (resolverRef.current) {
      resolverRef.current({ confirmed: true, reason });
      resolverRef.current = null;
    }
    setOptions(null);
  }, []);

  const ConfirmDialogElement = options ? (
    <ConfirmDialog
      open={true}
      onOpenChange={handleOpenChange}
      title={options.title}
      description={options.description}
      confirmLabel={options.confirmLabel}
      cancelLabel={options.cancelLabel}
      variant={options.variant}
      requireReason={options.requireReason}
      reasonLabel={options.reasonLabel}
      reasonPlaceholder={options.reasonPlaceholder}
      onConfirm={handleConfirm}
    />
  ) : null;

  return { confirm, ConfirmDialogElement };
}
