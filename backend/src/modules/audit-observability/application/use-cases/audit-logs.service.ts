import { Inject, Injectable } from '@nestjs/common';
import {
  AUDIT_LOGS_REPOSITORY,
  type CreateAuditLogInput,
  type DrizzleTx,
  type IAuditLogsRepository,
  type ListAuditLogsQuery,
} from '../ports/audit-logs.repository.port';

@Injectable()
export class AuditLogsService {
  constructor(
    @Inject(AUDIT_LOGS_REPOSITORY)
    private readonly auditLogsRepo: IAuditLogsRepository,
  ) {}

  async record(input: CreateAuditLogInput, tx?: DrizzleTx): Promise<void> {
    await this.auditLogsRepo.append(input, tx);
  }

  async listAdminAuditLogs(query: ListAuditLogsQuery) {
    const { items, total } = await this.auditLogsRepo.list(query);
    return {
      data: items,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }
}
