import { HttpException, type HttpStatus } from '@nestjs/common';

export type ErrorCode =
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
  | 'ADMIN_LAST_SUPER_ADMIN'
  | 'SERVICE_UNAVAILABLE'
  | 'INTERNAL_SERVER_ERROR';

export class AppException extends HttpException {
  public readonly code: ErrorCode;
  public readonly details: Record<string, unknown>;

  constructor(
    code: ErrorCode,
    statusCode: HttpStatus,
    details: Record<string, unknown> = {},
  ) {
    super({ code, details }, statusCode);
    this.code = code;
    this.details = details;
  }
}
