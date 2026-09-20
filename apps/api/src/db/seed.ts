/* eslint-disable no-console */
import 'dotenv/config';
import * as argon2 from 'argon2';
import { createDb } from './kysely';
import { ALL_PERMISSIONS, ROLE_DEFINITIONS } from '../common/permissions';

async function main() {
  const db = createDb();

  console.log('[seed] upserting company...');
  let company = await db
    .selectFrom('companies')
    .selectAll()
    .where('code', '=', 'SLIPWAYS')
    .executeTakeFirst();

  if (!company) {
    company = await db
      .insertInto('companies')
      .values({
        name: 'Slipways Enterprises Ltd',
        code: 'SLIPWAYS',
        negative_stock_allowed: false,
        base_currency: 'KES',
      })
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  console.log('[seed] upserting permission registry...');
  const permissionIdByCode = new Map<string, string>();
  for (const perm of ALL_PERMISSIONS) {
    const existing = await db
      .selectFrom('permissions')
      .selectAll()
      .where('code', '=', perm.code)
      .executeTakeFirst();
    const row =
      existing ??
      (await db
        .insertInto('permissions')
        .values({ code: perm.code, description: perm.description, module: perm.module })
        .returningAll()
        .executeTakeFirstOrThrow());
    permissionIdByCode.set(perm.code, row.id);
  }

  console.log('[seed] upserting roles + role_permissions...');
  const roleIdByCode = new Map<string, string>();
  for (const [roleCode, permCodes] of Object.entries(ROLE_DEFINITIONS)) {
    const existing = await db
      .selectFrom('roles')
      .selectAll()
      .where('company_id', '=', company.id)
      .where('code', '=', roleCode)
      .executeTakeFirst();
    const role =
      existing ??
      (await db
        .insertInto('roles')
        .values({ company_id: company.id, code: roleCode, name: roleCode })
        .returningAll()
        .executeTakeFirstOrThrow());
    roleIdByCode.set(roleCode, role.id);

    for (const code of permCodes) {
      const permissionId = permissionIdByCode.get(code);
      if (!permissionId) continue;
      const exists = await db
        .selectFrom('role_permissions')
        .selectAll()
        .where('role_id', '=', role.id)
        .where('permission_id', '=', permissionId)
        .executeTakeFirst();
      if (!exists) {
        await db
          .insertInto('role_permissions')
          .values({ role_id: role.id, permission_id: permissionId })
          .execute();
      }
    }
  }

  console.log('[seed] upserting users...');
  const users = [
    { email: 'admin@slipways.test', fullName: 'Slipways Admin', password: 'Admin123!', role: 'ADMIN' },
    {
      email: 'sales.manager@slipways.test',
      fullName: 'Sales Manager',
      password: 'SalesManager123!',
      role: 'SALES_MANAGER',
    },
    {
      email: 'sales.rep@slipways.test',
      fullName: 'Sales Rep',
      password: 'SalesRep123!',
      role: 'SALES_REP',
    },
    {
      email: 'viewer@slipways.test',
      fullName: 'Read Only Viewer',
      password: 'Viewer123!',
      role: 'VIEWER',
    },
  ];

  for (const u of users) {
    let user = await db
      .selectFrom('users')
      .selectAll()
      .where('company_id', '=', company.id)
      .where('email', '=', u.email)
      .executeTakeFirst();

    if (!user) {
      const passwordHash = await argon2.hash(u.password);
      user = await db
        .insertInto('users')
        .values({
          company_id: company.id,
          email: u.email,
          password_hash: passwordHash,
          full_name: u.fullName,
        })
        .returningAll()
        .executeTakeFirstOrThrow();
    }

    const roleId = roleIdByCode.get(u.role)!;
    const hasRole = await db
      .selectFrom('user_roles')
      .selectAll()
      .where('user_id', '=', user.id)
      .where('role_id', '=', roleId)
      .executeTakeFirst();
    if (!hasRole) {
      await db.insertInto('user_roles').values({ user_id: user.id, role_id: roleId }).execute();
    }
  }

  console.log('[seed] upserting sample warehouse + locations...');
  let warehouse = await db
    .selectFrom('warehouses')
    .selectAll()
    .where('company_id', '=', company.id)
    .where('code', '=', 'MAIN')
    .executeTakeFirst();
  if (!warehouse) {
    warehouse = await db
      .insertInto('warehouses')
      .values({ company_id: company.id, code: 'MAIN', name: 'Main Warehouse' })
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  let location = await db
    .selectFrom('warehouse_locations')
    .selectAll()
    .where('warehouse_id', '=', warehouse.id)
    .where('code', '=', 'A-01')
    .executeTakeFirst();
  if (!location) {
    location = await db
      .insertInto('warehouse_locations')
      .values({ warehouse_id: warehouse.id, code: 'A-01', name: 'Aisle A, Bin 01' })
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  console.log('[seed] upserting sample customer...');
  const existingCustomer = await db
    .selectFrom('customers')
    .selectAll()
    .where('company_id', '=', company.id)
    .where('customer_code', '=', 'CUST-0001')
    .executeTakeFirst();
  if (!existingCustomer) {
    await db
      .insertInto('customers')
      .values({
        company_id: company.id,
        customer_code: 'CUST-0001',
        name: 'Nairobi Auto Spares Ltd',
        email: 'orders@nairobiautospares.test',
        phone: '+254700000000',
        city: 'Nairobi',
      })
      .execute();
  }

  console.log('[seed] upserting sample item + opening stock...');
  let item = await db
    .selectFrom('items')
    .selectAll()
    .where('company_id', '=', company.id)
    .where('item_code', '=', 'BRK-PAD-001')
    .executeTakeFirst();
  if (!item) {
    item = await db
      .insertInto('items')
      .values({
        company_id: company.id,
        item_code: 'BRK-PAD-001',
        name: 'Brake Pads - Front Set',
        description: 'Aftermarket front brake pad set',
        uom: 'SET',
        retail_price: '45.00',
        wholesale_price: '35.00',
      })
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  const existingBalance = await db
    .selectFrom('stock_balances')
    .selectAll()
    .where('company_id', '=', company.id)
    .where('item_id', '=', item.id)
    .where('warehouse_id', '=', warehouse.id)
    .executeTakeFirst();
  if (!existingBalance) {
    const admin = await db
      .selectFrom('users')
      .select('id')
      .where('email', '=', 'admin@slipways.test')
      .executeTakeFirstOrThrow();

    await db
      .insertInto('stock_balances')
      .values({
        company_id: company.id,
        item_id: item.id,
        warehouse_id: warehouse.id,
        location_id: location.id,
        quantity: '200.000',
      })
      .execute();

    await db
      .insertInto('stock_movements')
      .values({
        company_id: company.id,
        item_id: item.id,
        warehouse_id: warehouse.id,
        location_id: location.id,
        movement_type: 'OPENING',
        quantity: '200.000',
        balance_after: '200.000',
        reference_type: 'OPENING_BALANCE',
        reference_id: item.id,
        reference_number: null,
        notes: 'Seed opening balance',
        created_by: admin.id,
      })
      .execute();
  }

  console.log('[seed] done.');
  console.log('[seed] Login as admin@slipways.test / Admin123!');
  console.log('[seed] Restricted viewer: viewer@slipways.test / Viewer123!');

  await db.destroy();
}

main().catch((err) => {
  console.error('[seed] failed', err);
  process.exit(1);
});
