'use client';

import { ArrowRight, BookTemplate, Clock } from 'lucide-react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { parseAsString, useQueryState } from 'nuqs';
import { Suspense, useMemo } from 'react';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorState } from '@/components/shared/error-state';
import { MoneyDisplay } from '@/components/shared/money-display';
import { PageHeader } from '@/components/shared/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useTemplatesList } from '@/features/templates/api';
import { getLocalizedErrorMessage } from '@/shared/api/use-api-error';

function TemplatesExplorerContent() {
  const t = useTranslations();
  const locale = useLocale() === 'en' ? 'en' : 'vi';
  const [category, setCategory] = useQueryState('category', parseAsString.withDefault(''));

  const allTemplatesQuery = useTemplatesList();
  const filteredQuery = useTemplatesList(category || undefined);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const item of allTemplatesQuery.data ?? []) {
      set.add(item.category);
    }
    return Array.from(set);
  }, [allTemplatesQuery.data]);

  const templates = filteredQuery.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title={t('templates.title')} subtitle={t('templates.subtitle')} />

      {/* Category Filter Pills (nuqs) */}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant={category === '' ? 'default' : 'outline'}
          onClick={() => void setCategory(null)}
        >
          {t('templates.allCategories')}
        </Button>
        {categories.map((cat) => (
          <Button
            key={cat}
            type="button"
            size="sm"
            variant={category === cat ? 'default' : 'outline'}
            onClick={() => void setCategory(cat)}
          >
            {cat}
          </Button>
        ))}
      </div>

      {filteredQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-64 rounded-2xl" />
          ))}
        </div>
      ) : filteredQuery.isError ? (
        <ErrorState
          description={getLocalizedErrorMessage(filteredQuery.error, t)}
          onRetry={() => void filteredQuery.refetch()}
        />
      ) : templates.length === 0 ? (
        <EmptyState
          icon={BookTemplate}
          title={t('templates.emptyTitle')}
          description={t('templates.emptyDesc')}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {templates.map((tpl) => {
            const objective =
              typeof tpl.defaultTermsJson?.objective === 'string'
                ? tpl.defaultTermsJson.objective
                : '';
            const evidenceSpec =
              typeof tpl.defaultTermsJson?.evidenceSpec === 'string'
                ? tpl.defaultTermsJson.evidenceSpec
                : '';

            return (
              <Card
                key={tpl.id}
                className="flex min-w-0 flex-col justify-between border-[var(--border-hairline)] bg-[var(--bg-card)]"
              >
                <CardHeader className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="outline">{tpl.category}</Badge>
                    <span className="flex items-center gap-1 font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                      <Clock className="h-3.5 w-3.5" />
                      {t('templates.frequencyHours', { hours: tpl.defaultFrequencyHours })}
                    </span>
                  </div>
                  <CardTitle className="text-base">
                    {locale === 'vi' ? tpl.titleVi : tpl.titleEn}
                  </CardTitle>
                  <CardDescription className="text-xs leading-relaxed">
                    {locale === 'vi' ? tpl.descriptionVi : tpl.descriptionEn}
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-3">
                  <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]/50 p-3 text-xs">
                    <p className="mb-1 font-semibold text-[var(--text-primary)]">
                      {t('templates.clausePreview')}
                    </p>
                    {objective ? (
                      <p className="line-clamp-2 text-[var(--text-secondary)]">{objective}</p>
                    ) : null}
                    {evidenceSpec ? (
                      <p className="mt-1 line-clamp-2 text-[11px] text-[var(--text-secondary)]">
                        {evidenceSpec}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--text-secondary)]">
                      {t('templates.recommendedStake')}
                    </span>
                    <MoneyDisplay
                      amount={tpl.recommendedStakeVnd}
                      className="font-semibold text-[var(--accent-primary)]"
                    />
                  </div>
                </CardContent>

                <CardFooter>
                  <Button asChild className="w-full" size="sm">
                    <Link href={`/pacts/new?templateId=${tpl.id}`}>
                      <span>{t('templates.useTemplate')}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function TemplatesPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
      <TemplatesExplorerContent />
    </Suspense>
  );
}
