import { createHash } from 'node:crypto';

export function canonicalizeJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalizeJson(item)).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  const sortedKeys = Object.keys(record).sort((a, b) => a.localeCompare(b));
  const entries = sortedKeys
    .filter((key) => record[key] !== undefined)
    .map((key) => `${JSON.stringify(key)}:${canonicalizeJson(record[key])}`);
  return `{${entries.join(',')}}`;
}

export function computeTermsHash(termsSnapshot: Record<string, unknown>): string {
  return createHash('sha256').update(canonicalizeJson(termsSnapshot)).digest('hex');
}

export function generateCheckinDueDates(
  startsAt: Date,
  endsAt: Date,
  frequencyHours: number,
): Date[] {
  const startMs = startsAt.getTime();
  const endMs = endsAt.getTime();
  const stepMs = frequencyHours * 60 * 60 * 1000;

  if (stepMs <= 0 || endMs <= startMs) {
    return [];
  }

  const dates: Date[] = [];
  let cursor = startMs + stepMs;

  while (cursor <= endMs) {
    dates.push(new Date(cursor));
    cursor += stepMs;
  }

  if (dates.length === 0) {
    dates.push(new Date(endMs));
  }

  return dates;
}
