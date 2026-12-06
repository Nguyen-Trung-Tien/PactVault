# 02 — Database ERD & Double-Entry Escrow Ledger

> **DBMS:** PostgreSQL 16+ (`localhost:5433`, db `pactvault_dev`, configured strictly via `.env`)  
> **ORM:** Drizzle ORM (`drizzle-orm/node-postgres`)  
> **Monetary Type:** `bigint` (integer VND, e.g., `500000` = 500.000 ₫). **NEVER** use `float`, `real`, or `double precision`.  
> **Timestamps:** `timestamptz` stored in UTC.

---

## 1. Entity-Relationship Diagram (Mermaid)

```mermaid
erDiagram
    users ||--o{ sessions : "has"
    users ||--o{ ledger_accounts : "owns"
    users ||--o{ pacts : "creates"
    users ||--o{ pact_participants : "joins"
    users ||--o{ notifications : "receives"
    users ||--o{ audit_logs : "performs"

    pact_templates ||--o{ pacts : "seeds"
    pacts ||--o{ pact_participants : "contains"
    pacts ||--o{ pact_checkins : "schedules"
    pacts ||--o{ disputes : "has"

    pact_participants ||--o{ pact_checkins : "submits"
    pact_checkins ||--o| disputes : "flagged_in"
    disputes ||--o{ dispute_evidences : "collects"

    ledger_transactions ||--o{ ledger_entries : "balances"
    ledger_accounts ||--o{ ledger_entries : "records"
```

---

## 2. PostgreSQL Enums

```sql
CREATE TYPE user_role AS ENUM ('USER', 'ARBITRATOR', 'SUPER_ADMIN');
CREATE TYPE pact_type AS ENUM ('SOLO', 'BILATERAL', 'GROUP');
CREATE TYPE pact_status AS ENUM ('DRAFT', 'SCANNING', 'READY', 'LOCKED', 'ACTIVE', 'DISPUTED', 'SETTLING', 'SETTLED', 'CANCELLED');
CREATE TYPE participant_status AS ENUM ('INVITED', 'ACCEPTED', 'STAKED', 'COMPLETED', 'FORFEITED', 'REFUNDED');
CREATE TYPE checkin_status AS ENUM ('PENDING', 'SUBMITTED', 'VERIFIED', 'FLAGGED', 'REJECTED', 'MISSED');
CREATE TYPE dispute_status AS ENUM ('OPEN', 'UNDER_REVIEW', 'RESOLVED_UPHELD', 'RESOLVED_PENALIZED', 'RESOLVED_CANCELLED');
CREATE TYPE rule_type AS ENUM ('REGEX_FORBIDDEN', 'KEYWORD_AMBIGUOUS', 'REQUIRED_METRIC', 'TIMEZONE_MISSING', 'ASYMMETRIC_PENALTY');
CREATE TYPE rule_severity AS ENUM ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW');
CREATE TYPE ledger_account_type AS ENUM ('USER_AVAILABLE', 'USER_ESCROW', 'USER_DISPUTE_HOLD', 'SYSTEM_FAUCET_POOL', 'SYSTEM_ESCROW_HOLD', 'SYSTEM_FORFEIT_POOL', 'SYSTEM_ROUNDING_POOL');
CREATE TYPE ledger_tx_type AS ENUM ('FAUCET_TOPUP', 'FAUCET_WITHDRAW', 'ESCROW_LOCK', 'DISPUTE_FREEZE', 'DISPUTE_UNFREEZE', 'SETTLEMENT_REFUND', 'SETTLEMENT_REWARD', 'SETTLEMENT_FORFEIT', 'ROUNDING_ADJUSTMENT');
CREATE TYPE ledger_tx_status AS ENUM ('PENDING', 'POSTED', 'REVERSED');
CREATE TYPE ledger_entry_direction AS ENUM ('DEBIT', 'CREDIT');
```

---

## 3. Core Table Specifications (14 Tables)

### 3.1 `users`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PK, DEFAULT gen_random_uuid()` | |
| `email` | `varchar(255)` | `NOT NULL, UNIQUE` | Lowercased & trimmed |
| `password_hash` | `text` | `NOT NULL` | Argon2id |
| `full_name` | `varchar(120)` | `NOT NULL` | |
| `role` | `user_role` | `NOT NULL, DEFAULT 'USER'` | |
| `timezone` | `varchar(64)` | `NOT NULL, DEFAULT 'Asia/Ho_Chi_Minh'` | Validated IANA zone |
| `locale` | `varchar(5)` | `NOT NULL, DEFAULT 'vi'` | `'vi'` \| `'en'` |
| `trust_score` | `integer` | `NOT NULL, DEFAULT 500, CHECK (trust_score BETWEEN 0 AND 1000)` | |
| `is_active` | `boolean` | `NOT NULL, DEFAULT true` | |
| `deleted_at` | `timestamptz` | `NULL` | Soft delete |
| `created_at` | `timestamptz` | `NOT NULL, DEFAULT now()` | |
| `updated_at` | `timestamptz` | `NOT NULL, DEFAULT now()` | |

### 3.2 `sessions`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PK` | |
| `user_id` | `uuid` | `FK -> users(id) ON DELETE CASCADE` | |
| `family_id` | `uuid` | `NOT NULL` | Rotation family for reuse detection |
| `refresh_token_hash` | `char(64)` | `NOT NULL, UNIQUE` | SHA-256 of refresh token |
| `user_agent` | `varchar(512)` | `NULL` | |
| `ip_address` | `varchar(45)` | `NULL` | |
| `expires_at` | `timestamptz` | `NOT NULL` | |
| `revoked_at` | `timestamptz` | `NULL` | |
| `created_at` | `timestamptz` | `NOT NULL, DEFAULT now()` | |

### 3.3 `clause_rules`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PK` | |
| `code` | `varchar(64)` | `NOT NULL, UNIQUE` | e.g., `RULE_FORBIDDEN_ABSOLUTE` |
| `rule_type` | `rule_type` | `NOT NULL` | |
| `severity` | `rule_severity` | `NOT NULL` | |
| `weight` | `integer` | `NOT NULL, CHECK (weight BETWEEN 1 AND 50)` | Score deduction weight |
| `pattern` | `text` | `NOT NULL` | Regex / keyword list / JSON spec |
| `target_field` | `varchar(64)` | `NOT NULL` | `objective`, `evidenceSpec`, `penaltyClause`, `timezone`, `*` |
| `title_vi` / `title_en` | `varchar(200)` | `NOT NULL` | |
| `description_vi` / `description_en` | `text` | `NOT NULL` | |
| `suggestion_vi` / `suggestion_en` | `text` | `NOT NULL` | Template for 1-click fix |
| `is_active` | `boolean` | `NOT NULL, DEFAULT true` | |
| `version` | `integer` | `NOT NULL, DEFAULT 1` | |
| `created_at` / `updated_at` | `timestamptz` | `NOT NULL, DEFAULT now()` | |

### 3.4 `pact_templates`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PK` | |
| `slug` | `varchar(100)` | `NOT NULL, UNIQUE` | |
| `category` | `varchar(64)` | `NOT NULL` | `LEARNING`, `FITNESS`, `FREELANCE`, `HABIT` |
| `title_vi` / `title_en` | `varchar(200)` | `NOT NULL` | |
| `description_vi` / `description_en` | `text` | `NOT NULL` | |
| `default_terms_json` | `jsonb` | `NOT NULL` | Structured clauses |
| `recommended_stake_vnd` | `bigint` | `NOT NULL, CHECK (recommended_stake_vnd >= 10000)` | |
| `default_frequency_hours` | `integer` | `NOT NULL, DEFAULT 24` | |
| `is_active` | `boolean` | `NOT NULL, DEFAULT true` | |
| `created_at` / `updated_at` | `timestamptz` | `NOT NULL, DEFAULT now()` | |

### 3.5 `pacts`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PK` | |
| `creator_id` | `uuid` | `FK -> users(id) ON DELETE RESTRICT` | |
| `template_id` | `uuid` | `FK -> pact_templates(id) ON DELETE SET NULL, NULL` | |
| `title` | `varchar(200)` | `NOT NULL` | |
| `pact_type` | `pact_type` | `NOT NULL` | `SOLO`, `BILATERAL`, `GROUP` |
| `status` | `pact_status` | `NOT NULL, DEFAULT 'DRAFT'` | |
| `stake_amount_vnd` | `bigint` | `NOT NULL, CHECK (stake_amount_vnd >= 10000)` | Per-participant stake |
| `timezone` | `varchar(64)` | `NOT NULL` | Authoritative IANA zone |
| `checkin_frequency_hours` | `integer` | `NOT NULL, CHECK (checkin_frequency_hours >= 1)` | |
| `max_missed_checkins` | `integer` | `NOT NULL, DEFAULT 1, CHECK (max_missed_checkins >= 0)` | |
| `starts_at` | `timestamptz` | `NOT NULL` | |
| `ends_at` | `timestamptz` | `NOT NULL, CHECK (ends_at > starts_at)` | |
| `terms_json` | `jsonb` | `NOT NULL` | Editable while `DRAFT`/`SCANNING`/`READY` |
| `pact_score` | `integer` | `NOT NULL, DEFAULT 0, CHECK (pact_score BETWEEN 0 AND 100)` | |
| `last_scan_findings` | `jsonb` | `NOT NULL, DEFAULT '[]'::jsonb` | |
| `terms_snapshot` | `jsonb` | `NULL` | Frozen on `LOCKED` |
| `terms_hash` | `char(64)` | `NULL` | SHA-256 of canonical `terms_snapshot` |
| `locked_at` | `timestamptz` | `NULL` | |
| `settled_at` | `timestamptz` | `NULL` | |
| `version` | `integer` | `NOT NULL, DEFAULT 1` | Optimistic lock |
| `deleted_at` | `timestamptz` | `NULL` | |
| `created_at` / `updated_at` | `timestamptz` | `NOT NULL, DEFAULT now()` | |

### 3.6 `pact_participants`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PK` | |
| `pact_id` | `uuid` | `FK -> pacts(id) ON DELETE CASCADE` | |
| `user_id` | `uuid` | `FK -> users(id) ON DELETE RESTRICT` | |
| `status` | `participant_status` | `NOT NULL, DEFAULT 'INVITED'` | |
| `staked_amount_vnd` | `bigint` | `NOT NULL, DEFAULT 0, CHECK (staked_amount_vnd >= 0)` | |
| `missed_count` | `integer` | `NOT NULL, DEFAULT 0` | |
| `signed_at` | `timestamptz` | `NULL` | |
| `staked_at` | `timestamptz` | `NULL` | |
| `payout_amount_vnd` | `bigint` | `NOT NULL, DEFAULT 0` | |
| `UNIQUE(pact_id, user_id)` | | | |

### 3.7 `pact_checkins`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PK` | |
| `pact_id` | `uuid` | `FK -> pacts(id) ON DELETE CASCADE` | |
| `participant_id` | `uuid` | `FK -> pact_participants(id) ON DELETE CASCADE` | |
| `sequence_no` | `integer` | `NOT NULL` | `1..N` |
| `due_at` | `timestamptz` | `NOT NULL` | |
| `status` | `checkin_status` | `NOT NULL, DEFAULT 'PENDING'` | |
| `evidence_storage_key` | `varchar(512)` | `NULL` | Storage adapter key |
| `evidence_mime_type` | `varchar(100)` | `NULL` | |
| `evidence_note` | `text` | `NULL` | |
| `submitted_at` | `timestamptz` | `NULL` | |
| `verified_at` | `timestamptz` | `NULL` | |
| `UNIQUE(participant_id, sequence_no)` | | | |

### 3.8 `disputes` & 3.9 `dispute_evidences`
**`disputes`**:
- `id (uuid PK)`, `pact_id (FK -> pacts ON DELETE RESTRICT)`, `checkin_id (FK -> pact_checkins ON DELETE RESTRICT, UNIQUE)`, `raised_by_user_id (FK -> users ON DELETE RESTRICT)`, `accused_user_id (FK -> users ON DELETE RESTRICT)`, `arbitrator_id (FK -> users ON DELETE RESTRICT, NULL)`, `status (dispute_status DEFAULT 'OPEN')`, `flag_reason (text NOT NULL)`, `resolution_reason (text NULL)`, `sla_due_at (timestamptz NOT NULL)`, `resolved_at (timestamptz NULL)`, `version (integer DEFAULT 1)`, `created_at`, `updated_at`.

**`dispute_evidences`**:
- `id (uuid PK)`, `dispute_id (FK -> disputes ON DELETE CASCADE)`, `submitted_by_user_id (FK -> users ON DELETE RESTRICT)`, `storage_key (varchar(512) NULL)`, `note (text NOT NULL)`, `created_at (timestamptz)`.

### 3.10 `ledger_accounts`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PK` | |
| `user_id` | `uuid` | `FK -> users(id) ON DELETE RESTRICT, NULL` | `NULL` for `SYSTEM_*` accounts |
| `account_type` | `ledger_account_type` | `NOT NULL` | |
| `balance_vnd` | `bigint` | `NOT NULL, DEFAULT 0` | `CHECK (balance_vnd >= 0)` for `USER_*` accounts |
| `version` | `integer` | `NOT NULL, DEFAULT 1` | Optimistic lock |
| `created_at` / `updated_at` | `timestamptz` | `NOT NULL, DEFAULT now()` | |
| `UNIQUE(user_id, account_type)` | | | Partial unique index for `user_id IS NULL` on `account_type` |

### 3.11 `ledger_transactions` & 3.12 `ledger_entries`
**`ledger_transactions`**:
- `id (uuid PK)`, `idempotency_key (varchar(128) NOT NULL UNIQUE)`, `tx_type (ledger_tx_type NOT NULL)`, `status (ledger_tx_status NOT NULL DEFAULT 'POSTED')`, `reference_type (varchar(64) NOT NULL)`, `reference_id (uuid NOT NULL)`, `metadata (jsonb DEFAULT '{}')`, `created_at (timestamptz NOT NULL DEFAULT now())`.

**`ledger_entries`**:
- `id (uuid PK)`, `transaction_id (FK -> ledger_transactions(id) ON DELETE RESTRICT)`, `account_id (FK -> ledger_accounts(id) ON DELETE RESTRICT)`, `direction (ledger_entry_direction NOT NULL)`, `amount_vnd (bigint NOT NULL CHECK (amount_vnd > 0))`, `balance_after_vnd (bigint NOT NULL)`, `created_at (timestamptz NOT NULL DEFAULT now())`.

### 3.13 `notifications` & 3.14 `audit_logs`
**`notifications`**:
- `id (uuid PK)`, `user_id (FK -> users ON DELETE CASCADE)`, `type (varchar(64) NOT NULL)`, `payload (jsonb NOT NULL)`, `is_read (boolean NOT NULL DEFAULT false)`, `read_at (timestamptz NULL)`, `created_at (timestamptz NOT NULL DEFAULT now())`.

**`audit_logs`** *(Append-Only — zero UPDATE/DELETE)*:
- `id (uuid PK)`, `actor_id (uuid NULL)`, `actor_role (user_role NULL)`, `action (varchar(100) NOT NULL)`, `entity_type (varchar(64) NOT NULL)`, `entity_id (uuid NULL)`, `request_id (varchar(64) NOT NULL)`, `ip_address (varchar(45) NULL)`, `metadata (jsonb NOT NULL DEFAULT '{}')`, `created_at (timestamptz NOT NULL DEFAULT now())`.

---

## 4. Double-Entry Ledger Mechanics & Concurrency Safety

1. **Zero-Sum Invariant:** Every `ledger_transaction` MUST produce $\sum \text{DEBIT}(\text{amount\_vnd}) = \sum \text{CREDIT}(\text{amount\_vnd})$.
2. **Deadlock-Free Locking:** Before mutating balances, the Ledger Service sorts all involved `ledger_accounts.id` ascending and executes `SELECT * FROM ledger_accounts WHERE id = ANY($1) ORDER BY id ASC FOR UPDATE`.
3. **Idempotency:** Every mutating financial request requires an `Idempotency-Key` header. If the key already exists in `ledger_transactions`, return the stored result (or `IDEMPOTENCY_CONFLICT` if payload differs).
4. **Integer Division Rounding (`SYSTEM_ROUNDING_POOL`):**
   - Example: Forfeited pool = `100,000` VND, 3 completers.
   - `share = Math.floor(100000 / 3) = 33333` VND per completer (`99,999` VND total).
   - `remainder = 100000 - (33333 * 3) = 1` VND -> credited to `SYSTEM_ROUNDING_POOL`.
   - Total debited = `100,000`, total credited = `33333 * 3 + 1 = 100,000`.

---

## 5. Indexing, Migration & Seed Strategy

- **Mandatory Indexes:**
  - All Foreign Keys indexed explicitly.
  - Composite indexes: `pacts(status, ends_at)`, `pact_checkins(status, due_at)`, `disputes(status, sla_due_at)`, `ledger_entries(account_id, created_at DESC)`, `notifications(user_id, is_read, created_at DESC)`, `audit_logs(entity_type, entity_id, created_at DESC)`.
  - Partial indexes: `CREATE INDEX idx_users_active_email ON users(email) WHERE deleted_at IS NULL;` and `CREATE INDEX idx_pacts_active ON pacts(creator_id, status) WHERE deleted_at IS NULL;`.
- **Migrations:** Append-only SQL files generated via `drizzle-kit generate`. Never edit or delete applied migrations.
- **Idempotent Seed (`seed.ts`):** Uses `ON CONFLICT DO NOTHING` to seed:
  - System ledger accounts (`SYSTEM_FAUCET_POOL`, `SYSTEM_ESCROW_HOLD`, `SYSTEM_FORFEIT_POOL`, `SYSTEM_ROUNDING_POOL`).
  - 3 default accounts (`SUPER_ADMIN`, `ARBITRATOR`, `USER`) with initial `USER_AVAILABLE` test balance.
  - 12 bilingual `clause_rules` and 4 `pact_templates`.
