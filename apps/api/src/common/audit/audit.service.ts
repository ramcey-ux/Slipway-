import { Inject, Injectable } from '@nestjs/common';
import { Kysely, Transaction } from 'kysely';
import { KYSELY_CONNECTION } from '../../db/database.module';
import { Database } from '../../db/types';

export interface AuditEntry {
  companyId: string;
  userId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class AuditService {
  constructor(@Inject(KYSELY_CONNECTION) private readonly db: Kysely<Database>) {}

  /**
   * Accepts either the module-level db or an open transaction so audit
   * writes commit atomically with the business mutation they describe.
   */
  async record(entry: AuditEntry, trx?: Transaction<Database>): Promise<void> {
    const executor = trx ?? this.db;
    await executor
      .insertInto('audit_logs')
      .values({
        company_id: entry.companyId,
        user_id: entry.userId,
        action: entry.action,
        entity_type: entry.entityType,
        entity_id: entry.entityId,
        metadata: entry.metadata ? JSON.stringify(entry.metadata) : null,
      })
      .execute();
  }
}
