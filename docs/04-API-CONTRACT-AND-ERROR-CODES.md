# 04 — API Contract, Error Codes & OpenAPI Pipeline

> **Base URL:** `/api/v1`  
> **Contract Rule:** Backend **NEVER** returns hardcoded human-readable error messages. It returns machine-readable `error.code` + `details`, and Frontend resolves localized strings (`vi` / `en`).

---

## 1. Standard Response Envelope

### 1.1 Success Response
```json
{
  "success": true,
  "data": {},
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 42,
    "totalPages": 3,
    "requestId": "req_01J..."
  }
}
```
*(For single-resource responses, `meta` contains `{ "requestId": "req_01J..." }`.)*

### 1.2 Error Response
```json
{
  "success": false,
  "error": {
    "code": "PACT_SCORE_TOO_LOW",
    "details": {
      "currentScore": 65,
      "requiredScore": 80
    },
    "requestId": "req_01J..."
  }
}
```

---

## 2. Canonical Error Code Registry

| Error Code | HTTP | Trigger Condition | Frontend i18n Key |
| :--- | :---: | :--- | :--- |
| `AUTH_INVALID_CREDENTIALS` | `401` | Wrong email or password | `errors.auth.invalidCredentials` |
| `AUTH_TOKEN_EXPIRED` | `401` | Access token expired | `errors.auth.tokenExpired` |
| `AUTH_TOKEN_REUSE_DETECTED` | `401` | Revoked refresh token reused; family revoked | `errors.auth.tokenReuseDetected` |
| `AUTH_FORBIDDEN_ROLE` | `403` | Role lacks permission for route | `errors.auth.forbiddenRole` |
| `AUTH_FORBIDDEN_SCOPE` | `403` | Resource ownership/participant scope failed | `errors.auth.forbiddenScope` |
| `VALIDATION_FAILED` | `400` | DTO / Zod validation error (`details.fields`) | `errors.common.validationFailed` |
| `RESOURCE_NOT_FOUND` | `404` | Entity ID does not exist or soft-deleted | `errors.common.notFound` |
| `RATE_LIMIT_EXCEEDED` | `429` | Route rate limit triggered | `errors.common.rateLimitExceeded` |
| `PACT_SCORE_TOO_LOW` | `422` | `pact_score < 80` or `CRITICAL` finding on lock | `errors.pact.scoreTooLow` |
| `PACT_TERMS_MODIFIED_AFTER_SCAN` | `409` | `terms_json` changed since last scan | `errors.pact.termsModifiedAfterScan` |
| `PACT_INVALID_TRANSITION` | `409` | State machine guard rejected transition | `errors.pact.invalidTransition` |
| `PACT_PARTICIPANTS_NOT_READY` | `409` | Not all invited participants accepted | `errors.pact.participantsNotReady` |
| `LEDGER_INSUFFICIENT_FUNDS` | `422` | `USER_AVAILABLE < requiredAmountVnd` | `errors.ledger.insufficientFunds` |
| `LEDGER_IMBALANCE_DETECTED` | `500` | $\sum \text{Debit} \neq \sum \text{Credit}$ | `errors.ledger.imbalanceDetected` |
| `IDEMPOTENCY_KEY_REQUIRED` | `400` | Missing `Idempotency-Key` header on mutation | `errors.ledger.idempotencyRequired` |
| `IDEMPOTENCY_CONFLICT` | `409` | Same `Idempotency-Key` with different payload | `errors.ledger.idempotencyConflict` |
| `CHECKIN_WINDOW_EXPIRED` | `422` | Submission after `due_at` | `errors.checkin.windowExpired` |
| `CHECKIN_SELF_FLAG_FORBIDDEN` | `403` | Participant attempted to flag own check-in | `errors.checkin.selfFlagForbidden` |
| `CHECKIN_INVALID_FILE` | `400` | Unsupported MIME or size > 10MB | `errors.checkin.invalidFile` |
| `DISPUTE_ALREADY_RESOLVED` | `409` | Verdict attempted on closed dispute | `errors.dispute.alreadyResolved` |
| `DISPUTE_CONFLICT_OF_INTEREST` | `403` | Arbitrator is a participant in the pact | `errors.dispute.conflictOfInterest` |
| `DISPUTE_REASON_REQUIRED` | `400` | Missing `resolutionReason` on verdict | `errors.dispute.reasonRequired` |
| `RULE_INVALID_REGEX` | `400` | Malformed regex pattern in rule or sandbox | `errors.rule.invalidRegex` |
| `ADMIN_LAST_SUPER_ADMIN` | `409` | Cannot demote/deactivate last `SUPER_ADMIN` | `errors.admin.lastSuperAdmin` |

---

## 3. REST Endpoints by Module

### 3.1 `auth-rbac` & `users-profiles`
| Method | Path | Role | Request / Query | Response `data` |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/auth/register` | Public | `{ email, password, fullName, timezone?, locale? }` | `{ user, accessToken }` (+ Refresh Cookie) |
| `POST` | `/auth/login` | Public | `{ email, password }` | `{ user, accessToken }` (+ Refresh Cookie) |
| `POST` | `/auth/refresh` | Public (Cookie) | Refresh cookie | `{ accessToken }` (rotates cookie) |
| `POST` | `/auth/logout` | Authenticated | Refresh cookie | `{ loggedOut: true }` |
| `GET` | `/auth/sessions` | Authenticated | — | `SessionDto[]` |
| `DELETE` | `/auth/sessions/:id` | Authenticated | — | `{ revoked: true }` |
| `GET` | `/users/me` | Authenticated | — | `UserProfileDto` |
| `PATCH` | `/users/me` | Authenticated | `{ fullName?, timezone?, locale? }` | `UserProfileDto` |
| `GET` | `/admin/users` | `SUPER_ADMIN` | `?page&limit&search&role` | `UserProfileDto[]` |
| `PATCH` | `/admin/users/:id/role` | `SUPER_ADMIN` | `{ role, isActive? }` | `UserProfileDto` |

### 3.2 `clause-rules`, `clause-scanner`, `pact-templates`
| Method | Path | Role | Request / Query | Response `data` |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/clause-rules` | Authenticated | `?activeOnly=true` | `ClauseRuleDto[]` |
| `POST` | `/admin/clause-rules` | `SUPER_ADMIN` | `CreateClauseRuleDto` | `ClauseRuleDto` |
| `PATCH` | `/admin/clause-rules/:id` | `SUPER_ADMIN` | `UpdateClauseRuleDto` | `ClauseRuleDto` |
| `POST` | `/admin/clause-rules/sandbox` | `SUPER_ADMIN` | `{ rule?: CreateClauseRuleDto, termsJson }` | `ScanResultDto` |
| `POST` | `/clause-scanner/scan` | Public (Rate-limited) / Auth | `{ pactId?, termsJson }` | `{ pactScore, passed, passThreshold: 80, findings: ScanFindingDto[] }` |
| `GET` | `/templates` | Public | `?category&search` | `PactTemplateDto[]` |
| `POST` | `/admin/templates` | `SUPER_ADMIN` | `CreateTemplateDto` | `PactTemplateDto` |

### 3.3 `pacts-lifecycle` & `checkins-evidence`
| Method | Path | Role | Request / Query | Response `data` |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/pacts` | Authenticated | `?page&limit&status&type&search` | `PactSummaryDto[]` |
| `POST` | `/pacts` | Authenticated | `CreatePactDto` | `PactDetailDto` |
| `GET` | `/pacts/:id` | Participant / Arbitrator | — | `PactDetailDto` (incl. `termsSnapshot`, `termsHash`) |
| `PATCH` | `/pacts/:id` | Creator (`DRAFT`/`READY`) | `UpdatePactDto` | `PactDetailDto` |
| `POST` | `/pacts/:id/invite` | Creator | `{ emails: string[] }` | `ParticipantDto[]` |
| `POST` | `/pacts/:id/accept` | Invited User | — | `ParticipantDto` |
| `POST` | `/pacts/:id/lock` | Creator (`Idempotency-Key`) | — | `PactDetailDto` (freezes snapshot & locks escrow) |
| `POST` | `/pacts/:id/cancel` | Creator (`DRAFT`/`READY`) | — | `PactDetailDto` |
| `GET` | `/pacts/:id/checkins` | Participant / Arbitrator | `?status` | `CheckinDto[]` |
| `POST` | `/checkins/:id/upload-url` | Participant | `{ mimeType, sizeBytes }` | `{ uploadUrl, storageKey, expiresAt }` |
| `POST` | `/checkins/:id/submit` | Participant | `{ storageKey, mimeType, note? }` | `CheckinDto` |
| `POST` | `/checkins/:id/flag` | Peer Participant | `{ reason }` | `DisputeDto` |

### 3.4 `escrow-ledger`
| Method | Path | Role | Request / Query | Response `data` |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/wallet/summary` | Authenticated | — | `{ availableVnd, escrowVnd, disputeHoldVnd }` |
| `GET` | `/wallet/ledger` | Authenticated | `?page&limit&txType&from&to` | `LedgerEntryDto[]` |
| `POST` | `/wallet/topup` | Authenticated (`Idempotency-Key`) | `{ amountVnd }` | `LedgerTransactionDto` |
| `POST` | `/wallet/withdraw` | Authenticated (`Idempotency-Key`) | `{ amountVnd }` | `LedgerTransactionDto` |
| `GET` | `/admin/ledger/reconciliation` | `SUPER_ADMIN` | — | `{ balanced, totalDebitsVnd, totalCreditsVnd, systemAccounts }` |

### 3.5 `arbitration-disputes`, `notifications-inapp`, `audit-observability`
| Method | Path | Role | Request / Query | Response `data` |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/disputes/mine` | Authenticated | `?page&limit&status` | `DisputeDto[]` |
| `POST` | `/disputes/:id/rebuttal` | Participant | `{ note, storageKey? }` | `DisputeEvidenceDto` |
| `GET` | `/admin/arbitration/queue` | `ARBITRATOR` \| `SUPER_ADMIN` | `?page&limit&status&sortBy=slaDueAt` | `DisputeQueueItemDto[]` |
| `GET` | `/admin/arbitration/:id` | `ARBITRATOR` \| `SUPER_ADMIN` | — | `ArbitrationWarRoomDto` |
| `POST` | `/admin/arbitration/:id/dry-run` | `ARBITRATOR` \| `SUPER_ADMIN` | `{ verdict }` | `DryRunPayoutPreviewDto` |
| `POST` | `/admin/arbitration/:id/resolve` | `ARBITRATOR` \| `SUPER_ADMIN` (`Idempotency-Key`) | `{ verdict, resolutionReason }` | `DisputeDto` |
| `GET` | `/notifications` | Authenticated | `?page&limit&unreadOnly` | `{ items: NotificationDto[], unreadCount: number }` |
| `PATCH` | `/notifications/:id/read` | Authenticated | — | `{ read: true }` |
| `POST` | `/notifications/read-all` | Authenticated | — | `{ updatedCount: number }` |
| `GET` | `/admin/audit-logs` | `ARBITRATOR` \| `SUPER_ADMIN` | `?page&limit&actorId&entityType&from&to` | `AuditLogDto[]` |
| `GET` | `/health` | Public | — | `{ status: 'ok', db: 'up', timestamp }` |

---

## 4. OpenAPI -> TypeScript Codegen Pipeline

1. Backend `@nestjs/swagger` exports `backend/openapi.json` via `pnpm --filter backend openapi:export`.
2. Frontend generates strict TypeScript types via `pnpm --filter frontend api:codegen` (`npx openapi-typescript ../backend/openapi.json -o src/shared/api/schema.d.ts`).
3. `frontend/src/shared/api/client.ts` wraps `fetch` with `schema.d.ts` path types, automatic Access Token refresh on `401 AUTH_TOKEN_EXPIRED`, and `Idempotency-Key` UUID injection on financial mutations.
