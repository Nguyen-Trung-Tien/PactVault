import { describe, expect, it } from 'vitest';
import { DomainError } from '../../../common/exceptions/domain.error';
import { PactStateMachine } from './pact-state-machine';

describe('PactStateMachine', () => {
  it('allows valid lifecycle transitions', () => {
    expect(PactStateMachine.canTransition('DRAFT', 'SCANNING')).toBe(true);
    expect(PactStateMachine.canTransition('SCANNING', 'READY')).toBe(true);
    expect(PactStateMachine.canTransition('SCANNING', 'DRAFT')).toBe(true);
    expect(PactStateMachine.canTransition('READY', 'DRAFT')).toBe(true);
    expect(PactStateMachine.canTransition('READY', 'LOCKED')).toBe(true);
    expect(PactStateMachine.canTransition('LOCKED', 'ACTIVE')).toBe(true);
    expect(PactStateMachine.canTransition('ACTIVE', 'DISPUTED')).toBe(true);
    expect(PactStateMachine.canTransition('DISPUTED', 'ACTIVE')).toBe(true);
    expect(PactStateMachine.canTransition('DISPUTED', 'SETTLING')).toBe(true);
    expect(PactStateMachine.canTransition('ACTIVE', 'SETTLING')).toBe(true);
    expect(PactStateMachine.canTransition('SETTLING', 'SETTLED')).toBe(true);
    expect(PactStateMachine.canTransition('DRAFT', 'CANCELLED')).toBe(true);
    expect(PactStateMachine.canTransition('READY', 'CANCELLED')).toBe(true);
    expect(PactStateMachine.canTransition('LOCKED', 'CANCELLED')).toBe(true);
  });

  it('rejects skipping states with PACT_INVALID_TRANSITION', () => {
    expect(() => PactStateMachine.assertTransition('DRAFT', 'LOCKED')).toThrowError(DomainError);

    try {
      PactStateMachine.assertTransition('DRAFT', 'LOCKED');
    } catch (err) {
      expect(err).toBeInstanceOf(DomainError);
      expect((err as DomainError).code).toBe('PACT_INVALID_TRANSITION');
      expect((err as DomainError).statusCode).toBe(409);
    }
  });

  it('blocks any transitions out of terminal states SETTLED and CANCELLED', () => {
    expect(PactStateMachine.canTransition('SETTLED', 'ACTIVE')).toBe(false);
    expect(PactStateMachine.canTransition('CANCELLED', 'DRAFT')).toBe(false);
    expect(() => PactStateMachine.assertTransition('SETTLED', 'CANCELLED')).toThrowError(
      'PACT_INVALID_TRANSITION',
    );
  });
});
