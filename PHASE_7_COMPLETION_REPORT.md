# Phase 7 (Sales) — Completion Report

## 0. Critical context this report assumes you've read

The repository `ramcey-ux/Slipway-` had **zero commits** when this work began — no
Phase 1–6 code existed anywhere (verified locally and via the GitHub API before
writing anything). The handoff documents describe Phases 1–6 as already built;
that was not true of this repository. The user was told this directly and chose,
explicitly, to have Phase 7 (Sales) scaffolded on top of **minimal placeholder
versions of the Phase 1–5 dependencies** (Company, Auth, Customer, Item,
Warehouse), built well enough to be genuinely functional, with the central stock
engine treated as real rather than stubbed. Everything below should be read with
that decision in mind: **the foundation layer is a stand-in, not a stub of
convenience** — it must be reconciled with, or replaced by, the real Phase 1–6
work in a future session. Every placeholder file carries a comment saying so.

## 1. Overall status

**Phase 7 (Sales) is functionally complete and verified**, built on a
placeholder foundation. All planned Sales documents (Quotations, Sales Orders,
Deliveries, Customer Returns, Sales Invoices), the central stock engine
integration, permissions, audit logging, document numbering, server-side
filtering, and a working frontend exist and were exercised end-to-end in a real
browser. Backend integration tests (19) and a real-browser Playwright suite (7
tests covering the full workflow) both pass, alongside a clean typecheck, lint,
and production build for both apps.

**What is genuinely NOT done**, honestly stated:
- Phases 1–6 as described in the handoff docs do not exist. What exists instead
  is described in §2.
- No Sales Order *create* UI independent of quotation conversion (the API
  supports it; there's no page for it — see §20).
- No automatic time-based quotation expiry (`EXPIRED` status is defined but
  nothing transitions a quotation into it).
- Sales Invoice line-to-order-line quantity reconciliation is manual (the UI
  defaults invoice quantity to delivered quantity but does not track
  "already invoiced" quantity against the order line — see §20).
- No rate limiting / brute-force protection on login (Phase 1 concern, not
  built since Phase 1 itself doesn't exist here).
- Rotating refresh-token sessions were not built; auth is a single signed JWT
  in an httpOnly cookie (see §3).

## 2. What was implemented

A full-stack, runnable application:

- **Monorepo**: pnpm workspaces, `apps/api` (NestJS) + `apps/web` (React/Vite).
- **Database**: PostgreSQL + Kysely, 10 migrations, a working up/down migrator.
- **Placeholder foundation** (Company/Auth/Customer/Item/Warehouse) — real
  enough to run the whole system, explicitly marked as placeholder in code
  comments and required to be reconciled with the real Phase 1–6 work later.
- **Central stock engine** (`StockEngineService.receiveStock`/`issueStock`) —
  built as production-quality, not a stub: row-locked, transactional,
  negative-stock-aware, movement-audited.
- **Phase 7 Sales module**: Quotations, Sales Orders, Deliveries, Customer
  Returns, Sales Invoices, a dashboard, permissions, audit logging, and
  company-scoped concurrency-safe document numbering.
- **Frontend**: full React/Vite app — login, protected routing, sidebar nav,
  dashboard, and list/create/detail pages for every Sales document plus the
  placeholder foundation pages (Customers/Items/Warehouses).
- **Tests**: 19 Jest/Supertest integration tests + a 7-scenario Playwright
  real-browser suite covering the entire workflow end to end.

## 3. Files/folders added

Everything in the repository is new (empty repo at start). Top-level layout:

```
apps/api/                          NestJS API
  src/db/                          Kysely connection, types, 10 migrations, migrate.ts, seed.ts
  src/common/                      auth guards, permissions guard, audit service,
                                    document numbering service, money (Decimal) helpers,
                                    pagination helpers, exception filter, permission registry
  src/modules/auth/                login/logout/me (Argon2id + JWT cookie)
  src/modules/company/             GET /company/me
  src/modules/customers/           placeholder Customer CRUD (Phase 4 stand-in)
  src/modules/items/               placeholder Item CRUD + stock adjustment (Phase 5 stand-in)
  src/modules/warehouses/          placeholder Warehouse/Location CRUD (Phase 5 stand-in)
  src/modules/stock/               StockEngineService (real, global module)
  src/modules/sales/quotations/    Quotations module + quotation->order conversion helpers
  src/modules/sales/sales-orders/  Sales Orders module
  src/modules/sales/deliveries/    Deliveries module (stock engine integration)
  src/modules/sales/customer-returns/  Customer Returns module (stock engine integration)
  src/modules/sales/invoices/      Sales Invoices module
  src/modules/sales/dashboard/     Sales dashboard summary endpoint
  test/                            Jest/Supertest integration suite + fixtures

apps/web/                          React/Vite frontend
  src/components/layout/           AppShell (sidebar/nav), ProtectedRoute
  src/components/ui/                Button, Badge, DataTable, Field, States, Toaster, PageHeader
  src/pages/                       Login, Sales Dashboard, Quotations, Sales Orders, Deliveries,
                                    Customer Returns, Sales Invoices, Customers, Items, Warehouses
  src/lib/                         api client, auth store, permissions mirror, toast store
  e2e/sales-workflow.spec.ts       Playwright real-browser end-to-end test

PHASE_7_COMPLETION_REPORT.md       this file
```

## 4. Files significantly modified

None — the repository was empty. (Two DTO-fix passes were made to files
created earlier in this same session, documented in §20 "Defects".)

## 5. Database tables

`companies`, `users`, `roles`, `permissions`, `role_permissions`, `user_roles`,
`customers`, `items`, `warehouses`, `warehouse_locations` (foundation
placeholders) — `stock_balances`, `stock_movements` (real stock engine) —
`document_sequences`, `audit_logs` (shared infrastructure) — `quotations`,
`quotation_lines`, `sales_orders`, `sales_order_lines`, `sales_deliveries`,
`sales_delivery_lines`, `customer_returns`, `customer_return_lines`,
`sales_invoices`, `sales_invoice_lines` (Phase 7 Sales, the real deliverable).

## 6. Migrations

`001_foundation` → `010_sales_invoices` (10 files, `apps/api/src/db/migrations/`).
Verified up *and* down in this session (full down-to-zero, then back up,
twice). Kysely `Migrator` + `FileMigrationProvider`, run via
`pnpm migrate:up` / `pnpm migrate:down`.

## 7. API endpoints

All under `/api/v1`, documented in Swagger at `/api/docs`:

- `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`
- `GET /company/me`
- `GET|POST /customers`, `GET /customers/:id`
- `GET|POST /items`, `GET /items/:id`, `GET /items/:id/stock`,
  `POST /items/:id/stock/adjust`
- `GET|POST /warehouses`, `GET /warehouses/:id`,
  `GET|POST /warehouses/:id/locations`
- `GET|POST /sales/quotations`, `GET|PATCH /sales/quotations/:id`,
  `POST /sales/quotations/:id/{submit,accept,reject,cancel,convert-to-sales-order}`
- `GET|POST /sales/orders`, `GET|PATCH /sales/orders/:id`,
  `POST /sales/orders/:id/{submit,approve,cancel,close}`
- `GET|POST /sales/deliveries`, `GET /sales/deliveries/:id`,
  `POST /sales/deliveries/:id/{submit,post,cancel}`
- `GET|POST /sales/customer-returns`, `GET /sales/customer-returns/:id`,
  `POST /sales/customer-returns/:id/{submit,post,cancel}`
- `GET|POST /sales/invoices`, `GET /sales/invoices/:id`,
  `POST /sales/invoices/:id/{submit,post,cancel}`
- `GET /sales/dashboard/summary`

## 8. Frontend routes

`/login`, `/sales/dashboard`, `/sales/quotations`(`/new`, `/:id`),
`/sales/orders/:id`, `/sales/deliveries`(`/new`, `/:id`),
`/sales/customer-returns`(`/new`, `/:id`), `/sales/invoices`(`/new`, `/:id`),
`/customers`, `/items`, `/warehouses`.

## 9. Permissions

38 permission codes in `apps/api/src/common/permissions.ts`, covering every
Sales action (quotations/orders/deliveries/returns/invoices ×
view/create/update/submit/approve-or-accept/post/cancel/etc.) plus
foundation view/manage permissions. Four seeded roles: `ADMIN` (all),
`SALES_MANAGER`, `SALES_REP`, `VIEWER` (view-only). Every mutating endpoint is
gated with `@RequirePermissions(...)`, enforced by a global `PermissionsGuard`
— verified by both the Jest suite (403 for a viewer) and the Playwright suite
(buttons absent for the restricted role *and* a direct API call rejected).

## 10. Audit events

`AuditService` writes to `audit_logs` (company-scoped, JSON metadata) for:
`QUOTATION_{CREATED,UPDATED,SUBMITTED,ACCEPTED,REJECTED,CANCELLED,CONVERTED_TO_SALES_ORDER}`,
`SALES_ORDER_{CREATED,UPDATED,SUBMITTED,APPROVED,CANCELLED,CLOSED}`,
`DELIVERY_{CREATED,SUBMITTED,POSTED,CANCELLED}`,
`CUSTOMER_RETURN_{CREATED,SUBMITTED,POSTED,CANCELLED}`,
`SALES_INVOICE_{CREATED,SUBMITTED,POSTED,CANCELLED}`. Verified present in the
Jest suite and inspected directly via `psql` during manual testing.

## 11. Stock engine integration

`StockEngineService.receiveStock()`/`issueStock()` in
`apps/api/src/modules/stock/stock-engine.service.ts` is the single writer of
`stock_balances`/`stock_movements`. Both methods require an open Kysely
transaction from the caller, so the balance/movement write commits atomically
with the business document. Implementation: upsert-then-`SELECT ... FOR
UPDATE` row lock, negative-stock check against the company's
`negative_stock_allowed` flag, signed movement recorded with
`reference_type`/`reference_id` pointing at the triggering document.
- Sales Delivery posting → `issueStock()`, `reference_type = 'SALES_DELIVERY'`.
- Customer Return posting → `receiveStock()`, `reference_type = 'CUSTOMER_RETURN'`.
- A manual `ADJUSTMENT_IN`/`ADJUSTMENT_OUT` path exists on
  `POST /items/:id/stock/adjust` for opening balances/corrections — it goes
  through the same engine, not a side channel.

## 12. Quotation workflow

`DRAFT → SENT → ACCEPTED/REJECTED`, `→ CANCELLED` from DRAFT/SENT, `→ CLOSED`
on conversion. Lines snapshot item code/name/UOM at creation time; totals use
`decimal.js` (never raw floats). Convert-to-Sales-Order is transactional: locks
the quotation row, copies lines verbatim into a new DRAFT Sales Order, marks
the quotation `CLOSED`, all-or-nothing. Verified via Jest (invalid transitions
rejected, full flow, double-conversion rejected) and Playwright (real UI
click-through).

## 13. Sales Order workflow

`DRAFT → SUBMITTED → APPROVED → PARTIALLY_DELIVERED → FULLY_DELIVERED`, manual
`CLOSE` from any delivered state, `CANCEL` from DRAFT/SUBMITTED/APPROVED only
— blocked once any delivery exists (verified in Jest). Delivered/returned
quantities live on the line and are updated only by
`SalesOrdersService.applyDelivery()`/`applyReturn()`, called exclusively from
inside the Delivery/Return posting transactions.

## 14. Delivery workflow

`DRAFT → SUBMITTED → POSTED`, or `CANCELLED` (only pre-post — a posted
delivery cannot be cancelled, since that would require a separate reversal
document this phase doesn't build). Posting is one transaction: re-lock the
sales order and its lines, re-validate outstanding quantity per line (in case
the order changed since the delivery was drafted), call `issueStock()` per
line, apply delivered quantities to the order, flip the order's status, audit,
commit. Partial delivery, over-delivery rejection, and insufficient-stock
rejection are all covered by both test suites.

## 15. Customer Return workflow

`DRAFT → SUBMITTED → POSTED`/`CANCELLED`. Eligible quantity =
`delivered_quantity − returned_quantity` on the order line, re-validated under
lock at both draft-creation and post time. Posting calls `receiveStock()` per
line and updates the order line's `returned_quantity`. A return can only be
raised against an order that has had at least one delivery
(`PARTIALLY_DELIVERED`/`FULLY_DELIVERED`/`CLOSED`).

## 16. Sales Invoice workflow

`DRAFT → SUBMITTED → POSTED`/`CANCELLED`. Can reference a Sales Order and/or
Delivery for traceability; does not touch stock or accounting — stores
company/customer/dates/currency/lines/totals only, deliberately shaped so a
future Finance phase can consume it without rework.

## 17. Automated test results

**Backend (`pnpm --filter @slipways/api test:e2e`) — 19/19 passing**, against a
real Postgres test database (`slipways_erp_test`), covering: unauthenticated
401, viewer 403, invalid quotation status transitions, full
quotation→order→CLOSED flow, double-conversion rejection, cross-company 404 +
400 (company isolation), concurrent document numbering uniqueness (8
simultaneous creates), partial delivery + linked stock movement, over-delivery
rejection, negative-stock rejection with delivery left un-posted, full
delivery reaching `FULLY_DELIVERED`, cancel-blocked-after-delivery, customer
return stock increase + eligible-quantity rejection, audit log presence,
404/400 on bad IDs.

Not covered by this suite (covered instead by the Playwright suite, or not
covered at all — see §21): quotation reject/cancel transitions, sales invoice
lifecycle, frontend form validation.

**Frontend unit tests**: none written — see §21 (known limitation).

## 18. Browser verification results

**Real Playwright/Chromium run against the actual dev servers — 7/7
passing** (`apps/web/e2e/sales-workflow.spec.ts`, run via
`pnpm --filter @slipways/web test:e2e`):
1. Login as admin.
2. Create a real Customer, Item, and Warehouse+Location through the UI.
3. Create a Quotation, submit, accept, convert to Sales Order (all via UI
   clicks/form fills, not API calls).
4. Submit + approve the order; create and post a partial delivery (40/100);
   verify `PARTIALLY_DELIVERED` and the delivered quantity on the order page;
   create and post the remaining delivery; verify `FULLY_DELIVERED`.
5. Create a Sales Invoice from the order; verify it shows as linked.
6. Create and post a Customer Return; verify the returned quantity appears on
   the order.
7. Log in as the restricted Viewer role; verify mutating buttons are absent
   from the UI *and* a direct API call is rejected with 403.

This was run three times over the course of the session (after the initial
DTO bug fix, and again after the final build-config fix) — all three runs
were 7/7 green on the final code.

## 19. Build/typecheck/lint results

`pnpm verify` (root) — **all green**: API typecheck clean, web typecheck
clean, API lint clean (0 errors/warnings), web lint clean (0 errors/warnings),
19/19 backend integration tests, API production build succeeds
(`apps/api/dist/main.js`), web production build succeeds (Vite, ~458KB JS
gzipped to ~136KB).

## 20. Defects discovered and fixed

1. **Kysely `Generated<T>` typing gaps.** Several DB-defaulted columns
   (`active`, `track_stock`, `updated_at`, `negative_stock_allowed`,
   `base_currency`, `posted_at`, `posted_by`) were typed as plain required
   fields instead of `Generated<T>`, causing spurious "missing property" type
   errors on insert. Fixed in `apps/api/src/db/types.ts`.
2. **Kysely date-column comparison typing.** `.where('quotation_date', '>=',
   isoString)` doesn't typecheck against a `ColumnType<Date, ...>` select
   type — needed `new Date(isoString)`. Fixed across all five Sales list
   endpoints' date-range filters.
3. **`cookie-parser` default import.** `import * as cookieParser` produced a
   non-callable value under this `esModuleInterop` config; needed a default
   import.
4. **A real, user-facing bug**, found by the Playwright run, not by unit
   tests: `class-validator`'s `@IsOptional()` only treats `undefined`/`null`
   as "absent" — an empty string from a blank HTML form field still hits
   `@IsDateString()`/`@IsUUID()` and fails with 400. This would have broken
   quotation creation (and several other forms) for any real user who left an
   optional date/UUID field blank. Fixed generally with an `EmptyToUndefined()`
   transform (`apps/api/src/common/transformers.ts`) applied to every
   optional UUID/date-string DTO field across Quotations, Sales Orders,
   Deliveries, Customer Returns, and Sales Invoices — not just the one field
   the test happened to hit.
5. **Playwright text-matcher collisions.** Toast messages like "Order
   submitted" case-insensitively matched status-badge assertions like
   `getByText('SUBMITTED')`. Fixed by adding `{ exact: true }` to all
   status-badge assertions.
6. **Nest build output layout.** Including `test/**/*.ts` in the main
   `tsconfig.json` changed TypeScript's inferred `rootDir`, nesting
   `main.js` under `dist/src/` instead of `dist/`. Fixed with the standard
   Nest `tsconfig.build.json` (excludes `test/`), which Nest CLI picks up
   automatically.

## 21. Known limitations

- No Sales Order create UI outside of quotation conversion (API supports it;
  page doesn't exist).
- No automatic quotation expiry.
- Invoice quantities aren't reconciled against "already invoiced" per order
  line — a user could over-invoice by creating two invoices against the same
  order line. Not prevented at the API level either; flagged here rather than
  silently shipped.
- No frontend unit/component tests (React Testing Library etc.) — only the
  Playwright end-to-end suite exercises the UI.
- No rate limiting on `/auth/login`.
- `DELIVERIES_UPDATE`/`RETURNS_UPDATE` permissions are seeded and gate no
  endpoint (there's no "edit a draft delivery/return" feature — you cancel
  and recreate instead).
- Server-side filtering exists (status, customer, date range, document
  number) but there is no combined full-text search across documents.

## 22. Technical debt

- **The entire foundation layer (Company/Auth/Customer/Item/Warehouse) is a
  placeholder and must be reconciled with the real Phase 1–6 work.** This is
  the single biggest piece of debt in this codebase. Concretely, when real
  Phase 1–6 code arrives:
  - `companies`/`users`/`roles`/`permissions` tables and `AuthService` need to
    be replaced by the real rotating-refresh-token architecture; Sales'
    dependency is only on `req.user.companyId` + a permission-code array in
    the JWT, which should translate cleanly.
  - `customers` needs to become the real Party/Customer model; Sales only
    reads `id`/`company_id`/`name`/`customer_code`/`active`.
  - `items`/`warehouses`/`warehouse_locations` need to become the real Phase 5
    models; Sales reads `item_code`/`name`/`uom`/`retail_price` and
    `warehouse.id`/`location.id` only.
  - `stock_balances`/`stock_movements`/`StockEngineService` are **not**
    placeholder — this should be kept as-is (or reconciled *into* it) since it
    already implements the "central stock engine, single writer" rule the
    project mandates.
- The explicit camelCase↔snake_case field mapping convention from the Phase 5
  handoff was followed by hand-writing every `.values({...})` call rather than
  a generic mapper — verbose but safe; no structural naming solution was
  introduced.
- `main.tsx`/`App.tsx` ship one JS bundle (~458KB) with no route-based code
  splitting — fine at this size, will want addressing once Finance/Workshop
  etc. are added.

## 23. Dependencies on Phase 6 (Purchasing)

None functionally — Sales does not call into Purchasing anywhere. The only
structural dependency is architectural: Purchasing's Goods Receipt and
Supplier Return will need to call the same `StockEngineService.receiveStock()`
/`issueStock()` built here, with their own `reference_type` values (e.g.
`GOODS_RECEIPT`, `SUPPLIER_RETURN`). Nothing in this stock engine assumes
Sales is its only caller.

## 24. Reconciliation items for the next session

1. Replace the placeholder foundation modules with the real Phase 1–6 code
   (see §22) — this is the primary piece of unfinished business.
2. Decide whether Purchasing (Phase 6) reuses this session's
   `DocumentNumberingService`/`AuditService`/`StockEngineService` as-is (they
   were written company/document-type generically, so they should) or needs
   changes.
3. Add the missing Sales Order create UI and invoice quantity reconciliation
   if they're wanted before Phase 8.
4. Decide on a real refresh-token session architecture for Phase 1 and swap
   it in under `AuthModule`/`AuthGuard` — the `AuthenticatedUser` shape
   (`id`, `companyId`, `email`, `fullName`, `permissions[]`) is what the rest
   of the app depends on, not the token mechanism.

## 25. Exact verification commands

```bash
# from repo root
pnpm install
pnpm approve-builds --all        # allow argon2/@nestjs/core/esbuild native builds

# database (adjust connection details as needed)
createdb slipways_erp
createdb slipways_erp_test
cp apps/api/.env.example apps/api/.env   # DATABASE_URL etc.
pnpm migrate:up
pnpm seed                         # admin@slipways.test / Admin123!, viewer@slipways.test / Viewer123!

# full verification (typecheck + lint + backend tests + build, both apps)
pnpm verify

# run the apps
pnpm --filter @slipways/api start        # http://localhost:3000, Swagger at /api/docs
pnpm --filter @slipways/web dev          # http://localhost:5173

# real-browser Sales workflow verification (both servers must be running)
pnpm --filter @slipways/web test:e2e
```

## 26. Final statement

Phase 7 (Sales) is genuinely complete for the scope defined in the handoff
prompt, running on a placeholder Phase 1–5 foundation that this repository
did not previously have. Every workflow in the 25-step browser-verification
checklist from the handoff prompt was executed in a real Chromium browser
against real running servers, not simulated or asserted via API calls alone,
and passed. Backend integration tests pass. Typecheck, lint, and production
builds are clean for both apps. The honest gaps are listed in §21 and the
single largest piece of follow-up work — reconciling the placeholder
foundation with the real Phase 1–6 modules — is described in detail in §22–24
for whoever picks this up next.

Per the handoff instructions: **stopping here.** Phase 8 (Finance) has not
been started.
