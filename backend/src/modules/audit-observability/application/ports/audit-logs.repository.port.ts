import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { UserRole } from '../../../../common/types/auth-user.type';
import type * as schema from '../../../../infrastructure/database/schema';

export const AUDIT_LOGS_REPOSITORY = Symbol('AUDIT_LOGS_REPOSITORY');

export type DrizzleTx = NodePgDatabase<typeof schema>;

export interface AuditLogRecord {
  id: string;
  actorId: string | null;
  actorRole: UserRole | null;
  action: string;
  entityType: string;
  entityId: string | null;
  requestId: string;
  ipAddress: string | null;
  metadata: Record<string, unknown>;
  createdAt: Date;
}

export interface CreateAuditLogInput {
  actorId: string | null;
  actorRole: UserRole | null;
  action: string;
  entityType: string;
  entityId: string | null;
  requestId: string;
  ipAddress: string | null;
  metadata?: Record<string, unknown>;
}

export interface ListAuditLogsQuery {
  page: number;
  limit: number;
  actorId?: string;
  entityType?: string;
  from?: Date;
  to?: Date;
}

export interface IAuditLogsRepository {
  append(input: CreateAuditLogInput, tx?: DrizzleTx): Promise<void>;
  list(query: ListAuditLogsQuery): Promise<{ items: AuditLogRecord[]; total: number }>;
}
