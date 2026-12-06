---
name: db-drizzle-migration
description: Create append-only Drizzle ORM PostgreSQL migrations with strict bigint VND types, FK indexes, partial indexes, and Double-Entry Ledger safety.
---

# Skill: DB Drizzle Migration

## When to Use
Use whenever adding or modifying PostgreSQL tables, enums, indexes, or constraints in `backend/src/infrastructure/database/schema.ts`.

## Mandatory Procedure
1. **Check ERD:** Verify column names, types, and `ON DELETE` rules against `docs/02-DATABASE-ERD-AND-LEDGER.md`.
2. **Enforce Safety Rules:**
   - Money columns MUST be `bigint({ mode: 'bigint' })` or `bigint({ mode: 'number' })` (integer VND). Never `real`/`doublePrecision`.
   - PKs MUST be `uuid().defaultRandom().primaryKey()`.
   - Timestamps MUST be `timestamp({ withTimezone: true })` (UTC).
   - Every FK MUST have an explicit index.
3. **Append-Only Generate:** Run `pnpm --filter backend drizzle-kit generate`. **NEVER** edit or delete existing `.sql` files in `backend/drizzle/`.
4. **Apply & Verify:** Run `pnpm --filter backend drizzle-kit migrate` against local PostgreSQL (`localhost:5433/pactvault_dev`).
