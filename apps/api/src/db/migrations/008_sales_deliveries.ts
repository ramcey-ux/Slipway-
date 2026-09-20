import { Kysely, sql } from 'kysely';

const STATUSES = `('DRAFT','SUBMITTED','POSTED','CANCELLED')`;

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('sales_deliveries')
    .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('company_id', 'uuid', (c) => c.notNull().references('companies.id'))
    .addColumn('delivery_number', 'varchar(30)', (c) => c.notNull())
    .addColumn('sales_order_id', 'uuid', (c) => c.notNull().references('sales_orders.id'))
    .addColumn('customer_id', 'uuid', (c) => c.notNull().references('customers.id'))
    .addColumn('warehouse_id', 'uuid', (c) => c.notNull().references('warehouses.id'))
    .addColumn('delivery_date', 'date', (c) => c.notNull())
    .addColumn('status', 'varchar(20)', (c) => c.notNull().defaultTo('DRAFT'))
    .addColumn('notes', 'text')
    .addColumn('created_by', 'uuid', (c) => c.notNull().references('users.id'))
    .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
    .addColumn('updated_by', 'uuid', (c) => c.references('users.id'))
    .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
    .addColumn('posted_at', 'timestamptz')
    .addColumn('posted_by', 'uuid', (c) => c.references('users.id'))
    .addUniqueConstraint('sales_deliveries_company_number_unique', [
      'company_id',
      'delivery_number',
    ])
    .addCheckConstraint('sales_deliveries_status_check', sql.raw(`status in ${STATUSES}`))
    .execute();

  await db.schema
    .createIndex('sales_deliveries_order_idx')
    .on('sales_deliveries')
    .columns(['sales_order_id'])
    .execute();
  await db.schema
    .createIndex('sales_deliveries_company_status_idx')
    .on('sales_deliveries')
    .columns(['company_id', 'status'])
    .execute();

  await db.schema
    .createTable('sales_delivery_lines')
    .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('sales_delivery_id', 'uuid', (c) =>
      c.notNull().references('sales_deliveries.id').onDelete('cascade'),
    )
    .addColumn('sales_order_line_id', 'uuid', (c) =>
      c.notNull().references('sales_order_lines.id'),
    )
    .addColumn('item_id', 'uuid', (c) => c.notNull().references('items.id'))
    .addColumn('item_code_snapshot', 'varchar(50)', (c) => c.notNull())
    .addColumn('item_name_snapshot', 'varchar(200)', (c) => c.notNull())
    .addColumn('uom', 'varchar(20)', (c) => c.notNull())
    .addColumn('quantity', 'numeric(14, 3)', (c) => c.notNull())
    .addColumn('warehouse_id', 'uuid', (c) => c.notNull().references('warehouses.id'))
    .addColumn('location_id', 'uuid', (c) => c.references('warehouse_locations.id'))
    .addCheckConstraint('sales_delivery_lines_quantity_positive', sql`quantity > 0`)
    .execute();

  await db.schema
    .createIndex('sales_delivery_lines_order_line_idx')
    .on('sales_delivery_lines')
    .columns(['sales_order_line_id'])
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('sales_delivery_lines').execute();
  await db.schema.dropTable('sales_deliveries').execute();
}
