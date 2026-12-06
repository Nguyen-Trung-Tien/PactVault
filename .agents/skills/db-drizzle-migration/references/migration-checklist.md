# Drizzle Migration Safety Checklist
- [ ] Zero `float`, `real`, or `doublePrecision` columns for money.
- [ ] All FKs have explicit `index(...)` and `onDelete: 'restrict' | 'cascade' | 'set null'`.
- [ ] Soft-deleted tables include partial index `WHERE deleted_at IS NULL`.
- [ ] Existing `backend/drizzle/*.sql` files untouched.
