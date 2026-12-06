import { Injectable } from '@nestjs/common';
import { and, asc, eq, isNull } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DrizzleService } from '../../../infrastructure/database/drizzle.service';
import * as schema from '../../../infrastructure/database/schema';
import {
  disputes,
  pactCheckins,
  pactParticipants,
  pacts,
} from '../../../infrastructure/database/schema';
import { DrizzleLedgerTxContext } from '../../escrow-ledger/infrastructure/drizzle-ledger.repository';
import type {
  CheckinContext,
  CheckinRecord,
  CheckinStatus,
  ICheckinsRepository,
  ICheckinsTxContext,
} from '../application/ports/checkins.repository.port';

type DbOrTx = NodePgDatabase<typeof schema>;

class DrizzleCheckinsTxContext implements ICheckinsTxContext {
  public readonly ledgerTx: DrizzleLedgerTxContext;

  constructor(public readonly db: DbOrTx) {
    this.ledgerTx = new DrizzleLedgerTxContext(db);
  }

  async findCheckinContextForUpdate(checkinId: string): Promise<CheckinContext | null> {
    const [row] = await this.db
      .select({
        checkin: pactCheckins,
        participantUserId: pactParticipants.userId,
        pact: {
          id: pacts.id,
          title: pacts.title,
          status: pacts.status,
          stakeAmountVnd: pacts.stakeAmountVnd,
          timezone: pacts.timezone,
          termsSnapshot: pacts.termsSnapshot,
        },
      })
      .from(pactCheckins)
      .innerJoin(pactParticipants, eq(pactParticipants.id, pactCheckins.participantId))
      .innerJoin(pacts, and(eq(pacts.id, pactCheckins.pactId), isNull(pacts.deletedAt)))
      .where(eq(pactCheckins.id, checkinId))
      .for('update')
      .limit(1);

    if (!row) {
      return null;
    }

    const participants = await this.db
      .select({ userId: pactParticipants.userId })
      .from(pactParticipants)
      .where(eq(pactParticipants.pactId, row.pact.id));

    return {
      checkin: {
        ...row.checkin,
        userId: row.participantUserId,
      },
      pact: row.pact,
      participantUserIds: participants.map((p) => p.userId),
    };
  }

  async markCheckinSubmitted(input: {
    checkinId: string;
    storageKey: string;
    mimeType: string;
    note: string | null;
    submittedAt: Date;
  }): Promise<CheckinRecord> {
    const [updated] = await this.db
      .update(pactCheckins)
      .set({
        status: 'SUBMITTED',
        evidenceStorageKey: input.storageKey,
        evidenceMimeType: input.mimeType,
        evidenceNote: input.note,
        submittedAt: input.submittedAt,
      })
      .where(eq(pactCheckins.id, input.checkinId))
      .returning();

    const [participant] = await this.db
      .select({ userId: pactParticipants.userId })
      .from(pactParticipants)
      .where(eq(pactParticipants.id, updated!.participantId))
      .limit(1);

    return {
      ...updated!,
      userId: participant!.userId,
    };
  }

  async markCheckinFlagged(checkinId: string): Promise<void> {
    await this.db
      .update(pactCheckins)
      .set({ status: 'FLAGGED' })
      .where(eq(pactCheckins.id, checkinId));
  }

  async markPactDisputed(pactId: string): Promise<void> {
    await this.db
      .update(pacts)
      .set({ status: 'DISPUTED', updatedAt: new Date() })
      .where(eq(pacts.id, pactId));
  }

  async createDispute(input: {
    pactId: string;
    checkinId: string;
    raisedByUserId: string;
    accusedUserId: string;
    flagReason: string;
    slaDueAt: Date;
  }) {
    const [created] = await this.db
      .insert(disputes)
      .values({
        pactId: input.pactId,
        checkinId: input.checkinId,
        raisedByUserId: input.raisedByUserId,
        accusedUserId: input.accusedUserId,
        status: 'OPEN',
        flagReason: input.flagReason,
        slaDueAt: input.slaDueAt,
      })
      .returning();

    return {
      id: created!.id,
      pactId: created!.pactId,
      checkinId: created!.checkinId,
      raisedByUserId: created!.raisedByUserId,
      accusedUserId: created!.accusedUserId,
      status: created!.status,
      flagReason: created!.flagReason,
      slaDueAt: created!.slaDueAt,
      createdAt: created!.createdAt,
    };
  }
}

@Injectable()
export class DrizzleCheckinsRepository implements ICheckinsRepository {
  constructor(private readonly drizzle: DrizzleService) {}

  async listByPact(pactId: string, status?: CheckinStatus): Promise<CheckinRecord[]> {
    const whereClause = status
      ? and(eq(pactCheckins.pactId, pactId), eq(pactCheckins.status, status))
      : eq(pactCheckins.pactId, pactId);

    const rows = await this.drizzle.db
      .select({
        checkin: pactCheckins,
        userId: pactParticipants.userId,
      })
      .from(pactCheckins)
      .innerJoin(pactParticipants, eq(pactParticipants.id, pactCheckins.participantId))
      .where(whereClause)
      .orderBy(asc(pactCheckins.sequenceNo), asc(pactCheckins.dueAt));

    return rows.map((row) => ({
      ...row.checkin,
      userId: row.userId,
    }));
  }

  async findCheckinContext(checkinId: string): Promise<CheckinContext | null> {
    const [row] = await this.drizzle.db
      .select({
        checkin: pactCheckins,
        participantUserId: pactParticipants.userId,
        pact: {
          id: pacts.id,
          title: pacts.title,
          status: pacts.status,
          stakeAmountVnd: pacts.stakeAmountVnd,
          timezone: pacts.timezone,
          termsSnapshot: pacts.termsSnapshot,
        },
      })
      .from(pactCheckins)
      .innerJoin(pactParticipants, eq(pactParticipants.id, pactCheckins.participantId))
      .innerJoin(pacts, and(eq(pacts.id, pactCheckins.pactId), isNull(pacts.deletedAt)))
      .where(eq(pactCheckins.id, checkinId))
      .limit(1);

    if (!row) {
      return null;
    }

    const participants = await this.drizzle.db
      .select({ userId: pactParticipants.userId })
      .from(pactParticipants)
      .where(eq(pactParticipants.pactId, row.pact.id));

    return {
      checkin: {
        ...row.checkin,
        userId: row.participantUserId,
      },
      pact: row.pact,
      participantUserIds: participants.map((p) => p.userId),
    };
  }

  async runInTransaction<T>(fn: (tx: ICheckinsTxContext) => Promise<T>): Promise<T> {
    return this.drizzle.db.transaction(async (dbTx) => {
      const ctx = new DrizzleCheckinsTxContext(dbTx as unknown as DbOrTx);
      return fn(ctx);
    });
  }
}
