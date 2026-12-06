import { Module } from '@nestjs/common';
import { AUDIT_LOGS_REPOSITORY } from './application/ports/audit-logs.repository.port';
import { AuditLogsService } from './application/use-cases/audit-logs.service';
import { DrizzleAuditLogsRepository } from './infrastructure/drizzle-audit-logs.repository';
import { AuditLogsController } from './presentation/audit-logs.controller';

@Module({
  controllers: [AuditLogsController],
  providers: [
    AuditLogsService,
    {
      provide: AUDIT_LOGS_REPOSITORY,
      useClass: DrizzleAuditLogsRepository,
    },
  ],
  exports: [AuditLogsService, AUDIT_LOGS_REPOSITORY],
})
export class AuditObservabilityModule {}
