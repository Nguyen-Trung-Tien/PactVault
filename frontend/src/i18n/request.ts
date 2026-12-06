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

  const [common, errors, auth, pacts, wallet, admin] = await Promise.all([
    import(`./${locale}/common.json`) as Promise<{ default: AbstractIntlMessages }>,
    import(`./${locale}/errors.json`) as Promise<{ default: AbstractIntlMessages }>,
    import(`./${locale}/auth.json`) as Promise<{ default: AbstractIntlMessages }>,
    import(`./${locale}/pacts.json`) as Promise<{ default: AbstractIntlMessages }>,
    import(`./${locale}/wallet.json`) as Promise<{ default: AbstractIntlMessages }>,
    import(`./${locale}/admin.json`) as Promise<{ default: AbstractIntlMessages }>,
  ]);

  return {
    locale,
    messages: {
      ...common.default,
      errors: errors.default,
      auth: auth.default,
      pacts: pacts.default,
      wallet: wallet.default,
      admin: admin.default,
    },
  };
});
