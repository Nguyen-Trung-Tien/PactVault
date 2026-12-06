# 01 — System Architecture & Folder Structure

> **Architecture Style:** Pragmatic Clean / Hexagonal Architecture (`backend/`) + Feature-Sliced App Router (`frontend/`)  
> **Package Manager:** `pnpm` (independent `backend/` and `frontend/` packages)  
> **API Contract Sync:** `backend/openapi.json` -> `openapi-typescript` -> `frontend/src/shared/api/schema.d.ts`

---

## 1. High-Level System Architecture

```mermaid
flowchart LR
    subgraph Client["Frontend (Next.js 15+ / React 19 / TS Strict)"]
        UI["UI & Bento Pages"]
        TQ["TanStack Query (Server State)"]
        NUQS["nuqs (URL State)"]
        RHF["React Hook Form + Zod"]
        SDK["Typed Fetch Client (schema.d.ts)"]
        UI --> TQ & NUQS & RHF
        TQ --> SDK
    end

    subgraph Server["Backend (NestJS / Clean Architecture)"]
        PRES["Presentation (Controllers, DTOs, Guards)"]
        APP["Application (Use Cases, Ports)"]
        DOM["Domain (Entities, State Machines, Rule Engine)"]
        INFRA["Infrastructure (Drizzle ORM, Storage, Scheduler, Pino)"]
        PRES --> APP --> DOM
        APP --> INFRA
        INFRA -.->|implements| APP
    end

    subgraph Data["Local / Production Infrastructure"]
        PG[("PostgreSQL 16+ (Port 5433)")]
        DISK["Local Disk / S3-MinIO Adapter"]
        CRON["@nestjs/schedule + PG Lock / BullMQ"]
    end

    SDK -->|"REST JSON + HttpOnly Cookie + Idempotency-Key"| PRES
    INFRA --> PG & DISK & CRON
```

---

## 2. Backend Clean Architecture Rules (`backend/`)

Each of the 12 core modules lives under `backend/src/modules/<module-name>/` with 4 strict layers:

1. **`domain/` (Pure TypeScript — Zero Framework/DB Imports)**
   - Entities, Value Objects, Domain Events, State Machine transitions (`PactStateMachine`, `DisputeStateMachine`), Clause Rule evaluation math, Ledger balance invariants.
   - **Rule:** `domain/` MUST NOT import `@nestjs/*`, `drizzle-orm`, `pg`, or `infrastructure/*`.
2. **`application/` (Use Cases & Port Interfaces)**
   - Command/Query handlers (e.g., `LockPactUseCase`, `ResolveDisputeUseCase`, `DryRunPayoutUseCase`).
   - Defines repository & adapter interfaces (`IPactRepository`, `IStoragePort`, `ISchedulerPort`).
3. **`infrastructure/` (Adapters & Persistence)**
   - Drizzle ORM repository implementations, PostgreSQL transaction/lock helpers (`SELECT ... FOR UPDATE`), `LocalStorageAdapter` / `S3StorageAdapter`, `NestScheduleAdapter` / `BullMqAdapter`.
4. **`presentation/` (HTTP & Validation)**
   - NestJS Controllers, Swagger-decorated DTOs (`class-validator` / `zod`), RBAC `@Roles()` + `ScopeGuard` decorators.

---

## 3. Frontend Architecture & State Separation (`frontend/`)

| State Category | Tool / Pattern | Strict Rules |
| :--- | :--- | :--- |
| **Server State** | `TanStack Query v5` | **NEVER** use `useEffect` + `fetch` for server data. All queries/mutations go through typed hooks in `features/<domain>/api/`. |
| **URL State** | `nuqs` | Filters, pagination (`page`, `limit`), sorting, search queries, and active tabs live in URL search params. |
| **Form State** | `react-hook-form` + `zod` | Client validation schemas mirror backend DTO constraints; error messages resolve via `next-intl` / i18n keys. |
| **Client UI State** | `React Context` / `useState` | Strictly ephemeral UI state (sidebar collapsed, active drawer, modal open, theme, locale). Never mirror server entities. |

---

## 4. Pluggable Infrastructure Adapters (Local-First, Prod-Ready)

### 4.1 File Storage (`IStoragePort`)
- **Local Dev Default (`STORAGE_DRIVER=local`):**
  - `requestUploadUrl()` returns a short-lived HMAC-signed backend upload endpoint (`/api/v1/storage/upload?token=...`).
  - `getSignedReadUrl()` returns a short-lived HMAC-signed stream endpoint (`/api/v1/storage/files/:key?token=...`) validated against MIME allowlist (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`, max 10MB) and stored in `backend/uploads/` (gitignored).
- **Production (`STORAGE_DRIVER=s3`):**
  - Swaps to AWS S3 / Cloudflare R2 / MinIO presigned PUT & GET URLs with zero changes to `application/` or `domain/`.

### 4.2 Background Scheduler (`ISchedulerPort`)
- **Local Dev Default (`QUEUE_DRIVER=pg-cron`):**
  - `@nestjs/schedule` runs every 1 minute (`CheckinOverdueJob`, `AutoVerifyJob`, `PactSettlementJob`) guarded by PostgreSQL `pg_try_advisory_lock(lockId)` so concurrent instances never double-process.
- **Production (`QUEUE_DRIVER=bullmq`):**
  - Swaps to Redis-backed BullMQ delayed/repeatable jobs using the same `application/` use cases.

---

## 5. Production Folder Tree

```text
PactVault/
├── AGENTS.md
├── CLAUDE.md
├── .cursor/
│   └── rules/
│       └── 00-pactvault-core.mdc
├── .agents/
│   ├── rules/
│   │   ├── 00-architecture.md
│   │   ├── 01-code-standards.md
│   │   ├── 02-ui-ux-anti-scroll.md
│   │   ├── 03-security-rbac.md
│   │   ├── 04-db-ledger-safety.md
│   │   ├── 05-permission-matrix.md
│   │   └── 06-git-workflow.md
│   └── skills/
│       ├── backend-feature-module/
│       ├── frontend-bento-ui/
│       ├── db-drizzle-migration/
│       ├── i18n-vi-en-sync/
│       └── qa-security-audit/
├── docs/
│   ├── 00-PRD-AND-REQUIREMENTS.md
│   ├── 01-SYSTEM-ARCHITECTURE-AND-FOLDERS.md
│   ├── 02-DATABASE-ERD-AND-LEDGER.md
│   ├── 03-RULE-ENGINE-AND-STATE-MACHINE.md
│   ├── 04-API-CONTRACT-AND-ERROR-CODES.md
│   ├── 05-DESIGN-SYSTEM-AND-ANIMATION.md
│   ├── 06-PAGE-BY-PAGE-UX-SPEC.md
│   ├── 07-SECURITY-TESTING-AND-OPS.md
│   └── 08-IMPLEMENTATION-ROADMAP.md
├── backend/                          # (Created in Phase 1)
│   ├── .env.example
│   ├── package.json
│   ├── tsconfig.json
│   ├── drizzle.config.ts
│   ├── openapi.json                  # Exported Swagger spec
│   ├── drizzle/                      # Append-only SQL migrations
│   └── src/
│       ├── main.ts
│       ├── app.module.ts
│       ├── config/                   # Zod env schema & config loader
│       ├── common/                   # Envelope interceptor, ExceptionFilter, Guards, Pino, Health
│       ├── infrastructure/
│       │   ├── database/             # Drizzle client, schema.ts, seed.ts
│       │   ├── storage/              # LocalStorageAdapter, S3StorageAdapter
│       │   └── scheduler/            # PgCronScheduler, BullMqScheduler
│       └── modules/
│           ├── auth-rbac/
│           ├── users-profiles/
│           ├── clause-rules/
│           ├── clause-scanner/
│           ├── pact-templates/
│           ├── pacts-lifecycle/
│           ├── escrow-ledger/
│           ├── checkins-evidence/
│           ├── arbitration-disputes/
│           ├── settlement-scheduler/
│           ├── notifications-inapp/
│           └── audit-observability/
└── frontend/                         # (Created in Phase 1)
    ├── .env.example
    ├── package.json
    ├── tsconfig.json
    ├── scripts/
    │   └── check-i18n.ts
    └── src/
        ├── app/
        │   ├── (public)/             # /, /login, /register
        │   ├── (portal)/             # /dashboard, /pacts/*, /wallet, /disputes, /templates
        │   └── (admin)/              # /admin, /admin/arbitration/*, /admin/rules, /admin/ledger, /admin/audit, /admin/users
        ├── components/
        │   ├── ui/                   # Primitives (Button, Card, Input, Badge, Dialog, Drawer, Skeleton)
        │   └── shared/               # DataTable, ConfirmDialog, FormModal, PageHeader, EmptyState, ErrorState, RoleGate, MoneyDisplay, CountdownBadge, HashChip, NotificationPopover
        ├── features/                 # Domain-specific feature modules
        │   ├── auth/
        │   ├── clause-scanner/
        │   ├── pacts/
        │   ├── wallet/
        │   ├── disputes/
        │   ├── arbitration/
        │   ├── templates/
        │   └── admin/
        ├── i18n/
        │   ├── vi/
        │   └── en/
        └── shared/
            ├── api/                  # fetch client + generated schema.d.ts
            ├── hooks/                # useConfirm, useDebounce, useLocale
            └── lib/                  # formatMoney, formatDate, cn
```
