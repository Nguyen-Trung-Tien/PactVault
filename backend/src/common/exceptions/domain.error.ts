export type DomainErrorCode =
  | 'AUTH_INVALID_CREDENTIALS'
  | 'AUTH_TOKEN_EXPIRED'
  | 'AUTH_TOKEN_REUSE_DETECTED'
  | 'AUTH_FORBIDDEN_ROLE'
  | 'AUTH_FORBIDDEN_SCOPE'
  | 'VALIDATION_FAILED'
  | 'RESOURCE_NOT_FOUND'
  | 'RATE_LIMIT_EXCEEDED'
  | 'PACT_SCORE_TOO_LOW'
  | 'PACT_TERMS_MODIFIED_AFTER_SCAN'
  | 'PACT_INVALID_TRANSITION'
  | 'PACT_PARTICIPANTS_NOT_READY'
  | 'LEDGER_INSUFFICIENT_FUNDS'
  | 'LEDGER_IMBALANCE_DETECTED'
  | 'IDEMPOTENCY_KEY_REQUIRED'
  | 'IDEMPOTENCY_CONFLICT'
  | 'CHECKIN_WINDOW_EXPIRED'
  | 'CHECKIN_SELF_FLAG_FORBIDDEN'
  | 'CHECKIN_INVALID_FILE'
  | 'DISPUTE_ALREADY_RESOLVED'
  | 'DISPUTE_CONFLICT_OF_INTEREST'
  | 'DISPUTE_REASON_REQUIRED'
  | 'RULE_INVALID_REGEX'
  | 'ADMIN_LAST_SUPER_ADMIN';

export class DomainError extends Error {
  public readonly code: DomainErrorCode;
  public readonly statusCode: number;
  public readonly details: Record<string, unknown>;

  constructor(
    code: DomainErrorCode,
    statusCode: number,
    details: Record<string, unknown> = {},
  ) {
    super(code);
    this.name = 'DomainError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}
