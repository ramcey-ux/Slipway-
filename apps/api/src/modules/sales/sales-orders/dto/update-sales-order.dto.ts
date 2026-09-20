import { CreateSalesOrderDto } from './create-sales-order.dto';

// A sales order update replaces the full header + line set. Only allowed
// while status = DRAFT (enforced in SalesOrdersService.update()).
export class UpdateSalesOrderDto extends CreateSalesOrderDto {}
