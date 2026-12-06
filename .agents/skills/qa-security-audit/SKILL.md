---
name: qa-security-audit
description: Pre-phase-close audit covering RBAC, IDOR, Double-Entry Ledger race conditions, anti-scroll layout, i18n parity, and TypeScript strict gates.
---

# Skill: QA & Security Audit

## When to Use
Use before closing any implementation phase (Phase 1 through Phase 6) or merging any PR.

## Mandatory Procedure
1. **Run Static & Test Gates:**
   - `pnpm --filter backend typecheck && pnpm --filter backend lint && pnpm --filter backend test`
   - `pnpm --filter frontend typecheck && pnpm --filter frontend lint && pnpm --filter frontend i18n:check`
2. **Audit RBAC & Anti-IDOR:** Confirm every new controller route has `@Roles(...)` and `ScopeGuard`.
3. **Audit Ledger & Concurrency:** Confirm `Idempotency-Key`, `ORDER BY id ASC FOR UPDATE`, `bigint` VND, and $\sum \text{Debit} = \sum \text{Credit}$.
4. **Audit UI & Anti-Scroll:** Confirm zero emojis, `lucide-react` only, `min-w-0`, and zero horizontal/double-vertical scroll at `360px` and `1440px`.
