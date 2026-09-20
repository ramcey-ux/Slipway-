import { Kysely, sql } from 'kysely';

// REAL (not a stub): the central stock engine tables. All quantity changes
// must flow through StockEngineService.receiveStock()/issueStock() — see
// src/modules/stock/stock-engine.service.ts. No other module writes here.
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('stock_balances')
    .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('company_id', 'uuid', (c) => c.notNull().references('companies.id'))
    .addColumn('item_id', 'uuid', (c) => c.notNull().references('items.id'))
    .addColumn('warehouse_id', 'uuid', (c) => c.notNull().references('warehouses.id'))
    .addColumn('location_id', 'uuid', (c) => c.references('warehouse_locations.id'))
    .addColumn('quantity', 'numeric(14, 3)', (c) => c.notNull().defaultTo(0))
    .addColumn('updated_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
    .execute();

  // location_id is nullable, so a plain unique constraint would allow
  // duplicate (company,item,warehouse,NULL) rows — Postgres treats NULLs as
  // distinct. Use a unique index with COALESCE to a sentinel instead.
  await sql`
    create unique index stock_balances_unique_idx on stock_balances (
      company_id, item_id, warehouse_id,
      coalesce(location_id, '00000000-0000-0000-0000-000000000000')
    )
  `.execute(db);

  await db.schema
    .createTable('stock_movements')
    .addColumn('id', 'uuid', (c) => c.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('company_id', 'uuid', (c) => c.notNull().references('companies.id'))
    .addColumn('item_id', 'uuid', (c) => c.notNull().references('items.id'))
    .addColumn('warehouse_id', 'uuid', (c) => c.notNull().references('warehouses.id'))
    .addColumn('location_id', 'uuid', (c) => c.references('warehouse_locations.id'))
    .addColumn('movement_type', 'varchar(30)', (c) => c.notNull())
    .addColumn('quantity', 'numeric(14, 3)', (c) => c.notNull())
    .addColumn('balance_after', 'numeric(14, 3)', (c) => c.notNull())
    .addColumn('reference_type', 'varchar(50)', (c) => c.notNull())
    .addColumn('reference_id', 'uuid', (c) => c.notNull())
    .addColumn('reference_number', 'varchar(50)')
    .addColumn('notes', 'text')
    .addColumn('created_by', 'uuid', (c) => c.references('users.id'))
    .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
    .addCheckConstraint(
      'stock_movements_type_check',
      sql`movement_type in ('OPENING','ADJUSTMENT_IN','ADJUSTMENT_OUT','TRANSFER_IN','TRANSFER_OUT','RECEIPT','ISSUE')`,
    )
    .execute();

  await db.schema
    .createIndex('stock_movements_reference_idx')
    .on('stock_movements')
    .columns(['reference_type', 'reference_id'])
    .execute();

  await db.schema
    .createIndex('stock_movements_item_warehouse_idx')
    .on('stock_movements')
    .columns(['company_id', 'item_id', 'warehouse_id'])
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('stock_movements').execute();
  await db.schema.dropTable('stock_balances').execute();
}
