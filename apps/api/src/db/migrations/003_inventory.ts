import { Kysely, sql } from 'kysely';

// PLACEHOLDER: stands in for the real Phase 5 Item/Warehouse architecture.
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('items')
    .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('company_id', 'uuid', (c) => c.notNull().references('companies.id'))
    .addColumn('item_code', 'varchar(50)', (c) => c.notNull())
    .addColumn('name', 'varchar(200)', (c) => c.notNull())
    .addColumn('description', 'text')
    .addColumn('uom', 'varchar(20)', (c) => c.notNull().defaultTo('EA'))
    .addColumn('retail_price', 'numeric(14, 2)', (c) => c.notNull().defaultTo(0))
    .addColumn('wholesale_price', 'numeric(14, 2)', (c) => c.notNull().defaultTo(0))
    .addColumn('track_stock', 'boolean', (c) => c.notNull().defaultTo(true))
    .addColumn('active', 'boolean', (c) => c.notNull().defaultTo(true))
    .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
    .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
    .addUniqueConstraint('items_company_code_unique', ['company_id', 'item_code'])
    .execute();

  await db.schema
    .createIndex('items_company_active_idx')
    .on('items')
    .columns(['company_id', 'active'])
    .execute();

  await db.schema
    .createTable('warehouses')
    .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('company_id', 'uuid', (c) => c.notNull().references('companies.id'))
    .addColumn('code', 'varchar(50)', (c) => c.notNull())
    .addColumn('name', 'varchar(200)', (c) => c.notNull())
    .addColumn('active', 'boolean', (c) => c.notNull().defaultTo(true))
    .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
    .addUniqueConstraint('warehouses_company_code_unique', ['company_id', 'code'])
    .execute();

  await db.schema
    .createTable('warehouse_locations')
    .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('warehouse_id', 'uuid', (c) => c.notNull().references('warehouses.id'))
    .addColumn('code', 'varchar(50)', (c) => c.notNull())
    .addColumn('name', 'varchar(200)', (c) => c.notNull())
    .addColumn('active', 'boolean', (c) => c.notNull().defaultTo(true))
    .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
    .addUniqueConstraint('warehouse_locations_warehouse_code_unique', ['warehouse_id', 'code'])
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('warehouse_locations').execute();
  await db.schema.dropTable('warehouses').execute();
  await db.schema.dropTable('items').execute();
}
