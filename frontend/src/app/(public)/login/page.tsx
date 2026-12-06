'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Check, Copy, Loader2, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Suspense, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { LanguageSwitcher } from '@/components/shared/language-switcher';
import { ThemeToggle } from '@/components/shared/theme-toggle';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { useAuth } from '@/features/auth/auth-provider';
import { loginSchema, type LoginFormValues } from '@/features/auth/schemas';
import { getLocalizedErrorMessage } from '@/shared/api/use-api-error';

const DEMO_ACCOUNTS = [
  { roleKey: 'demoRoleUser', email: 'user@pactvault.local' },
  { roleKey: 'demoRoleArbitrator', email: 'arbitrator@pactvault.local' },
  { roleKey: 'demoRoleAdmin', email: 'admin@pactvault.local' },
] as const;

function LoginContent() {
  const t = useTranslations();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const [copiedDemoPass, setCopiedDemoPass] = useState(false);

  const isDev = process.env.NODE_ENV === 'development';
  const demoPassword = process.env['NEXT_PUBLIC_DEMO_PASSWORD'] ?? '';
  const effectiveDemoPassword = demoPassword || 'PactVaultDev!2026';

  const handleCopyDemoPassword = async () => {
    try {
      await navigator.clipboard.writeText(effectiveDemoPassword);
      setCopiedDemoPass(true);
      toast.success(t('auth.demoPasswordCopied'));
      setTimeout(() => setCopiedDemoPass(false), 2000);
    } catch {
      // Clipboard API may be unavailable in insecure contexts
    }
  };

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const handleQuickFill = (email: string) => {
    form.setValue('email', email, { shouldValidate: true });
    if (demoPassword) {
      form.setValue('password', demoPassword, { shouldValidate: true });
    } else {
      form.setFocus('password');
    }
  };

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(null);
    try {
      const user = await login(values);
      toast.success(t('auth.loginSuccess'));
      const nextUrl = searchParams.get('next');
      if (nextUrl && nextUrl.startsWith('/')) {
        router.replace(nextUrl);
      } else if (user.role === 'ARBITRATOR' || user.role === 'SUPER_ADMIN') {
        router.replace('/dashboard');
      } else {
        router.replace('/dashboard');
      }
    } catch (error) {
      const msg = getLocalizedErrorMessage(error, t);
      setServerError(msg);
      toast.error(msg);
    }
  });

  return (
    <div className="flex min-h-dvh w-full flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="flex h-14 items-center justify-between border-b border-[var(--border-hairline)] px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--accent-primary)] text-white">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold tracking-tight">{t('brand.name')}</span>
        </Link>
        <div className="flex items-center gap-1.5">
          <LanguageSwitcher />
          <ThemeToggle />
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <Card className="w-full max-w-md border-[var(--border-hairline)] bg-[var(--bg-card)] shadow-lg">
          <CardHeader className="space-y-1">
            <CardTitle className="text-xl">{t('auth.loginTitle')}</CardTitle>
            <CardDescription>{t('auth.loginSubtitle')}</CardDescription>
          </CardHeader>

          <CardContent className="space-y-5">
            {isDev ? (
              <div className="space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]/60 p-3">
                <p className="text-xs font-medium text-[var(--text-primary)]">
                  {t('auth.demoTitle')}
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {DEMO_ACCOUNTS.map((account) => (
                    <Button
                      key={account.email}
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 font-mono text-[11px]"
                      onClick={() => handleQuickFill(account.email)}
                    >
                      {t(`auth.${account.roleKey}`)}
                    </Button>
                  ))}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 gap-1 px-2 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    onClick={handleCopyDemoPassword}
                  >
                    {copiedDemoPass ? (
                      <Check className="h-3.5 w-3.5 text-[var(--status-verified)]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{t('auth.copyDemoPassword')}</span>
                  </Button>
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">{t('auth.demoHint')}</p>
              </div>
            ) : null}

            <form onSubmit={onSubmit} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <label htmlFor="login-email" className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('auth.emailLabel')}
                </label>
                <Input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  placeholder={t('auth.emailPlaceholder')}
                  {...form.register('email')}
                />
                {form.formState.errors.email?.message ? (
                  <p className="text-xs text-[var(--status-risk-high)]">
                    {t(form.formState.errors.email.message)}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="login-password"
                  className="text-xs font-medium text-[var(--text-secondary)]"
                >
                  {t('auth.passwordLabel')}
                </label>
                <PasswordInput
                  id="login-password"
                  autoComplete="current-password"
                  placeholder={t('auth.passwordPlaceholder')}
                  {...form.register('password')}
                />
                {form.formState.errors.password?.message ? (
                  <p className="text-xs text-[var(--status-risk-high)]">
                    {t(form.formState.errors.password.message)}
                  </p>
                ) : null}
              </div>

              {serverError ? (
                <div className="rounded-lg border border-[var(--status-risk-high)]/40 bg-[var(--status-risk-high)]/10 px-3 py-2 text-xs text-[var(--status-risk-high)]">
                  {serverError}
                </div>
              ) : null}

              <Button
                type="submit"
                className="w-full"
                disabled={form.formState.isSubmitting}
              >
                {form.formState.isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{t('auth.submitLogin')}</span>
                  </>
                ) : (
                  <span>{t('auth.submitLogin')}</span>
                )}
              </Button>
            </form>

            <p className="text-center text-xs text-[var(--text-secondary)]">
              {t('auth.noAccount')}{' '}
              <Link
                href="/register"
                className="font-medium text-[var(--accent-primary)] hover:underline"
              >
                {t('auth.goRegister')}
              </Link>
            </p>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginContent />
    </Suspense>
  );
}
