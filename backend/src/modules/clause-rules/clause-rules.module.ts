import { Module } from '@nestjs/common';
import { CLAUSE_RULES_REPOSITORY } from './application/ports/clause-rules.repository.port';
import { ClauseRulesService } from './application/use-cases/clause-rules.service';
import { DrizzleClauseRulesRepository } from './infrastructure/drizzle-clause-rules.repository';
import { ClauseRulesController } from './presentation/clause-rules.controller';

@Module({
  controllers: [ClauseRulesController],
  providers: [
    ClauseRulesService,
    {
      provide: CLAUSE_RULES_REPOSITORY,
      useClass: DrizzleClauseRulesRepository,
    },
  ],
  exports: [ClauseRulesService, CLAUSE_RULES_REPOSITORY],
})
export class ClauseRulesModule {}
