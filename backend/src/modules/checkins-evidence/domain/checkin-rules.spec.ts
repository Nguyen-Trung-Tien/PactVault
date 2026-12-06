import { describe, expect, it } from 'vitest';
import {
  extractGracePeriodMinutes,
  isAllowedEvidenceMimeType,
  isWithinCheckinWindow,
} from './checkin-rules';

describe('checkin-rules', () => {
  it('validates allowed evidence MIME types', () => {
    expect(isAllowedEvidenceMimeType('image/jpeg')).toBe(true);
    expect(isAllowedEvidenceMimeType('image/png')).toBe(true);
    expect(isAllowedEvidenceMimeType('image/webp')).toBe(true);
    expect(isAllowedEvidenceMimeType('application/pdf')).toBe(true);
    expect(isAllowedEvidenceMimeType('application/x-msdownload')).toBe(false);
    expect(isAllowedEvidenceMimeType('text/html')).toBe(false);
  });

  it('extracts and clamps gracePeriodMinutes from termsSnapshot', () => {
    expect(extractGracePeriodMinutes({ gracePeriodMinutes: 30 })).toBe(30);
    expect(extractGracePeriodMinutes({ gracePeriodMinutes: 500 })).toBe(180);
    expect(extractGracePeriodMinutes({ gracePeriodMinutes: -10 })).toBe(0);
    expect(extractGracePeriodMinutes(null)).toBe(0);
  });

  it('checks check-in submission window with grace period', () => {
    const dueAt = new Date('2026-12-06T10:00:00.000Z');
    expect(isWithinCheckinWindow(dueAt, 30, new Date('2026-12-06T10:29:59.000Z'))).toBe(true);
    expect(isWithinCheckinWindow(dueAt, 30, new Date('2026-12-06T10:30:00.000Z'))).toBe(true);
    expect(isWithinCheckinWindow(dueAt, 30, new Date('2026-12-06T10:30:01.000Z'))).toBe(false);
  });
});
