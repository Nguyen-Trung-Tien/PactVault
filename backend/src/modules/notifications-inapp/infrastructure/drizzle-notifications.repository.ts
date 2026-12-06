import { Injectable } from '@nestjs/common';
import { and, count, desc, eq } from 'drizzle-orm';
import { DrizzleService } from '../../../infrastructure/database/drizzle.service';
import { notifications } from '../../../infrastructure/database/schema';
import type { CreateNotificationInput, NotificationRecord } from '../domain/notification.entity';
import type {
  DrizzleTx,
  INotificationsRepository,
  ListNotificationsQuery,
} from '../application/ports/notifications.repository.port';

@Injectable()
export class DrizzleNotificationsRepository implements INotificationsRepository {
  constructor(private readonly drizzle: DrizzleService) {}

  async createMany(inputs: CreateNotificationInput[], tx?: DrizzleTx): Promise<void> {
    if (inputs.length === 0) {
      return;
    }
    const db = tx ?? this.drizzle.db;
    await db.insert(notifications).values(
      inputs.map((item) => ({
        userId: item.userId,
        type: item.type,
        payload: item.payload,
      })),
    );
  }

  async listByUser(
    userId: string,
    query: ListNotificationsQuery,
  ): Promise<{ items: NotificationRecord[]; total: number; unreadCount: number }> {
    const whereClause = query.unreadOnly
      ? and(eq(notifications.userId, userId), eq(notifications.isRead, false))
      : eq(notifications.userId, userId);

    const offset = (query.page - 1) * query.limit;

    const [rows, totalRows, unreadRows] = await Promise.all([
      this.drizzle.db
        .select()
        .from(notifications)
        .where(whereClause)
        .orderBy(desc(notifications.createdAt))
        .limit(query.limit)
        .offset(offset),
      this.drizzle.db.select({ total: count() }).from(notifications).where(whereClause),
      this.drizzle.db
        .select({ unread: count() })
        .from(notifications)
        .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false))),
    ]);

    return {
      items: rows.map((row) => ({
        ...row,
        payload: (row.payload as Record<string, unknown>) ?? {},
      })),
      total: Number(totalRows[0]?.total ?? 0),
      unreadCount: Number(unreadRows[0]?.unread ?? 0),
    };
  }

  async markRead(userId: string, notificationId: string): Promise<boolean> {
    const [updated] = await this.drizzle.db
      .update(notifications)
      .set({
        isRead: true,
        readAt: new Date(),
      })
      .where(and(eq(notifications.id, notificationId), eq(notifications.userId, userId)))
      .returning({ id: notifications.id });

    return Boolean(updated);
  }

  async markAllRead(userId: string): Promise<number> {
    const updated = await this.drizzle.db
      .update(notifications)
      .set({
        isRead: true,
        readAt: new Date(),
      })
      .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false)))
      .returning({ id: notifications.id });

    return updated.length;
  }
}
