# Clean Architecture Layer Checklist
- [ ] `domain/` has zero imports from `@nestjs/*`, `drizzle-orm`, `pg`, or `infrastructure/*`.
- [ ] `application/` depends only on `domain/`.
- [ ] `presentation/` returns standard `{ success: true, data, meta }` envelope via interceptor.
- [ ] All errors throw `DomainException` / `AppException` with canonical `error.code` from `docs/04-API-CONTRACT-AND-ERROR-CODES.md`.
- [ ] Every non-public route has `@Roles(...)` and `ScopeGuard`.
