import { pgTable, uuid, bigint, timestamp, index } from 'drizzle-orm/pg-core';

export const exampleAccounts = pgTable(
  'example_accounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    balanceVnd: bigint('balance_vnd', { mode: 'number' }).notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_example_created_at').on(t.createdAt)],
);
