import type { UserRole } from '../../../../common/types/auth-user.type';
import type { PactTermsInput, ScanFinding } from '../../../clause-scanner/domain/clause-scanner.engine';
import type { ILedgerTxContext } from '../../../escrow-ledger/application/ports/ledger.repository.port';
import type { PactStatus, PactType, ParticipantStatus } from '../../domain/pact-state-machine';

export const PACTS_REPOSITORY = Symbol('PACTS_REPOSITORY');

export interface PactRecord {
  id: string;
  creatorId: string;
  templateId: string | null;
  title: string;
  pactType: PactType;
  status: PactStatus;
  stakeAmountVnd: number;
  timezone: string;
  checkinFrequencyHours: number;
  maxMissedCheckins: number;
  startsAt: Date;
  endsAt: Date;
  termsJson: PactTermsInput;
  pactScore: number;
  lastScanFindings: ScanFinding[];
  termsSnapshot: Record<string, unknown> | null;
  termsHash: string | null;
  lockedAt: Date | null;
  settledAt: Date | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface PactParticipantRecord {
  id: string;
  pactId: string;
  userId: string;
  email?: string;
  fullName?: string;
  status: ParticipantStatus;
  stakedAmountVnd: number;
  missedCount: number;
  signedAt: Date | null;
  stakedAt: Date | null;
  payoutAmountVnd: number;
}

export interface PactDetailRecord extends PactRecord {
  participants: PactParticipantRecord[];
}

export interface ListPactsQuery {
  page: number;
  limit: number;
  status?: PactStatus;
  type?: PactType;
  search?: string;
}

export interface CreatePactInput {
  creatorId: string;
  templateId?: string;
  title: string;
  pactType: PactType;
  stakeAmountVnd: number;
  timezone: string;
  checkinFrequencyHours: number;
  maxMissedCheckins: number;
  startsAt: Date;
  endsAt: Date;
  termsJson: PactTermsInput;
}

export interface UpdatePactInput {
  title?: string;
  stakeAmountVnd?: number;
  timezone?: string;
  checkinFrequencyHours?: number;
  maxMissedCheckins?: number;
  startsAt?: Date;
  endsAt?: Date;
  termsJson?: PactTermsInput;
  status?: PactStatus;
  pactScore?: number;
  lastScanFindings?: ScanFinding[];
}

export interface IPactTxContext {
  readonly ledgerTx: ILedgerTxContext;
  findPactByIdForUpdate(pactId: string): Promise<PactRecord | null>;
  listParticipants(pactId: string): Promise<PactParticipantRecord[]>;
  markPactLocked(input: {
    pactId: string;
    termsSnapshot: Record<string, unknown>;
    termsHash: string;
    pactScore: number;
    lastScanFindings: ScanFinding[];
    lockedAt: Date;
  }): Promise<PactRecord>;
  markParticipantStaked(participantId: string, stakeAmountVnd: number, stakedAt: Date): Promise<void>;
  insertCheckins(
    rows: Array<{
      pactId: string;
      participantId: string;
      sequenceNo: number;
      dueAt: Date;
    }>,
  ): Promise<void>;
  insertAuditLog(input: {
    actorId: string;
    actorRole: UserRole;
    action: string;
    entityType: string;
    entityId: string;
    requestId: string;
    ipAddress: string | null;
    metadata: Record<string, unknown>;
  }): Promise<void>;
}

export interface IPactsRepository {
  runInTransaction<T>(fn: (tx: IPactTxContext) => Promise<T>): Promise<T>;
  listUserPacts(
    userId: string,
    query: ListPactsQuery,
  ): Promise<{ items: PactRecord[]; total: number }>;
  findDetailById(pactId: string): Promise<PactDetailRecord | null>;
  createPactWithCreator(input: CreatePactInput): Promise<PactDetailRecord>;
  updatePact(pactId: string, input: UpdatePactInput): Promise<PactDetailRecord | null>;
  findActiveUsersByEmails(emails: string[]): Promise<Array<{ id: string; email: string }>>;
  inviteParticipants(pactId: string, userIds: string[]): Promise<PactParticipantRecord[]>;
  acceptInvitation(pactId: string, userId: string): Promise<PactParticipantRecord | null>;
}
