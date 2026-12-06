import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ValidationPipe, type INestApplication, type Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

interface ApiEnvelope<T = unknown> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    details?: Record<string, unknown>;
  };
}

async function apiRequest<T = unknown>(
  baseUrl: string,
  method: string,
  path: string,
  options: {
    token?: string;
    cookie?: string;
    idempotencyKey?: string;
    body?: unknown;
  } = {},
): Promise<{ status: number; json: ApiEnvelope<T>; setCookie: string | null }> {
  const headers: Record<string, string> = {};
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }
  if (options.cookie) {
    headers['Cookie'] = options.cookie;
  }
  if (options.idempotencyKey) {
    headers['Idempotency-Key'] = options.idempotencyKey;
  }

  let bodyPayload: BodyInit | undefined;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    bodyPayload = JSON.stringify(options.body);
  }

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: bodyPayload,
  });

  const json = (await res.json()) as ApiEnvelope<T>;
  const setCookie = res.headers.get('set-cookie');
  return { status: res.status, json, setCookie };
}

function extractRefreshCookie(setCookie: string | null): string {
  if (!setCookie) return '';
  const match = /pv_refresh_token=[^;]+/.exec(setCookie);
  return match ? match[0] : '';
}

describe('Phase 6 Security, RBAC, IDOR & Concurrency E2E', () => {
  let app: INestApplication;
  let baseUrl: string;
  let dbReachable = false;

  beforeAll(async () => {
    try {
      const distPath = resolve(process.cwd(), 'dist/src/app.module.js');
      const { AppModule } = (await import(pathToFileURL(distPath).href)) as {
        AppModule: Type<unknown>;
      };
      const moduleRef = await Test.createTestingModule({
        imports: [AppModule],
      }).compile();

      app = moduleRef.createNestApplication();
      app.setGlobalPrefix('api/v1');
      app.use(cookieParser());
      app.useGlobalPipes(
        new ValidationPipe({
          whitelist: true,
          forbidNonWhitelisted: true,
          transform: true,
        }),
      );

      await app.listen(0);
      baseUrl = await app.getUrl();

      const health = await apiRequest<{ db: string }>(baseUrl, 'GET', '/api/v1/health');
      dbReachable = health.status === 200 && health.json.data?.db === 'connected';
    } catch {
      dbReachable = false;
    }
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('enforces IDOR (403), RBAC (403), Conflict-of-Interest (403), Refresh Reuse Revocation, and Concurrent FOR UPDATE Locking', async (ctx) => {
    if (!dbReachable) {
      ctx.skip();
      return;
    }

    const suffix = randomUUID().slice(0, 8);
    const password = process.env['SEED_DEFAULT_PASSWORD'] ?? 'PactVaultDev!2026';
    const userAEmail = `sec-a-${suffix}@pactvault.local`;
    const userBEmail = `sec-b-${suffix}@pactvault.local`;

    // 1. Register User A & User B, Login Arbitrator & Super Admin
    const regA = await apiRequest<{ user: { id: string }; accessToken: string }>(
      baseUrl,
      'POST',
      '/api/v1/auth/register',
      {
        body: { email: userAEmail, password, fullName: 'Security User A' },
      },
    );
    expect(regA.status).toBe(201);
    const tokenA = regA.json.data!.accessToken;
    const cookieA1 = extractRefreshCookie(regA.setCookie);
    expect(cookieA1).toContain('pv_refresh_token=');

    const regB = await apiRequest<{ user: { id: string }; accessToken: string }>(
      baseUrl,
      'POST',
      '/api/v1/auth/register',
      {
        body: { email: userBEmail, password, fullName: 'Security User B' },
      },
    );
    expect(regB.status).toBe(201);
    const tokenB = regB.json.data!.accessToken;

    const loginArb = await apiRequest<{ accessToken: string }>(baseUrl, 'POST', '/api/v1/auth/login', {
      body: { email: 'arbitrator@pactvault.local', password },
    });
    expect(loginArb.status).toBe(200);
    const arbToken = loginArb.json.data!.accessToken;

    const loginAdmin = await apiRequest<{ accessToken: string }>(baseUrl, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@pactvault.local', password },
    });
    expect(loginAdmin.status).toBe(200);
    const adminToken = loginAdmin.json.data!.accessToken;

    // 2. RBAC: USER calling admin endpoints -> 403
    const rbacChecks = await Promise.all([
      apiRequest(baseUrl, 'GET', '/api/v1/admin/users', { token: tokenB }),
      apiRequest(baseUrl, 'GET', '/api/v1/admin/ledger/reconciliation', { token: tokenB }),
      apiRequest(baseUrl, 'GET', '/api/v1/admin/arbitration/queue', { token: tokenB }),
      apiRequest(baseUrl, 'GET', '/api/v1/admin/audit-logs', { token: tokenB }),
      apiRequest(baseUrl, 'POST', '/api/v1/admin/clause-rules', {
        token: tokenB,
        body: { code: 'TEST', ruleType: 'REQUIRED_METRIC', severity: 'LOW', weight: 1, pattern: 'x', targetField: 'objective', titleVi: 'x', titleEn: 'x', descriptionVi: 'x', descriptionEn: 'x', suggestionVi: 'x', suggestionEn: 'x' },
      }),
    ]);
    for (const res of rbacChecks) {
      expect(res.status).toBe(403);
    }

    // 3. IDOR: User A creates a SOLO pact; User B cannot view, edit, lock, cancel, or read checkins
    const validTerms = {
      objective: 'Run 5 km outdoors 5 times per week',
      evidenceSpec: 'Strava GPS screenshot showing date and distance >= 5km',
      verificationMethod: 'SELF_ATTEST',
      penaltyClause: 'Missing more than 1 check-in forfeits 100% of stake',
      gracePeriodMinutes: 30,
      timezone: 'Asia/Ho_Chi_Minh',
    };
    const startsAt = new Date(Date.now() - 60_000).toISOString();
    const endsAt = new Date(Date.now() + 7 * 86_400_000).toISOString();

    const createPact = await apiRequest<{ id: string }>(baseUrl, 'POST', '/api/v1/pacts', {
      token: tokenA,
      body: {
        title: `Sec Pact ${suffix}`,
        pactType: 'SOLO',
        stakeAmountVnd: 100_000,
        timezone: 'Asia/Ho_Chi_Minh',
        checkinFrequencyHours: 24,
        maxMissedCheckins: 1,
        startsAt,
        endsAt,
        termsJson: validTerms,
      },
    });
    expect(createPact.status).toBe(201);
    const pactId = createPact.json.data!.id;

    const idorGet = await apiRequest(baseUrl, 'GET', `/api/v1/pacts/${pactId}`, { token: tokenB });
    expect(idorGet.status).toBe(403);

    const idorPatch = await apiRequest(baseUrl, 'PATCH', `/api/v1/pacts/${pactId}`, {
      token: tokenB,
      body: { title: 'Hacked' },
    });
    expect(idorPatch.status).toBe(403);

    const idorLock = await apiRequest(baseUrl, 'POST', `/api/v1/pacts/${pactId}/lock`, {
      token: tokenB,
      idempotencyKey: randomUUID(),
    });
    expect(idorLock.status).toBe(403);

    const idorCancel = await apiRequest(baseUrl, 'POST', `/api/v1/pacts/${pactId}/cancel`, {
      token: tokenB,
    });
    expect(idorCancel.status).toBe(403);

    const idorCheckins = await apiRequest(baseUrl, 'GET', `/api/v1/pacts/${pactId}/checkins`, {
      token: tokenB,
    });
    expect(idorCheckins.status).toBe(403);

    // 4. Refresh Token Reuse Detection
    const refresh1 = await apiRequest<{ accessToken: string }>(baseUrl, 'POST', '/api/v1/auth/refresh', {
      cookie: cookieA1,
    });
    expect(refresh1.status).toBe(200);
    const cookieA2 = extractRefreshCookie(refresh1.setCookie);
    expect(cookieA2).not.toBe(cookieA1);

    // Reuse old cookieA1 -> triggers family revocation
    const reuseAttempt = await apiRequest(baseUrl, 'POST', '/api/v1/auth/refresh', {
      cookie: cookieA1,
    });
    expect(reuseAttempt.status).toBe(401);

    // New cookieA2 is now also revoked
    const afterRevoke = await apiRequest(baseUrl, 'POST', '/api/v1/auth/refresh', {
      cookie: cookieA2,
    });
    expect(afterRevoke.status).toBe(401);

    // 5. Concurrent FOR UPDATE Race Condition on wallet/withdraw
    const topup = await apiRequest<{ availableVnd: number }>(
      baseUrl,
      'POST',
      '/api/v1/wallet/topup',
      {
        token: tokenB,
        idempotencyKey: randomUUID(),
        body: { amountVnd: 100_000 },
      },
    );
    expect(topup.status).toBe(201);

    const withdrawPromises = Array.from({ length: 5 }, () =>
      apiRequest(baseUrl, 'POST', '/api/v1/wallet/withdraw', {
        token: tokenB,
        idempotencyKey: randomUUID(),
        body: { amountVnd: 60_000 },
      }),
    );
    const withdrawResults = await Promise.all(withdrawPromises);
    const successes = withdrawResults.filter((r) => r.status === 201 || r.status === 200);
    const rejections = withdrawResults.filter((r) => r.status !== 201 && r.status !== 200);
    expect(successes.length).toBe(1);
    expect(rejections.length).toBe(4);

    const summaryB = await apiRequest<{ availableVnd: number }>(
      baseUrl,
      'GET',
      '/api/v1/wallet/summary',
      { token: tokenB },
    );
    expect(summaryB.status).toBe(200);
    expect(summaryB.json.data!.availableVnd).toBe(40_000);

    // 6. Arbitrator Conflict-of-Interest (403 DISPUTE_CONFLICT_OF_INTEREST)
    // User A invites arbitrator@pactvault.local to a bilateral pact, locks, flags checkin, and arbitrator tries to inspect/resolve it
    const arbPact = await apiRequest<{ id: string }>(baseUrl, 'POST', '/api/v1/pacts', {
      token: tokenA,
      body: {
        title: `COI Pact ${suffix}`,
        pactType: 'BILATERAL',
        stakeAmountVnd: 100_000,
        timezone: 'Asia/Ho_Chi_Minh',
        checkinFrequencyHours: 24,
        maxMissedCheckins: 1,
        startsAt,
        endsAt,
        termsJson: { ...validTerms, verificationMethod: 'PEER_AND_EXIF_CHECK' },
      },
    });
    expect(arbPact.status).toBe(201);
    const coiPactId = arbPact.json.data!.id;

    await apiRequest(baseUrl, 'POST', '/api/v1/wallet/topup', {
      token: tokenA,
      idempotencyKey: randomUUID(),
      body: { amountVnd: 200_000 },
    });
    await apiRequest(baseUrl, 'POST', '/api/v1/clause-scanner/scan', {
      token: tokenA,
      body: { pactId: coiPactId, termsJson: { ...validTerms, verificationMethod: 'PEER_AND_EXIF_CHECK' } },
    });
    await apiRequest(baseUrl, 'POST', `/api/v1/pacts/${coiPactId}/invite`, {
      token: tokenA,
      body: { emails: ['arbitrator@pactvault.local'] },
    });
    await apiRequest(baseUrl, 'POST', `/api/v1/pacts/${coiPactId}/accept`, {
      token: arbToken,
    });
    const lockCoi = await apiRequest(baseUrl, 'POST', `/api/v1/pacts/${coiPactId}/lock`, {
      token: tokenA,
      idempotencyKey: randomUUID(),
    });
    expect(lockCoi.status).toBe(200);

    await apiRequest(baseUrl, 'POST', '/api/v1/admin/scheduler/trigger', { token: adminToken });

    const checkinsRes = await apiRequest<Array<{ id: string; userId: string; status: string }>>(
      baseUrl,
      'GET',
      `/api/v1/pacts/${coiPactId}/checkins`,
      { token: tokenA },
    );
    expect(checkinsRes.status).toBe(200);
    const checkinId = checkinsRes.json.data!.find(
      (c) => c.userId === regA.json.data!.user.id && c.status === 'PENDING',
    )!.id;

    const presignRes = await apiRequest<{ uploadUrl: string; storageKey: string }>(
      baseUrl,
      'POST',
      `/api/v1/checkins/${checkinId}/upload-url`,
      {
        token: tokenA,
        body: { mimeType: 'image/png', sizeBytes: 16 },
      },
    );
    expect(presignRes.status).toBe(200);
    const { uploadUrl, storageKey } = presignRes.json.data!;

    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const putRes = await fetch(`${baseUrl}${uploadUrl}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'image/png' },
      body: new Uint8Array(pngHeader),
    });
    expect(putRes.status).toBe(200);

    const submitRes = await apiRequest(baseUrl, 'POST', `/api/v1/checkins/${checkinId}/submit`, {
      token: tokenA,
      body: { storageKey, mimeType: 'image/png', note: 'Completed run' },
    });
    expect(submitRes.status).toBe(200);

    const flagRes = await apiRequest<{ id: string }>(
      baseUrl,
      'POST',
      `/api/v1/checkins/${checkinId}/flag`,
      {
        token: arbToken,
        body: { reason: 'Testing conflict of interest' },
      },
    );
    expect(flagRes.status).toBe(201);
    const disputeId = flagRes.json.data!.id;

    // Arbitrator is a participant in this pact -> must be blocked from arbitrating it!
    const coiDetail = await apiRequest(baseUrl, 'GET', `/api/v1/admin/arbitration/${disputeId}`, {
      token: arbToken,
    });
    expect(coiDetail.status).toBe(403);
    expect(coiDetail.json.error?.code).toBe('DISPUTE_CONFLICT_OF_INTEREST');

    const coiResolve = await apiRequest(
      baseUrl,
      'POST',
      `/api/v1/admin/arbitration/${disputeId}/resolve`,
      {
        token: arbToken,
        idempotencyKey: randomUUID(),
        body: { verdict: 'RESOLVED_PENALIZED', resolutionReason: 'Should be blocked due to conflict of interest' },
      },
    );
    expect(coiResolve.status).toBe(403);
    expect(coiResolve.json.error?.code).toBe('DISPUTE_CONFLICT_OF_INTEREST');

    // 7. Double-Entry Ledger Reconciliation (SUM(debit) - SUM(credit) == 0)
    const recon = await apiRequest<{ balanced: boolean; totalDebitsVnd: number; totalCreditsVnd: number }>(
      baseUrl,
      'GET',
      '/api/v1/admin/ledger/reconciliation',
      { token: adminToken },
    );
    expect(recon.status).toBe(200);
    expect(recon.json.data!.balanced).toBe(true);
    expect(recon.json.data!.totalDebitsVnd).toBe(recon.json.data!.totalCreditsVnd);
  });
});
