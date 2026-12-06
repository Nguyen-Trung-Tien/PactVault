import { Injectable } from '@nestjs/common';
import { and, count, desc, eq, ilike, isNull, or } from 'drizzle-orm';
import { DrizzleService } from '../../../infrastructure/database/drizzle.service';
import { users } from '../../../infrastructure/database/schema';
import type { UserProfile } from '../domain/user.entity';
import type {
  AdminUpdateUserRoleInput,
  IUsersRepository,
  ListUsersQuery,
  UpdateProfileInput,
} from '../application/ports/users.repository.port';

const USER_SELECT = {
  id: users.id,
  email: users.email,
  fullName: users.fullName,
  role: users.role,
  timezone: users.timezone,
  locale: users.locale,
  trustScore: users.trustScore,
  isActive: users.isActive,
  createdAt: users.createdAt,
  updatedAt: users.updatedAt,
};

@Injectable()
export class DrizzleUsersRepository implements IUsersRepository {
  constructor(private readonly drizzle: DrizzleService) {}

  async findById(id: string): Promise<UserProfile | null> {
    const [row] = await this.drizzle.db
      .select(USER_SELECT)
      .from(users)
      .where(and(eq(users.id, id), isNull(users.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  async updateProfile(id: string, input: UpdateProfileInput): Promise<UserProfile | null> {
    const [row] = await this.drizzle.db
      .update(users)
      .set({
        ...(input.fullName !== undefined ? { fullName: input.fullName.trim() } : {}),
        ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
        ...(input.locale !== undefined ? { locale: input.locale } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(users.id, id), isNull(users.deletedAt)))
      .returning(USER_SELECT);
    return row ?? null;
  }

  async listUsers(query: ListUsersQuery): Promise<{ items: UserProfile[]; total: number }> {
    const conditions = [isNull(users.deletedAt)];
    if (query.role) {
      conditions.push(eq(users.role, query.role));
    }
    if (query.search && query.search.trim().length > 0) {
      const pattern = `%${query.search.trim()}%`;
      const searchCond = or(ilike(users.email, pattern), ilike(users.fullName, pattern));
      if (searchCond) {
        conditions.push(searchCond);
      }
    }

    const whereClause = and(...conditions);
    const offset = (query.page - 1) * query.limit;

    const [items, totalRows] = await Promise.all([
      this.drizzle.db
        .select(USER_SELECT)
        .from(users)
        .where(whereClause)
        .orderBy(desc(users.createdAt))
        .limit(query.limit)
        .offset(offset),
      this.drizzle.db.select({ total: count() }).from(users).where(whereClause),
    ]);

    return {
      items,
      total: Number(totalRows[0]?.total ?? 0),
    };
  }

  async countActiveSuperAdmins(): Promise<number> {
    const [row] = await this.drizzle.db
      .select({ total: count() })
      .from(users)
      .where(and(eq(users.role, 'SUPER_ADMIN'), eq(users.isActive, true), isNull(users.deletedAt)));
    return Number(row?.total ?? 0);
  }

  async updateRoleAndStatus(
    id: string,
    input: AdminUpdateUserRoleInput,
  ): Promise<UserProfile | null> {
    const [row] = await this.drizzle.db
      .update(users)
      .set({
        role: input.role,
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(users.id, id), isNull(users.deletedAt)))
      .returning(USER_SELECT);
    return row ?? null;
  }
}
