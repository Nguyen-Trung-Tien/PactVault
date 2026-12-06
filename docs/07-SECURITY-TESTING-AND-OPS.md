# 07 — Security, Testing, Observability & Local Ops

---

## 1. Security Checklist (OWASP Top 10 & Fintech Hardening)

| Control | Implementation Requirement |
| :--- | :--- |
| **Env Validation** | Backend & Frontend validate 100% of `.env` via `zod` at boot; crash fast with clear missing-key error if invalid. |
| **Password Hashing** | `argon2` (`argon2id`, memory >= 65536 KB, iterations >= 3). |
| **JWT & Refresh Rotation** | Access Token `15m` (Bearer); Refresh Token `7d` (`HttpOnly`, `SameSite=Lax`, `Secure` in prod) stored as SHA-256 hash in `sessions`. Reuse triggers full `family_id` revocation. |
| **RBAC & Anti-IDOR** | Global `JwtAuthGuard` + `RolesGuard` + per-resource `ScopeGuard`. Arbitrators blocked from pacts they participate in (`DISPUTE_CONFLICT_OF_INTEREST`). |
| **HTTP Hardening** | `helmet()` enabled; strict `CORS` allowlist from `CORS_ORIGINS` env; `cookie-parser`. |
| **Rate Limiting (`@nestjs/throttler`)** | Strict limits on `/auth/*` (10 req/min), `/clause-scanner/scan` (30 req/min), `/wallet/*` (20 req/min), `/checkins/*/flag` (10 req/min). |
| **Idempotency & Concurrency** | Financial endpoints require `Idempotency-Key` header (`UNIQUE` in `ledger_transactions`). Balance updates use `ORDER BY id ASC FOR UPDATE`. |
| **Input & Upload Safety** | Global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })`; uploads restricted to `image/jpeg`, `image/png`, `image/webp`, `application/pdf` <= 10MB. |

---

## 2. Testing Strategy (Vitest)

| Layer | Scope | Mandatory Coverage |
| :--- | :--- | :--- |
| **Unit Tests** | `domain/` | `ClauseScanner` (all 12+ rules, score floor, critical block, offsets); `PactStateMachine` (valid & invalid transitions); `LedgerRounding` (integer division remainder to `SYSTEM_ROUNDING_POOL`). |
| **Integration Tests** | `application/` + PG (`pactvault_test`) | RBAC & IDOR rejection (`403`); Concurrent `lockAndStake` & `wallet/withdraw` race condition tests (`FOR UPDATE` prevents negative balance); Refresh token reuse detection; Dry-Run vs Commit arbitration parity. |

---

## 3. Quality Gates (Required Before Closing Any Phase)

```bash
# Backend
pnpm --filter backend typecheck      # tsc --noEmit (strict + noUncheckedIndexedAccess)
pnpm --filter backend lint           # eslint
pnpm --filter backend test           # vitest run

# Frontend
pnpm --filter frontend typecheck     # tsc --noEmit (strict + noUncheckedIndexedAccess)
pnpm --filter frontend lint          # eslint
pnpm --filter frontend i18n:check    # verifies 100% key parity between src/i18n/vi & src/i18n/en
```

---

## 4. Observability & Health

- **Structured Logging (`nestjs-pino`):** JSON logs in production, pretty in dev. Every log line includes `requestId` (`x-request-id` header or generated UUID). Redacts `req.headers.authorization`, `req.headers.cookie`, `*.password`, `*.refreshToken`.
- **Health Check (`GET /api/v1/health`):** Executes `SELECT 1` against PostgreSQL and returns `200 OK` or `503 Service Unavailable`.

---

## 5. `.env.example` Templates (Zero Real Secrets)

### 5.1 `backend/.env.example`
```env
NODE_ENV=development
PORT=4000
CORS_ORIGINS=http://localhost:3000

# PostgreSQL Local (no Docker required)
DATABASE_URL=postgresql://postgres:123456@localhost:5433/pactvault_dev

# Auth
JWT_ACCESS_SECRET=change_me_min_32_chars_access_secret
JWT_REFRESH_SECRET=change_me_min_32_chars_refresh_secret
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

# Storage Adapter ('local' | 's3')
STORAGE_DRIVER=local
LOCAL_STORAGE_DIR=./uploads
STORAGE_SIGNING_SECRET=change_me_min_32_chars_storage_secret

# Scheduler Adapter ('pg-cron' | 'bullmq')
QUEUE_DRIVER=pg-cron
REDIS_URL=redis://localhost:6379
```

### 5.2 `frontend/.env.example`
```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:4000/api/v1
NEXT_PUBLIC_DEFAULT_LOCALE=vi
```
