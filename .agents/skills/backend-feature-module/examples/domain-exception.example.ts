// Example Domain Exception (Error-Code-Only)
export class PactDomainException extends Error {
  constructor(
    public readonly code: 'PACT_SCORE_TOO_LOW' | 'PACT_INVALID_TRANSITION',
    public readonly details: Record<string, unknown> = {},
  ) {
    super(code);
  }
}
