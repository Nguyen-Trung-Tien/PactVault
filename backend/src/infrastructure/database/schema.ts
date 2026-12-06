import { desc, sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  char,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

// ============================================================================
// 1. PostgreSQL Enums (12 Enums)
// ============================================================================

export const userRoleEnum = pgEnum('user_role', ['USER', 'ARBITRATOR', 'SUPER_ADMIN']);

export const pactTypeEnum = pgEnum('pact_type', ['SOLO', 'BILATERAL', 'GROUP']);

export const pactStatusEnum = pgEnum('pact_status', [
  'DRAFT',
  'SCANNING',
  'READY',
  'LOCKED',
  'ACTIVE',
  'DISPUTED',
  'SETTLING',
  'SETTLED',
  'CANCELLED',
]);

export const participantStatusEnum = pgEnum('participant_status', [
  'INVITED',
  'ACCEPTED',
  'STAKED',
  'COMPLETED',
  'FORFEITED',
  'REFUNDED',
]);

export const checkinStatusEnum = pgEnum('checkin_status', [
  'PENDING',
  'SUBMITTED',
  'VERIFIED',
  'FLAGGED',
  'REJECTED',
  'MISSED',
]);

export const disputeStatusEnum = pgEnum('dispute_status', [
  'OPEN',
  'UNDER_REVIEW',
  'RESOLVED_UPHELD',
  'RESOLVED_PENALIZED',
  'RESOLVED_CANCELLED',
]);

export const ruleTypeEnum = pgEnum('rule_type', [
  'REGEX_FORBIDDEN',
  'KEYWORD_AMBIGUOUS',
  'REQUIRED_METRIC',
  'TIMEZONE_MISSING',
  'ASYMMETRIC_PENALTY',
]);

export const ruleSeverityEnum = pgEnum('rule_severity', ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']);

export const ledgerAccountTypeEnum = pgEnum('ledger_account_type', [
  'USER_AVAILABLE',
  'USER_ESCROW',
  'USER_DISPUTE_HOLD',
  'SYSTEM_FAUCET_POOL',
  'SYSTEM_ESCROW_HOLD',
  'SYSTEM_FORFEIT_POOL',
  'SYSTEM_ROUNDING_POOL',
]);

export const ledgerTxTypeEnum = pgEnum('ledger_tx_type', [
  'FAUCET_TOPUP',
  'FAUCET_WITHDRAW',
  'ESCROW_LOCK',
  'DISPUTE_FREEZE',
  'DISPUTE_UNFREEZE',
  'SETTLEMENT_REFUND',
  'SETTLEMENT_REWARD',
  'SETTLEMENT_FORFEIT',
  'ROUNDING_ADJUSTMENT',
]);

export const ledgerTxStatusEnum = pgEnum('ledger_tx_status', ['PENDING', 'POSTED', 'REVERSED']);

export const ledgerEntryDirectionEnum = pgEnum('ledger_entry_direction', ['DEBIT', 'CREDIT']);

// ============================================================================
// 2. Core Tables (14 Tables)
// ============================================================================

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    email: varchar('email', { length: 255 }).notNull().unique(),
    passwordHash: text('password_hash').notNull(),
    fullName: varchar('full_name', { length: 120 }).notNull(),
    role: userRoleEnum('role').notNull().default('USER'),
    timezone: varchar('timezone', { length: 64 }).notNull().default('Asia/Ho_Chi_Minh'),
    locale: varchar('locale', { length: 5 }).notNull().default('vi'),
    trustScore: integer('trust_score').notNull().default(500),
    isActive: boolean('is_active').notNull().default(true),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('chk_users_trust_score', sql`${table.trustScore} BETWEEN 0 AND 1000`),
    index('idx_users_active_email').on(table.email).where(sql`${table.deletedAt} IS NULL`),
  ],
);

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    familyId: uuid('family_id').notNull(),
    refreshTokenHash: char('refresh_token_hash', { length: 64 }).notNull().unique(),
    userAgent: varchar('user_agent', { length: 512 }),
    ipAddress: varchar('ip_address', { length: 45 }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_sessions_user_id').on(table.userId),
    index('idx_sessions_family_id').on(table.familyId),
  ],
);

export const clauseRules = pgTable(
  'clause_rules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: varchar('code', { length: 64 }).notNull().unique(),
    ruleType: ruleTypeEnum('rule_type').notNull(),
    severity: ruleSeverityEnum('severity').notNull(),
    weight: integer('weight').notNull(),
    pattern: text('pattern').notNull(),
    targetField: varchar('target_field', { length: 64 }).notNull(),
    titleVi: varchar('title_vi', { length: 200 }).notNull(),
    titleEn: varchar('title_en', { length: 200 }).notNull(),
    descriptionVi: text('description_vi').notNull(),
    descriptionEn: text('description_en').notNull(),
    suggestionVi: text('suggestion_vi').notNull(),
    suggestionEn: text('suggestion_en').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('chk_clause_rules_weight', sql`${table.weight} BETWEEN 1 AND 50`),
    index('idx_clause_rules_active').on(table.isActive),
  ],
);

export const pactTemplates = pgTable(
  'pact_templates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: varchar('slug', { length: 100 }).notNull().unique(),
    category: varchar('category', { length: 64 }).notNull(),
    titleVi: varchar('title_vi', { length: 200 }).notNull(),
    titleEn: varchar('title_en', { length: 200 }).notNull(),
    descriptionVi: text('description_vi').notNull(),
    descriptionEn: text('description_en').notNull(),
    defaultTermsJson: jsonb('default_terms_json').notNull(),
    recommendedStakeVnd: bigint('recommended_stake_vnd', { mode: 'number' }).notNull(),
    defaultFrequencyHours: integer('default_frequency_hours').notNull().default(24),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('chk_pact_templates_stake', sql`${table.recommendedStakeVnd} >= 10000`),
    index('idx_pact_templates_category_active').on(table.category, table.isActive),
  ],
);

export const pacts = pgTable(
  'pacts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    creatorId: uuid('creator_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    templateId: uuid('template_id').references(() => pactTemplates.id, { onDelete: 'set null' }),
    title: varchar('title', { length: 200 }).notNull(),
    pactType: pactTypeEnum('pact_type').notNull(),
    status: pactStatusEnum('status').notNull().default('DRAFT'),
    stakeAmountVnd: bigint('stake_amount_vnd', { mode: 'number' }).notNull(),
    timezone: varchar('timezone', { length: 64 }).notNull(),
    checkinFrequencyHours: integer('checkin_frequency_hours').notNull(),
    maxMissedCheckins: integer('max_missed_checkins').notNull().default(1),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    termsJson: jsonb('terms_json').notNull(),
    pactScore: integer('pact_score').notNull().default(0),
    lastScanFindings: jsonb('last_scan_findings').notNull().default(sql`'[]'::jsonb`),
    termsSnapshot: jsonb('terms_snapshot'),
    termsHash: char('terms_hash', { length: 64 }),
    lockedAt: timestamp('locked_at', { withTimezone: true }),
    settledAt: timestamp('settled_at', { withTimezone: true }),
    version: integer('version').notNull().default(1),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('chk_pacts_stake', sql`${table.stakeAmountVnd} >= 10000`),
    check('chk_pacts_frequency', sql`${table.checkinFrequencyHours} >= 1`),
    check('chk_pacts_max_missed', sql`${table.maxMissedCheckins} >= 0`),
    check('chk_pacts_dates', sql`${table.endsAt} > ${table.startsAt}`),
    check('chk_pacts_score', sql`${table.pactScore} BETWEEN 0 AND 100`),
    index('idx_pacts_creator_id').on(table.creatorId),
    index('idx_pacts_template_id').on(table.templateId),
    index('idx_pacts_status_ends_at').on(table.status, table.endsAt),
    index('idx_pacts_active')
      .on(table.creatorId, table.status)
      .where(sql`${table.deletedAt} IS NULL`),
  ],
);

export const pactParticipants = pgTable(
  'pact_participants',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    pactId: uuid('pact_id')
      .notNull()
      .references(() => pacts.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    status: participantStatusEnum('status').notNull().default('INVITED'),
    stakedAmountVnd: bigint('staked_amount_vnd', { mode: 'number' }).notNull().default(0),
    missedCount: integer('missed_count').notNull().default(0),
    signedAt: timestamp('signed_at', { withTimezone: true }),
    stakedAt: timestamp('staked_at', { withTimezone: true }),
    payoutAmountVnd: bigint('payout_amount_vnd', { mode: 'number' }).notNull().default(0),
  },
  (table) => [
    unique('uq_pact_participants_pact_user').on(table.pactId, table.userId),
    check('chk_pact_participants_staked', sql`${table.stakedAmountVnd} >= 0`),
    index('idx_pact_participants_pact_id').on(table.pactId),
    index('idx_pact_participants_user_id').on(table.userId),
  ],
);

export const pactCheckins = pgTable(
  'pact_checkins',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    pactId: uuid('pact_id')
      .notNull()
      .references(() => pacts.id, { onDelete: 'cascade' }),
    participantId: uuid('participant_id')
      .notNull()
      .references(() => pactParticipants.id, { onDelete: 'cascade' }),
    sequenceNo: integer('sequence_no').notNull(),
    dueAt: timestamp('due_at', { withTimezone: true }).notNull(),
    status: checkinStatusEnum('status').notNull().default('PENDING'),
    evidenceStorageKey: varchar('evidence_storage_key', { length: 512 }),
    evidenceMimeType: varchar('evidence_mime_type', { length: 100 }),
    evidenceNote: text('evidence_note'),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
  },
  (table) => [
    unique('uq_pact_checkins_participant_seq').on(table.participantId, table.sequenceNo),
    index('idx_pact_checkins_pact_id').on(table.pactId),
    index('idx_pact_checkins_participant_id').on(table.participantId),
    index('idx_pact_checkins_status_due_at').on(table.status, table.dueAt),
  ],
);

export const disputes = pgTable(
  'disputes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    pactId: uuid('pact_id')
      .notNull()
      .references(() => pacts.id, { onDelete: 'restrict' }),
    checkinId: uuid('checkin_id')
      .notNull()
      .unique()
      .references(() => pactCheckins.id, { onDelete: 'restrict' }),
    raisedByUserId: uuid('raised_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    accusedUserId: uuid('accused_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    arbitratorId: uuid('arbitrator_id').references(() => users.id, { onDelete: 'restrict' }),
    status: disputeStatusEnum('status').notNull().default('OPEN'),
    flagReason: text('flag_reason').notNull(),
    resolutionReason: text('resolution_reason'),
    slaDueAt: timestamp('sla_due_at', { withTimezone: true }).notNull(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_disputes_pact_id').on(table.pactId),
    index('idx_disputes_raised_by').on(table.raisedByUserId),
    index('idx_disputes_accused').on(table.accusedUserId),
    index('idx_disputes_arbitrator').on(table.arbitratorId),
    index('idx_disputes_status_sla_due').on(table.status, table.slaDueAt),
  ],
);

export const disputeEvidences = pgTable(
  'dispute_evidences',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    disputeId: uuid('dispute_id')
      .notNull()
      .references(() => disputes.id, { onDelete: 'cascade' }),
    submittedByUserId: uuid('submitted_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    storageKey: varchar('storage_key', { length: 512 }),
    note: text('note').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_dispute_evidences_dispute_id').on(table.disputeId),
    index('idx_dispute_evidences_submitted_by').on(table.submittedByUserId),
  ],
);

export const ledgerAccounts = pgTable(
  'ledger_accounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'restrict' }),
    accountType: ledgerAccountTypeEnum('account_type').notNull(),
    balanceVnd: bigint('balance_vnd', { mode: 'number' }).notNull().default(0),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('uq_ledger_accounts_user_type').on(table.userId, table.accountType),
    uniqueIndex('idx_ledger_accounts_system_type')
      .on(table.accountType)
      .where(sql`${table.userId} IS NULL`),
    check(
      'chk_ledger_accounts_user_non_negative',
      sql`${table.userId} IS NULL OR ${table.balanceVnd} >= 0`,
    ),
    index('idx_ledger_accounts_user_id').on(table.userId),
  ],
);

export const ledgerTransactions = pgTable(
  'ledger_transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    idempotencyKey: varchar('idempotency_key', { length: 128 }).notNull().unique(),
    txType: ledgerTxTypeEnum('tx_type').notNull(),
    status: ledgerTxStatusEnum('status').notNull().default('POSTED'),
    referenceType: varchar('reference_type', { length: 64 }).notNull(),
    referenceId: uuid('reference_id').notNull(),
    metadata: jsonb('metadata').notNull().default(sql`'{}'::jsonb`),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_ledger_transactions_ref').on(table.referenceType, table.referenceId)],
);

export const ledgerEntries = pgTable(
  'ledger_entries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    transactionId: uuid('transaction_id')
      .notNull()
      .references(() => ledgerTransactions.id, { onDelete: 'restrict' }),
    accountId: uuid('account_id')
      .notNull()
      .references(() => ledgerAccounts.id, { onDelete: 'restrict' }),
    direction: ledgerEntryDirectionEnum('direction').notNull(),
    amountVnd: bigint('amount_vnd', { mode: 'number' }).notNull(),
    balanceAfterVnd: bigint('balance_after_vnd', { mode: 'number' }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('chk_ledger_entries_amount_positive', sql`${table.amountVnd} > 0`),
    index('idx_ledger_entries_transaction_id').on(table.transactionId),
    index('idx_ledger_entries_account_created').on(table.accountId, desc(table.createdAt)),
  ],
);

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: varchar('type', { length: 64 }).notNull(),
    payload: jsonb('payload').notNull(),
    isRead: boolean('is_read').notNull().default(false),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_notifications_user_id').on(table.userId),
    index('idx_notifications_user_read_created').on(
      table.userId,
      table.isRead,
      desc(table.createdAt),
    ),
  ],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    actorId: uuid('actor_id'),
    actorRole: userRoleEnum('actor_role'),
    action: varchar('action', { length: 100 }).notNull(),
    entityType: varchar('entity_type', { length: 64 }).notNull(),
    entityId: uuid('entity_id'),
    requestId: varchar('request_id', { length: 64 }).notNull(),
    ipAddress: varchar('ip_address', { length: 45 }),
    metadata: jsonb('metadata').notNull().default(sql`'{}'::jsonb`),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_audit_logs_actor_id').on(table.actorId),
    index('idx_audit_logs_entity_created').on(
      table.entityType,
      table.entityId,
      desc(table.createdAt),
    ),
  ],
);
