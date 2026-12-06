import { Injectable } from '@nestjs/common';
import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import { DrizzleService } from '../../../infrastructure/database/drizzle.service';
import { ledgerAccounts, sessions, users } from '../../../infrastructure/database/schema';
import type { AuthUserRecord, SessionRecord } from '../domain/auth.types';
import type {
  CreateSessionInput,
  CreateUserInput,
  IAuthRepository,
} from '../application/ports/auth.repository.port';

@Injectable()
export class DrizzleAuthRepository implements IAuthRepository {
  constructor(private readonly drizzle: DrizzleService) {}

  async findActiveUserByEmail(email: string): Promise<AuthUserRecord | null> {
    const [row] = await this.drizzle.db
      .select()
      .from(users)
      .where(and(eq(users.email, email), isNull(users.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  async findActiveUserById(userId: string): Promise<AuthUserRecord | null> {
    const [row] = await this.drizzle.db
      .select()
      .from(users)
      .where(and(eq(users.id, userId), isNull(users.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  async createUserWithLedgerAccounts(input: CreateUserInput): Promise<AuthUserRecord> {
    return this.drizzle.db.transaction(async (tx) => {
      const [created] = await tx
        .insert(users)
        .values({
          email: input.email,
          passwordHash: input.passwordHash,
          fullName: input.fullName,
          timezone: input.timezone,
          locale: input.locale,
          role: 'USER',
        })
        .returning();

      if (!created) {
        throw new Error('Failed to create user');
      }

      await tx.insert(ledgerAccounts).values([
        { userId: created.id, accountType: 'USER_AVAILABLE', balanceVnd: 0 },
        { userId: created.id, accountType: 'USER_ESCROW', balanceVnd: 0 },
        { userId: created.id, accountType: 'USER_DISPUTE_HOLD', balanceVnd: 0 },
      ]);

      return created;
    });
  }

  async createSession(input: CreateSessionInput): Promise<SessionRecord> {
    const [created] = await this.drizzle.db
      .insert(sessions)
      .values({
        userId: input.userId,
        familyId: input.familyId,
        refreshTokenHash: input.refreshTokenHash,
        userAgent: input.userAgent,
        ipAddress: input.ipAddress,
        expiresAt: input.expiresAt,
      })
      .returning();

    if (!created) {
      throw new Error('Failed to create session');
    }
    return created;
  }

  async findSessionByTokenHash(tokenHash: string): Promise<SessionRecord | null> {
    const [row] = await this.drizzle.db
      .select()
      .from(sessions)
      .where(eq(sessions.refreshTokenHash, tokenHash))
      .limit(1);
    return row ?? null;
  }

  async rotateSession(
    oldSessionId: string,
    nextSession: CreateSessionInput,
  ): Promise<SessionRecord> {
    return this.drizzle.db.transaction(async (tx) => {
      await tx
        .update(sessions)
        .set({ revokedAt: new Date() })
        .where(eq(sessions.id, oldSessionId));

      const [created] = await tx
        .insert(sessions)
        .values({
          userId: nextSession.userId,
          familyId: nextSession.familyId,
          refreshTokenHash: nextSession.refreshTokenHash,
          userAgent: nextSession.userAgent,
          ipAddress: nextSession.ipAddress,
          expiresAt: nextSession.expiresAt,
        })
        .returning();

      if (!created) {
        throw new Error('Failed to rotate session');
      }
      return created;
    });
  }

  async revokeSession(sessionId: string): Promise<void> {
    await this.drizzle.db
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(eq(sessions.id, sessionId));
  }

  async revokeSessionFamily(familyId: string): Promise<void> {
    await this.drizzle.db
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(and(eq(sessions.familyId, familyId), isNull(sessions.revokedAt)));
  }

  async listActiveSessionsByUser(userId: string): Promise<SessionRecord[]> {
    return this.drizzle.db
      .select()
      .from(sessions)
      .where(
        and(
          eq(sessions.userId, userId),
          isNull(sessions.revokedAt),
          gt(sessions.expiresAt, new Date()),
        ),
      )
      .orderBy(desc(sessions.createdAt));
  }

  async findSessionById(sessionId: string): Promise<SessionRecord | null> {
    const [row] = await this.drizzle.db
      .select()
      .from(sessions)
      .where(eq(sessions.id, sessionId))
      .limit(1);
    return row ?? null;
  }
}
