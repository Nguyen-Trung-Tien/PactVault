import { describe, expect, it } from 'vitest';
import { validateEnv } from './env.schema';

describe('validateEnv', () => {
  const validEnv = {
    NODE_ENV: 'development',
    PORT: '4000',
    CORS_ORIGIN: 'http://localhost:3000',
    DATABASE_URL: 'postgresql://postgres:postgres@localhost:5433/pactvault_dev',
    JWT_ACCESS_SECRET: 'a'.repeat(32),
    JWT_REFRESH_SECRET: 'b'.repeat(32),
    STORAGE_DRIVER: 'local',
    STORAGE_HMAC_SECRET: 'c'.repeat(32),
    QUEUE_DRIVER: 'pg-cron',
  };

  it('parses a valid environment configuration', () => {
    const parsed = validateEnv(validEnv);
    expect(parsed.PORT).toBe(4000);
    expect(parsed.STORAGE_DRIVER).toBe('local');
  });

  it('throws immediately when required variables are missing', () => {
    expect(() => validateEnv({})).toThrow(/Invalid environment configuration/);
  });

  it('rejects non-postgres DATABASE_URL', () => {
    expect(() =>
      validateEnv({
        ...validEnv,
        DATABASE_URL: 'mysql://localhost:3306/db',
      }),
    ).toThrow(/DATABASE_URL/);
  });
});
