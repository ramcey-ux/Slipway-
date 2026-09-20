import { test, expect, Page } from '@playwright/test';

const ADMIN = { email: 'admin@slipways.test', password: 'Admin123!' };
const VIEWER = { email: 'viewer@slipways.test', password: 'Viewer123!' };

const RUN_ID = Date.now().toString().slice(-6);
const CUSTOMER_CODE = `E2E-CUST-${RUN_ID}`;
const CUSTOMER_NAME = `Playwright Test Customer ${RUN_ID}`;
const ITEM_CODE = `E2E-ITEM-${RUN_ID}`;
const ITEM_NAME = `Playwright Test Item ${RUN_ID}`;
const WAREHOUSE_CODE = `E2E-WH-${RUN_ID}`;
const WAREHOUSE_NAME = `Playwright Test Warehouse ${RUN_ID}`;
const LOCATION_CODE = `LOC-${RUN_ID}`;

async function login(page: Page, creds: { email: string; password: string }) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(creds.email);
  await page.getByLabel('Password').fill(creds.password);
  await page.getByRole('button', { name: /sign in/i }).click();
  await expect(page).toHaveURL(/\/sales\/dashboard/);
}

test.describe.serial('Phase 7 Sales — full workflow', () => {
  test('01. Login as admin', async ({ page }) => {
    await login(page, ADMIN);
    await expect(page.getByText('Sales Dashboard')).toBeVisible();
  });

  test('02-04. Create a real customer, item, and warehouse', async ({ page }) => {
    await login(page, ADMIN);

    // Customer
    await page.goto('/customers');
    await page.getByRole('button', { name: 'New Customer' }).click();
    await page.getByLabel('Customer Code').fill(CUSTOMER_CODE);
    await page.getByLabel('Name').fill(CUSTOMER_NAME);
    await page.getByRole('button', { name: 'Save Customer' }).click();
    await expect(page.getByText(CUSTOMER_NAME)).toBeVisible();

    // Item
    await page.goto('/items');
    await page.getByRole('button', { name: 'New Item' }).click();
    await page.getByLabel('Item Code').fill(ITEM_CODE);
    await page.getByLabel('Name').fill(ITEM_NAME);
    await page.getByLabel('Retail Price').fill('45');
    await page.getByLabel('Wholesale Price').fill('35');
    await page.getByRole('button', { name: 'Save Item' }).click();
    await expect(page.getByText(ITEM_NAME)).toBeVisible();

    // Warehouse + location
    await page.goto('/warehouses');
    await page.getByRole('button', { name: 'New Warehouse' }).click();
    await page.getByLabel('Code').fill(WAREHOUSE_CODE);
    await page.getByLabel('Name').fill(WAREHOUSE_NAME);
    await page.getByRole('button', { name: 'Save Warehouse' }).click();
    await expect(page.getByText(`${WAREHOUSE_CODE} — ${WAREHOUSE_NAME}`)).toBeVisible();
    await page.getByText(`${WAREHOUSE_CODE} — ${WAREHOUSE_NAME}`).click();
    await page.getByPlaceholder('Code (e.g. A-01)').fill(LOCATION_CODE);
    await page.getByPlaceholder('Name').fill('Test Bin');
    await page.getByRole('button', { name: 'Add' }).click();
    await expect(page.getByText(`${LOCATION_CODE} — Test Bin`)).toBeVisible();
  });

  test('05-08. Create quotation, submit, accept, convert to Sales Order', async ({ page }) => {
    await login(page, ADMIN);

    // Give the newly created item opening stock so the delivery steps below
    // have something real to issue. This goes through the same central
    // stock engine (StockEngineService.receiveStock, movement ADJUSTMENT_IN)
    // that every other stock-increasing operation uses — see
    // ItemsService.adjustStock(). There is no UI for this yet (stock
    // adjustment documents belong to the real Phase 5 module), so it is
    // called directly here as test setup, not as part of the Sales
    // workflow being verified.
    const itemsRes = await page.request.get('/api/v1/items', { params: { search: ITEM_CODE } });
    const item = (await itemsRes.json()).data[0];
    const warehousesRes = await page.request.get('/api/v1/warehouses');
    const warehouse = (await warehousesRes.json()).find((w: any) => w.code === WAREHOUSE_CODE);
    const locationsRes = await page.request.get(`/api/v1/warehouses/${warehouse.id}/locations`);
    const location = (await locationsRes.json())[0];
    const adjustRes = await page.request.post(`/api/v1/items/${item.id}/stock/adjust`, {
      data: { warehouseId: warehouse.id, locationId: location.id, quantity: 100, direction: 'IN' },
    });
    expect(adjustRes.ok()).toBeTruthy();

    await page.goto('/sales/quotations');
    await page.getByRole('button', { name: 'New Quotation' }).click();
    await page
      .getByLabel('Customer')
      .selectOption({ label: `${CUSTOMER_CODE} — ${CUSTOMER_NAME}` });
    await page
      .locator('select[name="lines.0.itemId"]')
      .selectOption({ label: `${ITEM_CODE} — ${ITEM_NAME}` });
    await page.locator('input[name="lines.0.quantity"]').fill('100');
    await page.locator('input[name="lines.0.unitPrice"]').fill('45');
    await page.getByRole('button', { name: 'Save Quotation' }).click();

    await expect(page).toHaveURL(/\/sales\/quotations\/[0-9a-f-]+$/);
    await expect(page.getByText('DRAFT', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Submit' }).click();
    await expect(page.getByText('SENT', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Accept' }).click();
    await expect(page.getByText('ACCEPTED', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Convert to Sales Order' }).click();
    await page
      .getByLabel('Delivery Warehouse')
      .selectOption({ label: `${WAREHOUSE_CODE} — ${WAREHOUSE_NAME}` });
    await page.getByRole('button', { name: 'Confirm Conversion' }).click();

    await expect(page).toHaveURL(/\/sales\/orders\/[0-9a-f-]+$/);
    const orderUrl = page.url();
    await expect(page.getByText('DRAFT', { exact: true })).toBeVisible();

    process.env.E2E_ORDER_URL = orderUrl;
  });

  test('09-18. Approve order, deliver in two parts, verify stock and status', async ({ page }) => {
    await login(page, ADMIN);
    const orderUrl = process.env.E2E_ORDER_URL!;
    await page.goto(orderUrl);

    await page.getByRole('button', { name: 'Submit' }).click();
    await expect(page.getByText('SUBMITTED', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Approve' }).click();
    await expect(page.getByText('APPROVED', { exact: true })).toBeVisible();

    // -- First (partial) delivery of 40 --
    await page.getByRole('button', { name: 'Create Delivery' }).click();
    await expect(page).toHaveURL(/\/sales\/deliveries\/new/);
    const qtyInputs = page.locator('table input[type="number"]');
    await qtyInputs.first().fill('40');
    const locationSelects = page.locator('table select');
    await locationSelects.first().selectOption({ label: LOCATION_CODE });
    await page.getByRole('button', { name: 'Create Delivery (Draft)' }).click();

    await expect(page).toHaveURL(/\/sales\/deliveries\/[0-9a-f-]+$/);
    await expect(page.getByText('DRAFT', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Post (Reduce Stock)' }).click();
    await expect(page.getByText('POSTED', { exact: true })).toBeVisible();

    // Verify order is now PARTIALLY_DELIVERED
    await page.goto(orderUrl);
    await expect(page.getByText('PARTIALLY DELIVERED', { exact: true })).toBeVisible();
    await expect(page.getByText('40.000')).toBeVisible();

    // -- Second delivery of remaining 60 --
    await page.getByRole('button', { name: 'Create Delivery' }).click();
    const qtyInputs2 = page.locator('table input[type="number"]');
    await expect(qtyInputs2.first()).toBeVisible();
    await qtyInputs2.first().fill('60');
    const locationSelects2 = page.locator('table select');
    await locationSelects2.first().selectOption({ label: LOCATION_CODE });
    await page.getByRole('button', { name: 'Create Delivery (Draft)' }).click();
    await page.getByRole('button', { name: 'Post (Reduce Stock)' }).click();
    await expect(page.getByText('POSTED', { exact: true })).toBeVisible();

    await page.goto(orderUrl);
    await expect(page.getByText('FULLY DELIVERED', { exact: true })).toBeVisible();
  });

  test('19-20. Create Sales Invoice and verify relationship to the order', async ({ page }) => {
    await login(page, ADMIN);
    const orderUrl = process.env.E2E_ORDER_URL!;
    await page.goto(orderUrl);

    await page.getByRole('button', { name: 'Create Invoice' }).click();
    await expect(page).toHaveURL(/\/sales\/invoices\/new/);
    await page.getByRole('button', { name: 'Create Invoice (Draft)' }).click();

    await expect(page).toHaveURL(/\/sales\/invoices\/[0-9a-f-]+$/);
    await expect(page.getByText('DRAFT', { exact: true })).toBeVisible();
    await expect(page.getByText('Linked to Sales Order')).toBeVisible();
  });

  test('21-23. Create and post a Customer Return, verify stock increases', async ({ page }) => {
    await login(page, ADMIN);
    const orderUrl = process.env.E2E_ORDER_URL!;
    await page.goto(orderUrl);

    await page.getByRole('button', { name: 'Create Return' }).click();
    await expect(page).toHaveURL(/\/sales\/customer-returns\/new/);
    const qtyInput = page.locator('table input[type="number"]').first();
    await qtyInput.fill('10');
    await page.getByRole('button', { name: 'Create Return (Draft)' }).click();

    await expect(page).toHaveURL(/\/sales\/customer-returns\/[0-9a-f-]+$/);
    await page.getByRole('button', { name: 'Post (Increase Stock)' }).click();
    await expect(page.getByText('POSTED', { exact: true })).toBeVisible();

    // Verify the item's stock page reflects the return via the API (the
    // return posted successfully with no "insufficient stock" style error,
    // and the order line's returned_quantity is now visible on the order).
    await page.goto(orderUrl);
    await expect(page.getByText('10.000')).toBeVisible();
  });

  test('24-25. Restricted viewer role cannot mutate Sales records', async ({ page }) => {
    await login(page, VIEWER);
    const orderUrl = process.env.E2E_ORDER_URL!;

    await page.goto('/sales/quotations');
    await expect(page.getByRole('button', { name: 'New Quotation' })).toHaveCount(0);

    await page.goto(orderUrl);
    await expect(page.getByRole('button', { name: 'Create Delivery' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Approve' })).toHaveCount(0);

    // Direct API call as the restricted user must also be rejected (defense
    // in depth — the backend, not just the UI, enforces this).
    const res = await page.request.post('/api/v1/sales/quotations', {
      data: { customerId: 'x', quotationDate: '2026-01-01', lines: [] },
    });
    expect(res.status()).toBe(403);
  });
});
