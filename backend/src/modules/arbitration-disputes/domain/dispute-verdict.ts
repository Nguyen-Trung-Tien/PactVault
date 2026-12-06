import type { PactStatus, ParticipantStatus } from '../../pacts-lifecycle/domain/pact-state-machine';

export type DisputeVerdict = 'RESOLVED_UPHELD' | 'RESOLVED_PENALIZED' | 'RESOLVED_CANCELLED';

export type DisputeStatus = 'OPEN' | 'UNDER_REVIEW' | DisputeVerdict;

export interface DryRunParticipantInput {
  userId: string;
  fullName: string;
  status: ParticipantStatus;
  stakedAmountVnd: number;
  escrowBalanceVnd: number;
  disputeHoldBalanceVnd: number;
}

export interface DryRunParticipantDelta {
  userId: string;
  fullName: string;
  currentStatus: ParticipantStatus;
  projectedStatus: ParticipantStatus;
  availableDeltaVnd: number;
  escrowDeltaVnd: number;
  disputeHoldDeltaVnd: number;
  trustScoreDelta: number;
}

export interface DryRunPayoutPreview {
  disputeId: string;
  pactId: string;
  verdict: DisputeVerdict;
  projectedPactStatus: PactStatus;
  forfeitPoolDeltaVnd: number;
  participants: DryRunParticipantDelta[];
}

export function computeDryRunPreview(input: {
  disputeId: string;
  pactId: string;
  pactEndsAt: Date;
  accusedUserId: string;
  otherOpenDisputesCount: number;
  verdict: DisputeVerdict;
  participants: DryRunParticipantInput[];
  now?: Date;
}): DryRunPayoutPreview {
  const now = input.now ?? new Date();

  if (input.verdict === 'RESOLVED_CANCELLED') {
    return {
      disputeId: input.disputeId,
      pactId: input.pactId,
      verdict: input.verdict,
      projectedPactStatus: 'CANCELLED',
      forfeitPoolDeltaVnd: 0,
      participants: input.participants.map((p) => {
        const refundFromEscrow = p.status === 'STAKED' ? p.escrowBalanceVnd : 0;
        const refundFromHold = p.status === 'STAKED' ? p.disputeHoldBalanceVnd : 0;
        return {
          userId: p.userId,
          fullName: p.fullName,
          currentStatus: p.status,
          projectedStatus: p.status === 'STAKED' ? 'REFUNDED' : p.status,
          availableDeltaVnd: refundFromEscrow + refundFromHold,
          escrowDeltaVnd: -refundFromEscrow,
          disputeHoldDeltaVnd: -refundFromHold,
          trustScoreDelta: 0,
        };
      }),
    };
  }

  const projectedPactStatus: PactStatus =
    input.otherOpenDisputesCount > 0
      ? 'DISPUTED'
      : now.getTime() >= input.pactEndsAt.getTime()
        ? 'SETTLING'
        : 'ACTIVE';

  if (input.verdict === 'RESOLVED_UPHELD') {
    return {
      disputeId: input.disputeId,
      pactId: input.pactId,
      verdict: input.verdict,
      projectedPactStatus,
      forfeitPoolDeltaVnd: 0,
      participants: input.participants.map((p) => {
        const isAccused = p.userId === input.accusedUserId;
        const unfreezeAmount =
          isAccused && input.otherOpenDisputesCount === 0 ? p.disputeHoldBalanceVnd : 0;
        return {
          userId: p.userId,
          fullName: p.fullName,
          currentStatus: p.status,
          projectedStatus: p.status,
          availableDeltaVnd: 0,
          escrowDeltaVnd: unfreezeAmount,
          disputeHoldDeltaVnd: -unfreezeAmount,
          trustScoreDelta: isAccused ? 10 : 0,
        };
      }),
    };
  }

  // RESOLVED_PENALIZED
  let forfeitPoolDeltaVnd = 0;
  const participants: DryRunParticipantDelta[] = input.participants.map((p): DryRunParticipantDelta => {
    const isAccused = p.userId === input.accusedUserId;
    if (!isAccused || p.status !== 'STAKED') {
      return {
        userId: p.userId,
        fullName: p.fullName,
        currentStatus: p.status,
        projectedStatus: p.status,
        availableDeltaVnd: 0,
        escrowDeltaVnd: 0,
        disputeHoldDeltaVnd: 0,
        trustScoreDelta: 0,
      };
    }

    const holdToForfeit = p.disputeHoldBalanceVnd;
    const escrowToForfeit = holdToForfeit === 0 ? p.escrowBalanceVnd : 0;
    forfeitPoolDeltaVnd += holdToForfeit + escrowToForfeit;

    return {
      userId: p.userId,
      fullName: p.fullName,
      currentStatus: p.status,
      projectedStatus: 'FORFEITED',
      availableDeltaVnd: 0,
      escrowDeltaVnd: -escrowToForfeit,
      disputeHoldDeltaVnd: -holdToForfeit,
      trustScoreDelta: -50,
    };
  });

  return {
    disputeId: input.disputeId,
    pactId: input.pactId,
    verdict: input.verdict,
    projectedPactStatus,
    forfeitPoolDeltaVnd,
    participants,
  };
}
