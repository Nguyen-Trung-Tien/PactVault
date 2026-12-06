'use client';

import { motion } from 'motion/react';
import { useTranslations } from 'next-intl';
import { cn } from '@/shared/lib/cn';
import { scoreGaugeTransition } from '@/shared/lib/motion';

export interface PactScoreGaugeProps {
  score: number;
  threshold?: number;
  className?: string;
}

export function PactScoreGauge({
  score,
  threshold = 80,
  className,
}: PactScoreGaugeProps) {
  const t = useTranslations('fintech');
  const clamped = Math.max(0, Math.min(100, Math.round(score)));

  const barColorClass =
    clamped >= threshold
      ? 'bg-[var(--status-verified)]'
      : clamped >= 50
        ? 'bg-[var(--status-risk-medium)]'
        : 'bg-[var(--status-risk-high)]';

  const textColorClass =
    clamped >= threshold
      ? 'text-[var(--status-verified)]'
      : clamped >= 50
        ? 'text-[var(--status-risk-medium)]'
        : 'text-[var(--status-risk-high)]';

  return (
    <div className={cn('min-w-0 space-y-2', className)}>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-[var(--text-secondary)]">{t('scoreLabel')}</span>
        <span className={cn('font-mono text-sm font-semibold tabular-nums', textColorClass)}>
          {clamped}%
        </span>
      </div>

      <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
        <motion.div
          className={cn('h-full rounded-full', barColorClass)}
          initial={{ width: 0 }}
          animate={{ width: `${clamped}%` }}
          transition={scoreGaugeTransition}
        />
        <div
          aria-hidden="true"
          className="absolute inset-y-0 w-0.5 bg-[var(--text-primary)]/40"
          style={{ left: `${threshold}%` }}
        />
      </div>

      <p className="text-[11px] font-mono tabular-nums text-[var(--text-secondary)]">
        {t('scoreThreshold', { threshold })}
      </p>
    </div>
  );
}
