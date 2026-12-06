export const ERROR_CODE_TO_I18N_KEY: Record<string, string> = {
  AUTH_INVALID_CREDENTIALS: 'errors.auth.invalidCredentials',
  AUTH_TOKEN_EXPIRED: 'errors.auth.tokenExpired',
  AUTH_TOKEN_REUSE_DETECTED: 'errors.auth.tokenReuseDetected',
  AUTH_FORBIDDEN_ROLE: 'errors.auth.forbiddenRole',
  AUTH_FORBIDDEN_SCOPE: 'errors.auth.forbiddenScope',
  VALIDATION_FAILED: 'errors.common.validationFailed',
  RESOURCE_NOT_FOUND: 'errors.common.notFound',
  RATE_LIMIT_EXCEEDED: 'errors.common.rateLimitExceeded',
  PACT_SCORE_TOO_LOW: 'errors.pact.scoreTooLow',
  PACT_TERMS_MODIFIED_AFTER_SCAN: 'errors.pact.termsModifiedAfterScan',
  PACT_INVALID_TRANSITION: 'errors.pact.invalidTransition',
  PACT_PARTICIPANTS_NOT_READY: 'errors.pact.participantsNotReady',
  LEDGER_INSUFFICIENT_FUNDS: 'errors.ledger.insufficientFunds',
  LEDGER_IMBALANCE_DETECTED: 'errors.ledger.imbalanceDetected',
  IDEMPOTENCY_KEY_REQUIRED: 'errors.ledger.idempotencyRequired',
  IDEMPOTENCY_CONFLICT: 'errors.ledger.idempotencyConflict',
  CHECKIN_WINDOW_EXPIRED: 'errors.checkin.windowExpired',
  CHECKIN_SELF_FLAG_FORBIDDEN: 'errors.checkin.selfFlagForbidden',
  CHECKIN_INVALID_FILE: 'errors.checkin.invalidFile',
  DISPUTE_ALREADY_RESOLVED: 'errors.dispute.alreadyResolved',
  DISPUTE_CONFLICT_OF_INTEREST: 'errors.dispute.conflictOfInterest',
  DISPUTE_REASON_REQUIRED: 'errors.dispute.reasonRequired',
  RULE_INVALID_REGEX: 'errors.rule.invalidRegex',
  ADMIN_LAST_SUPER_ADMIN: 'errors.admin.lastSuperAdmin',
};

export function resolveErrorI18nKey(code?: string | null): string {
  if (!code) {
    return 'errors.common.unknown';
  }
  return ERROR_CODE_TO_I18N_KEY[code] ?? 'errors.common.unknown';
}
