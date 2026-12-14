import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import type { Db } from '../db/db.js';
import { auditLogs } from '../db/schema.js';

export interface AuditEntry {
  gymId: string;
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
}

@Injectable()
export class AuditService {
  constructor(@InjectDrizzle() private readonly db: Db) {}

  /** Pass a transaction (`tx`) so the audit row commits atomically with the change it records. */
  async record(entry: AuditEntry, tx: Db = this.db) {
    await tx.insert(auditLogs).values({
      gymId: entry.gymId,
      actorUserId: entry.actorUserId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      before: entry.before ?? null,
      after: entry.after ?? null,
    });
  }
}
