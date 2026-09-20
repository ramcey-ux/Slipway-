// Mirrors apps/api/src/common/permissions.ts. Frontend permission checks
// are UX only — the backend enforces every mutation independently.
export const PERMISSIONS = {
  QUOTATIONS_VIEW: 'sales.quotations.view',
  QUOTATIONS_CREATE: 'sales.quotations.create',
  QUOTATIONS_UPDATE: 'sales.quotations.update',
  QUOTATIONS_SUBMIT: 'sales.quotations.submit',
  QUOTATIONS_ACCEPT: 'sales.quotations.accept',
  QUOTATIONS_REJECT: 'sales.quotations.reject',
  QUOTATIONS_CANCEL: 'sales.quotations.cancel',
  QUOTATIONS_CONVERT: 'sales.quotations.convert',

  ORDERS_VIEW: 'sales.orders.view',
  ORDERS_CREATE: 'sales.orders.create',
  ORDERS_UPDATE: 'sales.orders.update',
  ORDERS_SUBMIT: 'sales.orders.submit',
  ORDERS_APPROVE: 'sales.orders.approve',
  ORDERS_CANCEL: 'sales.orders.cancel',
  ORDERS_CLOSE: 'sales.orders.close',

  DELIVERIES_VIEW: 'sales.deliveries.view',
  DELIVERIES_CREATE: 'sales.deliveries.create',
  DELIVERIES_UPDATE: 'sales.deliveries.update',
  DELIVERIES_SUBMIT: 'sales.deliveries.submit',
  DELIVERIES_POST: 'sales.deliveries.post',
  DELIVERIES_CANCEL: 'sales.deliveries.cancel',

  RETURNS_VIEW: 'sales.returns.view',
  RETURNS_CREATE: 'sales.returns.create',
  RETURNS_UPDATE: 'sales.returns.update',
  RETURNS_SUBMIT: 'sales.returns.submit',
  RETURNS_POST: 'sales.returns.post',
  RETURNS_CANCEL: 'sales.returns.cancel',

  INVOICES_VIEW: 'sales.invoices.view',
  INVOICES_CREATE: 'sales.invoices.create',
  INVOICES_UPDATE: 'sales.invoices.update',
  INVOICES_SUBMIT: 'sales.invoices.submit',
  INVOICES_POST: 'sales.invoices.post',
  INVOICES_CANCEL: 'sales.invoices.cancel',

  CUSTOMERS_VIEW: 'foundation.customers.view',
  CUSTOMERS_MANAGE: 'foundation.customers.manage',
  ITEMS_VIEW: 'foundation.items.view',
  ITEMS_MANAGE: 'foundation.items.manage',
  WAREHOUSES_VIEW: 'foundation.warehouses.view',
  WAREHOUSES_MANAGE: 'foundation.warehouses.manage',
} as const;
