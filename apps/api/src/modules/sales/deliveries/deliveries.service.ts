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
import { CreateDeliveryDto } from './dto/create-delivery.dto';
import { ListDeliveriesDto } from './dto/list-deliveries.dto';

const CANCELLABLE_STATUSES = ['DRAFT', 'SUBMITTED'];

@Injectable()
export class DeliveriesService {
  constructor(
    @Inject(KYSELY_CONNECTION) private readonly db: Kysely<Database>,
    private readonly numbering: DocumentNumberingService,
    private readonly audit: AuditService,
    private readonly salesOrdersService: SalesOrdersService,
    private readonly warehousesService: WarehousesService,
    private readonly stockEngine: StockEngineService,
  ) {}

  async list(companyId: string, query: ListDeliveriesDto): Promise<PaginatedResult<any>> {
    let qb = this.db
      .selectFrom('sales_deliveries')
      .selectAll()
      .where('company_id', '=', companyId);

    if (query.deliveryNumber) qb = qb.where('delivery_number', 'ilike', `%${query.deliveryNumber}%`);
    if (query.customerId) qb = qb.where('customer_id', '=', query.customerId);
    if (query.salesOrderId) qb = qb.where('sales_order_id', '=', query.salesOrderId);
    if (query.status) qb = qb.where('status', '=', query.status);
    if (query.dateFrom) qb = qb.where('delivery_date', '>=', new Date(query.dateFrom));
    if (query.dateTo) qb = qb.where('delivery_date', '<=', new Date(query.dateTo));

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
    const delivery = await this.db
      .selectFrom('sales_deliveries')
      .selectAll()
      .where('company_id', '=', companyId)
      .where('id', '=', id)
      .executeTakeFirst();
    if (!delivery) throw new NotFoundException('Delivery not found');

    const lines = await this.db
      .selectFrom('sales_delivery_lines')
      .selectAll()
      .where('sales_delivery_id', '=', id)
      .execute();

    return { ...delivery, lines };
  }

  private async findByIdTrx(trx: Transaction<Database>, id: string) {
    const delivery = await trx
      .selectFrom('sales_deliveries')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    const lines = await trx
      .selectFrom('sales_delivery_lines')
      .selectAll()
      .where('sales_delivery_id', '=', id)
      .execute();
    return { ...delivery, lines };
  }

  async create(companyId: string, userId: string, dto: CreateDeliveryDto) {
    return this.db.transaction().execute(async (trx) => {
      const { order, lines: orderLines } = await this.salesOrdersService.lockForDelivery(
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
        const outstanding = Number(orderLine.quantity) - Number(orderLine.delivered_quantity);
        if (inputLine.quantity > outstanding) {
          throw new BadRequestException(
            `Delivery quantity ${inputLine.quantity} for item ${orderLine.item_code_snapshot} exceeds outstanding quantity ${outstanding}`,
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

      const number = await this.numbering.nextNumber(companyId, 'SALES_DELIVERY', trx);

      const delivery = await trx
        .insertInto('sales_deliveries')
        .values({
          company_id: companyId,
          delivery_number: number,
          sales_order_id: order.id,
          customer_id: order.customer_id,
          warehouse_id: dto.warehouseId,
          delivery_date: dto.deliveryDate,
          status: 'DRAFT',
          notes: dto.notes ?? null,
          created_by: userId,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      for (const line of preparedLines) {
        await trx
          .insertInto('sales_delivery_lines')
          .values({ sales_delivery_id: delivery.id, ...line })
          .execute();
      }

      await this.audit.record(
        {
          companyId,
          userId,
          action: 'DELIVERY_CREATED',
          entityType: 'sales_delivery',
          entityId: delivery.id,
          metadata: { deliveryNumber: number, salesOrderId: order.id },
        },
        trx,
      );

      return this.findByIdTrx(trx, delivery.id);
    });
  }

  private async lockDelivery(trx: Transaction<Database>, companyId: string, id: string) {
    const delivery = await trx
      .selectFrom('sales_deliveries')
      .selectAll()
      .where('company_id', '=', companyId)
      .where('id', '=', id)
      .forUpdate()
      .executeTakeFirst();
    if (!delivery) throw new NotFoundException('Delivery not found');
    return delivery;
  }

  async submit(companyId: string, userId: string, id: string) {
    return this.db.transaction().execute(async (trx) => {
      const delivery = await this.lockDelivery(trx, companyId, id);
      if (delivery.status !== 'DRAFT') {
        throw new BadRequestException(`Cannot submit a delivery in status ${delivery.status}`);
      }
      await trx
        .updateTable('sales_deliveries')
        .set({ status: 'SUBMITTED', updated_by: userId, updated_at: new Date() })
        .where('id', '=', id)
        .execute();
      await this.audit.record(
        { companyId, userId, action: 'DELIVERY_SUBMITTED', entityType: 'sales_delivery', entityId: id },
        trx,
      );
      return this.findByIdTrx(trx, id);
    });
  }

  async cancel(companyId: string, userId: string, id: string) {
    return this.db.transaction().execute(async (trx) => {
      const delivery = await this.lockDelivery(trx, companyId, id);
      if (!CANCELLABLE_STATUSES.includes(delivery.status)) {
        throw new BadRequestException(
          `Cannot cancel a delivery in status ${delivery.status} (already posted deliveries reduce stock and cannot be silently cancelled)`,
        );
      }
      await trx
        .updateTable('sales_deliveries')
        .set({ status: 'CANCELLED', updated_by: userId, updated_at: new Date() })
        .where('id', '=', id)
        .execute();
      await this.audit.record(
        { companyId, userId, action: 'DELIVERY_CANCELLED', entityType: 'sales_delivery', entityId: id },
        trx,
      );
      return this.findByIdTrx(trx, id);
    });
  }

  /**
   * Posts a delivery: validates against the sales order under a fresh lock,
   * calls StockEngineService.issueStock() for every line, updates the sales
   * order's delivered quantities/status, and records the audit trail — all
   * inside one transaction. If any step fails, everything rolls back: a
   * delivery is never left POSTED with unchanged stock, and stock is never
   * decreased against a delivery still in DRAFT.
   */
  async post(companyId: string, userId: string, id: string) {
    return this.db.transaction().execute(async (trx) => {
      const delivery = await this.lockDelivery(trx, companyId, id);
      if (!['DRAFT', 'SUBMITTED'].includes(delivery.status)) {
        throw new BadRequestException(`Cannot post a delivery in status ${delivery.status}`);
      }

      const deliveryLines = await trx
        .selectFrom('sales_delivery_lines')
        .selectAll()
        .where('sales_delivery_id', '=', id)
        .execute();

      const { order, lines: orderLines } = await this.salesOrdersService.lockForDelivery(
        trx,
        companyId,
        delivery.sales_order_id,
      );

      const deliveredByLineId = new Map<string, string>();

      for (const deliveryLine of deliveryLines) {
        const orderLine = orderLines.find((l) => l.id === deliveryLine.sales_order_line_id);
        if (!orderLine) {
          throw new BadRequestException('Delivery line no longer matches its sales order line');
        }
        const outstanding = Number(orderLine.quantity) - Number(orderLine.delivered_quantity);
        if (Number(deliveryLine.quantity) > outstanding) {
          throw new BadRequestException(
            `Cannot post: delivery quantity ${deliveryLine.quantity} for item ${orderLine.item_code_snapshot} now exceeds outstanding quantity ${outstanding} (order changed since this delivery was drafted)`,
          );
        }

        await this.stockEngine.issueStock(trx, {
          companyId,
          itemId: deliveryLine.item_id,
          warehouseId: deliveryLine.warehouse_id,
          locationId: deliveryLine.location_id,
          quantity: deliveryLine.quantity,
          referenceType: 'SALES_DELIVERY',
          referenceId: delivery.id,
          referenceNumber: delivery.delivery_number,
          createdBy: userId,
        });

        deliveredByLineId.set(
          orderLine.id,
          String(Number(deliveredByLineId.get(orderLine.id) ?? 0) + Number(deliveryLine.quantity)),
        );
      }

      await this.salesOrdersService.applyDelivery(trx, companyId, order.id, userId, deliveredByLineId);

      const posted = await trx
        .updateTable('sales_deliveries')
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
          action: 'DELIVERY_POSTED',
          entityType: 'sales_delivery',
          entityId: id,
          metadata: { deliveryNumber: posted.delivery_number, salesOrderId: order.id },
        },
        trx,
      );

      return this.findByIdTrx(trx, id);
    });
  }
}
