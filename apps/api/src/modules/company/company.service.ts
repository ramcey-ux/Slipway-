import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Kysely } from 'kysely';
import { KYSELY_CONNECTION } from '../../db/database.module';
import { Database } from '../../db/types';

@Injectable()
export class CompanyService {
  constructor(@Inject(KYSELY_CONNECTION) private readonly db: Kysely<Database>) {}

  async getById(companyId: string) {
    const company = await this.db
      .selectFrom('companies')
      .selectAll()
      .where('id', '=', companyId)
      .executeTakeFirst();
    if (!company) throw new NotFoundException('Company not found');
    return company;
  }
}
