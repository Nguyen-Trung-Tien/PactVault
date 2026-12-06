'use client';

import { ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

export function AdminAccessDenied() {
  const t = useTranslations('admin.accessDenied');

  return (
    <Card className="mx-auto mt-10 max-w-lg border-[var(--status-risk-high)]/30">
      <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--status-risk-high)]/15 text-[var(--status-risk-high)]">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">{t('title')}</h2>
          <p className="text-sm text-[var(--text-secondary)]">{t('description')}</p>
        </div>
        <Button asChild variant="secondary">
          <Link href="/admin/arbitration">{t('backToArbitration')}</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
