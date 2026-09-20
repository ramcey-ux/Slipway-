import { Kysely, sql } from 'kysely';

const STATUSES = `('DRAFT','SUBMITTED','APPROVED','PARTIALLY_DELIVERED','FULLY_DELIVERED','CLOSED','CANCELLED')`;

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('sales_orders')
    .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('company_id', 'uuid', (c) => c.notNull().references('companies.id'))
    .addColumn('order_number', 'varchar(30)', (c) => c.notNull())
    .addColumn('customer_id', 'uuid', (c) => c.notNull().references('customers.id'))
    .addColumn('quotation_id', 'uuid', (c) => c.references('quotations.id'))
    .addColumn('order_date', 'date', (c) => c.notNull())
    .addColumn('requested_delivery_date', 'date')
    .addColumn('salesperson_id', 'uuid', (c) => c.references('users.id'))
    .addColumn('warehouse_id', 'uuid', (c) => c.notNull().references('warehouses.id'))
    .addColumn('currency', 'varchar(3)', (c) => c.notNull())
    .addColumn('delivery_address', 'text')
    .addColumn('customer_reference', 'varchar(100)')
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
    .addUniqueConstraint('sales_orders_company_number_unique', ['company_id', 'order_number'])
    .addCheckConstraint('sales_orders_status_check', sql.raw(`status in ${STATUSES}`))
    .execute();

  await db.schema
    .createIndex('sales_orders_company_status_idx')
    .on('sales_orders')
    .columns(['company_id', 'status'])
    .execute();
  await db.schema
    .createIndex('sales_orders_customer_idx')
    .on('sales_orders')
    .columns(['customer_id'])
    .execute();

  await db.schema
    .createTable('sales_order_lines')
    .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('sales_order_id', 'uuid', (c) =>
      c.notNull().references('sales_orders.id').onDelete('cascade'),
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
    .addColumn('delivered_quantity', 'numeric(14, 3)', (c) => c.notNull().defaultTo(0))
    .addColumn('returned_quantity', 'numeric(14, 3)', (c) => c.notNull().defaultTo(0))
    .addColumn('warehouse_id', 'uuid', (c) => c.notNull().references('warehouses.id'))
    .addColumn('location_id', 'uuid', (c) => c.references('warehouse_locations.id'))
    .addColumn('notes', 'text')
    .addCheckConstraint('sales_order_lines_quantity_positive', sql`quantity > 0`)
    .addCheckConstraint(
      'sales_order_lines_delivered_within_ordered',
      sql`delivered_quantity >= 0 and delivered_quantity <= quantity`,
    )
    .addUniqueConstraint('sales_order_lines_order_lineno_unique', ['sales_order_id', 'line_no'])
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('sales_order_lines').execute();
  await db.schema.dropTable('sales_orders').execute();
}
