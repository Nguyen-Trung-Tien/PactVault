import { Module } from '@nestjs/common';
import { ClauseRulesModule } from '../clause-rules/clause-rules.module';
import { ClauseScannerService } from './application/use-cases/clause-scanner.service';
import { ClauseScannerController } from './presentation/clause-scanner.controller';

@Module({
  imports: [ClauseRulesModule],
  controllers: [ClauseScannerController],
  providers: [ClauseScannerService],
  exports: [ClauseScannerService],
})
export class ClauseScannerModule {}
