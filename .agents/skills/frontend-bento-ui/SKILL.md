---
name: frontend-bento-ui
description: Build PactVault Next.js App Router pages and feature modules using Bento Grid, Dark Elevation, TanStack Query, nuqs, motion, lucide-react, and anti-scroll rules.
---

# Skill: Frontend Bento UI

## When to Use
Use when implementing any page or feature in `frontend/src/app/` or `frontend/src/features/`.

## Mandatory Procedure
1. **Check UX & Design System:** Read `docs/05-DESIGN-SYSTEM-AND-ANIMATION.md` and `docs/06-PAGE-BY-PAGE-UX-SPEC.md`.
2. **Compose from 3 Tiers:** Use `components/ui/` + `components/shared/` (`DataTable`, `ConfirmDialog`, `MoneyDisplay`, `EmptyState`, `ErrorState`, `RoleGate`). Never duplicate primitives.
3. **State Rules:**
   - Server data -> `TanStack Query` hooks (using `schema.d.ts` types). Never `useEffect` + `fetch`.
   - Filters/Pagination -> `nuqs`.
   - Forms -> `react-hook-form` + `zod`.
4. **Visual & Anti-Scroll Rules:**
   - Zero emojis; `lucide-react` only.
   - `min-w-0` on flex/grid children; `font-mono tabular-nums` on money/hashes/timers.
   - Implement Loading Skeleton, Empty State, Error State, and Pending disable on all mutations.
5. **Verify:** Run `pnpm --filter frontend typecheck && pnpm --filter frontend lint && pnpm --filter frontend i18n:check`.
