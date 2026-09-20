import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SalesOrdersService } from './sales-orders.service';
import { CreateSalesOrderDto } from './dto/create-sales-order.dto';
import { UpdateSalesOrderDto } from './dto/update-sales-order.dto';
import { ListSalesOrdersDto } from './dto/list-sales-orders.dto';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../../common/permissions';
import {
  CurrentUser,
  AuthenticatedUser,
} from '../../../common/decorators/current-user.decorator';

@ApiTags('sales/orders')
@Controller('sales/orders')
export class SalesOrdersController {
  constructor(private readonly salesOrdersService: SalesOrdersService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.ORDERS_VIEW)
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: ListSalesOrdersDto) {
    return this.salesOrdersService.list(user.companyId, query);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.ORDERS_VIEW)
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.salesOrdersService.findById(user.companyId, id);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.ORDERS_CREATE)
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateSalesOrderDto) {
    return this.salesOrdersService.create(user.companyId, user.id, dto);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.ORDERS_UPDATE)
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateSalesOrderDto,
  ) {
    return this.salesOrdersService.update(user.companyId, user.id, id, dto);
  }

  @Post(':id/submit')
  @RequirePermissions(PERMISSIONS.ORDERS_SUBMIT)
  submit(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.salesOrdersService.submit(user.companyId, user.id, id);
  }

  @Post(':id/approve')
  @RequirePermissions(PERMISSIONS.ORDERS_APPROVE)
  approve(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.salesOrdersService.approve(user.companyId, user.id, id);
  }

  @Post(':id/cancel')
  @RequirePermissions(PERMISSIONS.ORDERS_CANCEL)
  cancel(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.salesOrdersService.cancel(user.companyId, user.id, id);
  }

  @Post(':id/close')
  @RequirePermissions(PERMISSIONS.ORDERS_CLOSE)
  close(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.salesOrdersService.close(user.companyId, user.id, id);
  }
}
