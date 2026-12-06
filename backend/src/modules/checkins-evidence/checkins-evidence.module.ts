import { Module } from '@nestjs/common';
import { AuditObservabilityModule } from '../audit-observability/audit-observability.module';
import { EscrowLedgerModule } from '../escrow-ledger/escrow-ledger.module';
import { NotificationsInappModule } from '../notifications-inapp/notifications-inapp.module';
import { CHECKINS_REPOSITORY } from './application/ports/checkins.repository.port';
import { CheckinsService } from './application/use-cases/checkins.service';
import { STORAGE_PORT } from './domain/storage.port';
import { DrizzleCheckinsRepository } from './infrastructure/drizzle-checkins.repository';
import { LocalSignedStorageAdapter } from './infrastructure/local-signed-storage.adapter';
import { CheckinsController } from './presentation/checkins.controller';
import { UploadsController } from './presentation/uploads.controller';

@Module({
  imports: [EscrowLedgerModule, NotificationsInappModule, AuditObservabilityModule],
  controllers: [CheckinsController, UploadsController],
  providers: [
    CheckinsService,
    {
      provide: CHECKINS_REPOSITORY,
      useClass: DrizzleCheckinsRepository,
    },
    {
      provide: STORAGE_PORT,
      useClass: LocalSignedStorageAdapter,
    },
  ],
  exports: [CheckinsService, CHECKINS_REPOSITORY, STORAGE_PORT],
})
export class CheckinsEvidenceModule {}
