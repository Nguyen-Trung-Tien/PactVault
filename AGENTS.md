# AGENTS.md — PactVault AI Agent Master Entrypoint

> **Single Source of Truth:** Always consult `docs/` for specifications and `.agents/rules/` for mandatory engineering constraints before writing or modifying any file.

## Project Overview
**PactVault** (*Smart Accountability Pact & Clause-Audited Escrow*) is a bilingual (`vi` <-> `en`, default `vi`) accountability & escrow platform with 12 core modules, 3 RBAC roles (`USER`, `ARBITRATOR`, `SUPER_ADMIN`), a real-time **Clause Rule Engine** (`Pact Score >= 80`), and a **Double-Entry Escrow Ledger** (`bigint` VND).

- **Backend:** `backend/` — NestJS + Pragmatic Clean Architecture (`domain`, `application`, `infrastructure`, `presentation`), Drizzle ORM, PostgreSQL (`localhost:5433/pactvault_dev`), Pino, Vitest.
- **Frontend:** `frontend/` — Next.js App Router + React 19 + TypeScript Strict, TanStack Query, `nuqs`, `react-hook-form` + `zod`, `lucide-react`, `motion`.

## Mandatory Governance Rules (`.agents/rules/`)
1. [00-architecture.md](file:///d:/Tools/PactVault/.agents/rules/00-architecture.md) — Clean Architecture boundaries & FE/BE separation
2. [01-code-standards.md](file:///d:/Tools/PactVault/.agents/rules/01-code-standards.md) — TypeScript Strict, API envelope, Error-Code-Only BE
3. [02-ui-ux-anti-scroll.md](file:///d:/Tools/PactVault/.agents/rules/02-ui-ux-anti-scroll.md) — Bento + Dark Elevation, no emojis, `lucide-react`, anti-scroll
4. [03-security-rbac.md](file:///d:/Tools/PactVault/.agents/rules/03-security-rbac.md) — Hard BE Guards, Scope checks, Zod `.env`
5. [04-db-ledger-safety.md](file:///d:/Tools/PactVault/.agents/rules/04-db-ledger-safety.md) — Append-only migrations, `bigint` VND, Double-Entry + `FOR UPDATE`
6. [05-permission-matrix.md](file:///d:/Tools/PactVault/.agents/rules/05-permission-matrix.md) — 4-Tier file access matrix for AI agents
7. [06-git-workflow.md](file:///d:/Tools/PactVault/.agents/rules/06-git-workflow.md) — Conventional Commits & pre-commit quality gates

## Architecture Docs (`docs/`)
Start with [00-PRD-AND-REQUIREMENTS.md](file:///d:/Tools/PactVault/docs/00-PRD-AND-REQUIREMENTS.md) through [08-IMPLEMENTATION-ROADMAP.md](file:///d:/Tools/PactVault/docs/08-IMPLEMENTATION-ROADMAP.md).
