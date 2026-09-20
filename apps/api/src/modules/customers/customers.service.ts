import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Kysely } from 'kysely';
import { KYSELY_CONNECTION } from '../../db/database.module';
import { Database } from '../../db/types';
import { CreateCustomerDto } from './dto/create-customer.dto';
import {
  buildPaginatedResult,
  PaginatedResult,
  PaginationQueryDto,
} from '../../common/pagination/pagination.dto';

/**
 * PLACEHOLDER: minimal stand-in for the real Phase 4 Party/Customer module.
 * Sales only needs to select an active customer and see its basic details.
 */
@Injectable()
export class CustomersService {
  constructor(@Inject(KYSELY_CONNECTION) private readonly db: Kysely<Database>) {}

  async list(
    companyId: string,
    query: PaginationQueryDto & { search?: string },
  ): Promise<PaginatedResult<any>> {
    let qb = this.db
      .selectFrom('customers')
      .selectAll()
      .where('company_id', '=', companyId)
      .where('active', '=', true);

    if (query.search) {
      qb = qb.where((eb) =>
        eb.or([
          eb('name', 'ilike', `%${query.search}%`),
          eb('customer_code', 'ilike', `%${query.search}%`),
        ]),
      );
    }

    const countRow = await qb
      .clearSelect()
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .executeTakeFirst();
    const total = Number(countRow?.count ?? 0);

    const rows = await qb
      .orderBy('name', 'asc')
      .limit(query.pageSize)
      .offset((query.page - 1) * query.pageSize)
      .execute();

    return buildPaginatedResult(rows, total, query.page, query.pageSize);
  }

  async findById(companyId: string, id: string) {
    const customer = await this.db
      .selectFrom('customers')
      .selectAll()
      .where('company_id', '=', companyId)
      .where('id', '=', id)
      .executeTakeFirst();
    if (!customer) throw new NotFoundException('Customer not found');
    return customer;
  }

  async create(companyId: string, dto: CreateCustomerDto) {
    return this.db
      .insertInto('customers')
      .values({
        company_id: companyId,
        customer_code: dto.customerCode,
        name: dto.name,
        email: dto.email ?? null,
        phone: dto.phone ?? null,
        address_line1: dto.addressLine1 ?? null,
        address_line2: dto.addressLine2 ?? null,
        city: dto.city ?? null,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
  }
}
