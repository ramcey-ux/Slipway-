import Decimal from 'decimal.js';

/**
 * All monetary/quantity arithmetic must go through this module — never use
 * raw JS floating point (`+`, `-`, `*`, `/`) on money or quantity values.
 * Postgres `numeric` columns come back from `pg` as strings; Decimal keeps
 * them exact through the calculation and we re-stringify at the boundary.
 */

export function toDecimal(value: string | number | Decimal): Decimal {
  return new Decimal(value);
}

export function money(value: string | number | Decimal): string {
  return toDecimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}

export function quantity(value: string | number | Decimal): string {
  return toDecimal(value).toDecimalPlaces(3, Decimal.ROUND_HALF_UP).toFixed(3);
}

export interface LineComputation {
  quantity: string;
  unitPrice: string;
  discountAmount: string;
  taxRate: string;
}

export interface LineComputationResult {
  grossAmount: string;
  taxAmount: string;
  lineTotal: string;
}

/**
 * quantity * unitPrice = gross
 * gross - discount = taxable base
 * taxable base * taxRate% = tax
 * taxable base + tax = line total
 */
export function computeLineTotal(input: LineComputation): LineComputationResult {
  const qty = toDecimal(input.quantity);
  const price = toDecimal(input.unitPrice);
  const discount = toDecimal(input.discountAmount || '0');
  const taxRate = toDecimal(input.taxRate || '0');

  const gross = qty.mul(price);
  const taxableBase = gross.sub(discount);
  const tax = taxableBase.mul(taxRate).div(100);
  const total = taxableBase.add(tax);

  return {
    grossAmount: money(gross),
    taxAmount: money(tax),
    lineTotal: money(total),
  };
}

export function sumMoney(values: (string | number)[]): string {
  return money(values.reduce((acc: Decimal, v) => acc.add(toDecimal(v)), new Decimal(0)));
}
