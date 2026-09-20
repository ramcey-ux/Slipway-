import { Module } from '@nestjs/common';
import { CustomerReturnsController } from './customer-returns.controller';
import { CustomerReturnsService } from './customer-returns.service';
import { SalesOrdersModule } from '../sales-orders/sales-orders.module';
import { WarehousesModule } from '../../warehouses/warehouses.module';

@Module({
  imports: [SalesOrdersModule, WarehousesModule],
  controllers: [CustomerReturnsController],
  providers: [CustomerReturnsService],
  exports: [CustomerReturnsService],
})
export class CustomerReturnsModule {}
