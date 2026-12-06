import { ApiClientError } from './client';

export type TranslateFn = (key: string, values?: Record<string, string | number>) => string;

/**
 * Resolves any thrown error into a localized i18n message.
 * Never exposes raw backend error codes or raw technical messages to end users.
 */
export function getLocalizedErrorMessage(error: unknown, t: TranslateFn): string {
  if (error instanceof ApiClientError) {
    try {
      const translated = t(error.i18nKey);
      return translated;
    } catch {
      return t('errors.common.unknown');
    }
  }
  return t('errors.common.unknown');
}
