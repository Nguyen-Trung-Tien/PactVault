# Rule 06 — Git Workflow & Pre-Commit Quality Gates

1. **Conventional Commits:**
   - Format: `<type>(<scope>): <short imperative summary>`
   - Allowed types: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `perf`, `security`.
   - Example: `feat(escrow-ledger): enforce deterministic FOR UPDATE locking`
2. **Branch Naming:**
   - `feat/<module-or-ticket>`, `fix/<issue>`, `docs/<topic>`, `chore/<task>`.
3. **Mandatory Pre-Commit / Phase-Close Gates:**
   - `pnpm --filter backend typecheck && pnpm --filter backend lint && pnpm --filter backend test`
   - `pnpm --filter frontend typecheck && pnpm --filter frontend lint && pnpm --filter frontend i18n:check`
4. **Never Commit:** `.env`, `node_modules/`, `backend/uploads/`, `dist/`, `.next/`.
