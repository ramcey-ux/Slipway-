import { ColumnType, Generated } from 'kysely';

/**
 * FOUNDATION STUBS
 *
 * companies/users/roles/permissions/customers/items/warehouses below are
 * MINIMAL PLACEHOLDER implementations, not the real Phase 1-5 modules.
 * The real repository had no prior code when Phase 7 (Sales) was built, so
 * these exist only so Sales has something real to depend on. They must be
 * reconciled with/replaced by the actual Phase 1-6 implementations later.
 * See PHASE_7_COMPLETION_REPORT.md for details.
 */

// updated_at columns default to now() at the DB level and are only ever
// set explicitly on update, never required on insert.
type Timestamp = ColumnType<Date, Date | string | undefined, Date | string>;
// posted_at/posted_by are never set on insert (rows are created DRAFT) and
// only become settable once a document is posted.
type PostedTimestamp = ColumnType<Date | null, undefined, Date | null>;
type PostedBy = ColumnType<string | null, undefined, string | null>;

export interface CompaniesTable {
  id: Generated<string>;
  name: string;
  code: string;
  negative_stock_allowed: Generated<boolean>;
  base_currency: Generated<string>;
  created_at: ColumnType<Date, never, never>;
  updated_at: Timestamp;
}

export interface UsersTable {
  id: Generated<string>;
  company_id: string;
  email: string;
  password_hash: string;
  full_name: string;
  active: Generated<boolean>;
  created_at: ColumnType<Date, never, never>;
  updated_at: Timestamp;
}

export interface RolesTable {
  id: Generated<string>;
  company_id: string;
  code: string;
  name: string;
  created_at: ColumnType<Date, never, never>;
}

export interface PermissionsTable {
  id: Generated<string>;
  code: string;
  description: string;
  module: string;
}

export interface RolePermissionsTable {
  role_id: string;
  permission_id: string;
}

export interface UserRolesTable {
  user_id: string;
  role_id: string;
}

export interface CustomersTable {
  id: Generated<string>;
  company_id: string;
  customer_code: string;
  name: string;
  email: string | null;
  phone: string | null;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  active: Generated<boolean>;
  created_at: ColumnType<Date, never, never>;
  updated_at: Timestamp;
}

export interface ItemsTable {
  id: Generated<string>;
  company_id: string;
  item_code: string;
  name: string;
  description: string | null;
  uom: string;
  retail_price: string;
  wholesale_price: string;
  track_stock: Generated<boolean>;
  active: Generated<boolean>;
  created_at: ColumnType<Date, never, never>;
  updated_at: Timestamp;
}

export interface WarehousesTable {
  id: Generated<string>;
  company_id: string;
  code: string;
  name: string;
  active: Generated<boolean>;
  created_at: ColumnType<Date, never, never>;
}

export interface WarehouseLocationsTable {
  id: Generated<string>;
  warehouse_id: string;
  code: string;
  name: string;
  active: Generated<boolean>;
  created_at: ColumnType<Date, never, never>;
}

/**
 * CENTRAL STOCK ENGINE (real, not a stub)
 *
 * All inventory quantity changes MUST flow through StockEngineService
 * (receiveStock / issueStock). No other module writes to these tables
 * directly.
 */
export interface StockBalancesTable {
  id: Generated<string>;
  company_id: string;
  item_id: string;
  warehouse_id: string;
  location_id: string | null;
  quantity: string;
  updated_at: Timestamp;
}

export interface StockMovementsTable {
  id: Generated<string>;
  company_id: string;
  item_id: string;
  warehouse_id: string;
  location_id: string | null;
  movement_type: string;
  quantity: string;
  balance_after: string;
  reference_type: string;
  reference_id: string;
  reference_number: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: ColumnType<Date, never, never>;
}

export interface DocumentSequencesTable {
  company_id: string;
  document_type: string;
  prefix: string;
  padding: number;
  current_number: number;
}

export interface AuditLogsTable {
  id: Generated<string>;
  company_id: string;
  user_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  metadata: string | null;
  created_at: ColumnType<Date, never, never>;
}

/**
 * PHASE 7 — SALES (the real deliverable of this phase)
 */
export interface QuotationsTable {
  id: Generated<string>;
  company_id: string;
  quotation_number: string;
  customer_id: string;
  quotation_date: ColumnType<Date, Date | string, Date | string>;
  valid_until: ColumnType<Date, Date | string, Date | string> | null;
  salesperson_id: string | null;
  currency: string;
  notes: string | null;
  status: string;
  subtotal: string;
  discount_total: string;
  tax_total: string;
  total: string;
  created_by: string;
  created_at: ColumnType<Date, never, never>;
  updated_by: string | null;
  updated_at: Timestamp;
}

export interface QuotationLinesTable {
  id: Generated<string>;
  quotation_id: string;
  line_no: number;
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

export interface SalesOrdersTable {
  id: Generated<string>;
  company_id: string;
  order_number: string;
  customer_id: string;
  quotation_id: string | null;
  order_date: ColumnType<Date, Date | string, Date | string>;
  requested_delivery_date: ColumnType<Date, Date | string, Date | string> | null;
  salesperson_id: string | null;
  warehouse_id: string;
  currency: string;
  delivery_address: string | null;
  customer_reference: string | null;
  notes: string | null;
  status: string;
  subtotal: string;
  discount_total: string;
  tax_total: string;
  total: string;
  created_by: string;
  created_at: ColumnType<Date, never, never>;
  updated_by: string | null;
  updated_at: Timestamp;
}

export interface SalesOrderLinesTable {
  id: Generated<string>;
  sales_order_id: string;
  line_no: number;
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
  delivered_quantity: string;
  returned_quantity: string;
  warehouse_id: string;
  location_id: string | null;
  notes: string | null;
}

export interface SalesDeliveriesTable {
  id: Generated<string>;
  company_id: string;
  delivery_number: string;
  sales_order_id: string;
  customer_id: string;
  warehouse_id: string;
  delivery_date: ColumnType<Date, Date | string, Date | string>;
  status: string;
  notes: string | null;
  created_by: string;
  created_at: ColumnType<Date, never, never>;
  updated_by: string | null;
  updated_at: Timestamp;
  posted_at: PostedTimestamp;
  posted_by: PostedBy;
}

export interface SalesDeliveryLinesTable {
  id: Generated<string>;
  sales_delivery_id: string;
  sales_order_line_id: string;
  item_id: string;
  item_code_snapshot: string;
  item_name_snapshot: string;
  uom: string;
  quantity: string;
  warehouse_id: string;
  location_id: string | null;
}

export interface CustomerReturnsTable {
  id: Generated<string>;
  company_id: string;
  return_number: string;
  customer_id: string;
  sales_order_id: string | null;
  sales_delivery_id: string | null;
  warehouse_id: string;
  return_date: ColumnType<Date, Date | string, Date | string>;
  reason: string | null;
  status: string;
  notes: string | null;
  created_by: string;
  created_at: ColumnType<Date, never, never>;
  updated_by: string | null;
  updated_at: Timestamp;
  posted_at: PostedTimestamp;
  posted_by: PostedBy;
}

export interface CustomerReturnLinesTable {
  id: Generated<string>;
  customer_return_id: string;
  sales_order_line_id: string | null;
  item_id: string;
  item_code_snapshot: string;
  item_name_snapshot: string;
  uom: string;
  quantity: string;
  warehouse_id: string;
  location_id: string | null;
}

export interface SalesInvoicesTable {
  id: Generated<string>;
  company_id: string;
  invoice_number: string;
  customer_id: string;
  sales_order_id: string | null;
  sales_delivery_id: string | null;
  invoice_date: ColumnType<Date, Date | string, Date | string>;
  due_date: ColumnType<Date, Date | string, Date | string> | null;
  currency: string;
  notes: string | null;
  status: string;
  subtotal: string;
  discount_total: string;
  tax_total: string;
  total: string;
  created_by: string;
  created_at: ColumnType<Date, never, never>;
  updated_by: string | null;
  updated_at: Timestamp;
}

export interface SalesInvoiceLinesTable {
  id: Generated<string>;
  sales_invoice_id: string;
  sales_order_line_id: string | null;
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
}

export interface Database {
  companies: CompaniesTable;
  users: UsersTable;
  roles: RolesTable;
  permissions: PermissionsTable;
  role_permissions: RolePermissionsTable;
  user_roles: UserRolesTable;
  customers: CustomersTable;
  items: ItemsTable;
  warehouses: WarehousesTable;
  warehouse_locations: WarehouseLocationsTable;
  stock_balances: StockBalancesTable;
  stock_movements: StockMovementsTable;
  document_sequences: DocumentSequencesTable;
  audit_logs: AuditLogsTable;
  quotations: QuotationsTable;
  quotation_lines: QuotationLinesTable;
  sales_orders: SalesOrdersTable;
  sales_order_lines: SalesOrderLinesTable;
  sales_deliveries: SalesDeliveriesTable;
  sales_delivery_lines: SalesDeliveryLinesTable;
  customer_returns: CustomerReturnsTable;
  customer_return_lines: CustomerReturnLinesTable;
  sales_invoices: SalesInvoicesTable;
  sales_invoice_lines: SalesInvoiceLinesTable;
}
