# Rule 01 — Code Standards & API Contract

1. **TypeScript Strictness:**
   - `strict: true` and `noUncheckedIndexedAccess: true` in both `backend/tsconfig.json` and `frontend/tsconfig.json`.
   - **FORBIDDEN:** `any`, `@ts-ignore`, `@ts-nocheck`. Use `unknown` with Zod/type guards.
2. **Standard API Envelope:**
   - Success: `{ success: true, data, meta: { requestId, ...pagination } }`.
   - Error: `{ success: false, error: { code, details, requestId } }`.
3. **Zero Hardcoded Error Messages in Backend:**
   - Backend throws domain/application exceptions carrying canonical `error.code` from `docs/04-API-CONTRACT-AND-ERROR-CODES.md`.
   - Frontend maps `error.code` to `vi`/`en` i18n keys (`errors.*`).
4. **No Hardcoded Secrets or Env Fallbacks:**
   - Read config strictly via validated Zod env schema. Never hardcode DB passwords, JWT secrets, or API keys.
5. **DRY & Small Functions:**
   - Keep functions single-purpose with shallow nesting and early returns. Reuse `components/ui/` and `components/shared/`.
