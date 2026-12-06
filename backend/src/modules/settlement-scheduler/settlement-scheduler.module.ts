import { Module } from '@nestjs/common';
import { AuditObservabilityModule } from '../audit-observability/audit-observability.module';
import { EscrowLedgerModule } from '../escrow-ledger/escrow-ledger.module';
import { NotificationsInappModule } from '../notifications-inapp/notifications-inapp.module';
import { SettlementSchedulerService } from './application/use-cases/settlement-scheduler.service';
import { DrizzleSchedulerRepository } from './infrastructure/drizzle-scheduler.repository';
import { SchedulerController } from './presentation/scheduler.controller';

@Module({
  imports: [EscrowLedgerModule, NotificationsInappModule, AuditObservabilityModule],
  controllers: [SchedulerController],
  providers: [SettlementSchedulerService, DrizzleSchedulerRepository],
  exports: [SettlementSchedulerService],
})
export class SettlementSchedulerModule {}
