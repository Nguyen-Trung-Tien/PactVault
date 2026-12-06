import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type * as schema from '../../../../infrastructure/database/schema';
import type { CreateNotificationInput, NotificationRecord } from '../../domain/notification.entity';

export const NOTIFICATIONS_REPOSITORY = Symbol('NOTIFICATIONS_REPOSITORY');

export type DrizzleTx = NodePgDatabase<typeof schema>;

export interface ListNotificationsQuery {
  page: number;
  limit: number;
  unreadOnly?: boolean;
}

export interface INotificationsRepository {
  createMany(inputs: CreateNotificationInput[], tx?: DrizzleTx): Promise<void>;
  listByUser(
    userId: string,
    query: ListNotificationsQuery,
  ): Promise<{ items: NotificationRecord[]; total: number; unreadCount: number }>;
  markRead(userId: string, notificationId: string): Promise<boolean>;
  markAllRead(userId: string): Promise<number>;
}
