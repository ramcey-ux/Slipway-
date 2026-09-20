import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Kysely, sql, Transaction } from 'kysely';
import { KYSELY_CONNECTION } from '../../../db/database.module';
import { Database } from '../../../db/types';
import { AuditService } from '../../../common/audit/audit.service';
import { DocumentNumberingService } from '../../../common/numbering/document-numbering.service';
import { computeLineTotal, sumMoney } from '../../../common/money';
import { buildPaginatedResult, PaginatedResult } from '../../../common/pagination/pagination.dto';
import { CreateSalesOrderDto } from './dto/create-sales-order.dto';
import { UpdateSalesOrderDto } from './dto/update-sales-order.dto';
import { ListSalesOrdersDto } from './dto/list-sales-orders.dto';
import { SalesOrderLineInputDto } from './dto/sales-order-line.dto';
import { ConvertQuotationDto } from './dto/convert-quotation.dto';
import {
  assertQuotationAcceptedAndLock,
  markQuotationClosed,
} from '../quotations/quotation-conversion.helpers';

const EDITABLE_STATUSES = ['DRAFT'];
const DELIVERABLE_STATUSES = ['APPROVED', 'PARTIALLY_DELIVERED'];

interface ComputedOrderLine {
  item_id: string;
  item_code_snapshot: string;
  item_name_snapshot: string;
  uom: string;
  quantity: string;
  unit_price: string;
  discount_amount: string;
  tax_rate: string;
  tax_amount: string;
  line_total: string;
  warehouse_id: string;
  location_id: string | null;
  notes: string | null;
}

@Injectable()
export class SalesOrdersService {
  constructor(
    @Inject(KYSELY_CONNECTION) private readonly db: Kysely<Database>,
    private readonly numbering: DocumentNumberingService,
    private readonly audit: AuditService,
  ) {}

  async list(companyId: string, query: ListSalesOrdersDto): Promise<PaginatedResult<any>> {
    let qb = this.db.selectFrom('sales_orders').selectAll().where('company_id', '=', companyId);

    if (query.orderNumber) qb = qb.where('order_number', 'ilike', `%${query.orderNumber}%`);
    if (query.customerId) qb = qb.where('customer_id', '=', query.customerId);
    if (query.status) qb = qb.where('status', '=', query.status);
    if (query.salespersonId) qb = qb.where('salesperson_id', '=', query.salespersonId);
    if (query.dateFrom) qb = qb.where('order_date', '>=', new Date(query.dateFrom));
    if (query.dateTo) qb = qb.where('order_date', '<=', new Date(query.dateTo));

    const countRow = await qb
      .clearSelect()
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .executeTakeFirst();
    const total = Number(countRow?.count ?? 0);

    const rows = await qb
      .orderBy('created_at', 'desc')
      .limit(query.pageSize)
      .offset((query.page - 1) * query.pageSize)
      .execute();

    return buildPaginatedResult(rows, total, query.page, query.pageSize);
  }

  async findById(companyId: string, id: string) {
    const order = await this.db
      .selectFrom('sales_orders')
      .selectAll()
      .where('company_id', '=', companyId)
      .where('id', '=', id)
      .executeTakeFirst();
    if (!order) throw new NotFoundException('Sales order not found');

    const lines = await this.db
      .selectFrom('sales_order_lines')
      .selectAll()
      .where('sales_order_id', '=', id)
      .orderBy('line_no', 'asc')
      .execute();

    return { ...order, lines };
  }

  private async findByIdTrx(trx: Transaction<Database>, id: string) {
    const order = await trx
      .selectFrom('sales_orders')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    const lines = await trx
      .selectFrom('sales_order_lines')
      .selectAll()
      .where('sales_order_id', '=', id)
      .orderBy('line_no', 'asc')
      .execute();
    return { ...order, lines };
  }

  private async computeLines(
    trx: Transaction<Database>,
    companyId: string,
    headerWarehouseId: string,
    lines: SalesOrderLineInputDto[],
  ): Promise<ComputedOrderLine[]> {
    if (lines.length === 0) throw new BadRequestException('At least one line is required');

    const computed: ComputedOrderLine[] = [];
    for (const line of lines) {
      const item = await trx
        .selectFrom('items')
        .selectAll()
        .where('company_id', '=', companyId)
        .where('id', '=', line.itemId)
        .where('active', '=', true)
        .executeTakeFirst();
      if (!item) throw new BadRequestException(`Item ${line.itemId} not found or inactive`);

      const warehouseId = line.warehouseId ?? headerWarehouseId;
      const warehouse = await trx
        .selectFrom('warehouses')
        .select('id')
        .where('company_id', '=', companyId)
        .where('id', '=', warehouseId)
        .executeTakeFirst();
      if (!warehouse) throw new BadRequestException(`Warehouse ${warehouseId} not found`);

      if (line.locationId) {
        const location = await trx
          .selectFrom('warehouse_locations')
          .select('id')
          .where('id', '=', line.locationId)
          .where('warehouse_id', '=', warehouseId)
          .executeTakeFirst();
        if (!location) {
          throw new BadRequestException(
            `Location ${line.locationId} does not belong to warehouse ${warehouseId}`,
          );
        }
      }

      const unitPrice = line.unitPrice ?? Number(item.retail_price);
      const { taxAmount, lineTotal } = computeLineTotal({
        quantity: String(line.quantity),
        unitPrice: String(unitPrice),
        discountAmount: String(line.discountAmount ?? 0),
        taxRate: String(line.taxRate ?? 0),
      });

      computed.push({
        item_id: item.id,
        item_code_snapshot: item.item_code,
        item_name_snapshot: item.name,
        uom: item.uom,
        quantity: String(line.quantity),
        unit_price: String(unitPrice),
        discount_amount: String(line.discountAmount ?? 0),
        tax_rate: String(line.taxRate ?? 0),
        tax_amount: taxAmount,
        line_total: lineTotal,
        warehouse_id: warehouseId,
        location_id: line.locationId ?? null,
        notes: line.notes ?? null,
      });
    }
    return computed;
  }

  private computeHeaderTotals(lines: { quantity: string; unit_price: string; discount_amount: string; tax_amount: string; line_total: string }[]) {
    const subtotal = sumMoney(
      lines.map((l) => (Number(l.quantity) * Number(l.unit_price)).toFixed(2)),
    );
    const discountTotal = sumMoney(lines.map((l) => l.discount_amount));
    const taxTotal = sumMoney(lines.map((l) => l.tax_amount));
    const total = sumMoney(lines.map((l) => l.line_total));
    return { subtotal, discountTotal, taxTotal, total };
  }

  private async assertCustomerAndWarehouse(
    trx: Transaction<Database>,
    companyId: string,
    customerId: string,
    warehouseId: string,
  ) {
    const customer = await trx
      .selectFrom('customers')
      .select('id')
      .where('company_id', '=', companyId)
      .where('id', '=', customerId)
      .where('active', '=', true)
      .executeTakeFirst();
    if (!customer) throw new BadRequestException('Customer not found or inactive');

    const warehouse = await trx
      .selectFrom('warehouses')
      .select('id')
      .where('company_id', '=', companyId)
      .where('id', '=', warehouseId)
      .executeTakeFirst();
    if (!warehouse) throw new BadRequestException('Warehouse not found');
  }

  async create(companyId: string, userId: string, dto: CreateSalesOrderDto) {
    return this.db.transaction().execute(async (trx) => {
      await this.assertCustomerAndWarehouse(trx, companyId, dto.customerId, dto.warehouseId);
      const computedLines = await this.computeLines(trx, companyId, dto.warehouseId, dto.lines);
      const totals = this.computeHeaderTotals(computedLines);
      const number = await this.numbering.nextNumber(companyId, 'SALES_ORDER', trx);

      const order = await trx
        .insertInto('sales_orders')
        .values({
          company_id: companyId,
          order_number: number,
          customer_id: dto.customerId,
          quotation_id: dto.quotationId ?? null,
          order_date: dto.orderDate,
          requested_delivery_date: dto.requestedDeliveryDate ?? null,
          salesperson_id: dto.salespersonId ?? null,
          warehouse_id: dto.warehouseId,
          currency: dto.currency ?? 'KES',
          delivery_address: dto.deliveryAddress ?? null,
          customer_reference: dto.customerReference ?? null,
          notes: dto.notes ?? null,
          status: 'DRAFT',
          subtotal: totals.subtotal,
          discount_total: totals.discountTotal,
          tax_total: totals.taxTotal,
          total: totals.total,
          created_by: userId,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      let lineNo = 1;
      for (const line of computedLines) {
        await trx
          .insertInto('sales_order_lines')
          .values({
            sales_order_id: order.id,
            line_no: lineNo++,
            delivered_quantity: '0',
            returned_quantity: '0',
            ...line,
          })
          .execute();
      }

      await this.audit.record(
        {
          companyId,
          userId,
          action: 'SALES_ORDER_CREATED',
          entityType: 'sales_order',
          entityId: order.id,
          metadata: { orderNumber: number },
        },
        trx,
      );

      return this.findByIdTrx(trx, order.id);
    });
  }

  async createFromQuotation(
    companyId: string,
    userId: string,
    quotationId: string,
    dto: ConvertQuotationDto,
  ) {
    return this.db.transaction().execute(async (trx) => {
      const { quotation, lines: quotationLines } = await assertQuotationAcceptedAndLock(
        trx,
        companyId,
        quotationId,
      );

      const warehouse = await trx
        .selectFrom('warehouses')
        .select('id')
        .where('company_id', '=', companyId)
        .where('id', '=', dto.warehouseId)
        .executeTakeFirst();
      if (!warehouse) throw new BadRequestException('Warehouse not found');

      const totals = this.computeHeaderTotals(quotationLines);
      const number = await this.numbering.nextNumber(companyId, 'SALES_ORDER', trx);

      const order = await trx
        .insertInto('sales_orders')
        .values({
          company_id: companyId,
          order_number: number,
          customer_id: quotation.customer_id,
          quotation_id: quotation.id,
          order_date: dto.orderDate,
          requested_delivery_date: dto.requestedDeliveryDate ?? null,
          salesperson_id: quotation.salesperson_id,
          warehouse_id: dto.warehouseId,
          currency: quotation.currency,
          delivery_address: dto.deliveryAddress ?? null,
          customer_reference: dto.customerReference ?? null,
          notes: dto.notes ?? quotation.notes,
          status: 'DRAFT',
          subtotal: totals.subtotal,
          discount_total: totals.discountTotal,
          tax_total: totals.taxTotal,
          total: totals.total,
          created_by: userId,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      let lineNo = 1;
      for (const ql of quotationLines) {
        await trx
          .insertInto('sales_order_lines')
          .values({
            sales_order_id: order.id,
            line_no: lineNo++,
            item_id: ql.item_id,
            item_code_snapshot: ql.item_code_snapshot,
            item_name_snapshot: ql.item_name_snapshot,
            uom: ql.uom,
            quantity: ql.quantity,
            unit_price: ql.unit_price,
            discount_amount: ql.discount_amount,
            tax_rate: ql.tax_rate,
            tax_amount: ql.tax_amount,
            line_total: ql.line_total,
            delivered_quantity: '0',
            returned_quantity: '0',
            warehouse_id: dto.warehouseId,
            location_id: null,
            notes: ql.notes,
          })
          .execute();
      }

      await markQuotationClosed(trx, companyId, quotationId, userId);

      await this.audit.record(
        {
          companyId,
          userId,
          action: 'QUOTATION_CONVERTED_TO_SALES_ORDER',
          entityType: 'quotation',
          entityId: quotationId,
          metadata: { salesOrderId: order.id, orderNumber: number },
        },
        trx,
      );
      await this.audit.record(
        {
          companyId,
          userId,
          action: 'SALES_ORDER_CREATED',
          entityType: 'sales_order',
          entityId: order.id,
          metadata: { orderNumber: number, fromQuotationId: quotationId },
        },
        trx,
      );

      return this.findByIdTrx(trx, order.id);
    });
  }

  private async lockOrder(trx: Transaction<Database>, companyId: string, id: string) {
    const order = await trx
      .selectFrom('sales_orders')
      .selectAll()
      .where('company_id', '=', companyId)
      .where('id', '=', id)
      .forUpdate()
      .executeTakeFirst();
    if (!order) throw new NotFoundException('Sales order not found');
    return order;
  }

  async update(companyId: string, userId: string, id: string, dto: UpdateSalesOrderDto) {
    return this.db.transaction().execute(async (trx) => {
      const existing = await this.lockOrder(trx, companyId, id);
      if (!EDITABLE_STATUSES.includes(existing.status)) {
        throw new BadRequestException(`Cannot update a sales order in status ${existing.status}`);
      }

      await this.assertCustomerAndWarehouse(trx, companyId, dto.customerId, dto.warehouseId);
      const computedLines = await this.computeLines(trx, companyId, dto.warehouseId, dto.lines);
      const totals = this.computeHeaderTotals(computedLines);

      await trx
        .updateTable('sales_orders')
        .set({
          customer_id: dto.customerId,
          order_date: dto.orderDate,
          requested_delivery_date: dto.requestedDeliveryDate ?? null,
          salesperson_id: dto.salespersonId ?? null,
          warehouse_id: dto.warehouseId,
          currency: dto.currency ?? existing.currency,
          delivery_address: dto.deliveryAddress ?? null,
          customer_reference: dto.customerReference ?? null,
          notes: dto.notes ?? null,
          subtotal: totals.subtotal,
          discount_total: totals.discountTotal,
          tax_total: totals.taxTotal,
          total: totals.total,
          updated_by: userId,
          updated_at: new Date(),
        })
        .where('id', '=', id)
        .execute();

      await trx.deleteFrom('sales_order_lines').where('sales_order_id', '=', id).execute();
      let lineNo = 1;
      for (const line of computedLines) {
        await trx
          .insertInto('sales_order_lines')
          .values({
            sales_order_id: id,
            line_no: lineNo++,
            delivered_quantity: '0',
            returned_quantity: '0',
            ...line,
          })
          .execute();
      }

      await this.audit.record(
        { companyId, userId, action: 'SALES_ORDER_UPDATED', entityType: 'sales_order', entityId: id },
        trx,
      );

      return this.findByIdTrx(trx, id);
    });
  }

  private async transition(
    companyId: string,
    userId: string,
    id: string,
    from: string[],
    to: string,
    action: string,
    guard?: (order: any) => void,
  ) {
    return this.db.transaction().execute(async (trx) => {
      const existing = await this.lockOrder(trx, companyId, id);
      if (!from.includes(existing.status)) {
        throw new BadRequestException(`Cannot transition sales order from ${existing.status} to ${to}`);
      }
      if (guard) guard(existing);

      await trx
        .updateTable('sales_orders')
        .set({ status: to, updated_by: userId, updated_at: new Date() })
        .where('id', '=', id)
        .execute();

      await this.audit.record(
        { companyId, userId, action, entityType: 'sales_order', entityId: id, metadata: { from: existing.status, to } },
        trx,
      );

      return this.findByIdTrx(trx, id);
    });
  }

  submit(companyId: string, userId: string, id: string) {
    return this.transition(companyId, userId, id, ['DRAFT'], 'SUBMITTED', 'SALES_ORDER_SUBMITTED');
  }

  approve(companyId: string, userId: string, id: string) {
    return this.transition(companyId, userId, id, ['SUBMITTED'], 'APPROVED', 'SALES_ORDER_APPROVED');
  }

  close(companyId: string, userId: string, id: string) {
    return this.transition(
      companyId,
      userId,
      id,
      ['APPROVED', 'PARTIALLY_DELIVERED', 'FULLY_DELIVERED'],
      'CLOSED',
      'SALES_ORDER_CLOSED',
    );
  }

  async cancel(companyId: string, userId: string, id: string) {
    return this.db.transaction().execute(async (trx) => {
      const existing = await this.lockOrder(trx, companyId, id);
      if (!['DRAFT', 'SUBMITTED', 'APPROVED'].includes(existing.status)) {
        throw new BadRequestException(`Cannot cancel a sales order in status ${existing.status}`);
      }
      const lines = await trx
        .selectFrom('sales_order_lines')
        .select(['delivered_quantity'])
        .where('sales_order_id', '=', id)
        .execute();
      if (lines.some((l) => Number(l.delivered_quantity) > 0)) {
        throw new BadRequestException('Cannot cancel a sales order that already has deliveries');
      }

      await trx
        .updateTable('sales_orders')
        .set({ status: 'CANCELLED', updated_by: userId, updated_at: new Date() })
        .where('id', '=', id)
        .execute();

      await this.audit.record(
        { companyId, userId, action: 'SALES_ORDER_CANCELLED', entityType: 'sales_order', entityId: id },
        trx,
      );

      return this.findByIdTrx(trx, id);
    });
  }

  /** Used by DeliveriesService.post() — locks the order and asserts it's in a deliverable state. */
  async lockForDelivery(trx: Transaction<Database>, companyId: string, id: string) {
    const order = await trx
      .selectFrom('sales_orders')
      .selectAll()
      .where('company_id', '=', companyId)
      .where('id', '=', id)
      .forUpdate()
      .executeTakeFirst();
    if (!order) throw new NotFoundException('Sales order not found');
    if (!DELIVERABLE_STATUSES.includes(order.status)) {
      throw new BadRequestException(
        `Sales order must be APPROVED or PARTIALLY_DELIVERED to receive a delivery (current status: ${order.status})`,
      );
    }
    const lines = await trx
      .selectFrom('sales_order_lines')
      .selectAll()
      .where('sales_order_id', '=', id)
      .forUpdate()
      .execute();
    return { order, lines };
  }

  /** Used by DeliveriesService.post() after issueStock() succeeds for each line. */
  async applyDelivery(
    trx: Transaction<Database>,
    companyId: string,
    orderId: string,
    userId: string,
    deliveredByLineId: Map<string, string>,
  ) {
    for (const [lineId, qty] of deliveredByLineId.entries()) {
      await trx
        .updateTable('sales_order_lines')
        .set({ delivered_quantity: sql`delivered_quantity + ${qty}::numeric` })
        .where('id', '=', lineId)
        .execute();
    }

    const lines = await trx
      .selectFrom('sales_order_lines')
      .select(['quantity', 'delivered_quantity'])
      .where('sales_order_id', '=', orderId)
      .execute();

    const fullyDelivered = lines.every((l) => Number(l.delivered_quantity) >= Number(l.quantity));
    const anyDelivered = lines.some((l) => Number(l.delivered_quantity) > 0);
    const newStatus = fullyDelivered ? 'FULLY_DELIVERED' : anyDelivered ? 'PARTIALLY_DELIVERED' : undefined;

    if (newStatus) {
      await trx
        .updateTable('sales_orders')
        .set({ status: newStatus, updated_by: userId, updated_at: new Date() })
        .where('company_id', '=', companyId)
        .where('id', '=', orderId)
        .execute();
    }
  }

  /** Used by CustomerReturnsService — a return can only reference an order that has actually received at least one delivery. */
  async lockForReturn(trx: Transaction<Database>, companyId: string, id: string) {
    const order = await trx
      .selectFrom('sales_orders')
      .selectAll()
      .where('company_id', '=', companyId)
      .where('id', '=', id)
      .forUpdate()
      .executeTakeFirst();
    if (!order) throw new NotFoundException('Sales order not found');
    if (!['PARTIALLY_DELIVERED', 'FULLY_DELIVERED', 'CLOSED'].includes(order.status)) {
      throw new BadRequestException(
        `Sales order must have at least one delivery before a customer return can be raised against it (current status: ${order.status})`,
      );
    }
    const lines = await trx
      .selectFrom('sales_order_lines')
      .selectAll()
      .where('sales_order_id', '=', id)
      .forUpdate()
      .execute();
    return { order, lines };
  }

  /** Used by CustomerReturnsService.post() after receiveStock() succeeds for each line. */
  async applyReturn(trx: Transaction<Database>, returnedByLineId: Map<string, string>) {
    for (const [lineId, qty] of returnedByLineId.entries()) {
      await trx
        .updateTable('sales_order_lines')
        .set({ returned_quantity: sql`returned_quantity + ${qty}::numeric` })
        .where('id', '=', lineId)
        .execute();
    }
  }

  async getLineForUpdate(trx: Transaction<Database>, companyId: string, lineId: string) {
    const row = await trx
      .selectFrom('sales_order_lines')
      .innerJoin('sales_orders', 'sales_orders.id', 'sales_order_lines.sales_order_id')
      .selectAll('sales_order_lines')
      .select('sales_orders.company_id as order_company_id')
      .where('sales_order_lines.id', '=', lineId)
      .forUpdate()
      .executeTakeFirst();
    if (!row || row.order_company_id !== companyId) {
      throw new NotFoundException('Sales order line not found');
    }
    return row;
  }
}
