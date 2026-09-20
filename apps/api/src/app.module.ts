import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { DatabaseModule } from './db/database.module';
import { CommonModule } from './common/common.module';
import { AuthModule } from './modules/auth/auth.module';
import { AuthGuard } from './common/guards/auth.guard';
import { PermissionsGuard } from './common/guards/permissions.guard';
import { CompanyModule } from './modules/company/company.module';
import { CustomersModule } from './modules/customers/customers.module';
import { ItemsModule } from './modules/items/items.module';
import { WarehousesModule } from './modules/warehouses/warehouses.module';
import { StockModule } from './modules/stock/stock.module';
import { QuotationsModule } from './modules/sales/quotations/quotations.module';
import { SalesOrdersModule } from './modules/sales/sales-orders/sales-orders.module';
import { DeliveriesModule } from './modules/sales/deliveries/deliveries.module';
import { CustomerReturnsModule } from './modules/sales/customer-returns/customer-returns.module';
import { SalesInvoicesModule } from './modules/sales/invoices/sales-invoices.module';
import { SalesDashboardModule } from './modules/sales/dashboard/sales-dashboard.module';

@Module({
  imports: [
    DatabaseModule,
    CommonModule,
    StockModule,
    AuthModule,
    CompanyModule,
    CustomersModule,
    ItemsModule,
    WarehousesModule,
    QuotationsModule,
    SalesOrdersModule,
    DeliveriesModule,
    CustomerReturnsModule,
    SalesInvoicesModule,
    SalesDashboardModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AppModule {}
