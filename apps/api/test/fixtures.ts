import * as argon2 from 'argon2';
import { Kysely } from 'kysely';
import { Database } from '../src/db/types';
import { ALL_PERMISSIONS, ROLE_DEFINITIONS } from '../src/common/permissions';

export interface CompanyFixture {
  companyId: string;
  adminUserId: string;
  adminEmail: string;
  adminPassword: string;
  viewerEmail: string;
  viewerPassword: string;
  warehouseId: string;
  locationId: string;
  customerId: string;
  itemId: string;
}

let permissionCache: Map<string, string> | null = null;

async function ensurePermissions(db: Kysely<Database>): Promise<Map<string, string>> {
  if (permissionCache) return permissionCache;
  const map = new Map<string, string>();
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
    map.set(perm.code, row.id);
  }
  permissionCache = map;
  return map;
}

/**
 * Creates an isolated company with ADMIN + VIEWER users, a warehouse (with
 * one location), a customer and an item with 500 units of opening stock.
 * `suffix` must be unique per test file run to avoid unique-constraint
 * collisions across parallel Jest workers.
 */
export async function seedCompanyFixture(
  db: Kysely<Database>,
  suffix: string,
): Promise<CompanyFixture> {
  const permissionIds = await ensurePermissions(db);

  const company = await db
    .insertInto('companies')
    .values({ name: `Test Co ${suffix}`, code: `TESTCO-${suffix}`, negative_stock_allowed: false })
    .returningAll()
    .executeTakeFirstOrThrow();

  const roleIdByCode = new Map<string, string>();
  for (const [roleCode, permCodes] of Object.entries(ROLE_DEFINITIONS)) {
    const role = await db
      .insertInto('roles')
      .values({ company_id: company.id, code: roleCode, name: roleCode })
      .returningAll()
      .executeTakeFirstOrThrow();
    roleIdByCode.set(roleCode, role.id);
    for (const code of permCodes) {
      const permissionId = permissionIds.get(code);
      if (!permissionId) continue;
      await db.insertInto('role_permissions').values({ role_id: role.id, permission_id: permissionId }).execute();
    }
  }

  const adminPassword = 'Admin123!';
  const adminEmail = `admin-${suffix}@test.local`;
  const adminUser = await db
    .insertInto('users')
    .values({
      company_id: company.id,
      email: adminEmail,
      password_hash: await argon2.hash(adminPassword),
      full_name: 'Test Admin',
    })
    .returningAll()
    .executeTakeFirstOrThrow();
  await db
    .insertInto('user_roles')
    .values({ user_id: adminUser.id, role_id: roleIdByCode.get('ADMIN')! })
    .execute();

  const viewerPassword = 'Viewer123!';
  const viewerEmail = `viewer-${suffix}@test.local`;
  const viewerUser = await db
    .insertInto('users')
    .values({
      company_id: company.id,
      email: viewerEmail,
      password_hash: await argon2.hash(viewerPassword),
      full_name: 'Test Viewer',
    })
    .returningAll()
    .executeTakeFirstOrThrow();
  await db
    .insertInto('user_roles')
    .values({ user_id: viewerUser.id, role_id: roleIdByCode.get('VIEWER')! })
    .execute();

  const warehouse = await db
    .insertInto('warehouses')
    .values({ company_id: company.id, code: `WH-${suffix}`, name: `Warehouse ${suffix}` })
    .returningAll()
    .executeTakeFirstOrThrow();

  const location = await db
    .insertInto('warehouse_locations')
    .values({ warehouse_id: warehouse.id, code: `LOC-${suffix}`, name: `Location ${suffix}` })
    .returningAll()
    .executeTakeFirstOrThrow();

  const customer = await db
    .insertInto('customers')
    .values({ company_id: company.id, customer_code: `CUST-${suffix}`, name: `Customer ${suffix}` })
    .returningAll()
    .executeTakeFirstOrThrow();

  const item = await db
    .insertInto('items')
    .values({
      company_id: company.id,
      item_code: `ITEM-${suffix}`,
      name: `Item ${suffix}`,
      uom: 'EA',
      retail_price: '50.00',
      wholesale_price: '40.00',
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  await db
    .insertInto('stock_balances')
    .values({
      company_id: company.id,
      item_id: item.id,
      warehouse_id: warehouse.id,
      location_id: location.id,
      quantity: '500.000',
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
      quantity: '500.000',
      balance_after: '500.000',
      reference_type: 'OPENING_BALANCE',
      reference_id: item.id,
      created_by: adminUser.id,
    })
    .execute();

  return {
    companyId: company.id,
    adminUserId: adminUser.id,
    adminEmail,
    adminPassword,
    viewerEmail,
    viewerPassword,
    warehouseId: warehouse.id,
    locationId: location.id,
    customerId: customer.id,
    itemId: item.id,
  };
}
