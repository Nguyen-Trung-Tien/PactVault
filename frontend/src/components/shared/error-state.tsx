'use client';

import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { cn } from '@/shared/lib/cn';

export interface ErrorStateProps {
  title?: string;
  description?: string;
  onRetry?: () => void;
  isRetrying?: boolean;
  className?: string;
}

export function ErrorState({
  title,
  description,
  onRetry,
  isRetrying = false,
  className,
}: ErrorStateProps) {
  const t = useTranslations();

  return (
    <div
      role="alert"
      className={cn(
        'flex min-w-0 flex-col items-center justify-center rounded-2xl border border-[var(--status-risk-high)]/30 bg-[var(--status-risk-high)]/5 px-6 py-10 text-center',
        className,
      )}
    >
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--status-risk-high)]/15 text-[var(--status-risk-high)]">
        <AlertTriangle className="h-5 w-5" />
      </div>
      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
        {title ?? t('states.errorTitle')}
      </h3>
      <p className="mt-1 max-w-md text-xs text-[var(--text-secondary)]">
        {description ?? t('states.errorDesc')}
      </p>
      {onRetry ? (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={onRetry}
          disabled={isRetrying}
          className="mt-4"
        >
          <RefreshCw className={cn('h-3.5 w-3.5', isRetrying && 'animate-spin')} />
          <span>{t('actions.retry')}</span>
        </Button>
      ) : null}
    </div>
  );
}
