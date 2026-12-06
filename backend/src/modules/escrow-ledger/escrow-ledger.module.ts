import { Module } from '@nestjs/common';
import { LEDGER_REPOSITORY } from './application/ports/ledger.repository.port';
import { LedgerService } from './application/use-cases/ledger.service';
import { DrizzleLedgerRepository } from './infrastructure/drizzle-ledger.repository';
import { WalletController } from './presentation/wallet.controller';

@Module({
  controllers: [WalletController],
  providers: [
    LedgerService,
    {
      provide: LEDGER_REPOSITORY,
      useClass: DrizzleLedgerRepository,
    },
  ],
  exports: [LedgerService, LEDGER_REPOSITORY],
})
export class EscrowLedgerModule {}
