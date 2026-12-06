import type { PactVaultRole } from '@/components/shared/role-gate';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  role: PactVaultRole;
  timezone: string;
  locale: 'vi' | 'en';
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface AuthResponsePayload {
  user: UserProfile;
  accessToken: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterInput {
  email: string;
  password: string;
  fullName: string;
  timezone?: string;
  locale?: 'vi' | 'en';
}
