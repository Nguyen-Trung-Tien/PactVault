CREATE TYPE "public"."checkin_status" AS ENUM('PENDING', 'SUBMITTED', 'VERIFIED', 'FLAGGED', 'REJECTED', 'MISSED');--> statement-breakpoint
CREATE TYPE "public"."dispute_status" AS ENUM('OPEN', 'UNDER_REVIEW', 'RESOLVED_UPHELD', 'RESOLVED_PENALIZED', 'RESOLVED_CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."ledger_account_type" AS ENUM('USER_AVAILABLE', 'USER_ESCROW', 'USER_DISPUTE_HOLD', 'SYSTEM_FAUCET_POOL', 'SYSTEM_ESCROW_HOLD', 'SYSTEM_FORFEIT_POOL', 'SYSTEM_ROUNDING_POOL');--> statement-breakpoint
CREATE TYPE "public"."ledger_entry_direction" AS ENUM('DEBIT', 'CREDIT');--> statement-breakpoint
CREATE TYPE "public"."ledger_tx_status" AS ENUM('PENDING', 'POSTED', 'REVERSED');--> statement-breakpoint
CREATE TYPE "public"."ledger_tx_type" AS ENUM('FAUCET_TOPUP', 'FAUCET_WITHDRAW', 'ESCROW_LOCK', 'DISPUTE_FREEZE', 'DISPUTE_UNFREEZE', 'SETTLEMENT_REFUND', 'SETTLEMENT_REWARD', 'SETTLEMENT_FORFEIT', 'ROUNDING_ADJUSTMENT');--> statement-breakpoint
CREATE TYPE "public"."pact_status" AS ENUM('DRAFT', 'SCANNING', 'READY', 'LOCKED', 'ACTIVE', 'DISPUTED', 'SETTLING', 'SETTLED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."pact_type" AS ENUM('SOLO', 'BILATERAL', 'GROUP');--> statement-breakpoint
CREATE TYPE "public"."participant_status" AS ENUM('INVITED', 'ACCEPTED', 'STAKED', 'COMPLETED', 'FORFEITED', 'REFUNDED');--> statement-breakpoint
CREATE TYPE "public"."rule_severity" AS ENUM('CRITICAL', 'HIGH', 'MEDIUM', 'LOW');--> statement-breakpoint
CREATE TYPE "public"."rule_type" AS ENUM('REGEX_FORBIDDEN', 'KEYWORD_AMBIGUOUS', 'REQUIRED_METRIC', 'TIMEZONE_MISSING', 'ASYMMETRIC_PENALTY');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('USER', 'ARBITRATOR', 'SUPER_ADMIN');--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" uuid,
	"actor_role" "user_role",
	"action" varchar(100) NOT NULL,
	"entity_type" varchar(64) NOT NULL,
	"entity_id" uuid,
	"request_id" varchar(64) NOT NULL,
	"ip_address" varchar(45),
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "clause_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(64) NOT NULL,
	"rule_type" "rule_type" NOT NULL,
	"severity" "rule_severity" NOT NULL,
	"weight" integer NOT NULL,
	"pattern" text NOT NULL,
	"target_field" varchar(64) NOT NULL,
	"title_vi" varchar(200) NOT NULL,
	"title_en" varchar(200) NOT NULL,
	"description_vi" text NOT NULL,
	"description_en" text NOT NULL,
	"suggestion_vi" text NOT NULL,
	"suggestion_en" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clause_rules_code_unique" UNIQUE("code"),
	CONSTRAINT "chk_clause_rules_weight" CHECK ("clause_rules"."weight" BETWEEN 1 AND 50)
);
--> statement-breakpoint
CREATE TABLE "dispute_evidences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"dispute_id" uuid NOT NULL,
	"submitted_by_user_id" uuid NOT NULL,
	"storage_key" varchar(512),
	"note" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "disputes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pact_id" uuid NOT NULL,
	"checkin_id" uuid NOT NULL,
	"raised_by_user_id" uuid NOT NULL,
	"accused_user_id" uuid NOT NULL,
	"arbitrator_id" uuid,
	"status" "dispute_status" DEFAULT 'OPEN' NOT NULL,
	"flag_reason" text NOT NULL,
	"resolution_reason" text,
	"sla_due_at" timestamp with time zone NOT NULL,
	"resolved_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "disputes_checkin_id_unique" UNIQUE("checkin_id")
);
--> statement-breakpoint
CREATE TABLE "ledger_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"account_type" "ledger_account_type" NOT NULL,
	"balance_vnd" bigint DEFAULT 0 NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_ledger_accounts_user_type" UNIQUE("user_id","account_type"),
	CONSTRAINT "chk_ledger_accounts_user_non_negative" CHECK ("ledger_accounts"."user_id" IS NULL OR "ledger_accounts"."balance_vnd" >= 0)
);
--> statement-breakpoint
CREATE TABLE "ledger_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"transaction_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"direction" "ledger_entry_direction" NOT NULL,
	"amount_vnd" bigint NOT NULL,
	"balance_after_vnd" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_ledger_entries_amount_positive" CHECK ("ledger_entries"."amount_vnd" > 0)
);
--> statement-breakpoint
CREATE TABLE "ledger_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"idempotency_key" varchar(128) NOT NULL,
	"tx_type" "ledger_tx_type" NOT NULL,
	"status" "ledger_tx_status" DEFAULT 'POSTED' NOT NULL,
	"reference_type" varchar(64) NOT NULL,
	"reference_id" uuid NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ledger_transactions_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"type" varchar(64) NOT NULL,
	"payload" jsonb NOT NULL,
	"is_read" boolean DEFAULT false NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pact_checkins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pact_id" uuid NOT NULL,
	"participant_id" uuid NOT NULL,
	"sequence_no" integer NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"status" "checkin_status" DEFAULT 'PENDING' NOT NULL,
	"evidence_storage_key" varchar(512),
	"evidence_mime_type" varchar(100),
	"evidence_note" text,
	"submitted_at" timestamp with time zone,
	"verified_at" timestamp with time zone,
	CONSTRAINT "uq_pact_checkins_participant_seq" UNIQUE("participant_id","sequence_no")
);
--> statement-breakpoint
CREATE TABLE "pact_participants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pact_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"status" "participant_status" DEFAULT 'INVITED' NOT NULL,
	"staked_amount_vnd" bigint DEFAULT 0 NOT NULL,
	"missed_count" integer DEFAULT 0 NOT NULL,
	"signed_at" timestamp with time zone,
	"staked_at" timestamp with time zone,
	"payout_amount_vnd" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "uq_pact_participants_pact_user" UNIQUE("pact_id","user_id"),
	CONSTRAINT "chk_pact_participants_staked" CHECK ("pact_participants"."staked_amount_vnd" >= 0)
);
--> statement-breakpoint
CREATE TABLE "pact_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" varchar(100) NOT NULL,
	"category" varchar(64) NOT NULL,
	"title_vi" varchar(200) NOT NULL,
	"title_en" varchar(200) NOT NULL,
	"description_vi" text NOT NULL,
	"description_en" text NOT NULL,
	"default_terms_json" jsonb NOT NULL,
	"recommended_stake_vnd" bigint NOT NULL,
	"default_frequency_hours" integer DEFAULT 24 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pact_templates_slug_unique" UNIQUE("slug"),
	CONSTRAINT "chk_pact_templates_stake" CHECK ("pact_templates"."recommended_stake_vnd" >= 10000)
);
--> statement-breakpoint
CREATE TABLE "pacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"creator_id" uuid NOT NULL,
	"template_id" uuid,
	"title" varchar(200) NOT NULL,
	"pact_type" "pact_type" NOT NULL,
	"status" "pact_status" DEFAULT 'DRAFT' NOT NULL,
	"stake_amount_vnd" bigint NOT NULL,
	"timezone" varchar(64) NOT NULL,
	"checkin_frequency_hours" integer NOT NULL,
	"max_missed_checkins" integer DEFAULT 1 NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"terms_json" jsonb NOT NULL,
	"pact_score" integer DEFAULT 0 NOT NULL,
	"last_scan_findings" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"terms_snapshot" jsonb,
	"terms_hash" char(64),
	"locked_at" timestamp with time zone,
	"settled_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_pacts_stake" CHECK ("pacts"."stake_amount_vnd" >= 10000),
	CONSTRAINT "chk_pacts_frequency" CHECK ("pacts"."checkin_frequency_hours" >= 1),
	CONSTRAINT "chk_pacts_max_missed" CHECK ("pacts"."max_missed_checkins" >= 0),
	CONSTRAINT "chk_pacts_dates" CHECK ("pacts"."ends_at" > "pacts"."starts_at"),
	CONSTRAINT "chk_pacts_score" CHECK ("pacts"."pact_score" BETWEEN 0 AND 100)
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"family_id" uuid NOT NULL,
	"refresh_token_hash" char(64) NOT NULL,
	"user_agent" varchar(512),
	"ip_address" varchar(45),
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_refresh_token_hash_unique" UNIQUE("refresh_token_hash")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" varchar(255) NOT NULL,
	"password_hash" text NOT NULL,
	"full_name" varchar(120) NOT NULL,
	"role" "user_role" DEFAULT 'USER' NOT NULL,
	"timezone" varchar(64) DEFAULT 'Asia/Ho_Chi_Minh' NOT NULL,
	"locale" varchar(5) DEFAULT 'vi' NOT NULL,
	"trust_score" integer DEFAULT 500 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email"),
	CONSTRAINT "chk_users_trust_score" CHECK ("users"."trust_score" BETWEEN 0 AND 1000)
);
--> statement-breakpoint
ALTER TABLE "dispute_evidences" ADD CONSTRAINT "dispute_evidences_dispute_id_disputes_id_fk" FOREIGN KEY ("dispute_id") REFERENCES "public"."disputes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispute_evidences" ADD CONSTRAINT "dispute_evidences_submitted_by_user_id_users_id_fk" FOREIGN KEY ("submitted_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_pact_id_pacts_id_fk" FOREIGN KEY ("pact_id") REFERENCES "public"."pacts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_checkin_id_pact_checkins_id_fk" FOREIGN KEY ("checkin_id") REFERENCES "public"."pact_checkins"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_raised_by_user_id_users_id_fk" FOREIGN KEY ("raised_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_accused_user_id_users_id_fk" FOREIGN KEY ("accused_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_arbitrator_id_users_id_fk" FOREIGN KEY ("arbitrator_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_accounts" ADD CONSTRAINT "ledger_accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_transaction_id_ledger_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."ledger_transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_account_id_ledger_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."ledger_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pact_checkins" ADD CONSTRAINT "pact_checkins_pact_id_pacts_id_fk" FOREIGN KEY ("pact_id") REFERENCES "public"."pacts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pact_checkins" ADD CONSTRAINT "pact_checkins_participant_id_pact_participants_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."pact_participants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pact_participants" ADD CONSTRAINT "pact_participants_pact_id_pacts_id_fk" FOREIGN KEY ("pact_id") REFERENCES "public"."pacts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pact_participants" ADD CONSTRAINT "pact_participants_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pacts" ADD CONSTRAINT "pacts_creator_id_users_id_fk" FOREIGN KEY ("creator_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pacts" ADD CONSTRAINT "pacts_template_id_pact_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."pact_templates"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_audit_logs_actor_id" ON "audit_logs" USING btree ("actor_id");--> statement-breakpoint
CREATE INDEX "idx_audit_logs_entity_created" ON "audit_logs" USING btree ("entity_type","entity_id","created_at" desc);--> statement-breakpoint
CREATE INDEX "idx_clause_rules_active" ON "clause_rules" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "idx_dispute_evidences_dispute_id" ON "dispute_evidences" USING btree ("dispute_id");--> statement-breakpoint
CREATE INDEX "idx_dispute_evidences_submitted_by" ON "dispute_evidences" USING btree ("submitted_by_user_id");--> statement-breakpoint
CREATE INDEX "idx_disputes_pact_id" ON "disputes" USING btree ("pact_id");--> statement-breakpoint
CREATE INDEX "idx_disputes_raised_by" ON "disputes" USING btree ("raised_by_user_id");--> statement-breakpoint
CREATE INDEX "idx_disputes_accused" ON "disputes" USING btree ("accused_user_id");--> statement-breakpoint
CREATE INDEX "idx_disputes_arbitrator" ON "disputes" USING btree ("arbitrator_id");--> statement-breakpoint
CREATE INDEX "idx_disputes_status_sla_due" ON "disputes" USING btree ("status","sla_due_at");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_ledger_accounts_system_type" ON "ledger_accounts" USING btree ("account_type") WHERE "ledger_accounts"."user_id" IS NULL;--> statement-breakpoint
CREATE INDEX "idx_ledger_accounts_user_id" ON "ledger_accounts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_ledger_entries_transaction_id" ON "ledger_entries" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "idx_ledger_entries_account_created" ON "ledger_entries" USING btree ("account_id","created_at" desc);--> statement-breakpoint
CREATE INDEX "idx_ledger_transactions_ref" ON "ledger_transactions" USING btree ("reference_type","reference_id");--> statement-breakpoint
CREATE INDEX "idx_notifications_user_id" ON "notifications" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_notifications_user_read_created" ON "notifications" USING btree ("user_id","is_read","created_at" desc);--> statement-breakpoint
CREATE INDEX "idx_pact_checkins_pact_id" ON "pact_checkins" USING btree ("pact_id");--> statement-breakpoint
CREATE INDEX "idx_pact_checkins_participant_id" ON "pact_checkins" USING btree ("participant_id");--> statement-breakpoint
CREATE INDEX "idx_pact_checkins_status_due_at" ON "pact_checkins" USING btree ("status","due_at");--> statement-breakpoint
CREATE INDEX "idx_pact_participants_pact_id" ON "pact_participants" USING btree ("pact_id");--> statement-breakpoint
CREATE INDEX "idx_pact_participants_user_id" ON "pact_participants" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_pact_templates_category_active" ON "pact_templates" USING btree ("category","is_active");--> statement-breakpoint
CREATE INDEX "idx_pacts_creator_id" ON "pacts" USING btree ("creator_id");--> statement-breakpoint
CREATE INDEX "idx_pacts_template_id" ON "pacts" USING btree ("template_id");--> statement-breakpoint
CREATE INDEX "idx_pacts_status_ends_at" ON "pacts" USING btree ("status","ends_at");--> statement-breakpoint
CREATE INDEX "idx_pacts_active" ON "pacts" USING btree ("creator_id","status") WHERE "pacts"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "idx_sessions_user_id" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_sessions_family_id" ON "sessions" USING btree ("family_id");--> statement-breakpoint
CREATE INDEX "idx_users_active_email" ON "users" USING btree ("email") WHERE "users"."deleted_at" IS NULL;