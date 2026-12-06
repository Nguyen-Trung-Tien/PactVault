import { Module } from '@nestjs/common';
import { AuditObservabilityModule } from '../audit-observability/audit-observability.module';
import { EscrowLedgerModule } from '../escrow-ledger/escrow-ledger.module';
import { NotificationsInappModule } from '../notifications-inapp/notifications-inapp.module';
import { DISPUTES_REPOSITORY } from './application/ports/disputes.repository.port';
import { ArbitrationService } from './application/use-cases/arbitration.service';
import { DrizzleDisputesRepository } from './infrastructure/drizzle-disputes.repository';
import { ArbitrationController } from './presentation/arbitration.controller';
import { DisputesController } from './presentation/disputes.controller';

@Module({
  imports: [EscrowLedgerModule, NotificationsInappModule, AuditObservabilityModule],
  controllers: [DisputesController, ArbitrationController],
  providers: [
    ArbitrationService,
    {
      provide: DISPUTES_REPOSITORY,
      useClass: DrizzleDisputesRepository,
    },
  ],
  exports: [ArbitrationService, DISPUTES_REPOSITORY],
})
export class ArbitrationDisputesModule {}
