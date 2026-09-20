import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SalesInvoicesService } from './sales-invoices.service';
import { CreateSalesInvoiceDto } from './dto/create-invoice.dto';
import { ListInvoicesDto } from './dto/list-invoices.dto';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../../common/permissions';
import {
  CurrentUser,
  AuthenticatedUser,
} from '../../../common/decorators/current-user.decorator';

@ApiTags('sales/invoices')
@Controller('sales/invoices')
export class SalesInvoicesController {
  constructor(private readonly salesInvoicesService: SalesInvoicesService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.INVOICES_VIEW)
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: ListInvoicesDto) {
    return this.salesInvoicesService.list(user.companyId, query);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.INVOICES_VIEW)
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.salesInvoicesService.findById(user.companyId, id);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.INVOICES_CREATE)
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateSalesInvoiceDto) {
    return this.salesInvoicesService.create(user.companyId, user.id, dto);
  }

  @Post(':id/submit')
  @RequirePermissions(PERMISSIONS.INVOICES_SUBMIT)
  submit(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.salesInvoicesService.submit(user.companyId, user.id, id);
  }

  @Post(':id/post')
  @RequirePermissions(PERMISSIONS.INVOICES_POST)
  post(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.salesInvoicesService.post(user.companyId, user.id, id);
  }

  @Post(':id/cancel')
  @RequirePermissions(PERMISSIONS.INVOICES_CANCEL)
  cancel(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.salesInvoicesService.cancel(user.companyId, user.id, id);
  }
}
