import type { AuthUserRecord, SessionRecord } from '../../domain/auth.types';

export const AUTH_REPOSITORY = Symbol('AUTH_REPOSITORY');

export interface CreateUserInput {
  email: string;
  passwordHash: string;
  fullName: string;
  timezone: string;
  locale: string;
}

export interface CreateSessionInput {
  userId: string;
  familyId: string;
  refreshTokenHash: string;
  userAgent: string | null;
  ipAddress: string | null;
  expiresAt: Date;
}

export interface IAuthRepository {
  findActiveUserByEmail(email: string): Promise<AuthUserRecord | null>;
  findActiveUserById(userId: string): Promise<AuthUserRecord | null>;
  createUserWithLedgerAccounts(input: CreateUserInput): Promise<AuthUserRecord>;
  createSession(input: CreateSessionInput): Promise<SessionRecord>;
  findSessionByTokenHash(tokenHash: string): Promise<SessionRecord | null>;
  rotateSession(oldSessionId: string, nextSession: CreateSessionInput): Promise<SessionRecord>;
  revokeSession(sessionId: string): Promise<void>;
  revokeSessionFamily(familyId: string): Promise<void>;
  listActiveSessionsByUser(userId: string): Promise<SessionRecord[]>;
  findSessionById(sessionId: string): Promise<SessionRecord | null>;
}
