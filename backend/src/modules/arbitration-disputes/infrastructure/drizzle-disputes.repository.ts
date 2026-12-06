import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, inArray, ne, or, sql, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DrizzleService } from '../../../infrastructure/database/drizzle.service';
import * as schema from '../../../infrastructure/database/schema';
import {
  disputeEvidences,
  disputes,
  ledgerAccounts,
  pactCheckins,
  pactParticipants,
  pacts,
  users,
} from '../../../infrastructure/database/schema';
import { DrizzleLedgerTxContext } from '../../escrow-ledger/infrastructure/drizzle-ledger.repository';
import type { PactStatus, ParticipantStatus } from '../../pacts-lifecycle/domain/pact-state-machine';
import type {
  DisputeSummaryItem,
  IDisputesRepository,
  IDisputesTxContext,
  WarRoomDetail,
} from '../application/ports/disputes.repository.port';
import type { DisputeStatus, DisputeVerdict } from '../domain/dispute-verdict';

type DbOrTx = NodePgDatabase<typeof schema>;

function computeSlaRemainingSeconds(slaDueAt: Date, status: string): number {
  if (status !== 'OPEN' && status !== 'UNDER_REVIEW') {
    return 0;
  }
  return Math.max(0, Math.floor((slaDueAt.getTime() - Date.now()) / 1000));
}

async function fetchWarRoomDetail(db: DbOrTx, disputeId: string, lockForUpdate: boolean): Promise<WarRoomDetail | null> {
  const baseQuery = db
    .select({
      dispute: disputes,
      pact: pacts,
      checkin: pactCheckins,
    })
    .from(disputes)
    .innerJoin(pacts, eq(pacts.id, disputes.pactId))
    .innerJoin(pactCheckins, eq(pactCheckins.id, disputes.checkinId))
    .where(eq(disputes.id, disputeId))
    .limit(1);

  const [row] = lockForUpdate ? await baseQuery.for('update') : await baseQuery;
  if (!row) {
    return null;
  }

  const [participantRows, rebuttalRows, openCountRows] = await Promise.all([
    db
      .select({
        participantId: pactParticipants.id,
        userId: pactParticipants.userId,
        fullName: users.fullName,
        email: users.email,
        status: pactParticipants.status,
        stakedAmountVnd: pactParticipants.stakedAmountVnd,
        missedCount: pactParticipants.missedCount,
        trustScore: users.trustScore,
      })
      .from(pactParticipants)
      .innerJoin(users, eq(users.id, pactParticipants.userId))
      .where(eq(pactParticipants.pactId, row.pact.id)),
    db
      .select({
        id: disputeEvidences.id,
        submittedByUserId: disputeEvidences.submittedByUserId,
        submittedByName: users.fullName,
        storageKey: disputeEvidences.storageKey,
        note: disputeEvidences.note,
        createdAt: disputeEvidences.createdAt,
      })
      .from(disputeEvidences)
      .innerJoin(users, eq(users.id, disputeEvidences.submittedByUserId))
      .where(eq(disputeEvidences.disputeId, disputeId))
      .orderBy(asc(disputeEvidences.createdAt)),
    db
      .select({ total: count() })
      .from(disputes)
      .where(
        and(
          eq(disputes.pactId, row.pact.id),
          ne(disputes.id, disputeId),
          inArray(disputes.status, ['OPEN', 'UNDER_REVIEW']),
        ),
      ),
  ]);

  const userIds = participantRows.map((p) => p.userId);
  const accountRows =
    userIds.length > 0
      ? await db
          .select({
            userId: ledgerAccounts.userId,
            accountType: ledgerAccounts.accountType,
            balanceVnd: ledgerAccounts.balanceVnd,
          })
          .from(ledgerAccounts)
          .where(
            and(
              inArray(ledgerAccounts.userId, userIds),
              inArray(ledgerAccounts.accountType, ['USER_ESCROW', 'USER_DISPUTE_HOLD']),
            ),
          )
      : [];

  const balanceMap = new Map<string, { escrow: number; disputeHold: number }>();
  for (const acc of accountRows) {
    if (!acc.userId) continue;
    const entry = balanceMap.get(acc.userId) ?? { escrow: 0, disputeHold: 0 };
    if (acc.accountType === 'USER_ESCROW') {
      entry.escrow = acc.balanceVnd;
    } else if (acc.accountType === 'USER_DISPUTE_HOLD') {
      entry.disputeHold = acc.balanceVnd;
    }
    balanceMap.set(acc.userId, entry);
  }

  return {
    dispute: {
      id: row.dispute.id,
      pactId: row.dispute.pactId,
      pactTitle: row.pact.title,
      checkinId: row.dispute.checkinId,
      raisedByUserId: row.dispute.raisedByUserId,
      accusedUserId: row.dispute.accusedUserId,
      arbitratorId: row.dispute.arbitratorId,
      status: row.dispute.status,
      flagReason: row.dispute.flagReason,
      resolutionReason: row.dispute.resolutionReason,
      slaDueAt: row.dispute.slaDueAt,
      slaRemainingSeconds: computeSlaRemainingSeconds(row.dispute.slaDueAt, row.dispute.status),
      resolvedAt: row.dispute.resolvedAt,
      createdAt: row.dispute.createdAt,
    },
    termsBlock: {
      pactId: row.pact.id,
      title: row.pact.title,
      pactType: row.pact.pactType,
      status: row.pact.status,
      stakeAmountVnd: row.pact.stakeAmountVnd,
      timezone: row.pact.timezone,
      startsAt: row.pact.startsAt,
      endsAt: row.pact.endsAt,
      termsSnapshot: row.pact.termsSnapshot,
      termsHash: row.pact.termsHash,
    },
    evidenceBlock: {
      checkinId: row.checkin.id,
      sequenceNo: row.checkin.sequenceNo,
      dueAt: row.checkin.dueAt,
      checkinStatus: row.checkin.status,
      evidenceStorageKey: row.checkin.evidenceStorageKey,
      evidenceMimeType: row.checkin.evidenceMimeType,
      evidenceNote: row.checkin.evidenceNote,
      submittedAt: row.checkin.submittedAt,
      flagReason: row.dispute.flagReason,
      rebuttals: rebuttalRows,
    },
    participants: participantRows.map((p) => {
      const bal = balanceMap.get(p.userId) ?? { escrow: 0, disputeHold: 0 };
      return {
        ...p,
        escrowBalanceVnd: bal.escrow,
        disputeHoldBalanceVnd: bal.disputeHold,
      };
    }),
    otherOpenDisputesCount: Number(openCountRows[0]?.total ?? 0),
  };
}

class DrizzleDisputesTxContext implements IDisputesTxContext {
  public readonly ledgerTx: DrizzleLedgerTxContext;

  constructor(public readonly db: DbOrTx) {
    this.ledgerTx = new DrizzleLedgerTxContext(db);
  }

  async getWarRoomForUpdate(disputeId: string): Promise<WarRoomDetail | null> {
    return fetchWarRoomDetail(this.db, disputeId, true);
  }

  async updateCheckinStatus(checkinId: string, status: 'VERIFIED' | 'REJECTED'): Promise<void> {
    await this.db
      .update(pactCheckins)
      .set({
        status,
        verifiedAt: status === 'VERIFIED' ? new Date() : null,
      })
      .where(eq(pactCheckins.id, checkinId));
  }

  async incrementParticipantMissedCount(participantId: string): Promise<void> {
    await this.db
      .update(pactParticipants)
      .set({
        missedCount: sql`${pactParticipants.missedCount} + 1`,
      })
      .where(eq(pactParticipants.id, participantId));
  }

  async updateParticipantStatus(participantId: string, status: ParticipantStatus): Promise<void> {
    await this.db
      .update(pactParticipants)
      .set({ status })
      .where(eq(pactParticipants.id, participantId));
  }

  async adjustUserTrustScore(userId: string, delta: number): Promise<void> {
    if (delta === 0) return;
    await this.db
      .update(users)
      .set({
        trustScore: sql`LEAST(1000, GREATEST(0, ${users.trustScore} + ${delta}))`,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId));
  }

  async updatePactStatus(pactId: string, status: PactStatus): Promise<void> {
    await this.db
      .update(pacts)
      .set({
        status,
        updatedAt: new Date(),
      })
      .where(eq(pacts.id, pactId));
  }

  async resolveDisputeRow(input: {
    disputeId: string;
    status: DisputeVerdict;
    arbitratorId: string;
    resolutionReason: string;
    resolvedAt: Date;
  }): Promise<DisputeSummaryItem> {
    const [updated] = await this.db
      .update(disputes)
      .set({
        status: input.status,
        arbitratorId: input.arbitratorId,
        resolutionReason: input.resolutionReason,
        resolvedAt: input.resolvedAt,
        updatedAt: input.resolvedAt,
      })
      .where(eq(disputes.id, input.disputeId))
      .returning();

    const [pact] = await this.db
      .select({ title: pacts.title })
      .from(pacts)
      .where(eq(pacts.id, updated!.pactId))
      .limit(1);

    return {
      id: updated!.id,
      pactId: updated!.pactId,
      pactTitle: pact?.title ?? '',
      checkinId: updated!.checkinId,
      raisedByUserId: updated!.raisedByUserId,
      accusedUserId: updated!.accusedUserId,
      arbitratorId: updated!.arbitratorId,
      status: updated!.status,
      flagReason: updated!.flagReason,
      resolutionReason: updated!.resolutionReason,
      slaDueAt: updated!.slaDueAt,
      slaRemainingSeconds: 0,
      resolvedAt: updated!.resolvedAt,
      createdAt: updated!.createdAt,
    };
  }

  async closeOtherOpenDisputesAsCancelled(
    pactId: string,
    excludeDisputeId: string,
    arbitratorId: string,
    resolutionReason: string,
    resolvedAt: Date,
  ): Promise<void> {
    await this.db
      .update(disputes)
      .set({
        status: 'RESOLVED_CANCELLED',
        arbitratorId,
        resolutionReason,
        resolvedAt,
        updatedAt: resolvedAt,
      })
      .where(
        and(
          eq(disputes.pactId, pactId),
          ne(disputes.id, excludeDisputeId),
          inArray(disputes.status, ['OPEN', 'UNDER_REVIEW']),
        ),
      );
  }
}

@Injectable()
export class DrizzleDisputesRepository implements IDisputesRepository {
  constructor(private readonly drizzle: DrizzleService) {}

  async listMine(
    userId: string,
    query: { page: number; limit: number; status?: DisputeStatus },
  ): Promise<{ items: DisputeSummaryItem[]; total: number }> {
    const conditions: SQL[] = [
      or(eq(disputes.raisedByUserId, userId), eq(disputes.accusedUserId, userId))!,
    ];
    if (query.status) {
      conditions.push(eq(disputes.status, query.status));
    }

    const whereClause = and(...conditions);
    const offset = (query.page - 1) * query.limit;

    const [rows, totalRows] = await Promise.all([
      this.drizzle.db
        .select({ dispute: disputes, pactTitle: pacts.title })
        .from(disputes)
        .innerJoin(pacts, eq(pacts.id, disputes.pactId))
        .where(whereClause)
        .orderBy(desc(disputes.createdAt))
        .limit(query.limit)
        .offset(offset),
      this.drizzle.db.select({ total: count() }).from(disputes).where(whereClause),
    ]);

    return {
      items: rows.map((r) => ({
        ...r.dispute,
        pactTitle: r.pactTitle,
        slaRemainingSeconds: computeSlaRemainingSeconds(r.dispute.slaDueAt, r.dispute.status),
      })),
      total: Number(totalRows[0]?.total ?? 0),
    };
  }

  async listQueue(query: {
    page: number;
    limit: number;
    status?: DisputeStatus;
  }): Promise<{ items: DisputeSummaryItem[]; total: number }> {
    const whereClause = query.status
      ? eq(disputes.status, query.status)
      : inArray(disputes.status, ['OPEN', 'UNDER_REVIEW']);

    const offset = (query.page - 1) * query.limit;

    const [rows, totalRows] = await Promise.all([
      this.drizzle.db
        .select({ dispute: disputes, pactTitle: pacts.title })
        .from(disputes)
        .innerJoin(pacts, eq(pacts.id, disputes.pactId))
        .where(whereClause)
        .orderBy(asc(disputes.slaDueAt))
        .limit(query.limit)
        .offset(offset),
      this.drizzle.db.select({ total: count() }).from(disputes).where(whereClause),
    ]);

    return {
      items: rows.map((r) => ({
        ...r.dispute,
        pactTitle: r.pactTitle,
        slaRemainingSeconds: computeSlaRemainingSeconds(r.dispute.slaDueAt, r.dispute.status),
      })),
      total: Number(totalRows[0]?.total ?? 0),
    };
  }

  async getWarRoomDetail(disputeId: string): Promise<WarRoomDetail | null> {
    return fetchWarRoomDetail(this.drizzle.db as unknown as DbOrTx, disputeId, false);
  }

  async addRebuttal(input: {
    disputeId: string;
    submittedByUserId: string;
    note: string;
    storageKey: string | null;
  }) {
    const [created] = await this.drizzle.db
      .insert(disputeEvidences)
      .values({
        disputeId: input.disputeId,
        submittedByUserId: input.submittedByUserId,
        note: input.note,
        storageKey: input.storageKey,
      })
      .returning();

    return created!;
  }

  async runInTransaction<T>(fn: (tx: IDisputesTxContext) => Promise<T>): Promise<T> {
    return this.drizzle.db.transaction(async (dbTx) => {
      const ctx = new DrizzleDisputesTxContext(dbTx as unknown as DbOrTx);
      return fn(ctx);
    });
  }
}
