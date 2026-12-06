import type { RequestWithId } from '../middleware/request-id.middleware';

export type UserRole = 'USER' | 'ARBITRATOR' | 'SUPER_ADMIN';

export interface AuthUser {
  userId: string;
  email: string;
  role: UserRole;
}

export interface RequestWithUser extends RequestWithId {
  user?: AuthUser;
}
