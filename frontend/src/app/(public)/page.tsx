'use client';

import { ArrowRight, BookTemplate, FileCheck2, Lock, Scale, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { LanguageSwitcher } from '@/components/shared/language-switcher';
import { ThemeToggle } from '@/components/shared/theme-toggle';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useAuth } from '@/features/auth/auth-provider';
import { MiniClauseScanner } from '@/features/scanner/components/mini-clause-scanner';

export default function LandingPage() {
  const t = useTranslations();
  const { isAuthenticated } = useAuth();

  return (
    <div className="min-h-dvh w-full bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Sticky Progressive Blur Topbar */}
      <header className="progressive-blur sticky top-0 z-30 border-b border-[var(--border-hairline)]">
        <div className="mx-auto flex h-14 w-full max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/" className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-primary)] text-white">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <span className="truncate text-sm font-semibold tracking-tight">
              {t('brand.name')}
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-2">
            <LanguageSwitcher />
            <ThemeToggle />
            {isAuthenticated ? (
              <Button asChild size="sm">
                <Link href="/dashboard">
                  <span>{t('landing.ctaDashboard')}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/login">{t('landing.ctaLogin')}</Link>
                </Button>
                <Button asChild size="sm">
                  <Link href="/register">{t('landing.ctaStart')}</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1440px] px-4 py-10 sm:px-6 lg:py-16">
        {/* Asymmetric 2-Column Hero */}
        <section className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
          <div className="min-w-0 space-y-6 lg:col-span-7 lg:pt-4">
            <Badge variant="outline" className="gap-1.5 px-3 py-1 text-xs">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              <span>{t('landing.badge')}</span>
            </Badge>

            <h1 className="text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-5xl sm:leading-[1.12]">
              {t('landing.heroTitle')}
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
              {t('landing.heroSubtitle')}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button asChild size="lg">
                <Link href={isAuthenticated ? '/pacts/new' : '/register'}>
                  <span>{t('landing.ctaStart')}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link href={isAuthenticated ? '/templates' : '/login'}>
                  <BookTemplate className="h-4 w-4" />
                  <span>{t('landing.ctaTemplates')}</span>
                </Link>
              </Button>
            </div>

            {/* 3 Trust Pillars */}
            <div className="grid grid-cols-1 gap-3 pt-4 sm:grid-cols-3">
              <Card className="bg-[var(--bg-card)]/70">
                <CardContent className="space-y-1.5 p-4">
                  <Scale className="h-4 w-4 text-[var(--status-escrow)]" />
                  <h2 className="text-sm font-semibold">{t('landing.trustLedgerTitle')}</h2>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    {t('landing.trustLedgerDesc')}
                  </p>
                </CardContent>
              </Card>

              <Card className="bg-[var(--bg-card)]/70">
                <CardContent className="space-y-1.5 p-4">
                  <Lock className="h-4 w-4 text-[var(--status-verified)]" />
                  <h2 className="text-sm font-semibold">{t('landing.trustHashTitle')}</h2>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    {t('landing.trustHashDesc')}
                  </p>
                </CardContent>
              </Card>

              <Card className="bg-[var(--bg-card)]/70">
                <CardContent className="space-y-1.5 p-4">
                  <FileCheck2 className="h-4 w-4 text-[var(--accent-primary)]" />
                  <h2 className="text-sm font-semibold">{t('landing.trustSlaTitle')}</h2>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    {t('landing.trustSlaDesc')}
                  </p>
                </CardContent>
              </Card>
            </div>
          </div>

          <div className="min-w-0 lg:col-span-5">
            <MiniClauseScanner />
          </div>
        </section>
      </main>
    </div>
  );
}
