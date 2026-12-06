import { Injectable } from '@nestjs/common';
import { and, count, desc, eq, gte, lte, type SQL } from 'drizzle-orm';
import { DrizzleService } from '../../../infrastructure/database/drizzle.service';
import { auditLogs } from '../../../infrastructure/database/schema';
import type {
  AuditLogRecord,
  CreateAuditLogInput,
  DrizzleTx,
  IAuditLogsRepository,
  ListAuditLogsQuery,
} from '../application/ports/audit-logs.repository.port';

@Injectable()
export class DrizzleAuditLogsRepository implements IAuditLogsRepository {
  constructor(private readonly drizzle: DrizzleService) {}

  async append(input: CreateAuditLogInput, tx?: DrizzleTx): Promise<void> {
    const db = tx ?? this.drizzle.db;
    await db.insert(auditLogs).values({
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      requestId: input.requestId,
      ipAddress: input.ipAddress,
      metadata: input.metadata ?? {},
    });
  }

  async list(query: ListAuditLogsQuery): Promise<{ items: AuditLogRecord[]; total: number }> {
    const conditions: SQL[] = [];
    if (query.actorId) {
      conditions.push(eq(auditLogs.actorId, query.actorId));
    }
    if (query.entityType) {
      conditions.push(eq(auditLogs.entityType, query.entityType));
    }
    if (query.from) {
      conditions.push(gte(auditLogs.createdAt, query.from));
    }
    if (query.to) {
      conditions.push(lte(auditLogs.createdAt, query.to));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const offset = (query.page - 1) * query.limit;

    const [rows, totalRows] = await Promise.all([
      this.drizzle.db
        .select()
        .from(auditLogs)
        .where(whereClause)
        .orderBy(desc(auditLogs.createdAt))
        .limit(query.limit)
        .offset(offset),
      this.drizzle.db.select({ total: count() }).from(auditLogs).where(whereClause),
    ]);

    return {
      items: rows.map((row) => ({
        ...row,
        metadata: (row.metadata as Record<string, unknown>) ?? {},
      })),
      total: Number(totalRows[0]?.total ?? 0),
    };
  }
}
