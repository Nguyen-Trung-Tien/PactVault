import { cookies } from 'next/headers';
import type { AbstractIntlMessages } from 'next-intl';
import { getRequestConfig } from 'next-intl/server';

type SupportedLocale = 'vi' | 'en';

function isSupportedLocale(value: string | undefined): value is SupportedLocale {
  return value === 'vi' || value === 'en';
}

export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  const cookieLocale = cookieStore.get('NEXT_LOCALE')?.value;
  const locale: SupportedLocale = isSupportedLocale(cookieLocale) ? cookieLocale : 'vi';

  const common = (await import(`./${locale}/common.json`)) as {
    default: AbstractIntlMessages;
  };

  return {
    locale,
    messages: common.default,
  };
});
