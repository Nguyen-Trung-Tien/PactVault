'use client';

import { Languages } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useTransition } from 'react';
import { Button } from '@/components/ui/button';

export function LanguageSwitcher() {
  const locale = useLocale();
  const router = useRouter();
  const t = useTranslations('language');
  const [isPending, startTransition] = useTransition();

  const nextLocale = locale === 'vi' ? 'en' : 'vi';

  const handleSwitch = () => {
    document.cookie = `NEXT_LOCALE=${nextLocale}; path=/; max-age=31536000; SameSite=Lax`;
    startTransition(() => {
      router.refresh();
    });
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={handleSwitch}
      disabled={isPending}
      aria-label={t('switchTo')}
      className="gap-1.5 font-mono text-xs uppercase"
    >
      <Languages className="h-3.5 w-3.5" />
      <span>{locale.toUpperCase()}</span>
    </Button>
  );
}
