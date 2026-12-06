# 00 — Product Requirements Document (PRD) & RBAC Matrix

> **Project:** PactVault — *Smart Accountability Pact & Clause-Audited Escrow*  
> **Version:** 1.0.0 (Phase 0 Baseline)  
> **Languages:** `vi` (Default) <-> `en`  
> **Base Currency:** `VND` (stored as `bigint` integer VND; zero floating-point)

---

## 1. Product Vision & Core Value Proposition

**PactVault** is a commitment-enforcement platform where individuals, pairs, or groups create binding accountability pacts backed by simulated internal escrow stakes. Before a pact can be locked and funded, the **Clause Rule Engine** audits every clause for ambiguity, missing metrics, missing timezones, or asymmetric/abusive penalties. A pact can only be activated when its **Pact Score >= 80**.

During execution, participants submit periodic check-in evidence evaluated in the pact's authoritative IANA timezone. Completers recover 100% of their stake plus a pro-rata share of forfeited stakes from dropouts. If a peer flags an evidence submission as fraudulent, the case enters the **Arbitration Desk**, where an `ARBITRATOR` or `SUPER_ADMIN` reviews the immutable `terms_snapshot`, runs a **Dry-Run Payout Preview**, and issues a binding settlement verdict.

---

## 2. Functional Requirements (12 MVP Modules)

### Module 1: `auth-rbac`
| ID | Requirement | Priority | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| `FR-01.1` | Email + Password registration & login with Argon2id hashing | P0 | Password hashed via `argon2id` (memory >= 64MB, time >= 3). Never stored or logged in plaintext. |
| `FR-01.2` | JWT Access Token (15m) + Refresh Token Rotation (7d `HttpOnly`, `SameSite=Lax` cookie) | P0 | Refresh token is hashed (SHA-256) in `sessions`. Reuse of a revoked/rotated token revokes the entire session family (`AUTH_TOKEN_REUSE_DETECTED`). |
| `FR-01.3` | Session management (list active sessions, revoke single/all) | P1 | User can view and revoke own active sessions. |
| `FR-01.4` | Hard RBAC enforcement via NestJS Guards (`USER`, `ARBITRATOR`, `SUPER_ADMIN`) | P0 | Every non-public endpoint declares `@Roles(...)` + ownership/scope check. Default-deny if metadata missing. |

### Module 2: `users-profiles`
| ID | Requirement | Priority | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| `FR-02.1` | User profile & default IANA timezone (`Asia/Ho_Chi_Minh` default) | P0 | Validated against `Intl.supportedValuesOf('timeZone')`. |
| `FR-02.2` | Preferred locale (`vi` \| `en`) persisted on user record | P0 | Synced with frontend `NEXT_LOCALE` cookie / i18n context. |
| `FR-02.3` | Trust Score (`0–1000`, initial `500`) & completion history stats | P1 | Incremented on `SETTLED` completion; penalized on verified fraud or missed-checkin forfeit. |
| `FR-02.4` | Admin user list & role assignment (`SUPER_ADMIN` only) | P0 | Cannot demote self if last `SUPER_ADMIN`; recorded in `audit_logs`. |

### Module 3: `clause-rules` (Admin)
| ID | Requirement | Priority | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| `FR-03.1` | CRUD for Clause Rules (`REGEX_FORBIDDEN`, `KEYWORD_AMBIGUOUS`, `REQUIRED_METRIC`, `TIMEZONE_MISSING`, `ASYMMETRIC_PENALTY`) | P0 | Managed exclusively by `SUPER_ADMIN`. Bilingual `title_vi`/`title_en`, `description_vi`/`description_en`, `suggestion_vi`/`suggestion_en`. |
| `FR-03.2` | Rule severity (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`) & score weight (`1–50`) | P0 | Active rules (`is_active = true`) are evaluated deterministically by `clause-scanner`. |
| `FR-03.3` | Live Sandbox Tester | P0 | Admin can test sample clause JSON/text against draft or active rules without mutating DB state. |

### Module 4: `clause-scanner`
| ID | Requirement | Priority | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| `FR-04.1` | Real-time scan of pact terms & configuration | P0 | Returns `pactScore (0–100)`, `passThreshold (80)`, `passed (boolean)`, and array of `findings`. |
| `FR-04.2` | Exact field/character offset highlighting & 1-click `suggestedFix` | P0 | Each finding includes `ruleCode`, `severity`, `field`, `startOffset`, `endOffset`, `matchedText`, `suggestedFix`. |
| `FR-04.3` | Persist latest scan result on Pact (`DRAFT -> SCANNING -> READY`) | P0 | Pact cannot transition to `LOCKED` unless `pact_score >= 80` and `terms_json` matches last scanned hash. |

### Module 5: `pact-templates`
| ID | Requirement | Priority | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| `FR-05.1` | Categorized template library (Language Learning, Fitness, Freelance Milestone, Group Habit) | P0 | Publicly browsable in `/templates`; `SUPER_ADMIN` manages CRUD & `is_active`. |
| `FR-05.2` | One-click "Use Template" into Pact Studio | P0 | Pre-populates `terms_json`, default `checkin_frequency`, and recommended `stake_amount` (passes with score >= 85). |

### Module 6: `pacts-lifecycle`
| ID | Requirement | Priority | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| `FR-06.1` | Create Pact (`SOLO`, `BILATERAL`, `GROUP`) with stake amount (`bigint` VND), schedule, timezone, and structured clauses | P0 | `SOLO` = 1 participant; `BILATERAL` = 2; `GROUP` = 2–20. |
| `FR-06.2` | Invite participants (by email/code) & accept/sign commitment | P0 | Participant status: `INVITED -> ACCEPTED -> STAKED`. |
| `FR-06.3` | Immutable `terms_snapshot` (JSONB) + `terms_hash` (SHA-256 canonical JSON) on `LOCKED` | P0 | Once `LOCKED`, `terms_json`, `stake_amount`, `timezone`, and `schedule` are immutable. |
| `FR-06.4` | Strict Domain State Machine (`DRAFT -> SCANNING -> READY -> LOCKED -> ACTIVE -> DISPUTED -> SETTLING -> SETTLED / CANCELLED`) | P0 | Invalid transitions throw `PACT_INVALID_TRANSITION` (HTTP 409). |

### Module 7: `escrow-ledger`
| ID | Requirement | Priority | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| `FR-07.1` | Double-Entry Ledger (`ledger_accounts`, `ledger_transactions`, `ledger_entries`) | P0 | Every transaction strictly satisfies $\sum \text{DEBIT} = \sum \text{CREDIT}$ inside a single PostgreSQL `SERIALIZABLE` / `READ COMMITTED` + `SELECT ... FOR UPDATE` transaction. |
| `FR-07.2` | Simulated Wallet Top-up (`SYSTEM_FAUCET_POOL -> USER_AVAILABLE`) & Simulated Withdrawal (`USER_AVAILABLE -> SYSTEM_FAUCET_POOL`) | P0 | Protected by `Idempotency-Key` header (`UNIQUE` constraint). |
| `FR-07.3` | Stake Lock (`USER_AVAILABLE -> USER_ESCROW` + `SYSTEM_ESCROW_HOLD` tracking), Dispute Freeze (`USER_ESCROW -> USER_DISPUTE_HOLD`), Settlement Payout & Rounding | P0 | Integer division remainder routed to `SYSTEM_ROUNDING_POOL`. Zero `float` math. |
| `FR-07.4` | System Ledger Reconciliation endpoint (`SUPER_ADMIN`) | P0 | Verifies $\sum \text{DEBIT} = \sum \text{CREDIT}$ globally and per-transaction; flags any discrepancy. |

### Module 8: `checkins-evidence`
| ID | Requirement | Priority | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| `FR-08.1` | Generate scheduled `pact_checkins` windows in the Pact's IANA timezone | P0 | Each window has `due_at` (UTC `timestamptz`) computed accurately across DST/timezone boundaries. |
| `FR-08.2` | Evidence Upload via Storage Adapter (Presigned URL for S3/MinIO or signed local disk stream) | P0 | Strict MIME allowlist (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`), max 10MB. |
| `FR-08.3` | Submit Check-in (`PENDING -> SUBMITTED`) before `due_at` | P0 | Late submission rejected with `CHECKIN_WINDOW_EXPIRED`. |
| `FR-08.4` | Peer Flagging (`SUBMITTED -> FLAGGED`) by another participant | P0 | User cannot flag own check-in (`CHECKIN_SELF_FLAG_FORBIDDEN`). Creates a `disputes` record and freezes the flagged participant's escrow (`USER_DISPUTE_HOLD`). |

### Module 9: `arbitration-disputes`
| ID | Requirement | Priority | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| `FR-09.1` | SLA-ordered Arbitration Queue (`OPEN`, `UNDER_REVIEW`) with SLA deadline (`48h` default) | P0 | Accessible only to `ARBITRATOR` and `SUPER_ADMIN`. |
| `FR-09.2` | Counter-argument & rebuttal evidence submission by disputed parties | P0 | Both flagger and flagged user can attach `dispute_evidences` while `OPEN` or `UNDER_REVIEW`. |
| `FR-09.3` | **Dry-Run Payout Preview** | P0 | Simulates exact VND payouts per participant & rounding pool for a candidate verdict (`RESOLVED_UPHELD`, `RESOLVED_PENALIZED`, `RESOLVED_CANCELLED`) without writing to DB. |
| `FR-09.4` | Binding Verdict execution with mandatory `resolution_reason` | P0 | Atomically updates Dispute, Check-in, Pact state, Ledger entries, Trust Scores, Notifications, and `audit_logs`. |

### Module 10: `settlement-scheduler`
| ID | Requirement | Priority | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| `FR-10.1` | Periodic Cron (`@nestjs/schedule` + PostgreSQL `pg_try_advisory_lock`, swappable with BullMQ) | P0 | Prevents duplicate execution across multiple instances. |
| `FR-10.2` | Auto-mark overdue `PENDING` check-ins as `MISSED` | P0 | Updates participant failure count and triggers forfeit/settlement if threshold breached. |
| `FR-10.3` | Auto-verify unflagged `SUBMITTED` check-ins after peer-challenge grace window (24h) | P0 | Transitions `SUBMITTED -> VERIFIED`. |
| `FR-10.4` | Auto-settle `ACTIVE` pacts past `ends_at` with zero open disputes | P0 | Transitions `ACTIVE -> SETTLING -> SETTLED` and executes Double-Entry payout. |

### Module 11: `notifications-inapp`
| ID | Requirement | Priority | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| `FR-11.1` | In-app notification feed (check-in due soon, peer flagged, dispute verdict, wallet credit/debit) | P0 | Stores `type`, `payload` (JSONB for i18n rendering), `is_read`, `created_at`. |
| `FR-11.2` | Unread count badge, mark single read, mark all read | P0 | Polled/invalidated via TanStack Query (`refetchInterval` 30s or on mutation). |

### Module 12: `audit-observability`
| ID | Requirement | Priority | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| `FR-12.1` | Append-only `audit_logs` table (no `UPDATE`/`DELETE` at app or DB role level) | P0 | Logs auth events, rule changes, pact locks, disputes, verdicts, ledger adjustments, role changes with `actor_id`, `action`, `entity_type`, `entity_id`, `request_id`, `metadata`. |
| `FR-12.2` | Pino structured JSON logging with `requestId` correlation | P0 | Sensitive fields (`password`, `token`, `cookie`, `secret`) redacted automatically. |
| `FR-12.3` | `/api/v1/health` endpoint | P0 | Checks PostgreSQL connectivity (`SELECT 1`) and returns `{ status: 'ok', db: 'up', timestamp }`. |

---

## 3. Non-Functional Requirements (NFR)

| Category | Target / Standard | Verification Method |
| :--- | :--- | :--- |
| **Performance** | P95 Read API `< 200ms`; P95 Write/Ledger Transaction `< 500ms` | Pino response-time histogram + Vitest benchmark |
| **Security** | OWASP Top 10: Argon2id, Helmet, strict CORS, Rate Limiting, IDOR Guards, Zod `.env` boot check, `Idempotency-Key` | Integration tests + `qa-security-audit` checklist |
| **Financial Integrity** | Zero `float`/`double`; $\sum \text{Debit} = \sum \text{Credit}$ invariant; `FOR UPDATE` row locking | Concurrent escrow Vitest integration suite |
| **Responsive & Layout** | `360px` to `2560px`; zero horizontal overflow; zero double vertical scroll | Playwright/manual viewport audit (`360px`, `768px`, `1280px`, `2560px`) |
| **Accessibility** | WCAG 2.1 AA contrast (`>= 4.5:1`), keyboard navigation, focus rings, `prefers-reduced-motion` | `aria-*` attributes + keyboard tab audit |
| **i18n** | 100% `vi` <-> `en` key parity; locale-aware VND & date formatting (`Intl`) | Automated `i18n-check` CI script |

---

## 4. RBAC Matrix & Backend Scope Checks

### 4.1 Role Hierarchy & Permissions

| Resource / Action | `USER` | `ARBITRATOR` | `SUPER_ADMIN` | Backend Scope Check (`Guards`) |
| :--- | :---: | :---: | :---: | :--- |
| **Auth & Own Sessions** | Own only | Own only | Own only | `session.userId === currentUser.id` |
| **Profile & Trust Score** | Read/Update own | Read/Update own | Read all / Update role | `targetUserId === currentUser.id` (unless `SUPER_ADMIN`) |
| **Clause Rules (Read Active)** | Read active | Read active | Read all | Public/Authenticated read of `is_active = true` |
| **Clause Rules (CRUD & Sandbox)** | Deny | Deny | Allow | `@Roles('SUPER_ADMIN')` |
| **Clause Scanner (`/scan`)** | Allow | Allow | Allow | Authenticated; if `pactId` passed, must be creator/participant |
| **Pact Templates (Read)** | Allow | Allow | Allow | Active templates only for non-admin |
| **Pact Templates (CRUD)** | Deny | Deny | Allow | `@Roles('SUPER_ADMIN')` |
| **Pact (Create / Edit Draft)** | Allow | Allow | Allow | `pact.creatorId === currentUser.id` and `status in [DRAFT, SCANNING, READY]` |
| **Pact (View / Check-in / Flag)** | Participant only | Assigned/Disputed | All | `isParticipant(pactId, currentUser.id)` or `ARBITRATOR` on disputed pact |
| **Wallet & Ledger (Personal)** | Own only | Own only | Own + All | `account.userId === currentUser.id` |
| **System Ledger Reconciliation** | Deny | Deny | Allow | `@Roles('SUPER_ADMIN')` |
| **Dispute (Create / Rebuttal)** | Participant only | Deny | Deny | Must be participant in `pactId`; cannot flag own check-in |
| **Arbitration Queue & Verdict** | Deny | Allow | Allow | `@Roles('ARBITRATOR', 'SUPER_ADMIN')`; Arbitrator **cannot** arbitrate a pact they participate in (`CONFLICT_OF_INTEREST`) |
| **Notifications** | Own only | Own only | Own only | `notification.userId === currentUser.id` |
| **Audit Logs** | Deny | Dispute-related | All | `@Roles('ARBITRATOR', 'SUPER_ADMIN')` (filtered scope for `ARBITRATOR`) |

### 4.2 Frontend `RoleGate` Rule
- `<RoleGate allowedRoles={['ARBITRATOR', 'SUPER_ADMIN']}>` hides unauthorized navigation items and action buttons for UX clarity.
- **Security invariant:** Frontend `RoleGate` is **never** a security boundary. Every endpoint enforces `@UseGuards(JwtAuthGuard, RolesGuard, ScopeGuard)` on the Backend.
