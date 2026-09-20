import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Kysely, Transaction } from 'kysely';
import { KYSELY_CONNECTION } from '../../../db/database.module';
import { Database } from '../../../db/types';
import { AuditService } from '../../../common/audit/audit.service';
import { DocumentNumberingService } from '../../../common/numbering/document-numbering.service';
import { buildPaginatedResult, PaginatedResult } from '../../../common/pagination/pagination.dto';
import { SalesOrdersService } from '../sales-orders/sales-orders.service';
import { WarehousesService } from '../../warehouses/warehouses.service';
import { StockEngineService } from '../../stock/stock-engine.service';
import { CreateCustomerReturnDto } from './dto/create-return.dto';
import { ListReturnsDto } from './dto/list-returns.dto';

const CANCELLABLE_STATUSES = ['DRAFT', 'SUBMITTED'];

@Injectable()
export class CustomerReturnsService {
  constructor(
    @Inject(KYSELY_CONNECTION) private readonly db: Kysely<Database>,
    private readonly numbering: DocumentNumberingService,
    private readonly audit: AuditService,
    private readonly salesOrdersService: SalesOrdersService,
    private readonly warehousesService: WarehousesService,
    private readonly stockEngine: StockEngineService,
  ) {}

  async list(companyId: string, query: ListReturnsDto): Promise<PaginatedResult<any>> {
    let qb = this.db
      .selectFrom('customer_returns')
      .selectAll()
      .where('company_id', '=', companyId);

    if (query.returnNumber) qb = qb.where('return_number', 'ilike', `%${query.returnNumber}%`);
    if (query.customerId) qb = qb.where('customer_id', '=', query.customerId);
    if (query.status) qb = qb.where('status', '=', query.status);
    if (query.dateFrom) qb = qb.where('return_date', '>=', new Date(query.dateFrom));
    if (query.dateTo) qb = qb.where('return_date', '<=', new Date(query.dateTo));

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
    const ret = await this.db
      .selectFrom('customer_returns')
      .selectAll()
      .where('company_id', '=', companyId)
      .where('id', '=', id)
      .executeTakeFirst();
    if (!ret) throw new NotFoundException('Customer return not found');

    const lines = await this.db
      .selectFrom('customer_return_lines')
      .selectAll()
      .where('customer_return_id', '=', id)
      .execute();

    return { ...ret, lines };
  }

  private async findByIdTrx(trx: Transaction<Database>, id: string) {
    const ret = await trx
      .selectFrom('customer_returns')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    const lines = await trx
      .selectFrom('customer_return_lines')
      .selectAll()
      .where('customer_return_id', '=', id)
      .execute();
    return { ...ret, lines };
  }

  async create(companyId: string, userId: string, dto: CreateCustomerReturnDto) {
    return this.db.transaction().execute(async (trx) => {
      const { order, lines: orderLines } = await this.salesOrdersService.lockForReturn(
        trx,
        companyId,
        dto.salesOrderId,
      );

      const warehouse = await trx
        .selectFrom('warehouses')
        .select('id')
        .where('company_id', '=', companyId)
        .where('id', '=', dto.warehouseId)
        .executeTakeFirst();
      if (!warehouse) throw new BadRequestException('Warehouse not found');

      const preparedLines: {
        sales_order_line_id: string;
        item_id: string;
        item_code_snapshot: string;
        item_name_snapshot: string;
        uom: string;
        quantity: string;
        warehouse_id: string;
        location_id: string | null;
      }[] = [];

      for (const inputLine of dto.lines) {
        const orderLine = orderLines.find((l) => l.id === inputLine.salesOrderLineId);
        if (!orderLine) {
          throw new BadRequestException(
            `Sales order line ${inputLine.salesOrderLineId} does not belong to order ${dto.salesOrderId}`,
          );
        }
        // Eligible quantity: delivered but not already returned.
        const eligible = Number(orderLine.delivered_quantity) - Number(orderLine.returned_quantity);
        if (inputLine.quantity > eligible) {
          throw new BadRequestException(
            `Return quantity ${inputLine.quantity} for item ${orderLine.item_code_snapshot} exceeds eligible (delivered minus already returned) quantity ${eligible}`,
          );
        }

        const lineWarehouseId = inputLine.warehouseId ?? dto.warehouseId;
        if (inputLine.locationId) {
          await this.warehousesService.assertLocationBelongsToWarehouse(
            companyId,
            lineWarehouseId,
            inputLine.locationId,
          );
        }

        preparedLines.push({
          sales_order_line_id: orderLine.id,
          item_id: orderLine.item_id,
          item_code_snapshot: orderLine.item_code_snapshot,
          item_name_snapshot: orderLine.item_name_snapshot,
          uom: orderLine.uom,
          quantity: String(inputLine.quantity),
          warehouse_id: lineWarehouseId,
          location_id: inputLine.locationId ?? null,
        });
      }

      const number = await this.numbering.nextNumber(companyId, 'CUSTOMER_RETURN', trx);

      const ret = await trx
        .insertInto('customer_returns')
        .values({
          company_id: companyId,
          return_number: number,
          customer_id: order.customer_id,
          sales_order_id: order.id,
          sales_delivery_id: dto.salesDeliveryId ?? null,
          warehouse_id: dto.warehouseId,
          return_date: dto.returnDate,
          reason: dto.reason ?? null,
          status: 'DRAFT',
          notes: dto.notes ?? null,
          created_by: userId,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      for (const line of preparedLines) {
        await trx
          .insertInto('customer_return_lines')
          .values({ customer_return_id: ret.id, ...line })
          .execute();
      }

      await this.audit.record(
        {
          companyId,
          userId,
          action: 'CUSTOMER_RETURN_CREATED',
          entityType: 'customer_return',
          entityId: ret.id,
          metadata: { returnNumber: number, salesOrderId: order.id },
        },
        trx,
      );

      return this.findByIdTrx(trx, ret.id);
    });
  }

  private async lockReturn(trx: Transaction<Database>, companyId: string, id: string) {
    const ret = await trx
      .selectFrom('customer_returns')
      .selectAll()
      .where('company_id', '=', companyId)
      .where('id', '=', id)
      .forUpdate()
      .executeTakeFirst();
    if (!ret) throw new NotFoundException('Customer return not found');
    return ret;
  }

  async submit(companyId: string, userId: string, id: string) {
    return this.db.transaction().execute(async (trx) => {
      const ret = await this.lockReturn(trx, companyId, id);
      if (ret.status !== 'DRAFT') {
        throw new BadRequestException(`Cannot submit a return in status ${ret.status}`);
      }
      await trx
        .updateTable('customer_returns')
        .set({ status: 'SUBMITTED', updated_by: userId, updated_at: new Date() })
        .where('id', '=', id)
        .execute();
      await this.audit.record(
        { companyId, userId, action: 'CUSTOMER_RETURN_SUBMITTED', entityType: 'customer_return', entityId: id },
        trx,
      );
      return this.findByIdTrx(trx, id);
    });
  }

  async cancel(companyId: string, userId: string, id: string) {
    return this.db.transaction().execute(async (trx) => {
      const ret = await this.lockReturn(trx, companyId, id);
      if (!CANCELLABLE_STATUSES.includes(ret.status)) {
        throw new BadRequestException(`Cannot cancel a return in status ${ret.status}`);
      }
      await trx
        .updateTable('customer_returns')
        .set({ status: 'CANCELLED', updated_by: userId, updated_at: new Date() })
        .where('id', '=', id)
        .execute();
      await this.audit.record(
        { companyId, userId, action: 'CUSTOMER_RETURN_CANCELLED', entityType: 'customer_return', entityId: id },
        trx,
      );
      return this.findByIdTrx(trx, id);
    });
  }

  /**
   * Posts a customer return: re-validates eligible quantity under a fresh
   * lock, calls StockEngineService.receiveStock() for every line, updates
   * the sales order's returned quantities, and records the audit trail —
   * all inside one transaction, same rollback guarantee as delivery posting.
   */
  async post(companyId: string, userId: string, id: string) {
    return this.db.transaction().execute(async (trx) => {
      const ret = await this.lockReturn(trx, companyId, id);
      if (!['DRAFT', 'SUBMITTED'].includes(ret.status)) {
        throw new BadRequestException(`Cannot post a return in status ${ret.status}`);
      }

      if (!ret.sales_order_id) {
        // Every return created through create() always sets sales_order_id
        // (CreateCustomerReturnDto.salesOrderId is required); the column is
        // nullable only to leave room for a future non-order-linked return.
        throw new BadRequestException('Customer return is not linked to a sales order');
      }

      const returnLines = await trx
        .selectFrom('customer_return_lines')
        .selectAll()
        .where('customer_return_id', '=', id)
        .execute();

      const { lines: orderLines } = await this.salesOrdersService.lockForReturn(
        trx,
        companyId,
        ret.sales_order_id,
      );

      const returnedByLineId = new Map<string, string>();

      for (const returnLine of returnLines) {
        const orderLine = orderLines.find((l) => l.id === returnLine.sales_order_line_id);
        if (!orderLine) {
          throw new BadRequestException('Return line no longer matches its sales order line');
        }
        const eligible = Number(orderLine.delivered_quantity) - Number(orderLine.returned_quantity);
        if (Number(returnLine.quantity) > eligible) {
          throw new BadRequestException(
            `Cannot post: return quantity ${returnLine.quantity} for item ${orderLine.item_code_snapshot} now exceeds eligible quantity ${eligible}`,
          );
        }

        await this.stockEngine.receiveStock(trx, {
          companyId,
          itemId: returnLine.item_id,
          warehouseId: returnLine.warehouse_id,
          locationId: returnLine.location_id,
          quantity: returnLine.quantity,
          referenceType: 'CUSTOMER_RETURN',
          referenceId: ret.id,
          referenceNumber: ret.return_number,
          createdBy: userId,
        });

        returnedByLineId.set(
          orderLine.id,
          String(Number(returnedByLineId.get(orderLine.id) ?? 0) + Number(returnLine.quantity)),
        );
      }

      await this.salesOrdersService.applyReturn(trx, returnedByLineId);

      const posted = await trx
        .updateTable('customer_returns')
        .set({
          status: 'POSTED',
          posted_at: new Date(),
          posted_by: userId,
          updated_by: userId,
          updated_at: new Date(),
        })
        .where('id', '=', id)
        .returningAll()
        .executeTakeFirstOrThrow();

      await this.audit.record(
        {
          companyId,
          userId,
          action: 'CUSTOMER_RETURN_POSTED',
          entityType: 'customer_return',
          entityId: id,
          metadata: { returnNumber: posted.return_number },
        },
        trx,
      );

      return this.findByIdTrx(trx, id);
    });
  }
}
