import { Injectable } from '@nestjs/common';
import { and, count, eq, inArray, isNull, lte, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DrizzleService } from '../../../infrastructure/database/drizzle.service';
import * as schema from '../../../infrastructure/database/schema';
import {
  disputes,
  pactCheckins,
  pactParticipants,
  pacts,
  users,
} from '../../../infrastructure/database/schema';
import { extractGracePeriodMinutes } from '../../checkins-evidence/domain/checkin-rules';
import { DrizzleLedgerTxContext } from '../../escrow-ledger/infrastructure/drizzle-ledger.repository';

type DbOrTx = NodePgDatabase<typeof schema>;

@Injectable()
export class DrizzleSchedulerRepository {
  constructor(private readonly drizzle: DrizzleService) {}

  async activateDueLockedPacts(now: Date): Promise<Array<{ id: string; title: string; participantUserIds: string[] }>> {
    return this.drizzle.db.transaction(async (dbTx) => {
      const duePacts = await dbTx
        .select({ id: pacts.id, title: pacts.title })
        .from(pacts)
        .where(and(eq(pacts.status, 'LOCKED'), lte(pacts.startsAt, now), isNull(pacts.deletedAt)))
        .for('update', { skipLocked: true });

      if (duePacts.length === 0) {
        return [];
      }

      const pactIds = duePacts.map((p) => p.id);
      await dbTx
        .update(pacts)
        .set({ status: 'ACTIVE', updatedAt: now })
        .where(inArray(pacts.id, pactIds));

      const participants = await dbTx
        .select({ pactId: pactParticipants.pactId, userId: pactParticipants.userId })
        .from(pactParticipants)
        .where(inArray(pactParticipants.pactId, pactIds));

      return duePacts.map((p) => ({
        id: p.id,
        title: p.title,
        participantUserIds: participants.filter((part) => part.pactId === p.id).map((part) => part.userId),
      }));
    });
  }

  async markOverduePendingCheckinsMissed(now: Date): Promise<number> {
    return this.drizzle.db.transaction(async (dbTx) => {
      const pendingRows = await dbTx
        .select({
          checkinId: pactCheckins.id,
          participantId: pactCheckins.participantId,
          dueAt: pactCheckins.dueAt,
          termsSnapshot: pacts.termsSnapshot,
        })
        .from(pactCheckins)
        .innerJoin(pacts, and(eq(pacts.id, pactCheckins.pactId), isNull(pacts.deletedAt)))
        .where(and(eq(pactCheckins.status, 'PENDING'), eq(pacts.status, 'ACTIVE'), lte(pactCheckins.dueAt, now)))
        .for('update', { skipLocked: true });

      let missedCount = 0;
      for (const row of pendingRows) {
        const graceMinutes = extractGracePeriodMinutes(row.termsSnapshot);
        const deadlineMs = row.dueAt.getTime() + graceMinutes * 60_000;
        if (now.getTime() > deadlineMs) {
          await dbTx
            .update(pactCheckins)
            .set({ status: 'MISSED' })
            .where(eq(pactCheckins.id, row.checkinId));

          await dbTx
            .update(pactParticipants)
            .set({ missedCount: sql`${pactParticipants.missedCount} + 1` })
            .where(eq(pactParticipants.id, row.participantId));

          missedCount += 1;
        }
      }

      return missedCount;
    });
  }

  async autoVerifyGraceWindowCheckins(now: Date): Promise<number> {
    const cutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const updated = await this.drizzle.db
      .update(pactCheckins)
      .set({
        status: 'VERIFIED',
        verifiedAt: now,
      })
      .where(and(eq(pactCheckins.status, 'SUBMITTED'), lte(pactCheckins.submittedAt, cutoff)))
      .returning({ id: pactCheckins.id });

    return updated.length;
  }

  async findSettlementCandidatePactIds(now: Date): Promise<string[]> {
    const rows = await this.drizzle.db
      .select({ id: pacts.id })
      .from(pacts)
      .where(
        and(
          inArray(pacts.status, ['ACTIVE', 'SETTLING']),
          lte(pacts.endsAt, now),
          isNull(pacts.deletedAt),
        ),
      );

    return rows.map((r) => r.id);
  }

  async runPactSettlementTransaction<T>(
    pactId: string,
    fn: (ctx: {
      db: DbOrTx;
      ledgerTx: DrizzleLedgerTxContext;
      pact: typeof pacts.$inferSelect;
      participants: Array<typeof pactParticipants.$inferSelect>;
      openDisputesCount: number;
    }) => Promise<T>,
  ): Promise<T | null> {
    return this.drizzle.db.transaction(async (dbTx) => {
      const db = dbTx as unknown as DbOrTx;
      const [pact] = await db
        .select()
        .from(pacts)
        .where(and(eq(pacts.id, pactId), isNull(pacts.deletedAt)))
        .for('update', { skipLocked: true })
        .limit(1);

      if (!pact || (pact.status !== 'ACTIVE' && pact.status !== 'SETTLING')) {
        return null;
      }

      const [openRows, participants] = await Promise.all([
        db
          .select({ total: count() })
          .from(disputes)
          .where(and(eq(disputes.pactId, pactId), inArray(disputes.status, ['OPEN', 'UNDER_REVIEW']))),
        db.select().from(pactParticipants).where(eq(pactParticipants.pactId, pactId)),
      ]);

      return fn({
        db,
        ledgerTx: new DrizzleLedgerTxContext(db),
        pact,
        participants,
        openDisputesCount: Number(openRows[0]?.total ?? 0),
      });
    });
  }

  async adjustUserTrustScore(db: DbOrTx, userId: string, delta: number): Promise<void> {
    if (delta === 0) return;
    await db
      .update(users)
      .set({
        trustScore: sql`LEAST(1000, GREATEST(0, ${users.trustScore} + ${delta}))`,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId));
  }
}
