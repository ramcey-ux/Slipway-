import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CustomerReturnsService } from './customer-returns.service';
import { CreateCustomerReturnDto } from './dto/create-return.dto';
import { ListReturnsDto } from './dto/list-returns.dto';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../../common/permissions';
import {
  CurrentUser,
  AuthenticatedUser,
} from '../../../common/decorators/current-user.decorator';

@ApiTags('sales/customer-returns')
@Controller('sales/customer-returns')
export class CustomerReturnsController {
  constructor(private readonly customerReturnsService: CustomerReturnsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.RETURNS_VIEW)
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: ListReturnsDto) {
    return this.customerReturnsService.list(user.companyId, query);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.RETURNS_VIEW)
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.customerReturnsService.findById(user.companyId, id);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.RETURNS_CREATE)
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateCustomerReturnDto) {
    return this.customerReturnsService.create(user.companyId, user.id, dto);
  }

  @Post(':id/submit')
  @RequirePermissions(PERMISSIONS.RETURNS_SUBMIT)
  submit(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.customerReturnsService.submit(user.companyId, user.id, id);
  }

  @Post(':id/post')
  @RequirePermissions(PERMISSIONS.RETURNS_POST)
  post(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.customerReturnsService.post(user.companyId, user.id, id);
  }

  @Post(':id/cancel')
  @RequirePermissions(PERMISSIONS.RETURNS_CANCEL)
  cancel(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.customerReturnsService.cancel(user.companyId, user.id, id);
  }
}
