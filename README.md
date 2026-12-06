# PactVault

**Smart Accountability Pact & Clause-Audited Escrow**

PactVault is a bilingual (`vi` <-> `en`, default `vi`) accountability and escrow platform featuring a real-time **Clause Rule Engine** (`Pact Score >= 80`), a **Double-Entry Escrow Ledger** (`bigint` VND with `FOR UPDATE` concurrency safety), timezone-accurate check-ins, and an **Arbitration Desk** with Dry-Run Payout Preview.

## Documentation
- [Architecture & Requirements](docs/00-PRD-AND-REQUIREMENTS.md)
- [Security, Testing & Ops](docs/07-SECURITY-TESTING-AND-OPS.md)
- [Implementation Roadmap](docs/08-IMPLEMENTATION-ROADMAP.md)
- [AI Agent Governance](AGENTS.md)

---

## Quick Start (Local Development)

### Prerequisites
- **Node.js** `>= 20.0.0` & **pnpm** `>= 9.0.0`
- **PostgreSQL** running locally on port `5433` with database `pactvault_dev`

### 1. Environment Setup
Copy the example environment files and configure your local PostgreSQL credentials & secrets:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

In `backend/.env`, ensure `DATABASE_URL` points to your local PostgreSQL `5433` instance:

```env
DATABASE_URL=postgresql://postgres:<your_password>@localhost:5433/pactvault_dev
```

### 2. Database Migrate & Seed (PostgreSQL `5433`)
Run Drizzle migrations and seed system accounts, 3 demo users, 12 clause rules, and 4 pact templates:

```bash
pnpm --filter backend db:migrate
pnpm --filter backend db:seed
```

### 3. Run Everything with 1 Command
Start both the NestJS API (`http://localhost:4000/api/v1`) and Next.js Web App (`http://localhost:3000`):

```bash
pnpm dev
```

- **Frontend:** `http://localhost:3000`
- **Backend API:** `http://localhost:4000/api/v1`
- **Swagger Docs:** `http://localhost:4000/api/docs`

---

## Demo Accounts (Seeded)

Default password for all demo accounts (configurable via `SEED_DEFAULT_PASSWORD` in `backend/.env`): `PactVaultDev!2026`

| Role | Email | Password | Primary Workspace |
| :--- | :--- | :--- | :--- |
| `USER` | `user@pactvault.local` | `PactVaultDev!2026` | `/dashboard`, `/pacts`, `/wallet`, `/disputes` |
| `ARBITRATOR` | `arbitrator@pactvault.local` | `PactVaultDev!2026` | `/admin/arbitration` (3-Column War Room) |
| `SUPER_ADMIN` | `admin@pactvault.local` | `PactVaultDev!2026` | `/admin`, `/admin/users`, `/admin/rules`, `/admin/ledger`, `/admin/audit` |

---

## Quality Gates

```bash
pnpm --filter frontend i18n:check
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```
