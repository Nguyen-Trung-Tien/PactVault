import { describe, expect, it } from 'vitest';
import { computeDryRunPreview } from './dispute-verdict';

describe('computeDryRunPreview', () => {
  const baseParticipants = [
    {
      userId: 'user-a',
      fullName: 'Alice',
      status: 'STAKED' as const,
      stakedAmountVnd: 100_000,
      escrowBalanceVnd: 100_000,
      disputeHoldBalanceVnd: 0,
    },
    {
      userId: 'user-b',
      fullName: 'Bob',
      status: 'STAKED' as const,
      stakedAmountVnd: 100_000,
      escrowBalanceVnd: 0,
      disputeHoldBalanceVnd: 100_000,
    },
  ];

  it('simulates RESOLVED_UPHELD unfreezing accused hold back to escrow', () => {
    const preview = computeDryRunPreview({
      disputeId: 'disp-1',
      pactId: 'pact-1',
      pactEndsAt: new Date(Date.now() + 86_400_000),
      accusedUserId: 'user-b',
      otherOpenDisputesCount: 0,
      verdict: 'RESOLVED_UPHELD',
      participants: baseParticipants,
    });

    expect(preview.projectedPactStatus).toBe('ACTIVE');
    expect(preview.forfeitPoolDeltaVnd).toBe(0);
    const bob = preview.participants.find((p) => p.userId === 'user-b')!;
    expect(bob.escrowDeltaVnd).toBe(100_000);
    expect(bob.disputeHoldDeltaVnd).toBe(-100_000);
    expect(bob.trustScoreDelta).toBe(10);
  });

  it('simulates RESOLVED_PENALIZED forfeiting accused hold to forfeit pool', () => {
    const preview = computeDryRunPreview({
      disputeId: 'disp-1',
      pactId: 'pact-1',
      pactEndsAt: new Date(Date.now() + 86_400_000),
      accusedUserId: 'user-b',
      otherOpenDisputesCount: 0,
      verdict: 'RESOLVED_PENALIZED',
      participants: baseParticipants,
    });

    expect(preview.projectedPactStatus).toBe('ACTIVE');
    expect(preview.forfeitPoolDeltaVnd).toBe(100_000);
    const bob = preview.participants.find((p) => p.userId === 'user-b')!;
    expect(bob.projectedStatus).toBe('FORFEITED');
    expect(bob.disputeHoldDeltaVnd).toBe(-100_000);
    expect(bob.trustScoreDelta).toBe(-50);
  });

  it('simulates RESOLVED_CANCELLED refunding all staked participants', () => {
    const preview = computeDryRunPreview({
      disputeId: 'disp-1',
      pactId: 'pact-1',
      pactEndsAt: new Date(Date.now() + 86_400_000),
      accusedUserId: 'user-b',
      otherOpenDisputesCount: 0,
      verdict: 'RESOLVED_CANCELLED',
      participants: baseParticipants,
    });

    expect(preview.projectedPactStatus).toBe('CANCELLED');
    expect(preview.forfeitPoolDeltaVnd).toBe(0);
    for (const p of preview.participants) {
      expect(p.projectedStatus).toBe('REFUNDED');
      expect(p.availableDeltaVnd).toBe(100_000);
    }
  });
});
