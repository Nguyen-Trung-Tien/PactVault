// Reference script logic for frontend/scripts/check-i18n.ts
import fs from 'node:fs';
import path from 'node:path';

function flattenKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) => {
    const next = prefix ? `${prefix}.${k}` : k;
    return v && typeof v === 'object' && !Array.isArray(v)
      ? flattenKeys(v as Record<string, unknown>, next)
      : [next];
  });
}

console.log('i18n parity checker template ready for Phase 1.', { fs: !!fs, path: !!path, flattenKeys: !!flattenKeys });
