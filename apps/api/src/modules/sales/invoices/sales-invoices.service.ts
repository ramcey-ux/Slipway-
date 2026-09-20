import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Kysely, Transaction } from 'kysely';
import { KYSELY_CONNECTION } from '../../../db/database.module';
import { Database } from '../../../db/types';
import { AuditService } from '../../../common/audit/audit.service';
import { DocumentNumberingService } from '../../../common/numbering/document-numbering.service';
import { computeLineTotal, sumMoney } from '../../../common/money';
import { buildPaginatedResult, PaginatedResult } from '../../../common/pagination/pagination.dto';
import { CreateSalesInvoiceDto } from './dto/create-invoice.dto';
import { ListInvoicesDto } from './dto/list-invoices.dto';

const CANCELLABLE_STATUSES = ['DRAFT', 'SUBMITTED'];

@Injectable()
export class SalesInvoicesService {
  constructor(
    @Inject(KYSELY_CONNECTION) private readonly db: Kysely<Database>,
    private readonly numbering: DocumentNumberingService,
    private readonly audit: AuditService,
  ) {}

  async list(companyId: string, query: ListInvoicesDto): Promise<PaginatedResult<any>> {
    let qb = this.db
      .selectFrom('sales_invoices')
      .selectAll()
      .where('company_id', '=', companyId);

    if (query.invoiceNumber) qb = qb.where('invoice_number', 'ilike', `%${query.invoiceNumber}%`);
    if (query.customerId) qb = qb.where('customer_id', '=', query.customerId);
    if (query.salesOrderId) qb = qb.where('sales_order_id', '=', query.salesOrderId);
    if (query.status) qb = qb.where('status', '=', query.status);
    if (query.dateFrom) qb = qb.where('invoice_date', '>=', new Date(query.dateFrom));
    if (query.dateTo) qb = qb.where('invoice_date', '<=', new Date(query.dateTo));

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
    const invoice = await this.db
      .selectFrom('sales_invoices')
      .selectAll()
      .where('company_id', '=', companyId)
      .where('id', '=', id)
      .executeTakeFirst();
    if (!invoice) throw new NotFoundException('Sales invoice not found');

    const lines = await this.db
      .selectFrom('sales_invoice_lines')
      .selectAll()
      .where('sales_invoice_id', '=', id)
      .execute();

    return { ...invoice, lines };
  }

  private async findByIdTrx(trx: Transaction<Database>, id: string) {
    const invoice = await trx
      .selectFrom('sales_invoices')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    const lines = await trx
      .selectFrom('sales_invoice_lines')
      .selectAll()
      .where('sales_invoice_id', '=', id)
      .execute();
    return { ...invoice, lines };
  }

  async create(companyId: string, userId: string, dto: CreateSalesInvoiceDto) {
    return this.db.transaction().execute(async (trx) => {
      let customerId = dto.customerId;
      let currency = dto.currency ?? 'KES';

      if (dto.salesOrderId) {
        const order = await trx
          .selectFrom('sales_orders')
          .selectAll()
          .where('company_id', '=', companyId)
          .where('id', '=', dto.salesOrderId)
          .executeTakeFirst();
        if (!order) throw new BadRequestException('Sales order not found');
        customerId = order.customer_id;
        currency = dto.currency ?? order.currency;

        if (dto.salesDeliveryId) {
          const delivery = await trx
            .selectFrom('sales_deliveries')
            .select('id')
            .where('company_id', '=', companyId)
            .where('id', '=', dto.salesDeliveryId)
            .where('sales_order_id', '=', dto.salesOrderId)
            .executeTakeFirst();
          if (!delivery) {
            throw new BadRequestException('Delivery does not belong to the specified sales order');
          }
        }
      }

      if (!customerId) {
        throw new BadRequestException('customerId is required when salesOrderId is not provided');
      }
      const customer = await trx
        .selectFrom('customers')
        .select('id')
        .where('company_id', '=', companyId)
        .where('id', '=', customerId)
        .where('active', '=', true)
        .executeTakeFirst();
      if (!customer) throw new BadRequestException('Customer not found or inactive');

      const computedLines: {
        sales_order_line_id: string | null;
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
      }[] = [];

      for (const line of dto.lines) {
        const item = await trx
          .selectFrom('items')
          .selectAll()
          .where('company_id', '=', companyId)
          .where('id', '=', line.itemId)
          .executeTakeFirst();
        if (!item) throw new BadRequestException(`Item ${line.itemId} not found`);

        if (line.salesOrderLineId && dto.salesOrderId) {
          const orderLine = await trx
            .selectFrom('sales_order_lines')
            .select('id')
            .where('id', '=', line.salesOrderLineId)
            .where('sales_order_id', '=', dto.salesOrderId)
            .executeTakeFirst();
          if (!orderLine) {
            throw new BadRequestException(
              `Sales order line ${line.salesOrderLineId} does not belong to order ${dto.salesOrderId}`,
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

        computedLines.push({
          sales_order_line_id: line.salesOrderLineId ?? null,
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
        });
      }

      const subtotal = sumMoney(
        computedLines.map((l) => (Number(l.quantity) * Number(l.unit_price)).toFixed(2)),
      );
      const discountTotal = sumMoney(computedLines.map((l) => l.discount_amount));
      const taxTotal = sumMoney(computedLines.map((l) => l.tax_amount));
      const total = sumMoney(computedLines.map((l) => l.line_total));

      const number = await this.numbering.nextNumber(companyId, 'SALES_INVOICE', trx);

      const invoice = await trx
        .insertInto('sales_invoices')
        .values({
          company_id: companyId,
          invoice_number: number,
          customer_id: customerId,
          sales_order_id: dto.salesOrderId ?? null,
          sales_delivery_id: dto.salesDeliveryId ?? null,
          invoice_date: dto.invoiceDate,
          due_date: dto.dueDate ?? null,
          currency,
          notes: dto.notes ?? null,
          status: 'DRAFT',
          subtotal,
          discount_total: discountTotal,
          tax_total: taxTotal,
          total,
          created_by: userId,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      for (const line of computedLines) {
        await trx
          .insertInto('sales_invoice_lines')
          .values({ sales_invoice_id: invoice.id, ...line })
          .execute();
      }

      await this.audit.record(
        {
          companyId,
          userId,
          action: 'SALES_INVOICE_CREATED',
          entityType: 'sales_invoice',
          entityId: invoice.id,
          metadata: { invoiceNumber: number },
        },
        trx,
      );

      return this.findByIdTrx(trx, invoice.id);
    });
  }

  private async lockInvoice(trx: Transaction<Database>, companyId: string, id: string) {
    const invoice = await trx
      .selectFrom('sales_invoices')
      .selectAll()
      .where('company_id', '=', companyId)
      .where('id', '=', id)
      .forUpdate()
      .executeTakeFirst();
    if (!invoice) throw new NotFoundException('Sales invoice not found');
    return invoice;
  }

  private async transition(
    companyId: string,
    userId: string,
    id: string,
    from: string[],
    to: string,
    action: string,
  ) {
    return this.db.transaction().execute(async (trx) => {
      const existing = await this.lockInvoice(trx, companyId, id);
      if (!from.includes(existing.status)) {
        throw new BadRequestException(`Cannot transition sales invoice from ${existing.status} to ${to}`);
      }
      await trx
        .updateTable('sales_invoices')
        .set({ status: to, updated_by: userId, updated_at: new Date() })
        .where('id', '=', id)
        .execute();
      await this.audit.record(
        { companyId, userId, action, entityType: 'sales_invoice', entityId: id, metadata: { from: existing.status, to } },
        trx,
      );
      return this.findByIdTrx(trx, id);
    });
  }

  submit(companyId: string, userId: string, id: string) {
    return this.transition(companyId, userId, id, ['DRAFT'], 'SUBMITTED', 'SALES_INVOICE_SUBMITTED');
  }

  post(companyId: string, userId: string, id: string) {
    return this.transition(companyId, userId, id, ['SUBMITTED'], 'POSTED', 'SALES_INVOICE_POSTED');
  }

  async cancel(companyId: string, userId: string, id: string) {
    return this.db.transaction().execute(async (trx) => {
      const existing = await this.lockInvoice(trx, companyId, id);
      if (!CANCELLABLE_STATUSES.includes(existing.status)) {
        throw new BadRequestException(`Cannot cancel a sales invoice in status ${existing.status}`);
      }
      await trx
        .updateTable('sales_invoices')
        .set({ status: 'CANCELLED', updated_by: userId, updated_at: new Date() })
        .where('id', '=', id)
        .execute();
      await this.audit.record(
        { companyId, userId, action: 'SALES_INVOICE_CANCELLED', entityType: 'sales_invoice', entityId: id },
        trx,
      );
      return this.findByIdTrx(trx, id);
    });
  }
}
