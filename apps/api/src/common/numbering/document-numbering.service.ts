import { Inject, Injectable } from '@nestjs/common';
import { Kysely, sql, Transaction } from 'kysely';
import { KYSELY_CONNECTION } from '../../db/database.module';
import { Database } from '../../db/types';

export type DocumentType =
  | 'QUOTATION'
  | 'SALES_ORDER'
  | 'SALES_DELIVERY'
  | 'CUSTOMER_RETURN'
  | 'SALES_INVOICE';

const SEQUENCE_CONFIG: Record<DocumentType, { prefix: string; padding: number }> = {
  QUOTATION: { prefix: 'QUO-', padding: 6 },
  SALES_ORDER: { prefix: 'SO-', padding: 6 },
  SALES_DELIVERY: { prefix: 'DEL-', padding: 6 },
  CUSTOMER_RETURN: { prefix: 'RET-', padding: 6 },
  SALES_INVOICE: { prefix: 'INV-', padding: 6 },
};

/**
 * Company-scoped, concurrency-safe document numbering.
 *
 * Uses a single atomic `INSERT ... ON CONFLICT DO UPDATE ... RETURNING`
 * statement. Postgres takes a row lock on the conflicting
 * (company_id, document_type) row for the duration of the statement, so
 * concurrent callers are serialized and each gets a strictly increasing,
 * unique number — no SELECT MAX(number)+1 race condition.
 */
@Injectable()
export class DocumentNumberingService {
  constructor(@Inject(KYSELY_CONNECTION) private readonly db: Kysely<Database>) {}

  async nextNumber(
    companyId: string,
    documentType: DocumentType,
    trx?: Transaction<Database>,
  ): Promise<string> {
    const executor = trx ?? this.db;
    const config = SEQUENCE_CONFIG[documentType];

    const result = await sql<{ current_number: number; prefix: string; padding: number }>`
      insert into document_sequences (company_id, document_type, prefix, padding, current_number)
      values (${companyId}, ${documentType}, ${config.prefix}, ${config.padding}, 1)
      on conflict (company_id, document_type)
      do update set current_number = document_sequences.current_number + 1
      returning current_number, prefix, padding
    `.execute(executor);

    const row = result.rows[0];
    const padded = String(row.current_number).padStart(row.padding, '0');
    return `${row.prefix}${padded}`;
  }
}
