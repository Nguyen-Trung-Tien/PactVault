import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import argon2 from 'argon2';
import { AppException } from '../../../../common/exceptions/app.exception';
import type { EnvConfig } from '../../../../config/env.schema';
import { type SafeUserDto, toSafeUser } from '../../domain/auth.types';
import { AUTH_REPOSITORY, type IAuthRepository } from '../ports/auth.repository.port';

export interface LoginInput {
  email: string;
  password: string;
  userAgent: string | null;
  ipAddress: string | null;
}

export interface RegisterInput extends LoginInput {
  fullName: string;
  timezone?: string;
  locale?: string;
}

export interface AuthResult {
  user: SafeUserDto;
  accessToken: string;
  refreshToken: string;
}

export interface RefreshResult {
  accessToken: string;
  refreshToken: string;
}

const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

@Injectable()
export class AuthService {
  constructor(
    @Inject(AUTH_REPOSITORY) private readonly authRepo: IAuthRepository,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService<EnvConfig, true>,
  ) {}

  async register(input: RegisterInput): Promise<AuthResult> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const existing = await this.authRepo.findActiveUserByEmail(normalizedEmail);
    if (existing) {
      throw new AppException('VALIDATION_FAILED', HttpStatus.BAD_REQUEST, {
        fields: ['email'],
        reason: 'EMAIL_ALREADY_EXISTS',
      });
    }

    const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
    const user = await this.authRepo.createUserWithLedgerAccounts({
      email: normalizedEmail,
      passwordHash,
      fullName: input.fullName.trim(),
      timezone: input.timezone ?? 'Asia/Ho_Chi_Minh',
      locale: input.locale ?? 'vi',
    });

    const accessToken = await this.signAccessToken(user.id, user.email, user.role);
    const refreshToken = this.generateRefreshToken();
    await this.authRepo.createSession({
      userId: user.id,
      familyId: randomUUID(),
      refreshTokenHash: this.hashToken(refreshToken),
      userAgent: input.userAgent,
      ipAddress: input.ipAddress,
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    });

    return {
      user: toSafeUser(user),
      accessToken,
      refreshToken,
    };
  }

  async login(input: LoginInput): Promise<AuthResult> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const user = await this.authRepo.findActiveUserByEmail(normalizedEmail);
    if (!user || !user.isActive) {
      throw new AppException('AUTH_INVALID_CREDENTIALS', HttpStatus.UNAUTHORIZED);
    }

    const valid = await argon2.verify(user.passwordHash, input.password);
    if (!valid) {
      throw new AppException('AUTH_INVALID_CREDENTIALS', HttpStatus.UNAUTHORIZED);
    }

    const accessToken = await this.signAccessToken(user.id, user.email, user.role);
    const refreshToken = this.generateRefreshToken();
    await this.authRepo.createSession({
      userId: user.id,
      familyId: randomUUID(),
      refreshTokenHash: this.hashToken(refreshToken),
      userAgent: input.userAgent,
      ipAddress: input.ipAddress,
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    });

    return {
      user: toSafeUser(user),
      accessToken,
      refreshToken,
    };
  }

  async refresh(
    rawRefreshToken: string | undefined,
    userAgent: string | null,
    ipAddress: string | null,
  ): Promise<RefreshResult> {
    if (!rawRefreshToken) {
      throw new AppException('AUTH_INVALID_CREDENTIALS', HttpStatus.UNAUTHORIZED);
    }

    const tokenHash = this.hashToken(rawRefreshToken);
    const session = await this.authRepo.findSessionByTokenHash(tokenHash);
    if (!session) {
      throw new AppException('AUTH_INVALID_CREDENTIALS', HttpStatus.UNAUTHORIZED);
    }

    if (session.revokedAt !== null) {
      await this.authRepo.revokeSessionFamily(session.familyId);
      throw new AppException('AUTH_TOKEN_REUSE_DETECTED', HttpStatus.UNAUTHORIZED, {
        familyId: session.familyId,
      });
    }

    if (session.expiresAt.getTime() <= Date.now()) {
      throw new AppException('AUTH_TOKEN_EXPIRED', HttpStatus.UNAUTHORIZED);
    }

    const user = await this.authRepo.findActiveUserById(session.userId);
    if (!user || !user.isActive) {
      await this.authRepo.revokeSessionFamily(session.familyId);
      throw new AppException('AUTH_INVALID_CREDENTIALS', HttpStatus.UNAUTHORIZED);
    }

    const nextRefreshToken = this.generateRefreshToken();
    await this.authRepo.rotateSession(session.id, {
      userId: user.id,
      familyId: session.familyId,
      refreshTokenHash: this.hashToken(nextRefreshToken),
      userAgent,
      ipAddress,
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    });

    const accessToken = await this.signAccessToken(user.id, user.email, user.role);
    return {
      accessToken,
      refreshToken: nextRefreshToken,
    };
  }

  async logout(rawRefreshToken: string | undefined): Promise<{ loggedOut: true }> {
    if (rawRefreshToken) {
      const session = await this.authRepo.findSessionByTokenHash(this.hashToken(rawRefreshToken));
      if (session && session.revokedAt === null) {
        await this.authRepo.revokeSession(session.id);
      }
    }
    return { loggedOut: true };
  }

  async listSessions(userId: string): Promise<
    Array<{
      id: string;
      userAgent: string | null;
      ipAddress: string | null;
      expiresAt: Date;
      createdAt: Date;
    }>
  > {
    const rows = await this.authRepo.listActiveSessionsByUser(userId);
    return rows.map((s) => ({
      id: s.id,
      userAgent: s.userAgent,
      ipAddress: s.ipAddress,
      expiresAt: s.expiresAt,
      createdAt: s.createdAt,
    }));
  }

  async revokeSession(userId: string, sessionId: string): Promise<{ revoked: true }> {
    const session = await this.authRepo.findSessionById(sessionId);
    if (!session) {
      throw new AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND, {
        entity: 'Session',
        id: sessionId,
      });
    }
    if (session.userId !== userId) {
      throw new AppException('AUTH_FORBIDDEN_SCOPE', HttpStatus.FORBIDDEN, {
        resource: 'Session',
        id: sessionId,
      });
    }
    if (session.revokedAt === null) {
      await this.authRepo.revokeSession(session.id);
    }
    return { revoked: true };
  }

  private async signAccessToken(userId: string, email: string, role: string): Promise<string> {
    const secret = this.configService.get('JWT_ACCESS_SECRET', { infer: true });
    return this.jwtService.signAsync(
      { sub: userId, email, role, type: 'access' },
      { secret, expiresIn: '15m' },
    );
  }

  private generateRefreshToken(): string {
    return randomBytes(48).toString('hex');
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
