import type { UserRole } from '../../../../common/types/auth-user.type';
import type { UserProfile } from '../../domain/user.entity';

export const USERS_REPOSITORY = Symbol('USERS_REPOSITORY');

export interface ListUsersQuery {
  page: number;
  limit: number;
  search?: string;
  role?: UserRole;
}

export interface UpdateProfileInput {
  fullName?: string;
  timezone?: string;
  locale?: 'vi' | 'en';
}

export interface AdminUpdateUserRoleInput {
  role: UserRole;
  isActive?: boolean;
}

export interface IUsersRepository {
  findById(id: string): Promise<UserProfile | null>;
  updateProfile(id: string, input: UpdateProfileInput): Promise<UserProfile | null>;
  listUsers(query: ListUsersQuery): Promise<{ items: UserProfile[]; total: number }>;
  countActiveSuperAdmins(): Promise<number>;
  updateRoleAndStatus(
    id: string,
    input: AdminUpdateUserRoleInput,
  ): Promise<UserProfile | null>;
}
