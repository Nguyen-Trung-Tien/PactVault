import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type * as schema from '../../../../infrastructure/database/schema';
import type { ILedgerTxContext } from '../../../escrow-ledger/application/ports/ledger.repository.port';
import type { PactStatus } from '../../../pacts-lifecycle/domain/pact-state-machine';

export const CHECKINS_REPOSITORY = Symbol('CHECKINS_REPOSITORY');

export type CheckinStatus =
  | 'PENDING'
  | 'SUBMITTED'
  | 'VERIFIED'
  | 'FLAGGED'
  | 'REJECTED'
  | 'MISSED';

export interface CheckinRecord {
  id: string;
  pactId: string;
  participantId: string;
  userId: string;
  sequenceNo: number;
  dueAt: Date;
  status: CheckinStatus;
  evidenceStorageKey: string | null;
  evidenceMimeType: string | null;
  evidenceNote: string | null;
  submittedAt: Date | null;
  verifiedAt: Date | null;
}

export interface CheckinContext {
  checkin: CheckinRecord;
  pact: {
    id: string;
    title: string;
    status: PactStatus;
    stakeAmountVnd: number;
    timezone: string;
    termsSnapshot: unknown;
  };
  participantUserIds: string[];
}

export interface ICheckinsTxContext {
  db: NodePgDatabase<typeof schema>;
  ledgerTx: ILedgerTxContext;
  findCheckinContextForUpdate(checkinId: string): Promise<CheckinContext | null>;
  markCheckinSubmitted(input: {
    checkinId: string;
    storageKey: string;
    mimeType: string;
    note: string | null;
    submittedAt: Date;
  }): Promise<CheckinRecord>;
  markCheckinFlagged(checkinId: string): Promise<void>;
  markPactDisputed(pactId: string): Promise<void>;
  createDispute(input: {
    pactId: string;
    checkinId: string;
    raisedByUserId: string;
    accusedUserId: string;
    flagReason: string;
    slaDueAt: Date;
  }): Promise<{
    id: string;
    pactId: string;
    checkinId: string;
    raisedByUserId: string;
    accusedUserId: string;
    status: string;
    flagReason: string;
    slaDueAt: Date;
    createdAt: Date;
  }>;
}

export interface ICheckinsRepository {
  listByPact(pactId: string, status?: CheckinStatus): Promise<CheckinRecord[]>;
  findCheckinContext(checkinId: string): Promise<CheckinContext | null>;
  runInTransaction<T>(fn: (tx: ICheckinsTxContext) => Promise<T>): Promise<T>;
}
