# 03 — Clause Rule Engine & Domain State Machines

> **Pure Domain Layer:** All state transitions and rule evaluations live in `domain/` with zero framework or database dependencies.

---

## 1. Pact Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> DRAFT: createPact()
    DRAFT --> SCANNING: scanClauses()
    SCANNING --> READY: score >= 80
    SCANNING --> DRAFT: score < 80
    READY --> DRAFT: editTerms()
    READY --> LOCKED: lockAndStake() [all signed & funded]
    LOCKED --> ACTIVE: activate() [starts_at reached or immediate]
    ACTIVE --> DISPUTED: flagCheckin()
    DISPUTED --> ACTIVE: resolveDispute() [all disputes closed, before ends_at]
    DISPUTED --> SETTLING: resolveDispute() [past ends_at]
    ACTIVE --> SETTLING: completeTerm() [ends_at reached, 0 open disputes]
    SETTLING --> SETTLED: executeLedgerPayout()
    DRAFT --> CANCELLED: cancel()
    READY --> CANCELLED: cancel()
    LOCKED --> CANCELLED: adminEmergencyCancel() / mutualCancel()
```

### 1.1 Pact Transition Table

| From | To | Actor | Guard Condition | Side-Effects |
| :--- | :--- | :--- | :--- | :--- |
| `DRAFT` | `SCANNING` | Creator | `terms_json` non-empty | Runs `ClauseScanner`, updates `pact_score` & `last_scan_findings` |
| `SCANNING` | `READY` | System | `pact_score >= 80` | Enables `lockAndStake()` |
| `SCANNING` | `DRAFT` | System | `pact_score < 80` | Blocks lock; returns findings |
| `READY` | `DRAFT` | Creator | Pact not locked | Invalidates previous scan readiness |
| `READY` | `LOCKED` | Creator / Participant | `pact_score >= 80`, all participants `ACCEPTED`, all have `USER_AVAILABLE >= stake_amount_vnd` | Freezes `terms_snapshot` (JSONB), computes `terms_hash` (SHA-256), debits `USER_AVAILABLE` -> `USER_ESCROW`, generates `pact_checkins` |
| `LOCKED` | `ACTIVE` | Scheduler / System | `now() >= starts_at` | Sends `PACT_ACTIVATED` notification |
| `ACTIVE` | `DISPUTED` | Participant | Flagged check-in belongs to another participant | Freezes accused `USER_ESCROW -> USER_DISPUTE_HOLD`, creates `disputes` row |
| `DISPUTED` | `ACTIVE` | `ARBITRATOR` / `SUPER_ADMIN` | Open disputes count becomes `0` and `now() < ends_at` | Unfreezes or penalizes escrow per verdict |
| `ACTIVE` / `DISPUTED` | `SETTLING` | Scheduler / Arbitrator | `now() >= ends_at` and `0` open disputes | Locks pact for settlement |
| `SETTLING` | `SETTLED` | System | Double-entry payout `POSTED` | Updates `participant.status`, `trust_score`, `settled_at` |
| `DRAFT` / `READY` | `CANCELLED` | Creator | No staked funds | Soft-closes pact |
| `LOCKED` | `CANCELLED` | `SUPER_ADMIN` / `ARBITRATOR` | Mutual or verdict cancellation | Refunds 100% `USER_ESCROW -> USER_AVAILABLE` |

---

## 2. Check-in, Dispute & Ledger State Machines

### 2.1 Check-in State Machine
`PENDING -> SUBMITTED` (User uploads evidence before `due_at`)  
`PENDING -> MISSED` (Scheduler detects `now() > due_at` without submission)  
`SUBMITTED -> VERIFIED` (Scheduler after 24h unflagged grace window, OR Arbitrator upholds)  
`SUBMITTED -> FLAGGED` (Peer flags evidence; creates `disputes` row)  
`FLAGGED -> VERIFIED` (`RESOLVED_UPHELD` verdict)  
`FLAGGED -> REJECTED` (`RESOLVED_PENALIZED` verdict; increments `missed_count`)

### 2.2 Dispute State Machine
`OPEN -> UNDER_REVIEW` (Arbitrator claims/opens case)  
`OPEN | UNDER_REVIEW -> RESOLVED_UPHELD` (Evidence valid; unfreeze accused escrow)  
`OPEN | UNDER_REVIEW -> RESOLVED_PENALIZED` (Fraud confirmed; forfeit accused stake, penalize Trust Score)  
`OPEN | UNDER_REVIEW -> RESOLVED_CANCELLED` (Pact voided; refund all participants)

### 2.3 Ledger Transaction State Machine
`PENDING -> POSTED` (All balanced `ledger_entries` committed)  
`PENDING -> REVERSED` (Compensating entries posted on rollback/void)

---

## 3. Clause Rule Engine Specification

### 3.1 Structured Pact Terms JSON (`terms_json`)
```json
{
  "objective": "Run 5km outdoors at least 5 times per week",
  "evidenceSpec": "Strava GPS screenshot showing date, distance >= 5.0km, and pace",
  "verificationMethod": "PEER_AND_EXIF_CHECK",
  "penaltyClause": "Missing more than 1 check-in forfeits 100% of stake to completers",
  "gracePeriodMinutes": 30,
  "timezone": "Asia/Ho_Chi_Minh"
}
```

### 3.2 Rule Evaluation Types
1. **`REGEX_FORBIDDEN`**: Flags banned/unverifiable phrases (e.g., `"tùy tâm"`, `"cố gắng hết sức"`, `"as soon as possible"`, `"unlimited"`).
2. **`KEYWORD_AMBIGUOUS`**: Flags vague terms lacking measurable thresholds (e.g., `"nhiều"`, `"đẹp"`, `"tốt"`, `"good enough"`, `"reasonable"`).
3. **`REQUIRED_METRIC`**: Ensures `objective` and `evidenceSpec` contain quantifiable numbers + units (e.g., `\d+\s*(km|phút|minutes|hours|pages|trang|%)`).
4. **`TIMEZONE_MISSING`**: Ensures `timezone` is a valid IANA timezone and `gracePeriodMinutes` is bounded (`0..180`).
5. **`ASYMMETRIC_PENALTY`**: Flags abusive or contradictory penalty language (e.g., claiming `"1000% penalty"`, `"no refund even if completed"`, `"admin cannot arbitrate"`).

### 3.3 `Pact Score` Formula
- Base score = `100`.
- For each triggered active rule $r_i$:
  - Deduct `r_i.weight` (capped so `pactScore = Math.max(0, 100 - sum(deductions))`).
- Passing threshold: **`pactScore >= 80`** AND **zero `CRITICAL` findings**.
- Each finding returns:
  `{ ruleCode, severity, weight, field, startOffset, endOffset, matchedText, messageKey, suggestedFix }`.

---

## 4. Minimum 12 Bilingual Seed Rules

| # | `code` | `rule_type` | `severity` | `weight` | Target | Pattern / Trigger (VI & EN) |
| :--- | :--- | :--- | :--- | :---: | :--- | :--- |
| 1 | `RULE_MISSING_NUMERIC_METRIC` | `REQUIRED_METRIC` | `CRITICAL` | 25 | `objective` | Must contain digit + unit (`km\|m\|h\|giờ\|phút\|min\|page\|trang\|word\|từ\|day\|ngày\|%`) |
| 2 | `RULE_MISSING_EVIDENCE_FORMAT` | `REQUIRED_METRIC` | `CRITICAL` | 25 | `evidenceSpec` | Must specify concrete proof (`ảnh\|screenshot\|video\|pdf\|link\|log\|gps\|commit`) |
| 3 | `RULE_AMBIGUOUS_EFFORT` | `KEYWORD_AMBIGUOUS` | `HIGH` | 15 | `objective` | `\b(cố gắng|hết sức|tùy tâm|tùy ý|best effort|try my best|as much as possible)\b` |
| 4 | `RULE_AMBIGUOUS_QUALITY` | `KEYWORD_AMBIGUOUS` | `HIGH` | 15 | `objective` | `\b(đẹp|tốt|chuẩn|hợp lý|good enough|reasonable|decent|clean)\b` |
| 5 | `RULE_FORBIDDEN_WAIVE_ARBITRATION` | `ASYMMETRIC_PENALTY` | `CRITICAL` | 30 | `penaltyClause` | `(không khiếu nại\|cấm tố cáo\|miễn trừ trọng tài\|no dispute\|waive arbitration)` |
| 6 | `RULE_FORBIDDEN_NO_REFUND_ON_PASS` | `ASYMMETRIC_PENALTY` | `CRITICAL` | 30 | `penaltyClause` | `(hoàn thành vẫn mất\|no refund even if completed\|forfeit regardless)` |
| 7 | `RULE_TIMEZONE_REQUIRED` | `TIMEZONE_MISSING` | `CRITICAL` | 20 | `timezone` | Must be valid `Intl.supportedValuesOf('timeZone')` |
| 8 | `RULE_VAGUE_DEADLINE` | `REGEX_FORBIDDEN` | `MEDIUM` | 10 | `objective` | `\b(sớm nhất|khi rảnh|cuối tuần|asap|whenever|soon)\b` |
| 9 | `RULE_EXCESSIVE_GRACE_PERIOD` | `ASYMMETRIC_PENALTY` | `MEDIUM` | 10 | `gracePeriodMinutes` | Value `< 0` or `> 180` minutes |
| 10 | `RULE_EVIDENCE_TOO_SHORT` | `REQUIRED_METRIC` | `MEDIUM` | 12 | `evidenceSpec` | Length `< 20` characters |
| 11 | `RULE_OBJECTIVE_TOO_SHORT` | `REQUIRED_METRIC` | `HIGH` | 15 | `objective` | Length `< 15` characters |
| 12 | `RULE_SELF_ATTESTATION_ONLY` | `KEYWORD_AMBIGUOUS` | `HIGH` | 15 | `evidenceSpec` | `\b(tự xác nhận|lời hứa|tin tưởng|self report|trust me|honor system)\b` |
