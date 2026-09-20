import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { Kysely, sql, Transaction } from 'kysely';
import { KYSELY_CONNECTION } from '../../db/database.module';
import { Database, StockMovementsTable } from '../../db/types';
import { toDecimal, quantity as fmtQty } from '../../common/money';

const LOCATION_SENTINEL = '00000000-0000-0000-0000-000000000000';

export interface StockMovementInput {
  companyId: string;
  itemId: string;
  warehouseId: string;
  locationId?: string | null;
  /** Always a positive magnitude; direction comes from the call (receive/issue). */
  quantity: string | number;
  referenceType: string;
  referenceId: string;
  referenceNumber?: string | null;
  notes?: string | null;
  createdBy?: string | null;
}

/**
 * THE CENTRAL STOCK ENGINE.
 *
 * This is the single sanctioned writer of stock_balances/stock_movements.
 * Every module that changes physical inventory (Sales Deliveries, Customer
 * Returns, and — once Phase 6 exists — Purchasing Goods Receipts/Supplier
 * Returns) MUST call receiveStock()/issueStock() here inside its own
 * transaction. No other code may INSERT/UPDATE these two tables directly.
 *
 * Both methods require an open Kysely transaction so the balance/movement
 * write commits atomically with whatever business document (delivery,
 * return, ...) triggered it — see DeliveriesService.post() and
 * CustomerReturnsService.post() for the pattern.
 */
@Injectable()
export class StockEngineService {
  constructor(@Inject(KYSELY_CONNECTION) private readonly db: Kysely<Database>) {}

  async receiveStock(
    trx: Transaction<Database>,
    input: StockMovementInput,
    movementType: 'RECEIPT' | 'OPENING' | 'ADJUSTMENT_IN' | 'TRANSFER_IN' = 'RECEIPT',
  ) {
    return this.applyMovement(trx, input, movementType, 'IN');
  }

  async issueStock(
    trx: Transaction<Database>,
    input: StockMovementInput,
    movementType: 'ISSUE' | 'ADJUSTMENT_OUT' | 'TRANSFER_OUT' = 'ISSUE',
  ) {
    return this.applyMovement(trx, input, movementType, 'OUT');
  }

  private async applyMovement(
    trx: Transaction<Database>,
    input: StockMovementInput,
    movementType: StockMovementsTable['movement_type'],
    direction: 'IN' | 'OUT',
  ) {
    const delta = toDecimal(input.quantity);
    if (delta.lte(0)) {
      throw new BadRequestException('Stock movement quantity must be positive');
    }

    const locationId = input.locationId ?? null;

    // Ensure a balance row exists, then lock it for the duration of this
    // transaction so concurrent movements against the same
    // item/warehouse/location serialize instead of racing.
    await sql`
      insert into stock_balances (company_id, item_id, warehouse_id, location_id, quantity)
      values (${input.companyId}, ${input.itemId}, ${input.warehouseId}, ${locationId}, 0)
      on conflict (company_id, item_id, warehouse_id, coalesce(location_id, ${LOCATION_SENTINEL}::uuid))
      do nothing
    `.execute(trx);

    const balanceRow = await sql<{
      id: string;
      quantity: string;
    }>`
      select id, quantity from stock_balances
      where company_id = ${input.companyId}
        and item_id = ${input.itemId}
        and warehouse_id = ${input.warehouseId}
        and coalesce(location_id, ${LOCATION_SENTINEL}::uuid) = coalesce(${locationId}, ${LOCATION_SENTINEL}::uuid)
      for update
    `.execute(trx);

    const balance = balanceRow.rows[0];
    const currentQty = toDecimal(balance.quantity);
    const newQty = direction === 'IN' ? currentQty.add(delta) : currentQty.sub(delta);

    if (direction === 'OUT' && newQty.lt(0)) {
      const company = await trx
        .selectFrom('companies')
        .select('negative_stock_allowed')
        .where('id', '=', input.companyId)
        .executeTakeFirstOrThrow();

      if (!company.negative_stock_allowed) {
        throw new BadRequestException(
          `Insufficient stock: available ${fmtQty(currentQty)}, requested ${fmtQty(delta)}`,
        );
      }
    }

    await trx
      .updateTable('stock_balances')
      .set({ quantity: fmtQty(newQty), updated_at: new Date() })
      .where('id', '=', balance.id)
      .execute();

    const movement = await trx
      .insertInto('stock_movements')
      .values({
        company_id: input.companyId,
        item_id: input.itemId,
        warehouse_id: input.warehouseId,
        location_id: locationId,
        movement_type: movementType,
        quantity: fmtQty(delta),
        balance_after: fmtQty(newQty),
        reference_type: input.referenceType,
        reference_id: input.referenceId,
        reference_number: input.referenceNumber ?? null,
        notes: input.notes ?? null,
        created_by: input.createdBy ?? null,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return movement;
  }

  async getBalance(
    companyId: string,
    itemId: string,
    warehouseId: string,
    locationId?: string | null,
  ): Promise<string> {
    const row = await sql<{ quantity: string }>`
      select quantity from stock_balances
      where company_id = ${companyId}
        and item_id = ${itemId}
        and warehouse_id = ${warehouseId}
        and coalesce(location_id, ${LOCATION_SENTINEL}::uuid) = coalesce(${locationId ?? null}, ${LOCATION_SENTINEL}::uuid)
    `.execute(this.db);
    return row.rows[0]?.quantity ?? '0.000';
  }
}
