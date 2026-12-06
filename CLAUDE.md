# CLAUDE.md — Claude Code Entrypoint

Read and follow [AGENTS.md](file:///d:/Tools/PactVault/AGENTS.md) and all rules in `.agents/rules/` before taking any action in this repository.

## Quick Non-Negotiables
- **Clean Architecture:** Never import `infrastructure/` or `@nestjs/*` or `drizzle-orm` inside `domain/`.
- **Error Codes Only:** Backend returns `{ success: false, error: { code, details, requestId } }` — never hardcoded human messages.
- **Money:** `bigint` integer VND only. Never `float`/`double`.
- **UI:** Zero emojis (`lucide-react` only). Zero `useEffect` data fetching (`TanStack Query` + `nuqs`). Zero horizontal or double-vertical scroll (`360px`–`2560px`).
- **Skills:** Check `.agents/skills/` for module, UI, migration, i18n, and QA workflows.
