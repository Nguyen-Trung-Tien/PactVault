import type { UserRole } from '../../../common/types/auth-user.type';

export interface AuthUserRecord {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  role: UserRole;
  timezone: string;
  locale: string;
  trustScore: number;
  isActive: boolean;
  createdAt: Date;
}

export interface SafeUserDto {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  timezone: string;
  locale: string;
  trustScore: number;
  isActive: boolean;
  createdAt: Date;
}

export interface SessionRecord {
  id: string;
  userId: string;
  familyId: string;
  refreshTokenHash: string;
  userAgent: string | null;
  ipAddress: string | null;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
}

export function toSafeUser(user: AuthUserRecord): SafeUserDto {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    timezone: user.timezone,
    locale: user.locale,
    trustScore: user.trustScore,
    isActive: user.isActive,
    createdAt: user.createdAt,
  };
}
