import { DomainError } from '../../../common/exceptions/domain.error';

export type PactStatus =
  | 'DRAFT'
  | 'SCANNING'
  | 'READY'
  | 'LOCKED'
  | 'ACTIVE'
  | 'DISPUTED'
  | 'SETTLING'
  | 'SETTLED'
  | 'CANCELLED';

export type PactType = 'SOLO' | 'BILATERAL' | 'GROUP';

export type ParticipantStatus =
  | 'INVITED'
  | 'ACCEPTED'
  | 'STAKED'
  | 'COMPLETED'
  | 'FORFEITED'
  | 'REFUNDED';

const PACT_TRANSITIONS: Record<PactStatus, readonly PactStatus[]> = {
  DRAFT: ['SCANNING', 'CANCELLED'],
  SCANNING: ['READY', 'DRAFT'],
  READY: ['DRAFT', 'LOCKED', 'CANCELLED'],
  LOCKED: ['ACTIVE', 'CANCELLED'],
  ACTIVE: ['DISPUTED', 'SETTLING'],
  DISPUTED: ['ACTIVE', 'SETTLING'],
  SETTLING: ['SETTLED'],
  SETTLED: [],
  CANCELLED: [],
};

export class PactStateMachine {
  public static canTransition(from: PactStatus, to: PactStatus): boolean {
    const allowed = PACT_TRANSITIONS[from];
    return allowed.includes(to);
  }

  public static assertTransition(from: PactStatus, to: PactStatus): void {
    if (!PactStateMachine.canTransition(from, to)) {
      throw new DomainError('PACT_INVALID_TRANSITION', 409, {
        from,
        to,
        allowedTargets: PACT_TRANSITIONS[from],
      });
    }
  }
}
