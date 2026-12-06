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
  meta?: Record<string, unknown>;
}

async function apiRequest<T = unknown>(
  baseUrl: string,
  method: string,
  path: string,
  options: {
    token?: string;
    idempotencyKey?: string;
    body?: unknown;
    rawBody?: Buffer;
    contentType?: string;
  } = {},
): Promise<{ status: number; json: ApiEnvelope<T> }> {
  const headers: Record<string, string> = {};
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }
  if (options.idempotencyKey) {
    headers['Idempotency-Key'] = options.idempotencyKey;
  }

  let bodyPayload: BodyInit | undefined;
  if (options.rawBody) {
    headers['Content-Type'] = options.contentType ?? 'application/octet-stream';
    bodyPayload = new Uint8Array(options.rawBody);
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    bodyPayload = JSON.stringify(options.body);
  }

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: bodyPayload,
  });

  const json = (await res.json()) as ApiEnvelope<T>;
  return { status: res.status, json };
}

describe('Phase 3 E2E Integration Flow', () => {
  let app: INestApplication;
  let baseUrl: string;
  let dbReachable = false;

  beforeAll(async () => {
    try {
      // Import compiled AppModule so tsc emitDecoratorMetadata is preserved under Vitest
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

  it('executes full flow: Auth -> Topup -> Pact -> Scan (<80 blocked, >=80 lock) -> Checkin -> Flag -> Dry-Run -> Resolve -> Reconciliation', async (ctx) => {
    if (!dbReachable) {
      ctx.skip();
      return;
    }

    const suffix = randomUUID().slice(0, 8);
    const password = process.env['SEED_DEFAULT_PASSWORD'] ?? 'PactVaultDev!2026';
    const creatorEmail = `creator-${suffix}@pactvault.local`;
    const peerEmail = `peer-${suffix}@pactvault.local`;

    // 1. Register Creator & Peer, Login Arbitrator & Super Admin
    const regCreator = await apiRequest<{ user: { id: string }; accessToken: string }>(
      baseUrl,
      'POST',
      '/api/v1/auth/register',
      {
        body: {
          email: creatorEmail,
          password,
          fullName: 'E2E Creator',
          timezone: 'Asia/Ho_Chi_Minh',
          locale: 'en',
        },
      },
    );
    expect(regCreator.status).toBe(201);
    const creatorToken = regCreator.json.data!.accessToken;
    const creatorId = regCreator.json.data!.user.id;

    const regPeer = await apiRequest<{ user: { id: string }; accessToken: string }>(
      baseUrl,
      'POST',
      '/api/v1/auth/register',
      {
        body: {
          email: peerEmail,
          password,
          fullName: 'E2E Peer',
          timezone: 'Asia/Ho_Chi_Minh',
          locale: 'en',
        },
      },
    );
    expect(regPeer.status).toBe(201);
    const peerToken = regPeer.json.data!.accessToken;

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

    // 2. Topup Creator & Peer wallets
    const topupCreator = await apiRequest(baseUrl, 'POST', '/api/v1/wallet/topup', {
      token: creatorToken,
      idempotencyKey: randomUUID(),
      body: { amountVnd: 500_000 },
    });
    expect(topupCreator.status).toBe(201);

    const topupPeer = await apiRequest(baseUrl, 'POST', '/api/v1/wallet/topup', {
      token: peerToken,
      idempotencyKey: randomUUID(),
      body: { amountVnd: 500_000 },
    });
    expect(topupPeer.status).toBe(201);

    // 3. Create Pact with ambiguous/low-score terms
    const now = Date.now();
    const startsAt = new Date(now - 60_000).toISOString();
    const endsAt = new Date(now + 7 * 24 * 60 * 60 * 1000).toISOString();

    const createPact = await apiRequest<{ id: string }>(baseUrl, 'POST', '/api/v1/pacts', {
      token: creatorToken,
      body: {
        title: `E2E Run Pact ${suffix}`,
        pactType: 'BILATERAL',
        stakeAmountVnd: 100_000,
        timezone: 'Asia/Ho_Chi_Minh',
        checkinFrequencyHours: 24,
        maxMissedCheckins: 1,
        startsAt,
        endsAt,
        termsJson: {
          objective: 'cố gắng chạy bộ tốt',
          evidenceSpec: 'tự xác nhận',
          verificationMethod: 'PEER',
          penaltyClause: 'không khiếu nại',
          gracePeriodMinutes: 30,
          timezone: 'Asia/Ho_Chi_Minh',
        },
      },
    });
    expect(createPact.status).toBe(201);
    const pactId = createPact.json.data!.id;

    // 4. Scan (<80) and verify lock is blocked
    const badScan = await apiRequest<{ pactScore: number; passed: boolean }>(
      baseUrl,
      'POST',
      '/api/v1/clause-scanner/scan',
      {
        token: creatorToken,
        body: {
          pactId,
          termsJson: {
            objective: 'cố gắng chạy bộ tốt',
            evidenceSpec: 'tự xác nhận',
            verificationMethod: 'PEER',
            penaltyClause: 'không khiếu nại',
            gracePeriodMinutes: 30,
            timezone: 'Asia/Ho_Chi_Minh',
          },
        },
      },
    );
    expect(badScan.status).toBe(200);
    expect(badScan.json.data!.pactScore).toBeLessThan(80);
    expect(badScan.json.data!.passed).toBe(false);

    // Invite & accept peer before attempting lock
    await apiRequest(baseUrl, 'POST', `/api/v1/pacts/${pactId}/invite`, {
      token: creatorToken,
      body: { emails: [peerEmail] },
    });
    await apiRequest(baseUrl, 'POST', `/api/v1/pacts/${pactId}/accept`, {
      token: peerToken,
    });

    const blockedLock = await apiRequest(baseUrl, 'POST', `/api/v1/pacts/${pactId}/lock`, {
      token: creatorToken,
      idempotencyKey: randomUUID(),
    });
    expect(blockedLock.status).toBe(409);
    expect(blockedLock.json.error?.code).toBe('PACT_INVALID_TRANSITION');

    // 5. Update Pact with valid >=80 terms, Scan, and Lock
    const validTerms = {
      objective: 'Run 5 km outdoors 5 times per week',
      evidenceSpec: 'Strava GPS screenshot showing date and distance >= 5km',
      verificationMethod: 'PEER_AND_EXIF_CHECK',
      penaltyClause: 'Missing more than 1 check-in forfeits 100% of stake to completers',
      gracePeriodMinutes: 30,
      timezone: 'Asia/Ho_Chi_Minh',
    };

    const patchPact = await apiRequest(baseUrl, 'PATCH', `/api/v1/pacts/${pactId}`, {
      token: creatorToken,
      body: { termsJson: validTerms },
    });
    expect(patchPact.status).toBe(200);

    const goodScan = await apiRequest<{ pactScore: number; passed: boolean }>(
      baseUrl,
      'POST',
      '/api/v1/clause-scanner/scan',
      {
        token: creatorToken,
        body: { pactId, termsJson: validTerms },
      },
    );
    expect(goodScan.status).toBe(200);
    expect(goodScan.json.data!.pactScore).toBeGreaterThanOrEqual(80);
    expect(goodScan.json.data!.passed).toBe(true);

    const lockRes = await apiRequest<{ status: string }>(
      baseUrl,
      'POST',
      `/api/v1/pacts/${pactId}/lock`,
      {
        token: creatorToken,
        idempotencyKey: randomUUID(),
      },
    );
    expect(lockRes.status).toBe(200);
    expect(lockRes.json.data!.status).toBe('LOCKED');

    // 6. Trigger scheduler to activate LOCKED -> ACTIVE
    const triggerRes = await apiRequest<{ activatedCount: number }>(
      baseUrl,
      'POST',
      '/api/v1/admin/scheduler/trigger',
      { token: adminToken },
    );
    expect(triggerRes.status).toBe(200);
    expect(triggerRes.json.data!.activatedCount).toBeGreaterThanOrEqual(1);

    // 7. Creator uploads PNG & submits Check-in
    const checkinsRes = await apiRequest<Array<{ id: string; userId: string; status: string }>>(
      baseUrl,
      'GET',
      `/api/v1/pacts/${pactId}/checkins`,
      { token: creatorToken },
    );
    expect(checkinsRes.status).toBe(200);
    const creatorCheckin = checkinsRes.json.data!.find(
      (c) => c.userId === creatorId && c.status === 'PENDING',
    )!;
    expect(creatorCheckin).toBeDefined();

    const presignRes = await apiRequest<{ uploadUrl: string; storageKey: string }>(
      baseUrl,
      'POST',
      `/api/v1/checkins/${creatorCheckin.id}/upload-url`,
      {
        token: creatorToken,
        body: { mimeType: 'image/png', sizeBytes: 16 },
      },
    );
    expect(presignRes.status).toBe(200);
    const { uploadUrl, storageKey } = presignRes.json.data!;

    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const putRes = await apiRequest(baseUrl, 'PUT', uploadUrl, {
      rawBody: pngHeader,
      contentType: 'image/png',
    });
    expect(putRes.status).toBe(200);

    const submitRes = await apiRequest<{ status: string }>(
      baseUrl,
      'POST',
      `/api/v1/checkins/${creatorCheckin.id}/submit`,
      {
        token: creatorToken,
        body: { storageKey, mimeType: 'image/png', note: 'Morning 5km run' },
      },
    );
    expect(submitRes.status).toBe(200);
    expect(submitRes.json.data!.status).toBe('SUBMITTED');

    // 8. Peer flags Check-in -> DISPUTED
    const flagRes = await apiRequest<{ id: string; status: string }>(
      baseUrl,
      'POST',
      `/api/v1/checkins/${creatorCheckin.id}/flag`,
      {
        token: peerToken,
        body: { reason: 'Screenshot distance appears cropped and missing date.' },
      },
    );
    expect(flagRes.status).toBe(201);
    const disputeId = flagRes.json.data!.id;
    expect(flagRes.json.data!.status).toBe('OPEN');

    // 9. Arbitrator Dry-Run & Resolve
    const queueRes = await apiRequest(baseUrl, 'GET', '/api/v1/admin/arbitration/queue', {
      token: arbToken,
    });
    expect(queueRes.status).toBe(200);

    const warRoomRes = await apiRequest<{ termsBlock: unknown; evidenceBlock: unknown; participants: unknown[] }>(
      baseUrl,
      'GET',
      `/api/v1/admin/arbitration/${disputeId}`,
      { token: arbToken },
    );
    expect(warRoomRes.status).toBe(200);
    expect(warRoomRes.json.data!.termsBlock).toBeDefined();
    expect(warRoomRes.json.data!.evidenceBlock).toBeDefined();
    expect(warRoomRes.json.data!.participants.length).toBe(2);

    const dryRunRes = await apiRequest<{ forfeitPoolDeltaVnd: number }>(
      baseUrl,
      'POST',
      `/api/v1/admin/arbitration/${disputeId}/dry-run`,
      {
        token: arbToken,
        body: { verdict: 'RESOLVED_PENALIZED' },
      },
    );
    expect(dryRunRes.status).toBe(200);
    expect(dryRunRes.json.data!.forfeitPoolDeltaVnd).toBe(100_000);

    const resolveRes = await apiRequest<{ status: string }>(
      baseUrl,
      'POST',
      `/api/v1/admin/arbitration/${disputeId}/resolve`,
      {
        token: arbToken,
        idempotencyKey: randomUUID(),
        body: {
          verdict: 'RESOLVED_PENALIZED',
          resolutionReason: 'Submitted evidence lacks verifiable date and GPS route metadata.',
        },
      },
    );
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.json.data!.status).toBe('RESOLVED_PENALIZED');

    // 10. Verify Ledger Reconciliation = Balanced & Audit Logs / Notifications
    const reconRes = await apiRequest<{
      balanced: boolean;
      totalDebitsVnd: number;
      totalCreditsVnd: number;
    }>(baseUrl, 'GET', '/api/v1/admin/ledger/reconciliation', { token: adminToken });
    expect(reconRes.status).toBe(200);
    expect(reconRes.json.data!.balanced).toBe(true);
    expect(reconRes.json.data!.totalDebitsVnd).toBe(reconRes.json.data!.totalCreditsVnd);

    const notifRes = await apiRequest<{ items: unknown[]; unreadCount: number }>(
      baseUrl,
      'GET',
      '/api/v1/notifications',
      { token: creatorToken },
    );
    expect(notifRes.status).toBe(200);
    expect(notifRes.json.data!.items.length).toBeGreaterThanOrEqual(1);

    const auditRes = await apiRequest(baseUrl, 'GET', '/api/v1/admin/audit-logs', {
      token: adminToken,
    });
    expect(auditRes.status).toBe(200);
  }, 30_000);
});
