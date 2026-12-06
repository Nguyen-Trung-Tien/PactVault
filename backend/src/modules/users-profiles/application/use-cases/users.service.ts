import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { AppException } from '../../../../common/exceptions/app.exception';
import type { UserProfile } from '../../domain/user.entity';
import {
  type AdminUpdateUserRoleInput,
  type IUsersRepository,
  type ListUsersQuery,
  type UpdateProfileInput,
  USERS_REPOSITORY,
} from '../ports/users.repository.port';

@Injectable()
export class UsersService {
  constructor(
    @Inject(USERS_REPOSITORY) private readonly usersRepo: IUsersRepository,
  ) {}

  async getMe(userId: string): Promise<UserProfile> {
    const user = await this.usersRepo.findById(userId);
    if (!user) {
      throw new AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND, {
        entity: 'User',
        id: userId,
      });
    }
    return user;
  }

  async updateMe(userId: string, input: UpdateProfileInput): Promise<UserProfile> {
    if (input.timezone) {
      try {
        Intl.DateTimeFormat(undefined, { timeZone: input.timezone });
      } catch {
        throw new AppException('VALIDATION_FAILED', HttpStatus.BAD_REQUEST, {
          fields: ['timezone'],
        });
      }
    }

    const updated = await this.usersRepo.updateProfile(userId, input);
    if (!updated) {
      throw new AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND, {
        entity: 'User',
        id: userId,
      });
    }
    return updated;
  }

  async adminListUsers(query: ListUsersQuery) {
    const { items, total } = await this.usersRepo.listUsers(query);
    return {
      data: items,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async adminUpdateUserRole(
    targetUserId: string,
    input: AdminUpdateUserRoleInput,
  ): Promise<UserProfile> {
    const target = await this.usersRepo.findById(targetUserId);
    if (!target) {
      throw new AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND, {
        entity: 'User',
        id: targetUserId,
      });
    }

    const isDemotingSuperAdmin =
      target.role === 'SUPER_ADMIN' &&
      target.isActive &&
      (input.role !== 'SUPER_ADMIN' || input.isActive === false);

    if (isDemotingSuperAdmin) {
      const superAdminCount = await this.usersRepo.countActiveSuperAdmins();
      if (superAdminCount <= 1) {
        throw new AppException('ADMIN_LAST_SUPER_ADMIN', HttpStatus.CONFLICT, {
          userId: targetUserId,
        });
      }
    }

    const updated = await this.usersRepo.updateRoleAndStatus(targetUserId, input);
    if (!updated) {
      throw new AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND, {
        entity: 'User',
        id: targetUserId,
      });
    }
    return updated;
  }
}
