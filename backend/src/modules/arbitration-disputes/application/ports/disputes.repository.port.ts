import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type * as schema from '../../../../infrastructure/database/schema';
import type { ILedgerTxContext } from '../../../escrow-ledger/application/ports/ledger.repository.port';
import type { PactStatus, ParticipantStatus } from '../../../pacts-lifecycle/domain/pact-state-machine';
import type { DisputeStatus, DisputeVerdict } from '../../domain/dispute-verdict';

export const DISPUTES_REPOSITORY = Symbol('DISPUTES_REPOSITORY');

export interface DisputeSummaryItem {
  id: string;
  pactId: string;
  pactTitle: string;
  checkinId: string;
  raisedByUserId: string;
  accusedUserId: string;
  arbitratorId: string | null;
  status: DisputeStatus;
  flagReason: string;
  resolutionReason: string | null;
  slaDueAt: Date;
  slaRemainingSeconds: number;
  resolvedAt: Date | null;
  createdAt: Date;
}

export interface WarRoomParticipantItem {
  participantId: string;
  userId: string;
  fullName: string;
  email: string;
  status: ParticipantStatus;
  stakedAmountVnd: number;
  missedCount: number;
  trustScore: number;
  escrowBalanceVnd: number;
  disputeHoldBalanceVnd: number;
}

export interface WarRoomDetail {
  dispute: DisputeSummaryItem;
  termsBlock: {
    pactId: string;
    title: string;
    pactType: string;
    status: PactStatus;
    stakeAmountVnd: number;
    timezone: string;
    startsAt: Date;
    endsAt: Date;
    termsSnapshot: unknown;
    termsHash: string | null;
  };
  evidenceBlock: {
    checkinId: string;
    sequenceNo: number;
    dueAt: Date;
    checkinStatus: string;
    evidenceStorageKey: string | null;
    evidenceMimeType: string | null;
    evidenceNote: string | null;
    submittedAt: Date | null;
    flagReason: string;
    rebuttals: Array<{
      id: string;
      submittedByUserId: string;
      submittedByName: string;
      storageKey: string | null;
      note: string;
      createdAt: Date;
    }>;
  };
  participants: WarRoomParticipantItem[];
  otherOpenDisputesCount: number;
}

export interface IDisputesTxContext {
  db: NodePgDatabase<typeof schema>;
  ledgerTx: ILedgerTxContext;
  getWarRoomForUpdate(disputeId: string): Promise<WarRoomDetail | null>;
  updateCheckinStatus(checkinId: string, status: 'VERIFIED' | 'REJECTED'): Promise<void>;
  incrementParticipantMissedCount(participantId: string): Promise<void>;
  updateParticipantStatus(participantId: string, status: ParticipantStatus): Promise<void>;
  adjustUserTrustScore(userId: string, delta: number): Promise<void>;
  updatePactStatus(pactId: string, status: PactStatus): Promise<void>;
  resolveDisputeRow(input: {
    disputeId: string;
    status: DisputeVerdict;
    arbitratorId: string;
    resolutionReason: string;
    resolvedAt: Date;
  }): Promise<DisputeSummaryItem>;
  closeOtherOpenDisputesAsCancelled(
    pactId: string,
    excludeDisputeId: string,
    arbitratorId: string,
    resolutionReason: string,
    resolvedAt: Date,
  ): Promise<void>;
}

export interface IDisputesRepository {
  listMine(
    userId: string,
    query: { page: number; limit: number; status?: DisputeStatus },
  ): Promise<{ items: DisputeSummaryItem[]; total: number }>;
  listQueue(query: {
    page: number;
    limit: number;
    status?: DisputeStatus;
  }): Promise<{ items: DisputeSummaryItem[]; total: number }>;
  getWarRoomDetail(disputeId: string): Promise<WarRoomDetail | null>;
  addRebuttal(input: {
    disputeId: string;
    submittedByUserId: string;
    note: string;
    storageKey: string | null;
  }): Promise<{
    id: string;
    disputeId: string;
    submittedByUserId: string;
    storageKey: string | null;
    note: string;
    createdAt: Date;
  }>;
  runInTransaction<T>(fn: (tx: IDisputesTxContext) => Promise<T>): Promise<T>;
}
