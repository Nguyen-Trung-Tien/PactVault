export const ALLOWED_EVIDENCE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export type AllowedEvidenceMimeType = (typeof ALLOWED_EVIDENCE_MIME_TYPES)[number];

export const MAX_EVIDENCE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

export const PRESIGN_TTL_SECONDS = 5 * 60; // 5 minutes

export function isAllowedEvidenceMimeType(mimeType: string): mimeType is AllowedEvidenceMimeType {
  return (ALLOWED_EVIDENCE_MIME_TYPES as readonly string[]).includes(mimeType);
}

export function extractGracePeriodMinutes(termsSnapshot: unknown): number {
  if (!termsSnapshot || typeof termsSnapshot !== 'object') {
    return 0;
  }
  const raw = (termsSnapshot as Record<string, unknown>)['gracePeriodMinutes'];
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return 0;
  }
  return Math.max(0, Math.min(180, Math.floor(raw)));
}

export function isWithinCheckinWindow(
  dueAt: Date,
  gracePeriodMinutes: number,
  now: Date = new Date(),
): boolean {
  const deadlineMs = dueAt.getTime() + gracePeriodMinutes * 60_000;
  return now.getTime() <= deadlineMs;
}
