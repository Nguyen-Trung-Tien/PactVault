# Rule 04 — Database & Double-Entry Ledger Safety

1. **Monetary Types:**
   - Store all VND amounts as PostgreSQL `bigint` (integer VND). **FORBIDDEN:** `float`, `real`, `double precision`, or JS floating-point division for payouts.
2. **Double-Entry Ledger Invariant:**
   - Every `ledger_transactions` commit MUST satisfy $\sum \text{DEBIT} = \sum \text{CREDIT}$ inside a single database transaction.
   - Integer division remainders MUST route to `SYSTEM_ROUNDING_POOL`.
3. **Race Condition & Idempotency Protection:**
   - Lock involved `ledger_accounts` in deterministic ascending ID order: `ORDER BY id ASC FOR UPDATE`.
   - Require `Idempotency-Key` header (`UNIQUE` constraint on `ledger_transactions.idempotency_key`) on all financial mutations.
4. **Append-Only Migrations & Audit Logs:**
   - Never edit or delete previously generated Drizzle SQL migrations. Always generate a new migration.
   - `audit_logs` is strictly append-only (no `UPDATE` or `DELETE` operations).
5. **Timestamps & PKs:** Use `uuid` primary keys and `timestamptz` (UTC) for all timestamps.
