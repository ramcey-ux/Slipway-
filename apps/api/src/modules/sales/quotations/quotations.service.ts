import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Kysely, Transaction } from 'kysely';
import { KYSELY_CONNECTION } from '../../../db/database.module';
import { Database } from '../../../db/types';
import { AuditService } from '../../../common/audit/audit.service';
import { DocumentNumberingService } from '../../../common/numbering/document-numbering.service';
import { computeLineTotal, sumMoney } from '../../../common/money';
import {
  buildPaginatedResult,
  PaginatedResult,
} from '../../../common/pagination/pagination.dto';
import { CreateQuotationDto } from './dto/create-quotation.dto';
import { UpdateQuotationDto } from './dto/update-quotation.dto';
import { ListQuotationsDto } from './dto/list-quotations.dto';
import { QuotationLineInputDto } from './dto/quotation-line.dto';

const EDITABLE_STATUSES = ['DRAFT'];

export interface ComputedLine {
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
  notes: string | null;
}

@Injectable()
export class QuotationsService {
  constructor(
    @Inject(KYSELY_CONNECTION) private readonly db: Kysely<Database>,
    private readonly numbering: DocumentNumberingService,
    private readonly audit: AuditService,
  ) {}

  async list(companyId: string, query: ListQuotationsDto): Promise<PaginatedResult<any>> {
    let qb = this.db.selectFrom('quotations').selectAll().where('company_id', '=', companyId);

    if (query.quotationNumber) {
      qb = qb.where('quotation_number', 'ilike', `%${query.quotationNumber}%`);
    }
    if (query.customerId) qb = qb.where('customer_id', '=', query.customerId);
    if (query.status) qb = qb.where('status', '=', query.status);
    if (query.salespersonId) qb = qb.where('salesperson_id', '=', query.salespersonId);
    if (query.dateFrom) qb = qb.where('quotation_date', '>=', new Date(query.dateFrom));
    if (query.dateTo) qb = qb.where('quotation_date', '<=', new Date(query.dateTo));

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
    const quotation = await this.db
      .selectFrom('quotations')
      .selectAll()
      .where('company_id', '=', companyId)
      .where('id', '=', id)
      .executeTakeFirst();
    if (!quotation) throw new NotFoundException('Quotation not found');

    const lines = await this.db
      .selectFrom('quotation_lines')
      .selectAll()
      .where('quotation_id', '=', id)
      .orderBy('line_no', 'asc')
      .execute();

    return { ...quotation, lines };
  }

  private async computeLines(
    trx: Transaction<Database>,
    companyId: string,
    lines: QuotationLineInputDto[],
  ): Promise<ComputedLine[]> {
    if (lines.length === 0) {
      throw new BadRequestException('At least one line is required');
    }

    const computed: ComputedLine[] = [];
    for (const line of lines) {
      const item = await trx
        .selectFrom('items')
        .selectAll()
        .where('company_id', '=', companyId)
        .where('id', '=', line.itemId)
        .where('active', '=', true)
        .executeTakeFirst();
      if (!item) {
        throw new BadRequestException(`Item ${line.itemId} not found or inactive`);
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
        notes: line.notes ?? null,
      });
    }
    return computed;
  }

  private computeHeaderTotals(lines: ComputedLine[]) {
    const subtotal = sumMoney(
      lines.map((l) => (Number(l.quantity) * Number(l.unit_price)).toFixed(2)),
    );
    const discountTotal = sumMoney(lines.map((l) => l.discount_amount));
    const taxTotal = sumMoney(lines.map((l) => l.tax_amount));
    const total = sumMoney(lines.map((l) => l.line_total));
    return { subtotal, discountTotal, taxTotal, total };
  }

  async create(companyId: string, userId: string, dto: CreateQuotationDto) {
    return this.db.transaction().execute(async (trx) => {
      const customer = await trx
        .selectFrom('customers')
        .select('id')
        .where('company_id', '=', companyId)
        .where('id', '=', dto.customerId)
        .where('active', '=', true)
        .executeTakeFirst();
      if (!customer) throw new BadRequestException('Customer not found or inactive');

      const computedLines = await this.computeLines(trx, companyId, dto.lines);
      const totals = this.computeHeaderTotals(computedLines);
      const number = await this.numbering.nextNumber(companyId, 'QUOTATION', trx);

      const quotation = await trx
        .insertInto('quotations')
        .values({
          company_id: companyId,
          quotation_number: number,
          customer_id: dto.customerId,
          quotation_date: dto.quotationDate,
          valid_until: dto.validUntil ?? null,
          salesperson_id: dto.salespersonId ?? null,
          currency: dto.currency ?? 'KES',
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
          .insertInto('quotation_lines')
          .values({ quotation_id: quotation.id, line_no: lineNo++, ...line })
          .execute();
      }

      await this.audit.record(
        {
          companyId,
          userId,
          action: 'QUOTATION_CREATED',
          entityType: 'quotation',
          entityId: quotation.id,
          metadata: { quotationNumber: number },
        },
        trx,
      );

      return this.findByIdTrx(trx, quotation.id);
    });
  }

  private async findByIdTrx(trx: Transaction<Database>, id: string) {
    const quotation = await trx
      .selectFrom('quotations')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    const lines = await trx
      .selectFrom('quotation_lines')
      .selectAll()
      .where('quotation_id', '=', id)
      .orderBy('line_no', 'asc')
      .execute();
    return { ...quotation, lines };
  }

  private async lockQuotation(trx: Transaction<Database>, companyId: string, id: string) {
    const quotation = await trx
      .selectFrom('quotations')
      .selectAll()
      .where('company_id', '=', companyId)
      .where('id', '=', id)
      .forUpdate()
      .executeTakeFirst();
    if (!quotation) throw new NotFoundException('Quotation not found');
    return quotation;
  }

  async update(companyId: string, userId: string, id: string, dto: UpdateQuotationDto) {
    return this.db.transaction().execute(async (trx) => {
      const existing = await this.lockQuotation(trx, companyId, id);
      if (!EDITABLE_STATUSES.includes(existing.status)) {
        throw new BadRequestException(`Cannot update a quotation in status ${existing.status}`);
      }

      const customer = await trx
        .selectFrom('customers')
        .select('id')
        .where('company_id', '=', companyId)
        .where('id', '=', dto.customerId)
        .where('active', '=', true)
        .executeTakeFirst();
      if (!customer) throw new BadRequestException('Customer not found or inactive');

      const computedLines = await this.computeLines(trx, companyId, dto.lines);
      const totals = this.computeHeaderTotals(computedLines);

      await trx
        .updateTable('quotations')
        .set({
          customer_id: dto.customerId,
          quotation_date: dto.quotationDate,
          valid_until: dto.validUntil ?? null,
          salesperson_id: dto.salespersonId ?? null,
          currency: dto.currency ?? existing.currency,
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

      await trx.deleteFrom('quotation_lines').where('quotation_id', '=', id).execute();
      let lineNo = 1;
      for (const line of computedLines) {
        await trx
          .insertInto('quotation_lines')
          .values({ quotation_id: id, line_no: lineNo++, ...line })
          .execute();
      }

      await this.audit.record(
        { companyId, userId, action: 'QUOTATION_UPDATED', entityType: 'quotation', entityId: id },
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
  ) {
    return this.db.transaction().execute(async (trx) => {
      const existing = await this.lockQuotation(trx, companyId, id);
      if (!from.includes(existing.status)) {
        throw new BadRequestException(
          `Cannot transition quotation from ${existing.status} to ${to}`,
        );
      }
      await trx
        .updateTable('quotations')
        .set({ status: to, updated_by: userId, updated_at: new Date() })
        .where('id', '=', id)
        .execute();

      await this.audit.record(
        { companyId, userId, action, entityType: 'quotation', entityId: id, metadata: { from: existing.status, to } },
        trx,
      );

      return this.findByIdTrx(trx, id);
    });
  }

  submit(companyId: string, userId: string, id: string) {
    return this.transition(companyId, userId, id, ['DRAFT'], 'SENT', 'QUOTATION_SUBMITTED');
  }

  accept(companyId: string, userId: string, id: string) {
    return this.transition(companyId, userId, id, ['SENT'], 'ACCEPTED', 'QUOTATION_ACCEPTED');
  }

  reject(companyId: string, userId: string, id: string) {
    return this.transition(companyId, userId, id, ['SENT'], 'REJECTED', 'QUOTATION_REJECTED');
  }

  cancel(companyId: string, userId: string, id: string) {
    return this.transition(
      companyId,
      userId,
      id,
      ['DRAFT', 'SENT'],
      'CANCELLED',
      'QUOTATION_CANCELLED',
    );
  }

}
