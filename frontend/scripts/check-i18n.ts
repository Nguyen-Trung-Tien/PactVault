import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

function flattenKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const nextKey = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...flattenKeys(v as Record<string, unknown>, nextKey));
    } else {
      keys.push(nextKey);
    }
  }
  return keys.sort();
}

function main(): void {
  const i18nRoot = resolve(process.cwd(), 'src/i18n');
  const viDir = join(i18nRoot, 'vi');
  const enDir = join(i18nRoot, 'en');

  const viFiles = readdirSync(viDir).filter((f) => f.endsWith('.json')).sort();
  const enFiles = readdirSync(enDir).filter((f) => f.endsWith('.json')).sort();

  if (JSON.stringify(viFiles) !== JSON.stringify(enFiles)) {
    console.error('Namespace mismatch between vi/ and en/:', { viFiles, enFiles });
    process.exit(1);
  }

  let hasErrors = false;
  for (const file of viFiles) {
    const viJson = JSON.parse(readFileSync(join(viDir, file), 'utf8')) as Record<string, unknown>;
    const enJson = JSON.parse(readFileSync(join(enDir, file), 'utf8')) as Record<string, unknown>;

    const viKeys = flattenKeys(viJson);
    const enKeys = flattenKeys(enJson);

    const missingInEn = viKeys.filter((k) => !enKeys.includes(k));
    const missingInVi = enKeys.filter((k) => !viKeys.includes(k));

    if (missingInEn.length > 0 || missingInVi.length > 0) {
      hasErrors = true;
      console.error(`i18n key parity mismatch in ${file}:`, { missingInEn, missingInVi });
    }
  }

  if (hasErrors) {
    process.exit(1);
  }

  console.log(`i18n:check passed (${viFiles.length} namespace(s), 100% vi/en key parity).`);
}

main();
