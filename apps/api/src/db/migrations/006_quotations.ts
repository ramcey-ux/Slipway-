import { Kysely, sql } from 'kysely';

const STATUSES = `('DRAFT','SENT','ACCEPTED','REJECTED','EXPIRED','CANCELLED','CLOSED')`;

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('quotations')
    .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('company_id', 'uuid', (c) => c.notNull().references('companies.id'))
    .addColumn('quotation_number', 'varchar(30)', (c) => c.notNull())
    .addColumn('customer_id', 'uuid', (c) => c.notNull().references('customers.id'))
    .addColumn('quotation_date', 'date', (c) => c.notNull())
    .addColumn('valid_until', 'date')
    .addColumn('salesperson_id', 'uuid', (c) => c.references('users.id'))
    .addColumn('currency', 'varchar(3)', (c) => c.notNull())
    .addColumn('notes', 'text')
    .addColumn('status', 'varchar(20)', (c) => c.notNull().defaultTo('DRAFT'))
    .addColumn('subtotal', 'numeric(14, 2)', (c) => c.notNull().defaultTo(0))
    .addColumn('discount_total', 'numeric(14, 2)', (c) => c.notNull().defaultTo(0))
    .addColumn('tax_total', 'numeric(14, 2)', (c) => c.notNull().defaultTo(0))
    .addColumn('total', 'numeric(14, 2)', (c) => c.notNull().defaultTo(0))
    .addColumn('created_by', 'uuid', (c) => c.notNull().references('users.id'))
    .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
    .addColumn('updated_by', 'uuid', (c) => c.references('users.id'))
    .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
    .addUniqueConstraint('quotations_company_number_unique', ['company_id', 'quotation_number'])
    .addCheckConstraint('quotations_status_check', sql.raw(`status in ${STATUSES}`))
    .execute();

  await db.schema
    .createIndex('quotations_company_status_idx')
    .on('quotations')
    .columns(['company_id', 'status'])
    .execute();
  await db.schema
    .createIndex('quotations_customer_idx')
    .on('quotations')
    .columns(['customer_id'])
    .execute();

  await db.schema
    .createTable('quotation_lines')
    .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('quotation_id', 'uuid', (c) =>
      c.notNull().references('quotations.id').onDelete('cascade'),
    )
    .addColumn('line_no', 'integer', (c) => c.notNull())
    .addColumn('item_id', 'uuid', (c) => c.notNull().references('items.id'))
    .addColumn('item_code_snapshot', 'varchar(50)', (c) => c.notNull())
    .addColumn('item_name_snapshot', 'varchar(200)', (c) => c.notNull())
    .addColumn('uom', 'varchar(20)', (c) => c.notNull())
    .addColumn('quantity', 'numeric(14, 3)', (c) => c.notNull())
    .addColumn('unit_price', 'numeric(14, 2)', (c) => c.notNull())
    .addColumn('discount_amount', 'numeric(14, 2)', (c) => c.notNull().defaultTo(0))
    .addColumn('tax_rate', 'numeric(6, 3)', (c) => c.notNull().defaultTo(0))
    .addColumn('tax_amount', 'numeric(14, 2)', (c) => c.notNull().defaultTo(0))
    .addColumn('line_total', 'numeric(14, 2)', (c) => c.notNull())
    .addColumn('notes', 'text')
    .addCheckConstraint('quotation_lines_quantity_positive', sql`quantity > 0`)
    .addUniqueConstraint('quotation_lines_quotation_lineno_unique', ['quotation_id', 'line_no'])
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('quotation_lines').execute();
  await db.schema.dropTable('quotations').execute();
}
