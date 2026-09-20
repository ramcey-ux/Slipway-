import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Kysely } from 'kysely';
import { KYSELY_CONNECTION } from '../../db/database.module';
import { Database } from '../../db/types';
import { CreateWarehouseDto, CreateWarehouseLocationDto } from './dto/create-warehouse.dto';

/**
 * PLACEHOLDER: minimal stand-in for the real Phase 5 Warehouse/Location
 * hierarchy.
 */
@Injectable()
export class WarehousesService {
  constructor(@Inject(KYSELY_CONNECTION) private readonly db: Kysely<Database>) {}

  async list(companyId: string) {
    return this.db
      .selectFrom('warehouses')
      .selectAll()
      .where('company_id', '=', companyId)
      .where('active', '=', true)
      .orderBy('name', 'asc')
      .execute();
  }

  async findById(companyId: string, id: string) {
    const warehouse = await this.db
      .selectFrom('warehouses')
      .selectAll()
      .where('company_id', '=', companyId)
      .where('id', '=', id)
      .executeTakeFirst();
    if (!warehouse) throw new NotFoundException('Warehouse not found');
    return warehouse;
  }

  async create(companyId: string, dto: CreateWarehouseDto) {
    return this.db
      .insertInto('warehouses')
      .values({ company_id: companyId, code: dto.code, name: dto.name })
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  async listLocations(companyId: string, warehouseId: string) {
    await this.findById(companyId, warehouseId);
    return this.db
      .selectFrom('warehouse_locations')
      .selectAll()
      .where('warehouse_id', '=', warehouseId)
      .where('active', '=', true)
      .orderBy('name', 'asc')
      .execute();
  }

  async createLocation(companyId: string, warehouseId: string, dto: CreateWarehouseLocationDto) {
    await this.findById(companyId, warehouseId);
    return this.db
      .insertInto('warehouse_locations')
      .values({ warehouse_id: warehouseId, code: dto.code, name: dto.name })
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  /** Used by delivery/return posting to validate location belongs to warehouse & company. */
  async assertLocationBelongsToWarehouse(
    companyId: string,
    warehouseId: string,
    locationId: string,
  ): Promise<void> {
    await this.findById(companyId, warehouseId);
    const location = await this.db
      .selectFrom('warehouse_locations')
      .selectAll()
      .where('id', '=', locationId)
      .where('warehouse_id', '=', warehouseId)
      .executeTakeFirst();
    if (!location) {
      throw new NotFoundException('Location does not belong to the specified warehouse');
    }
  }
}
