import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Transaction } from 'kysely';
import { Database } from '../../../db/types';

/**
 * Plain (non-DI) helpers shared by QuotationsService and SalesOrdersService
 * for the Quotation -> Sales Order conversion step. Kept outside both
 * services' classes so neither module needs to import the other's Nest
 * module (which would create a circular dependency), while still sharing
 * one implementation of the lock/status-check logic.
 */
export async function assertQuotationAcceptedAndLock(
  trx: Transaction<Database>,
  companyId: string,
  quotationId: string,
) {
  const quotation = await trx
    .selectFrom('quotations')
    .selectAll()
    .where('company_id', '=', companyId)
    .where('id', '=', quotationId)
    .forUpdate()
    .executeTakeFirst();
  if (!quotation) throw new NotFoundException('Quotation not found');
  if (quotation.status !== 'ACCEPTED') {
    throw new BadRequestException(
      `Only ACCEPTED quotations can be converted to a sales order (current status: ${quotation.status})`,
    );
  }
  const lines = await trx
    .selectFrom('quotation_lines')
    .selectAll()
    .where('quotation_id', '=', quotationId)
    .orderBy('line_no', 'asc')
    .execute();
  return { quotation, lines };
}

export async function markQuotationClosed(
  trx: Transaction<Database>,
  companyId: string,
  quotationId: string,
  userId: string,
) {
  await trx
    .updateTable('quotations')
    .set({ status: 'CLOSED', updated_by: userId, updated_at: new Date() })
    .where('company_id', '=', companyId)
    .where('id', '=', quotationId)
    .execute();
}
