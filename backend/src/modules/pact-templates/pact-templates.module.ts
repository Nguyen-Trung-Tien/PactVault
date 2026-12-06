import { Module } from '@nestjs/common';
import { PACT_TEMPLATES_REPOSITORY } from './application/ports/pact-templates.repository.port';
import { PactTemplatesService } from './application/use-cases/pact-templates.service';
import { DrizzlePactTemplatesRepository } from './infrastructure/drizzle-pact-templates.repository';
import { PactTemplatesController } from './presentation/pact-templates.controller';

@Module({
  controllers: [PactTemplatesController],
  providers: [
    PactTemplatesService,
    {
      provide: PACT_TEMPLATES_REPOSITORY,
      useClass: DrizzlePactTemplatesRepository,
    },
  ],
  exports: [PactTemplatesService],
})
export class PactTemplatesModule {}
