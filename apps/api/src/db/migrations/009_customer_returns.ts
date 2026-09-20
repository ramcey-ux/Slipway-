import { Kysely, sql } from 'kysely';

const STATUSES = `('DRAFT','SUBMITTED','POSTED','CANCELLED')`;

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('customer_returns')
    .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('company_id', 'uuid', (c) => c.notNull().references('companies.id'))
    .addColumn('return_number', 'varchar(30)', (c) => c.notNull())
    .addColumn('customer_id', 'uuid', (c) => c.notNull().references('customers.id'))
    .addColumn('sales_order_id', 'uuid', (c) => c.references('sales_orders.id'))
    .addColumn('sales_delivery_id', 'uuid', (c) => c.references('sales_deliveries.id'))
    .addColumn('warehouse_id', 'uuid', (c) => c.notNull().references('warehouses.id'))
    .addColumn('return_date', 'date', (c) => c.notNull())
    .addColumn('reason', 'text')
    .addColumn('status', 'varchar(20)', (c) => c.notNull().defaultTo('DRAFT'))
    .addColumn('notes', 'text')
    .addColumn('created_by', 'uuid', (c) => c.notNull().references('users.id'))
    .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
    .addColumn('updated_by', 'uuid', (c) => c.references('users.id'))
    .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
    .addColumn('posted_at', 'timestamptz')
    .addColumn('posted_by', 'uuid', (c) => c.references('users.id'))
    .addUniqueConstraint('customer_returns_company_number_unique', [
      'company_id',
      'return_number',
    ])
    .addCheckConstraint('customer_returns_status_check', sql.raw(`status in ${STATUSES}`))
    .execute();

  await db.schema
    .createIndex('customer_returns_company_status_idx')
    .on('customer_returns')
    .columns(['company_id', 'status'])
    .execute();

  await db.schema
    .createTable('customer_return_lines')
    .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('customer_return_id', 'uuid', (c) =>
      c.notNull().references('customer_returns.id').onDelete('cascade'),
    )
    .addColumn('sales_order_line_id', 'uuid', (c) => c.references('sales_order_lines.id'))
    .addColumn('item_id', 'uuid', (c) => c.notNull().references('items.id'))
    .addColumn('item_code_snapshot', 'varchar(50)', (c) => c.notNull())
    .addColumn('item_name_snapshot', 'varchar(200)', (c) => c.notNull())
    .addColumn('uom', 'varchar(20)', (c) => c.notNull())
    .addColumn('quantity', 'numeric(14, 3)', (c) => c.notNull())
    .addColumn('warehouse_id', 'uuid', (c) => c.notNull().references('warehouses.id'))
    .addColumn('location_id', 'uuid', (c) => c.references('warehouse_locations.id'))
    .addCheckConstraint('customer_return_lines_quantity_positive', sql`quantity > 0`)
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('customer_return_lines').execute();
  await db.schema.dropTable('customer_returns').execute();
}
