'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { LanguageSwitcher } from '@/components/shared/language-switcher';
import { ThemeToggle } from '@/components/shared/theme-toggle';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAuth } from '@/features/auth/auth-provider';
import { registerSchema, type RegisterFormValues } from '@/features/auth/schemas';
import { getLocalizedErrorMessage } from '@/shared/api/use-api-error';

const TIMEZONES = [
  'Asia/Ho_Chi_Minh',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Europe/London',
  'America/New_York',
  'UTC',
];

export default function RegisterPage() {
  const t = useTranslations();
  const router = useRouter();
  const { register: registerAccount } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      timezone: 'Asia/Ho_Chi_Minh',
      locale: 'vi',
    },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(null);
    try {
      await registerAccount(values);
      toast.success(t('auth.registerSuccess'));
      router.replace('/dashboard');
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
            <CardTitle className="text-xl">{t('auth.registerTitle')}</CardTitle>
            <CardDescription>{t('auth.registerSubtitle')}</CardDescription>
          </CardHeader>

          <CardContent className="space-y-5">
            <form onSubmit={onSubmit} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <label
                  htmlFor="register-fullname"
                  className="text-xs font-medium text-[var(--text-secondary)]"
                >
                  {t('auth.fullNameLabel')}
                </label>
                <Input
                  id="register-fullname"
                  autoComplete="name"
                  placeholder={t('auth.fullNamePlaceholder')}
                  {...form.register('fullName')}
                />
                {form.formState.errors.fullName?.message ? (
                  <p className="text-xs text-[var(--status-risk-high)]">
                    {t(form.formState.errors.fullName.message)}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="register-email"
                  className="text-xs font-medium text-[var(--text-secondary)]"
                >
                  {t('auth.emailLabel')}
                </label>
                <Input
                  id="register-email"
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
                  htmlFor="register-password"
                  className="text-xs font-medium text-[var(--text-secondary)]"
                >
                  {t('auth.passwordLabel')}
                </label>
                <PasswordInput
                  id="register-password"
                  autoComplete="new-password"
                  placeholder={t('auth.passwordPlaceholder')}
                  {...form.register('password')}
                />
                {form.formState.errors.password?.message ? (
                  <p className="text-xs text-[var(--status-risk-high)]">
                    {t(form.formState.errors.password.message)}
                  </p>
                ) : null}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    {t('auth.timezoneLabel')}
                  </span>
                  <Controller
                    control={form.control}
                    name="timezone"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {TIMEZONES.map((tz) => (
                            <SelectItem key={tz} value={tz}>
                              {tz}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    {t('auth.localeLabel')}
                  </span>
                  <Controller
                    control={form.control}
                    name="locale"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="vi">{t('language.vi')}</SelectItem>
                          <SelectItem value="en">{t('language.en')}</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>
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
                    <span>{t('auth.submitRegister')}</span>
                  </>
                ) : (
                  <span>{t('auth.submitRegister')}</span>
                )}
              </Button>
            </form>

            <p className="text-center text-xs text-[var(--text-secondary)]">
              {t('auth.hasAccount')}{' '}
              <Link
                href="/login"
                className="font-medium text-[var(--accent-primary)] hover:underline"
              >
                {t('auth.goLogin')}
              </Link>
            </p>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
