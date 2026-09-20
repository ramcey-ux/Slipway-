import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { DeliveriesService } from './deliveries.service';
import { CreateDeliveryDto } from './dto/create-delivery.dto';
import { ListDeliveriesDto } from './dto/list-deliveries.dto';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../../common/permissions';
import {
  CurrentUser,
  AuthenticatedUser,
} from '../../../common/decorators/current-user.decorator';

@ApiTags('sales/deliveries')
@Controller('sales/deliveries')
export class DeliveriesController {
  constructor(private readonly deliveriesService: DeliveriesService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.DELIVERIES_VIEW)
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: ListDeliveriesDto) {
    return this.deliveriesService.list(user.companyId, query);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.DELIVERIES_VIEW)
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.deliveriesService.findById(user.companyId, id);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.DELIVERIES_CREATE)
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateDeliveryDto) {
    return this.deliveriesService.create(user.companyId, user.id, dto);
  }

  @Post(':id/submit')
  @RequirePermissions(PERMISSIONS.DELIVERIES_SUBMIT)
  submit(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.deliveriesService.submit(user.companyId, user.id, id);
  }

  @Post(':id/post')
  @RequirePermissions(PERMISSIONS.DELIVERIES_POST)
  post(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.deliveriesService.post(user.companyId, user.id, id);
  }

  @Post(':id/cancel')
  @RequirePermissions(PERMISSIONS.DELIVERIES_CANCEL)
  cancel(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.deliveriesService.cancel(user.companyId, user.id, id);
  }
}
