'use client';

import { useLocale } from 'next-intl';
import { cn } from '@/shared/lib/cn';

export interface MoneyDisplayProps {
  amount: bigint | number | string;
  currency?: 'VND' | 'USD';
  showSign?: boolean;
  className?: string;
}

export function MoneyDisplay({
  amount,
  currency = 'VND',
  showSign = false,
  className,
}: MoneyDisplayProps) {
  const locale = useLocale();
  const intlLocale = locale === 'vi' ? 'vi-VN' : 'en-US';

  const numericValue =
    typeof amount === 'bigint'
      ? Number(amount)
      : typeof amount === 'string'
        ? Number(amount)
        : amount;

  const safeValue = Number.isFinite(numericValue) ? numericValue : 0;

  const formatted = new Intl.NumberFormat(intlLocale, {
    style: 'currency',
    currency,
    maximumFractionDigits: currency === 'VND' ? 0 : 2,
    signDisplay: showSign ? 'exceptZero' : 'auto',
  }).format(safeValue);

  return (
    <span className={cn('font-mono tabular-nums tracking-tight', className)}>
      {formatted}
    </span>
  );
}
