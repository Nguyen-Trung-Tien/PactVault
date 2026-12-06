import { Module } from '@nestjs/common';
import { NOTIFICATIONS_REPOSITORY } from './application/ports/notifications.repository.port';
import { NotificationsService } from './application/use-cases/notifications.service';
import { DrizzleNotificationsRepository } from './infrastructure/drizzle-notifications.repository';
import { NotificationsController } from './presentation/notifications.controller';

@Module({
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    {
      provide: NOTIFICATIONS_REPOSITORY,
      useClass: DrizzleNotificationsRepository,
    },
  ],
  exports: [NotificationsService, NOTIFICATIONS_REPOSITORY],
})
export class NotificationsInappModule {}
