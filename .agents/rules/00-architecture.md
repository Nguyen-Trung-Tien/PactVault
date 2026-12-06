# Rule 00 — System Architecture & Layer Boundaries

1. **Strict `backend/` vs `frontend/` Separation:**
   - Never share runtime code directly across `backend/` and `frontend/`.
   - API contracts sync exclusively via `backend/openapi.json` -> `openapi-typescript` -> `frontend/src/shared/api/schema.d.ts`.
2. **Backend Feature Module Layers (`backend/src/modules/<module>/`):**
   - `domain/`: Pure TypeScript entities, state machines, rule engine, ledger math. **FORBIDDEN:** importing `@nestjs/*`, `drizzle-orm`, `pg`, `axios`, or `infrastructure/*`.
   - `application/`: Use cases and port interfaces (`I*Repository`, `IStoragePort`, `ISchedulerPort`). Depends only on `domain/`.
   - `infrastructure/`: Drizzle repositories, PG locks, storage/scheduler adapters. Implements `application/` ports.
   - `presentation/`: NestJS controllers, DTOs, Swagger decorators, RBAC guards. Calls `application/` use cases only.
3. **Frontend State Separation:**
   - **Server State:** `TanStack Query` hooks in `features/<domain>/api/`. **FORBIDDEN:** `useEffect` + `fetch`.
   - **URL State:** `nuqs` for filters, pagination, sorting, tabs.
   - **Form State:** `react-hook-form` + `zod`.
   - **Client UI State:** Ephemeral local/context state only (never duplicate server entities).
