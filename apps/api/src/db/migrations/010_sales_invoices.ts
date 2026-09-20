import { Kysely, sql } from 'kysely';

const STATUSES = `('DRAFT','SUBMITTED','POSTED','CANCELLED')`;

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('sales_invoices')
    .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('company_id', 'uuid', (c) => c.notNull().references('companies.id'))
    .addColumn('invoice_number', 'varchar(30)', (c) => c.notNull())
    .addColumn('customer_id', 'uuid', (c) => c.notNull().references('customers.id'))
    .addColumn('sales_order_id', 'uuid', (c) => c.references('sales_orders.id'))
    .addColumn('sales_delivery_id', 'uuid', (c) => c.references('sales_deliveries.id'))
    .addColumn('invoice_date', 'date', (c) => c.notNull())
    .addColumn('due_date', 'date')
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
    .addUniqueConstraint('sales_invoices_company_number_unique', ['company_id', 'invoice_number'])
    .addCheckConstraint('sales_invoices_status_check', sql.raw(`status in ${STATUSES}`))
    .execute();

  await db.schema
    .createIndex('sales_invoices_company_status_idx')
    .on('sales_invoices')
    .columns(['company_id', 'status'])
    .execute();
  await db.schema
    .createIndex('sales_invoices_customer_idx')
    .on('sales_invoices')
    .columns(['customer_id'])
    .execute();

  await db.schema
    .createTable('sales_invoice_lines')
    .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('sales_invoice_id', 'uuid', (c) =>
      c.notNull().references('sales_invoices.id').onDelete('cascade'),
    )
    .addColumn('sales_order_line_id', 'uuid', (c) => c.references('sales_order_lines.id'))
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
    .addCheckConstraint('sales_invoice_lines_quantity_positive', sql`quantity > 0`)
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('sales_invoice_lines').execute();
  await db.schema.dropTable('sales_invoices').execute();
}
