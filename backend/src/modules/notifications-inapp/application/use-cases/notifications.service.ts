import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { AppException } from '../../../../common/exceptions/app.exception';
import type { CreateNotificationInput } from '../../domain/notification.entity';
import {
  type DrizzleTx,
  type INotificationsRepository,
  type ListNotificationsQuery,
  NOTIFICATIONS_REPOSITORY,
} from '../ports/notifications.repository.port';

@Injectable()
export class NotificationsService {
  constructor(
    @Inject(NOTIFICATIONS_REPOSITORY)
    private readonly notificationsRepo: INotificationsRepository,
  ) {}

  async notify(inputs: CreateNotificationInput[], tx?: DrizzleTx): Promise<void> {
    if (inputs.length === 0) {
      return;
    }
    await this.notificationsRepo.createMany(inputs, tx);
  }

  async listMine(userId: string, query: ListNotificationsQuery) {
    const { items, total, unreadCount } = await this.notificationsRepo.listByUser(userId, query);
    return {
      data: {
        items,
        unreadCount,
      },
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async markRead(userId: string, notificationId: string): Promise<{ read: true }> {
    const updated = await this.notificationsRepo.markRead(userId, notificationId);
    if (!updated) {
      throw new AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND, {
        entity: 'Notification',
        id: notificationId,
      });
    }
    return { read: true };
  }

  async markAllRead(userId: string): Promise<{ updatedCount: number }> {
    const updatedCount = await this.notificationsRepo.markAllRead(userId);
    return { updatedCount };
  }
}
