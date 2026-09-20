import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  // Company-scoped, concurrency-safe document numbering. Never SELECT
  // MAX(number)+1 — DocumentNumberingService issues a single atomic
  // `UPDATE ... SET current_number = current_number + 1 RETURNING`.
  await db.schema
    .createTable('document_sequences')
    .addColumn('company_id', 'uuid', (c) => c.notNull().references('companies.id'))
    .addColumn('document_type', 'varchar(30)', (c) => c.notNull())
    .addColumn('prefix', 'varchar(10)', (c) => c.notNull())
    .addColumn('padding', 'integer', (c) => c.notNull().defaultTo(6))
    .addColumn('current_number', 'integer', (c) => c.notNull().defaultTo(0))
    .addPrimaryKeyConstraint('document_sequences_pk', ['company_id', 'document_type'])
    .execute();

  await db.schema
    .createTable('audit_logs')
    .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('company_id', 'uuid', (c) => c.notNull().references('companies.id'))
    .addColumn('user_id', 'uuid', (c) => c.references('users.id'))
    .addColumn('action', 'varchar(100)', (c) => c.notNull())
    .addColumn('entity_type', 'varchar(50)', (c) => c.notNull())
    .addColumn('entity_id', 'uuid', (c) => c.notNull())
    .addColumn('metadata', 'jsonb')
    .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
    .execute();

  await db.schema
    .createIndex('audit_logs_entity_idx')
    .on('audit_logs')
    .columns(['entity_type', 'entity_id'])
    .execute();

  await db.schema
    .createIndex('audit_logs_company_idx')
    .on('audit_logs')
    .columns(['company_id', 'created_at'])
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('audit_logs').execute();
  await db.schema.dropTable('document_sequences').execute();
}
