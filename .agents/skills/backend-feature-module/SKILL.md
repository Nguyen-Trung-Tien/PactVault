---
name: backend-feature-module
description: Scaffold and implement a NestJS feature module following PactVault Clean Architecture, Drizzle ORM, Zod/DTO validation, Swagger, and canonical Error Codes.
---

# Skill: Backend Feature Module

## When to Use
Use when creating or extending any of the 12 core NestJS modules under `backend/src/modules/<module>/`.

## Mandatory Procedure
1. **Check Architecture & Contract:** Read `docs/01-SYSTEM-ARCHITECTURE-AND-FOLDERS.md` and `docs/04-API-CONTRACT-AND-ERROR-CODES.md`.
2. **Create 4 Strict Layers:**
   - `domain/`: Entities, Value Objects, State Machines, Domain Errors (error codes only). **Zero** imports from `@nestjs/*` or `drizzle-orm`.
   - `application/`: Use Cases + Port Interfaces (`I*Repository`).
   - `infrastructure/`: Drizzle ORM repositories implementing `application/` ports.
   - `presentation/`: NestJS Controller with `@UseGuards(JwtAuthGuard, RolesGuard, ScopeGuard)`, `@Roles(...)`, Swagger decorators, and DTOs.
3. **Register & Export OpenAPI:** Wire module in `app.module.ts` and regenerate `backend/openapi.json`.
4. **Verify:** Run `pnpm --filter backend typecheck && pnpm --filter backend lint && pnpm --filter backend test`.
