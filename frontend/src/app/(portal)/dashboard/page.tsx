'use client';

import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { PageHeader } from '@/components/shared/page-header';
import { Button } from '@/components/ui/button';
import { DashboardBento } from '@/features/dashboard/components/dashboard-bento';

export default function DashboardPage() {
  const t = useTranslations();

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('dashboard.title')}
        subtitle={t('dashboard.subtitle')}
        actions={
          <Button asChild size="sm">
            <Link href="/pacts/new">
              <Plus className="h-4 w-4" />
              <span>{t('pacts.create')}</span>
            </Link>
          </Button>
        }
      />

      <DashboardBento />
    </div>
  );
}
