import { Inject, Injectable } from '@nestjs/common';
import { Kysely, sql } from 'kysely';
import { KYSELY_CONNECTION } from '../../../db/database.module';
import { Database } from '../../../db/types';

@Injectable()
export class SalesDashboardService {
  constructor(@Inject(KYSELY_CONNECTION) private readonly db: Kysely<Database>) {}

  async getSummary(companyId: string) {
    const [
      quotationsPending,
      quotationsAccepted,
      openOrders,
      partiallyDeliveredOrders,
      ordersAwaitingDelivery,
      deliveriesThisPeriod,
      invoicesAwaitingAction,
      customerReturnsCount,
      openOrdersValue,
    ] = await Promise.all([
      this.count('quotations', companyId, ['DRAFT', 'SENT']),
      this.count('quotations', companyId, ['ACCEPTED']),
      this.count('sales_orders', companyId, [
        'DRAFT',
        'SUBMITTED',
        'APPROVED',
        'PARTIALLY_DELIVERED',
      ]),
      this.count('sales_orders', companyId, ['PARTIALLY_DELIVERED']),
      this.count('sales_orders', companyId, ['APPROVED']),
      this.db
        .selectFrom('sales_deliveries')
        .select((eb) => eb.fn.countAll<string>().as('count'))
        .where('company_id', '=', companyId)
        .where('status', '=', 'POSTED')
        .where('posted_at', '>=', sql<Date>`now() - interval '30 days'`)
        .executeTakeFirst(),
      this.count('sales_invoices', companyId, ['DRAFT', 'SUBMITTED']),
      this.count('customer_returns', companyId, ['DRAFT', 'SUBMITTED', 'POSTED']),
      this.db
        .selectFrom('sales_orders')
        .select((eb) => eb.fn.sum<string>('total').as('sum'))
        .where('company_id', '=', companyId)
        .where('status', 'in', ['DRAFT', 'SUBMITTED', 'APPROVED', 'PARTIALLY_DELIVERED'])
        .executeTakeFirst(),
    ]);

    return {
      quotationsPending: Number(quotationsPending),
      quotationsAccepted: Number(quotationsAccepted),
      openOrders: Number(openOrders),
      partiallyDeliveredOrders: Number(partiallyDeliveredOrders),
      ordersAwaitingDelivery: Number(ordersAwaitingDelivery),
      deliveriesLast30Days: Number(deliveriesThisPeriod?.count ?? 0),
      invoicesAwaitingAction: Number(invoicesAwaitingAction),
      customerReturns: Number(customerReturnsCount),
      openOrdersValue: openOrdersValue?.sum ?? '0.00',
    };
  }

  private async count(
    table: 'quotations' | 'sales_orders' | 'sales_invoices' | 'customer_returns',
    companyId: string,
    statuses: string[],
  ): Promise<number> {
    const row = await this.db
      .selectFrom(table)
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .where('company_id', '=', companyId)
      .where('status', 'in', statuses)
      .executeTakeFirst();
    return Number(row?.count ?? 0);
  }
}
