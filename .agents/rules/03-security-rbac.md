# Rule 03 — Security & RBAC Enforcement

1. **Default-Deny Backend Guards:**
   - Every non-public controller/route MUST enforce `JwtAuthGuard` + `RolesGuard` (`@Roles(...)`) + `ScopeGuard`.
   - Frontend `<RoleGate>` is strictly for UX; never rely on it for security.
2. **Anti-IDOR Scope Checks:**
   - Always verify `userId` / `pactId` / `participantId` ownership or participation in the Backend before returning or mutating data.
   - Arbitrators MUST be blocked from viewing/resolving disputes on pacts they participate in (`DISPUTE_CONFLICT_OF_INTEREST`).
3. **Auth & Session Safety:**
   - Passwords hashed with `argon2id`.
   - Refresh tokens stored as SHA-256 hashes in `sessions` and sent via `HttpOnly`, `SameSite=Lax` cookie. Reuse of a rotated/revoked token revokes the entire `family_id`.
4. **Upload & Input Validation:**
   - Global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })`.
   - Evidence uploads restricted to `image/jpeg`, `image/png`, `image/webp`, `application/pdf` <= 10MB.
5. **Boot-Time Env Validation:** Validate 100% of `.env` with `zod` on startup.
