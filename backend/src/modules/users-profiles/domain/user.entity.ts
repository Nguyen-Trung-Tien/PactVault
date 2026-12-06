import type { UserRole } from '../../../common/types/auth-user.type';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  timezone: string;
  locale: string;
  trustScore: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}
