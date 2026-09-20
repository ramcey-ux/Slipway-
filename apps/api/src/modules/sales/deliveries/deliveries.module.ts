import { Module } from '@nestjs/common';
import { DeliveriesController } from './deliveries.controller';
import { DeliveriesService } from './deliveries.service';
import { SalesOrdersModule } from '../sales-orders/sales-orders.module';
import { WarehousesModule } from '../../warehouses/warehouses.module';

@Module({
  imports: [SalesOrdersModule, WarehousesModule],
  controllers: [DeliveriesController],
  providers: [DeliveriesService],
  exports: [DeliveriesService],
})
export class DeliveriesModule {}
