# 08 — Implementation Roadmap (Phase 1 -> Phase 6)

> **Rule:** Every phase ends with passing `typecheck`, `lint`, `test`, and `i18n:check` gates before starting the next phase.

---

## Phase 1: Project Scaffold, DB Baseline & Observability
- **Goal:** Runnable `backend/` (NestJS) and `frontend/` (Next.js 15 + React 19) wired to local PostgreSQL (`localhost:5433/pactvault_dev`).
- **Deliverables:**
  - `backend/` scaffold: Zod `.env` validation, Pino logger, Envelope Interceptor, Global Exception Filter (error codes only), `/health` endpoint, Swagger/OpenAPI export script.
  - Drizzle ORM schema (all 14 tables + enums + indexes) + initial append-only migration + idempotent `seed.ts` (System Ledger accounts, 3 Roles, 12 Clause Rules, 4 Pact Templates).
  - `frontend/` scaffold: App Router groups `(public)`, `(portal)`, `(admin)`, Design Tokens CSS, `next-intl` (`vi`/`en`) + `i18n:check` script, `TanStack Query` + `nuqs` + `MotionConfig`, `components/ui/` & `components/shared/` core primitives.
- **Verification:** `drizzle-kit migrate` + `seed.ts` succeed; `/api/v1/health` returns `200`; `typecheck`, `lint`, `i18n:check` pass.

## Phase 2: Auth, RBAC, Users & Double-Entry Wallet
- **Goal:** Secure authentication, session rotation, user profiles, and race-safe Double-Entry Ledger.
- **Deliverables:**
  - `auth-rbac`, `users-profiles`, `escrow-ledger` modules (Domain -> Application -> Infrastructure -> Presentation).
  - `/login`, `/register`, `/wallet` pages with `Idempotency-Key` Top-up/Withdraw and `DataTable` ledger history.
  - Integration tests for Refresh Token reuse detection and concurrent `FOR UPDATE` balance safety.
- **Verification:** Vitest unit + integration suite green; zero $\sum \text{Debit} \neq \sum \text{Credit}$ discrepancies.

## Phase 3: Clause Rule Engine, Templates & Pact Studio
- **Goal:** Real-time clause auditing (`Pact Score >= 80`) and full Pact creation/locking flow.
- **Deliverables:**
  - `clause-rules`, `clause-scanner`, `pact-templates`, `pacts-lifecycle` modules.
  - Landing `/` with Interactive Mini Clause Scanner, `/templates`, `/pacts/new` Split-Pane Pact Studio with 1-click fixes, `/dashboard` Bento Grid.
  - Immutable `terms_snapshot` + `terms_hash` (SHA-256) on `LOCKED` transition + escrow debit.
- **Verification:** Unit tests for all 12+ rules & `PactStateMachine`; UI verified at `360px` and `1440px` with zero horizontal scroll.

## Phase 4: Check-ins, Evidence Storage & Settlement Scheduler
- **Goal:** End-to-end execution of active pacts, timezone-accurate check-in windows, and automated settlement.
- **Deliverables:**
  - `checkins-evidence` (`LocalStorageAdapter` signed upload/stream + `S3StorageAdapter` interface), `settlement-scheduler` (`@nestjs/schedule` + `pg_try_advisory_lock`), `notifications-inapp`.
  - `/pacts/[id]` Pact Room with `HashChip`, Check-in Timeline, Evidence Drawer, and `NotificationPopover`.
- **Verification:** Unit tests for rounding pool (`SYSTEM_ROUNDING_POOL`) and timezone window generation; automated settlement test passes.

## Phase 5: Peer Flagging & Arbitration War Room
- **Goal:** Complete dispute resolution workflow with Dry-Run Payout Preview.
- **Deliverables:**
  - `arbitration-disputes` module + `audit-observability` (`audit_logs` append-only writer & viewer).
  - `/disputes` (User rebuttal), `/admin` Command Center, `/admin/arbitration/[id]` 3-Column War Room with Dry-Run Payout Preview, `/admin/rules` Sandbox, `/admin/ledger`, `/admin/audit`, `/admin/users`.
- **Verification:** Integration tests for conflict-of-interest guard, Dry-Run vs Commit parity, and RBAC matrix.

## Phase 6: Final QA, Security Audit & Polish
- **Goal:** Production-readiness verification across all 12 modules.
- **Deliverables:**
  - Full `qa-security-audit` pass (OWASP, IDOR, rate limits, `360px`–`2560px` anti-scroll check, `vi`/`en` parity, `openapi-typescript` sync).
- **Verification:** All unit/integration tests, `typecheck`, `lint`, and `i18n:check` pass with zero warnings/errors.
