'use client';

import { Clock } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/shared/lib/cn';

export interface CountdownBadgeProps {
  targetIso: string | Date;
  urgentThresholdHours?: number;
  className?: string;
}

function formatRemaining(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) {
    return `${days}d ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

export function CountdownBadge({
  targetIso,
  urgentThresholdHours = 24,
  className,
}: CountdownBadgeProps) {
  const t = useTranslations('fintech');
  const targetMs = typeof targetIso === 'string' ? Date.parse(targetIso) : targetIso.getTime();

  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    setNowMs(Date.now());
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, [targetMs]);

  const diffMs = targetMs - nowMs;
  const isExpired = Number.isNaN(diffMs) || diffMs <= 0;
  const isUrgent = !isExpired && diffMs <= urgentThresholdHours * 3600 * 1000;

  return (
    <Badge
      variant={isExpired || isUrgent ? 'destructive' : 'escrow'}
      className={cn('font-mono tabular-nums', className)}
    >
      <Clock className="h-3 w-3 shrink-0" />
      <span>{isExpired ? t('countdownExpired') : formatRemaining(diffMs)}</span>
    </Badge>
  );
}
