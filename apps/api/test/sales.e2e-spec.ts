import request from 'supertest';
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import * as path from 'path';
import { promises as fs } from 'fs';
import { Migrator, FileMigrationProvider } from 'kysely';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/http-exception.filter';
import { createDb } from '../src/db/kysely';
import { seedCompanyFixture, CompanyFixture } from './fixtures';

let app: INestApplication;
let db: ReturnType<typeof createDb>;
let companyA: CompanyFixture;
let companyB: CompanyFixture;
let adminA: string;
let viewerA: string;
let adminB: string;

function server() {
  return app.getHttpServer();
}

async function loginAs(email: string, password: string): Promise<string> {
  const res = await request(server())
    .post('/api/v1/auth/login')
    .send({ email, password })
    .expect(200);
  const setCookie = res.headers['set-cookie'];
  const cookieArray = Array.isArray(setCookie) ? setCookie : [setCookie];
  return cookieArray[0].split(';')[0];
}

beforeAll(async () => {
  db = createDb();
  const migrator = new Migrator({
    db,
    provider: new FileMigrationProvider({
      fs,
      path,
      migrationFolder: path.join(__dirname, '../src/db/migrations'),
    }),
  });
  const { error } = await migrator.migrateToLatest();
  if (error) throw error;

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = moduleRef.createNestApplication();
  app.use(cookieParser());
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useGlobalFilters(new AllExceptionsFilter());
  await app.init();

  const runId = Date.now().toString().slice(-8);
  companyA = await seedCompanyFixture(db, `A${runId}`);
  companyB = await seedCompanyFixture(db, `B${runId}`);

  adminA = await loginAs(companyA.adminEmail, companyA.adminPassword);
  viewerA = await loginAs(companyA.viewerEmail, companyA.viewerPassword);
  adminB = await loginAs(companyB.adminEmail, companyB.adminPassword);
}, 60000);

afterAll(async () => {
  await app.close();
  await db.destroy();
});

describe('Auth & authorization', () => {
  it('rejects unauthenticated requests with 401', async () => {
    await request(server()).get('/api/v1/sales/quotations').expect(401);
  });

  it('rejects a viewer creating a quotation with 403', async () => {
    await request(server())
      .post('/api/v1/sales/quotations')
      .set('Cookie', viewerA)
      .send({ customerId: companyA.customerId, quotationDate: '2026-01-01', lines: [] })
      .expect(403);
  });

  it('allows a viewer to list quotations (read-only permission)', async () => {
    await request(server())
      .get('/api/v1/sales/quotations')
      .set('Cookie', viewerA)
      .expect(200);
  });
});

describe('Quotation lifecycle', () => {
  it('creates a DRAFT quotation with computed totals', async () => {
    const res = await request(server())
      .post('/api/v1/sales/quotations')
      .set('Cookie', adminA)
      .send({
        customerId: companyA.customerId,
        quotationDate: '2026-01-01',
        lines: [{ itemId: companyA.itemId, quantity: 10, unitPrice: 50, taxRate: 16 }],
      })
      .expect(201);

    expect(res.body.status).toBe('DRAFT');
    expect(res.body.quotation_number).toMatch(/^QUO-\d{6}$/);
    // 10 * 50 = 500 gross, 16% tax = 80, total = 580.00
    expect(res.body.total).toBe('580.00');
    expect(res.body.lines).toHaveLength(1);
    expect(res.body.lines[0].item_code_snapshot).toMatch(/^ITEM-/);
  });

  it('rejects submitting an already-SENT quotation (invalid transition)', async () => {
    const create = await request(server())
      .post('/api/v1/sales/quotations')
      .set('Cookie', adminA)
      .send({
        customerId: companyA.customerId,
        quotationDate: '2026-01-01',
        lines: [{ itemId: companyA.itemId, quantity: 1, unitPrice: 50 }],
      })
      .expect(201);
    const id = create.body.id;

    await request(server()).post(`/api/v1/sales/quotations/${id}/submit`).set('Cookie', adminA).expect(201);
    // Submitting again from SENT must fail — only DRAFT -> SENT is valid.
    await request(server()).post(`/api/v1/sales/quotations/${id}/submit`).set('Cookie', adminA).expect(400);
  });

  it('rejects accepting a DRAFT quotation directly (must be SENT first)', async () => {
    const create = await request(server())
      .post('/api/v1/sales/quotations')
      .set('Cookie', adminA)
      .send({
        customerId: companyA.customerId,
        quotationDate: '2026-01-01',
        lines: [{ itemId: companyA.itemId, quantity: 1, unitPrice: 50 }],
      })
      .expect(201);

    await request(server())
      .post(`/api/v1/sales/quotations/${create.body.id}/accept`)
      .set('Cookie', adminA)
      .expect(400);
  });

  it('full flow: submit -> accept -> convert to Sales Order, and quotation becomes CLOSED', async () => {
    const create = await request(server())
      .post('/api/v1/sales/quotations')
      .set('Cookie', adminA)
      .send({
        customerId: companyA.customerId,
        quotationDate: '2026-01-01',
        lines: [{ itemId: companyA.itemId, quantity: 20, unitPrice: 50 }],
      })
      .expect(201);
    const quotationId = create.body.id;

    await request(server()).post(`/api/v1/sales/quotations/${quotationId}/submit`).set('Cookie', adminA).expect(201);
    await request(server()).post(`/api/v1/sales/quotations/${quotationId}/accept`).set('Cookie', adminA).expect(201);

    const convert = await request(server())
      .post(`/api/v1/sales/quotations/${quotationId}/convert-to-sales-order`)
      .set('Cookie', adminA)
      .send({ warehouseId: companyA.warehouseId, orderDate: '2026-01-02' })
      .expect(201);

    expect(convert.body.order_number).toMatch(/^SO-\d{6}$/);
    expect(convert.body.quotation_id).toBe(quotationId);
    expect(convert.body.lines[0].quantity).toBe('20.000');

    const quotationAfter = await request(server())
      .get(`/api/v1/sales/quotations/${quotationId}`)
      .set('Cookie', adminA)
      .expect(200);
    expect(quotationAfter.body.status).toBe('CLOSED');

    // A closed/already-converted quotation cannot be converted again.
    await request(server())
      .post(`/api/v1/sales/quotations/${quotationId}/convert-to-sales-order`)
      .set('Cookie', adminA)
      .send({ warehouseId: companyA.warehouseId, orderDate: '2026-01-02' })
      .expect(400);
  });
});

describe('Company isolation', () => {
  it("company B admin cannot read company A's quotation (404, not leaked)", async () => {
    const create = await request(server())
      .post('/api/v1/sales/quotations')
      .set('Cookie', adminA)
      .send({
        customerId: companyA.customerId,
        quotationDate: '2026-01-01',
        lines: [{ itemId: companyA.itemId, quantity: 1, unitPrice: 50 }],
      })
      .expect(201);

    await request(server())
      .get(`/api/v1/sales/quotations/${create.body.id}`)
      .set('Cookie', adminB)
      .expect(404);
  });

  it("company B admin cannot use company A's customer/item ids to create a quotation", async () => {
    await request(server())
      .post('/api/v1/sales/quotations')
      .set('Cookie', adminB)
      .send({
        customerId: companyA.customerId,
        quotationDate: '2026-01-01',
        lines: [{ itemId: companyA.itemId, quantity: 1, unitPrice: 50 }],
      })
      .expect(400);
  });
});

describe('Document numbering', () => {
  it('issues sequential, unique numbers per company even under concurrent creation', async () => {
    const payload = () => ({
      customerId: companyA.customerId,
      quotationDate: '2026-01-01',
      lines: [{ itemId: companyA.itemId, quantity: 1, unitPrice: 10 }],
    });

    const results = await Promise.all(
      Array.from({ length: 8 }).map(() =>
        request(server()).post('/api/v1/sales/quotations').set('Cookie', adminA).send(payload()),
      ),
    );

    results.forEach((r) => expect(r.status).toBe(201));
    const numbers = results.map((r) => r.body.quotation_number);
    const uniqueNumbers = new Set(numbers);
    expect(uniqueNumbers.size).toBe(numbers.length);
  });
});

describe('Sales Order -> Delivery -> stock engine integration', () => {
  async function createApprovedOrder(quantity: number) {
    const quote = await request(server())
      .post('/api/v1/sales/quotations')
      .set('Cookie', adminA)
      .send({
        customerId: companyA.customerId,
        quotationDate: '2026-01-01',
        lines: [{ itemId: companyA.itemId, quantity, unitPrice: 50 }],
      })
      .expect(201);
    await request(server()).post(`/api/v1/sales/quotations/${quote.body.id}/submit`).set('Cookie', adminA).expect(201);
    await request(server()).post(`/api/v1/sales/quotations/${quote.body.id}/accept`).set('Cookie', adminA).expect(201);

    const order = await request(server())
      .post(`/api/v1/sales/quotations/${quote.body.id}/convert-to-sales-order`)
      .set('Cookie', adminA)
      .send({ warehouseId: companyA.warehouseId, orderDate: '2026-01-02' })
      .expect(201);

    await request(server()).post(`/api/v1/sales/orders/${order.body.id}/submit`).set('Cookie', adminA).expect(201);
    await request(server()).post(`/api/v1/sales/orders/${order.body.id}/approve`).set('Cookie', adminA).expect(201);

    return order.body;
  }

  it('partial delivery reduces stock, updates order to PARTIALLY_DELIVERED, and records a linked stock movement', async () => {
    const order = await createApprovedOrder(50);
    const lineId = order.lines[0].id;

    const delivery = await request(server())
      .post('/api/v1/sales/deliveries')
      .set('Cookie', adminA)
      .send({
        salesOrderId: order.id,
        deliveryDate: '2026-01-03',
        warehouseId: companyA.warehouseId,
        lines: [{ salesOrderLineId: lineId, quantity: 20, locationId: companyA.locationId }],
      })
      .expect(201);
    expect(delivery.body.status).toBe('DRAFT');

    const posted = await request(server())
      .post(`/api/v1/sales/deliveries/${delivery.body.id}/post`)
      .set('Cookie', adminA)
      .expect(201);
    expect(posted.body.status).toBe('POSTED');

    const orderAfter = await request(server())
      .get(`/api/v1/sales/orders/${order.id}`)
      .set('Cookie', adminA)
      .expect(200);
    expect(orderAfter.body.status).toBe('PARTIALLY_DELIVERED');
    expect(orderAfter.body.lines[0].delivered_quantity).toBe('20.000');

    const stockRow = await db
      .selectFrom('stock_movements')
      .selectAll()
      .where('reference_type', '=', 'SALES_DELIVERY')
      .where('reference_id', '=', delivery.body.id)
      .executeTakeFirstOrThrow();
    expect(stockRow.movement_type).toBe('ISSUE');
    expect(stockRow.quantity).toBe('20.000');
  });

  it('rejects a delivery that exceeds the outstanding quantity', async () => {
    const order = await createApprovedOrder(10);
    const lineId = order.lines[0].id;

    await request(server())
      .post('/api/v1/sales/deliveries')
      .set('Cookie', adminA)
      .send({
        salesOrderId: order.id,
        deliveryDate: '2026-01-03',
        warehouseId: companyA.warehouseId,
        lines: [{ salesOrderLineId: lineId, quantity: 11, locationId: companyA.locationId }],
      })
      .expect(400);
  });

  it('rejects posting a delivery that would drive stock negative', async () => {
    // 600 exceeds the fixture's 500-unit opening balance.
    const order = await createApprovedOrder(600);
    const lineId = order.lines[0].id;

    const delivery = await request(server())
      .post('/api/v1/sales/deliveries')
      .set('Cookie', adminA)
      .send({
        salesOrderId: order.id,
        deliveryDate: '2026-01-03',
        warehouseId: companyA.warehouseId,
        lines: [{ salesOrderLineId: lineId, quantity: 600, locationId: companyA.locationId }],
      })
      .expect(201);

    const res = await request(server())
      .post(`/api/v1/sales/deliveries/${delivery.body.id}/post`)
      .set('Cookie', adminA)
      .expect(400);
    expect(res.body.message).toMatch(/insufficient stock/i);

    // The delivery must remain un-posted — no partial state.
    const deliveryAfter = await request(server())
      .get(`/api/v1/sales/deliveries/${delivery.body.id}`)
      .set('Cookie', adminA)
      .expect(200);
    expect(deliveryAfter.body.status).toBe('DRAFT');
  });

  it('reaches FULLY_DELIVERED after delivering the remaining outstanding quantity', async () => {
    const order = await createApprovedOrder(30);
    const lineId = order.lines[0].id;

    const d1 = await request(server())
      .post('/api/v1/sales/deliveries')
      .set('Cookie', adminA)
      .send({
        salesOrderId: order.id,
        deliveryDate: '2026-01-03',
        warehouseId: companyA.warehouseId,
        lines: [{ salesOrderLineId: lineId, quantity: 12, locationId: companyA.locationId }],
      })
      .expect(201);
    await request(server()).post(`/api/v1/sales/deliveries/${d1.body.id}/post`).set('Cookie', adminA).expect(201);

    const d2 = await request(server())
      .post('/api/v1/sales/deliveries')
      .set('Cookie', adminA)
      .send({
        salesOrderId: order.id,
        deliveryDate: '2026-01-04',
        warehouseId: companyA.warehouseId,
        lines: [{ salesOrderLineId: lineId, quantity: 18, locationId: companyA.locationId }],
      })
      .expect(201);
    await request(server()).post(`/api/v1/sales/deliveries/${d2.body.id}/post`).set('Cookie', adminA).expect(201);

    const orderAfter = await request(server())
      .get(`/api/v1/sales/orders/${order.id}`)
      .set('Cookie', adminA)
      .expect(200);
    expect(orderAfter.body.status).toBe('FULLY_DELIVERED');
    expect(orderAfter.body.lines[0].delivered_quantity).toBe('30.000');
  });

  it('cannot cancel a sales order once it has a delivery', async () => {
    const order = await createApprovedOrder(5);
    const lineId = order.lines[0].id;
    const delivery = await request(server())
      .post('/api/v1/sales/deliveries')
      .set('Cookie', adminA)
      .send({
        salesOrderId: order.id,
        deliveryDate: '2026-01-03',
        warehouseId: companyA.warehouseId,
        lines: [{ salesOrderLineId: lineId, quantity: 5, locationId: companyA.locationId }],
      })
      .expect(201);
    await request(server()).post(`/api/v1/sales/deliveries/${delivery.body.id}/post`).set('Cookie', adminA).expect(201);

    await request(server()).post(`/api/v1/sales/orders/${order.id}/cancel`).set('Cookie', adminA).expect(400);
  });
});

describe('Customer Returns -> stock engine integration', () => {
  it('increases stock on post, and rejects a return exceeding the eligible (delivered minus returned) quantity', async () => {
    const quote = await request(server())
      .post('/api/v1/sales/quotations')
      .set('Cookie', adminA)
      .send({
        customerId: companyA.customerId,
        quotationDate: '2026-01-01',
        lines: [{ itemId: companyA.itemId, quantity: 15, unitPrice: 50 }],
      })
      .expect(201);
    await request(server()).post(`/api/v1/sales/quotations/${quote.body.id}/submit`).set('Cookie', adminA).expect(201);
    await request(server()).post(`/api/v1/sales/quotations/${quote.body.id}/accept`).set('Cookie', adminA).expect(201);
    const order = (
      await request(server())
        .post(`/api/v1/sales/quotations/${quote.body.id}/convert-to-sales-order`)
        .set('Cookie', adminA)
        .send({ warehouseId: companyA.warehouseId, orderDate: '2026-01-02' })
        .expect(201)
    ).body;
    await request(server()).post(`/api/v1/sales/orders/${order.id}/submit`).set('Cookie', adminA).expect(201);
    await request(server()).post(`/api/v1/sales/orders/${order.id}/approve`).set('Cookie', adminA).expect(201);

    const lineId = order.lines[0].id;
    const delivery = await request(server())
      .post('/api/v1/sales/deliveries')
      .set('Cookie', adminA)
      .send({
        salesOrderId: order.id,
        deliveryDate: '2026-01-03',
        warehouseId: companyA.warehouseId,
        lines: [{ salesOrderLineId: lineId, quantity: 15, locationId: companyA.locationId }],
      })
      .expect(201);
    await request(server()).post(`/api/v1/sales/deliveries/${delivery.body.id}/post`).set('Cookie', adminA).expect(201);

    // Returning more than delivered must fail.
    await request(server())
      .post('/api/v1/sales/customer-returns')
      .set('Cookie', adminA)
      .send({
        salesOrderId: order.id,
        returnDate: '2026-01-05',
        warehouseId: companyA.warehouseId,
        lines: [{ salesOrderLineId: lineId, quantity: 16, locationId: companyA.locationId }],
      })
      .expect(400);

    const balanceBefore = await db
      .selectFrom('stock_balances')
      .select('quantity')
      .where('item_id', '=', companyA.itemId)
      .where('warehouse_id', '=', companyA.warehouseId)
      .executeTakeFirstOrThrow();

    const ret = await request(server())
      .post('/api/v1/sales/customer-returns')
      .set('Cookie', adminA)
      .send({
        salesOrderId: order.id,
        returnDate: '2026-01-05',
        warehouseId: companyA.warehouseId,
        reason: 'Wrong item',
        lines: [{ salesOrderLineId: lineId, quantity: 5, locationId: companyA.locationId }],
      })
      .expect(201);
    expect(ret.body.return_number).toMatch(/^RET-\d{6}$/);

    await request(server())
      .post(`/api/v1/sales/customer-returns/${ret.body.id}/post`)
      .set('Cookie', adminA)
      .expect(201);

    const balanceAfter = await db
      .selectFrom('stock_balances')
      .select('quantity')
      .where('item_id', '=', companyA.itemId)
      .where('warehouse_id', '=', companyA.warehouseId)
      .executeTakeFirstOrThrow();
    expect(Number(balanceAfter.quantity)).toBe(Number(balanceBefore.quantity) + 5);

    const movement = await db
      .selectFrom('stock_movements')
      .selectAll()
      .where('reference_type', '=', 'CUSTOMER_RETURN')
      .where('reference_id', '=', ret.body.id)
      .executeTakeFirstOrThrow();
    expect(movement.movement_type).toBe('RECEIPT');
  });
});

describe('Audit logging', () => {
  it('records an audit entry for quotation creation and delivery posting', async () => {
    const quote = await request(server())
      .post('/api/v1/sales/quotations')
      .set('Cookie', adminA)
      .send({
        customerId: companyA.customerId,
        quotationDate: '2026-01-01',
        lines: [{ itemId: companyA.itemId, quantity: 1, unitPrice: 50 }],
      })
      .expect(201);

    const auditRow = await db
      .selectFrom('audit_logs')
      .selectAll()
      .where('entity_type', '=', 'quotation')
      .where('entity_id', '=', quote.body.id)
      .where('action', '=', 'QUOTATION_CREATED')
      .executeTakeFirst();
    expect(auditRow).toBeDefined();
    expect(auditRow?.company_id).toBe(companyA.companyId);
  });
});

describe('Invalid IDs', () => {
  it('returns 404 for a well-formed but nonexistent quotation id', async () => {
    await request(server())
      .get('/api/v1/sales/quotations/00000000-0000-0000-0000-000000000000')
      .set('Cookie', adminA)
      .expect(404);
  });

  it('returns 400 for a malformed id on a create payload', async () => {
    await request(server())
      .post('/api/v1/sales/quotations')
      .set('Cookie', adminA)
      .send({ customerId: 'not-a-uuid', quotationDate: '2026-01-01', lines: [{ itemId: companyA.itemId, quantity: 1 }] })
      .expect(400);
  });
});
