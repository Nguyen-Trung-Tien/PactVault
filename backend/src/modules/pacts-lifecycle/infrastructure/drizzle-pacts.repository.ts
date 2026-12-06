import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, ilike, inArray, isNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { UserRole } from '../../../common/types/auth-user.type';
import { DrizzleService } from '../../../infrastructure/database/drizzle.service';
import * as schema from '../../../infrastructure/database/schema';
import {
  auditLogs,
  pactCheckins,
  pactParticipants,
  pacts,
  users,
} from '../../../infrastructure/database/schema';
import type {
  PactTermsInput,
  ScanFinding,
} from '../../clause-scanner/domain/clause-scanner.engine';
import { DrizzleLedgerTxContext } from '../../escrow-ledger/infrastructure/drizzle-ledger.repository';
import type {
  CreatePactInput,
  IPactsRepository,
  IPactTxContext,
  ListPactsQuery,
  PactDetailRecord,
  PactParticipantRecord,
  PactRecord,
  UpdatePactInput,
} from '../application/ports/pacts.repository.port';

type DbOrTx = NodePgDatabase<typeof schema>;

function mapPactRow(row: typeof pacts.$inferSelect): PactRecord {
  return {
    id: row.id,
    creatorId: row.creatorId,
    templateId: row.templateId,
    title: row.title,
    pactType: row.pactType,
    status: row.status,
    stakeAmountVnd: row.stakeAmountVnd,
    timezone: row.timezone,
    checkinFrequencyHours: row.checkinFrequencyHours,
    maxMissedCheckins: row.maxMissedCheckins,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    termsJson: (row.termsJson as PactTermsInput) ?? {},
    pactScore: row.pactScore,
    lastScanFindings: (row.lastScanFindings as ScanFinding[]) ?? [],
    termsSnapshot: (row.termsSnapshot as Record<string, unknown> | null) ?? null,
    termsHash: row.termsHash,
    lockedAt: row.lockedAt,
    settledAt: row.settledAt,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

class DrizzlePactTxContext implements IPactTxContext {
  public readonly ledgerTx: DrizzleLedgerTxContext;

  constructor(private readonly tx: DbOrTx) {
    this.ledgerTx = new DrizzleLedgerTxContext(tx);
  }

  async findPactByIdForUpdate(pactId: string): Promise<PactRecord | null> {
    const [row] = await this.tx
      .select()
      .from(pacts)
      .where(and(eq(pacts.id, pactId), isNull(pacts.deletedAt)))
      .for('update')
      .limit(1);
    return row ? mapPactRow(row) : null;
  }

  async listParticipants(pactId: string): Promise<PactParticipantRecord[]> {
    return this.tx
      .select()
      .from(pactParticipants)
      .where(eq(pactParticipants.pactId, pactId))
      .orderBy(asc(pactParticipants.userId));
  }

  async markPactLocked(input: {
    pactId: string;
    termsSnapshot: Record<string, unknown>;
    termsHash: string;
    pactScore: number;
    lastScanFindings: ScanFinding[];
    lockedAt: Date;
  }): Promise<PactRecord> {
    const [updated] = await this.tx
      .update(pacts)
      .set({
        status: 'LOCKED',
        termsSnapshot: input.termsSnapshot,
        termsHash: input.termsHash,
        pactScore: input.pactScore,
        lastScanFindings: input.lastScanFindings,
        lockedAt: input.lockedAt,
        version: sql`${pacts.version} + 1`,
        updatedAt: input.lockedAt,
      })
      .where(eq(pacts.id, input.pactId))
      .returning();

    if (!updated) {
      throw new Error('Failed to lock pact');
    }
    return mapPactRow(updated);
  }

  async markParticipantStaked(
    participantId: string,
    stakeAmountVnd: number,
    stakedAt: Date,
  ): Promise<void> {
    await this.tx
      .update(pactParticipants)
      .set({
        status: 'STAKED',
        stakedAmountVnd: stakeAmountVnd,
        stakedAt,
      })
      .where(eq(pactParticipants.id, participantId));
  }

  async insertCheckins(
    rows: Array<{
      pactId: string;
      participantId: string;
      sequenceNo: number;
      dueAt: Date;
    }>,
  ): Promise<void> {
    await this.tx.insert(pactCheckins).values(
      rows.map((row) => ({
        pactId: row.pactId,
        participantId: row.participantId,
        sequenceNo: row.sequenceNo,
        dueAt: row.dueAt,
        status: 'PENDING' as const,
      })),
    );
  }

  async insertAuditLog(input: {
    actorId: string;
    actorRole: UserRole;
    action: string;
    entityType: string;
    entityId: string;
    requestId: string;
    ipAddress: string | null;
    metadata: Record<string, unknown>;
  }): Promise<void> {
    await this.tx.insert(auditLogs).values({
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      requestId: input.requestId,
      ipAddress: input.ipAddress,
      metadata: input.metadata,
    });
  }
}

@Injectable()
export class DrizzlePactsRepository implements IPactsRepository {
  constructor(private readonly drizzle: DrizzleService) {}

  async runInTransaction<T>(fn: (tx: IPactTxContext) => Promise<T>): Promise<T> {
    return this.drizzle.db.transaction(async (tx) => fn(new DrizzlePactTxContext(tx)));
  }

  async listUserPacts(
    userId: string,
    query: ListPactsQuery,
  ): Promise<{ items: PactRecord[]; total: number }> {
    const participantPactIds = this.drizzle.db
      .select({ pactId: pactParticipants.pactId })
      .from(pactParticipants)
      .where(eq(pactParticipants.userId, userId));

    const conditions = [isNull(pacts.deletedAt), inArray(pacts.id, participantPactIds)];

    if (query.status) {
      conditions.push(eq(pacts.status, query.status));
    }
    if (query.type) {
      conditions.push(eq(pacts.pactType, query.type));
    }
    if (query.search && query.search.trim().length > 0) {
      conditions.push(ilike(pacts.title, `%${query.search.trim()}%`));
    }

    const whereClause = and(...conditions);
    const offset = (query.page - 1) * query.limit;

    const [rows, totalRows] = await Promise.all([
      this.drizzle.db
        .select()
        .from(pacts)
        .where(whereClause)
        .orderBy(desc(pacts.createdAt))
        .limit(query.limit)
        .offset(offset),
      this.drizzle.db.select({ total: count() }).from(pacts).where(whereClause),
    ]);

    return {
      items: rows.map(mapPactRow),
      total: Number(totalRows[0]?.total ?? 0),
    };
  }

  async findDetailById(pactId: string): Promise<PactDetailRecord | null> {
    const [pact] = await this.drizzle.db
      .select()
      .from(pacts)
      .where(and(eq(pacts.id, pactId), isNull(pacts.deletedAt)))
      .limit(1);

    if (!pact) {
      return null;
    }

    const participantRows = await this.drizzle.db
      .select({
        id: pactParticipants.id,
        pactId: pactParticipants.pactId,
        userId: pactParticipants.userId,
        email: users.email,
        fullName: users.fullName,
        status: pactParticipants.status,
        stakedAmountVnd: pactParticipants.stakedAmountVnd,
        missedCount: pactParticipants.missedCount,
        signedAt: pactParticipants.signedAt,
        stakedAt: pactParticipants.stakedAt,
        payoutAmountVnd: pactParticipants.payoutAmountVnd,
      })
      .from(pactParticipants)
      .innerJoin(users, eq(pactParticipants.userId, users.id))
      .where(eq(pactParticipants.pactId, pactId))
      .orderBy(asc(pactParticipants.userId));

    return {
      ...mapPactRow(pact),
      participants: participantRows,
    };
  }

  async createPactWithCreator(input: CreatePactInput): Promise<PactDetailRecord> {
    const createdId = await this.drizzle.db.transaction(async (tx) => {
      const [created] = await tx
        .insert(pacts)
        .values({
          creatorId: input.creatorId,
          templateId: input.templateId ?? null,
          title: input.title.trim(),
          pactType: input.pactType,
          status: 'DRAFT',
          stakeAmountVnd: input.stakeAmountVnd,
          timezone: input.timezone,
          checkinFrequencyHours: input.checkinFrequencyHours,
          maxMissedCheckins: input.maxMissedCheckins,
          startsAt: input.startsAt,
          endsAt: input.endsAt,
          termsJson: input.termsJson,
        })
        .returning({ id: pacts.id });

      if (!created) {
        throw new Error('Failed to create pact');
      }

      await tx.insert(pactParticipants).values({
        pactId: created.id,
        userId: input.creatorId,
        status: 'ACCEPTED',
        signedAt: new Date(),
      });

      return created.id;
    });

    const detail = await this.findDetailById(createdId);
    if (!detail) {
      throw new Error('Created pact not found');
    }
    return detail;
  }

  async updatePact(pactId: string, input: UpdatePactInput): Promise<PactDetailRecord | null> {
    const [updated] = await this.drizzle.db
      .update(pacts)
      .set({
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.stakeAmountVnd !== undefined ? { stakeAmountVnd: input.stakeAmountVnd } : {}),
        ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
        ...(input.checkinFrequencyHours !== undefined
          ? { checkinFrequencyHours: input.checkinFrequencyHours }
          : {}),
        ...(input.maxMissedCheckins !== undefined
          ? { maxMissedCheckins: input.maxMissedCheckins }
          : {}),
        ...(input.startsAt !== undefined ? { startsAt: input.startsAt } : {}),
        ...(input.endsAt !== undefined ? { endsAt: input.endsAt } : {}),
        ...(input.termsJson !== undefined ? { termsJson: input.termsJson } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.pactScore !== undefined ? { pactScore: input.pactScore } : {}),
        ...(input.lastScanFindings !== undefined
          ? { lastScanFindings: input.lastScanFindings }
          : {}),
        version: sql`${pacts.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(pacts.id, pactId), isNull(pacts.deletedAt)))
      .returning({ id: pacts.id });

    if (!updated) {
      return null;
    }
    return this.findDetailById(updated.id);
  }

  async findActiveUsersByEmails(emails: string[]): Promise<Array<{ id: string; email: string }>> {
    if (emails.length === 0) {
      return [];
    }
    return this.drizzle.db
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(and(inArray(users.email, emails), isNull(users.deletedAt), eq(users.isActive, true)));
  }

  async inviteParticipants(pactId: string, userIds: string[]): Promise<PactParticipantRecord[]> {
    if (userIds.length > 0) {
      await this.drizzle.db
        .insert(pactParticipants)
        .values(
          userIds.map((userId) => ({
            pactId,
            userId,
            status: 'INVITED' as const,
          })),
        )
        .onConflictDoNothing({
          target: [pactParticipants.pactId, pactParticipants.userId],
        });
    }

    return this.drizzle.db
      .select({
        id: pactParticipants.id,
        pactId: pactParticipants.pactId,
        userId: pactParticipants.userId,
        email: users.email,
        fullName: users.fullName,
        status: pactParticipants.status,
        stakedAmountVnd: pactParticipants.stakedAmountVnd,
        missedCount: pactParticipants.missedCount,
        signedAt: pactParticipants.signedAt,
        stakedAt: pactParticipants.stakedAt,
        payoutAmountVnd: pactParticipants.payoutAmountVnd,
      })
      .from(pactParticipants)
      .innerJoin(users, eq(pactParticipants.userId, users.id))
      .where(eq(pactParticipants.pactId, pactId))
      .orderBy(asc(pactParticipants.userId));
  }

  async acceptInvitation(pactId: string, userId: string): Promise<PactParticipantRecord | null> {
    const [updated] = await this.drizzle.db
      .update(pactParticipants)
      .set({
        status: 'ACCEPTED',
        signedAt: new Date(),
      })
      .where(and(eq(pactParticipants.pactId, pactId), eq(pactParticipants.userId, userId)))
      .returning();

    return updated ?? null;
  }
}
