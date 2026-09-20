import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Kysely } from 'kysely';
import { KYSELY_CONNECTION } from '../../db/database.module';
import { Database } from '../../db/types';
import { CreateItemDto } from './dto/create-item.dto';
import { AdjustStockDto } from './dto/adjust-stock.dto';
import { StockEngineService } from '../stock/stock-engine.service';
import {
  buildPaginatedResult,
  PaginatedResult,
  PaginationQueryDto,
} from '../../common/pagination/pagination.dto';

/**
 * PLACEHOLDER: minimal stand-in for the real Phase 5 Item master. Sales only
 * needs item code/name/UOM/pricing snapshots at the moment a line is added.
 */
@Injectable()
export class ItemsService {
  constructor(
    @Inject(KYSELY_CONNECTION) private readonly db: Kysely<Database>,
    private readonly stockEngine: StockEngineService,
  ) {}

  async list(
    companyId: string,
    query: PaginationQueryDto & { search?: string },
  ): Promise<PaginatedResult<any>> {
    let qb = this.db
      .selectFrom('items')
      .selectAll()
      .where('company_id', '=', companyId)
      .where('active', '=', true);

    if (query.search) {
      qb = qb.where((eb) =>
        eb.or([
          eb('name', 'ilike', `%${query.search}%`),
          eb('item_code', 'ilike', `%${query.search}%`),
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
    const item = await this.db
      .selectFrom('items')
      .selectAll()
      .where('company_id', '=', companyId)
      .where('id', '=', id)
      .executeTakeFirst();
    if (!item) throw new NotFoundException('Item not found');
    return item;
  }

  async create(companyId: string, dto: CreateItemDto) {
    return this.db
      .insertInto('items')
      .values({
        company_id: companyId,
        item_code: dto.itemCode,
        name: dto.name,
        description: dto.description ?? null,
        uom: dto.uom ?? 'EA',
        retail_price: dto.retailPrice.toFixed(2),
        wholesale_price: dto.wholesalePrice.toFixed(2),
      })
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  /** Stock availability across all warehouses for an item, for Sales Order UI. */
  async getStockAvailability(companyId: string, itemId: string) {
    const rows = await this.db
      .selectFrom('stock_balances')
      .innerJoin('warehouses', 'warehouses.id', 'stock_balances.warehouse_id')
      .select([
        'stock_balances.warehouse_id',
        'warehouses.name as warehouse_name',
        'stock_balances.location_id',
        'stock_balances.quantity',
      ])
      .where('stock_balances.company_id', '=', companyId)
      .where('stock_balances.item_id', '=', itemId)
      .execute();
    return rows;
  }

  /**
   * Manual stock adjustment (opening balances, corrections, etc). Goes
   * through the central stock engine like every other quantity change —
   * this is the sanctioned substitute for what would be a dedicated
   * "Stock Adjustment" document in the real Phase 5 module.
   */
  async adjustStock(companyId: string, userId: string, itemId: string, dto: AdjustStockDto) {
    return this.db.transaction().execute(async (trx) => {
      const item = await trx
        .selectFrom('items')
        .select('id')
        .where('company_id', '=', companyId)
        .where('id', '=', itemId)
        .executeTakeFirst();
      if (!item) throw new NotFoundException('Item not found');

      const warehouse = await trx
        .selectFrom('warehouses')
        .select('id')
        .where('company_id', '=', companyId)
        .where('id', '=', dto.warehouseId)
        .executeTakeFirst();
      if (!warehouse) throw new NotFoundException('Warehouse not found');

      const movement =
        dto.direction === 'IN'
          ? await this.stockEngine.receiveStock(
              trx,
              {
                companyId,
                itemId,
                warehouseId: dto.warehouseId,
                locationId: dto.locationId ?? null,
                quantity: dto.quantity,
                referenceType: 'MANUAL_ADJUSTMENT',
                referenceId: itemId,
                notes: dto.notes ?? null,
                createdBy: userId,
              },
              'ADJUSTMENT_IN',
            )
          : await this.stockEngine.issueStock(
              trx,
              {
                companyId,
                itemId,
                warehouseId: dto.warehouseId,
                locationId: dto.locationId ?? null,
                quantity: dto.quantity,
                referenceType: 'MANUAL_ADJUSTMENT',
                referenceId: itemId,
                notes: dto.notes ?? null,
                createdBy: userId,
              },
              'ADJUSTMENT_OUT',
            );

      return movement;
    });
  }
}
