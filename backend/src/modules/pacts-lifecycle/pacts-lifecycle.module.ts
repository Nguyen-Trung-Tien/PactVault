import { Module } from '@nestjs/common';
import { ClauseRulesModule } from '../clause-rules/clause-rules.module';
import { EscrowLedgerModule } from '../escrow-ledger/escrow-ledger.module';
import { PACTS_REPOSITORY } from './application/ports/pacts.repository.port';
import { PactsService } from './application/use-cases/pacts.service';
import { DrizzlePactsRepository } from './infrastructure/drizzle-pacts.repository';
import { PactsController } from './presentation/pacts.controller';

@Module({
  imports: [ClauseRulesModule, EscrowLedgerModule],
  controllers: [PactsController],
  providers: [
    PactsService,
    {
      provide: PACTS_REPOSITORY,
      useClass: DrizzlePactsRepository,
    },
  ],
  exports: [PactsService, PACTS_REPOSITORY],
})
export class PactsLifecycleModule {}
