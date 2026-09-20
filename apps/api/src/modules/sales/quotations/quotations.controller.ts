import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { QuotationsService } from './quotations.service';
import { CreateQuotationDto } from './dto/create-quotation.dto';
import { UpdateQuotationDto } from './dto/update-quotation.dto';
import { ListQuotationsDto } from './dto/list-quotations.dto';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../../common/permissions';
import {
  CurrentUser,
  AuthenticatedUser,
} from '../../../common/decorators/current-user.decorator';
import { SalesOrdersService } from '../sales-orders/sales-orders.service';
import { ConvertQuotationDto } from '../sales-orders/dto/convert-quotation.dto';

@ApiTags('sales/quotations')
@Controller('sales/quotations')
export class QuotationsController {
  constructor(
    private readonly quotationsService: QuotationsService,
    private readonly salesOrdersService: SalesOrdersService,
  ) {}

  @Get()
  @RequirePermissions(PERMISSIONS.QUOTATIONS_VIEW)
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: ListQuotationsDto) {
    return this.quotationsService.list(user.companyId, query);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.QUOTATIONS_VIEW)
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.quotationsService.findById(user.companyId, id);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.QUOTATIONS_CREATE)
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateQuotationDto) {
    return this.quotationsService.create(user.companyId, user.id, dto);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.QUOTATIONS_UPDATE)
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateQuotationDto,
  ) {
    return this.quotationsService.update(user.companyId, user.id, id, dto);
  }

  @Post(':id/submit')
  @RequirePermissions(PERMISSIONS.QUOTATIONS_SUBMIT)
  submit(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.quotationsService.submit(user.companyId, user.id, id);
  }

  @Post(':id/accept')
  @RequirePermissions(PERMISSIONS.QUOTATIONS_ACCEPT)
  accept(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.quotationsService.accept(user.companyId, user.id, id);
  }

  @Post(':id/reject')
  @RequirePermissions(PERMISSIONS.QUOTATIONS_REJECT)
  reject(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.quotationsService.reject(user.companyId, user.id, id);
  }

  @Post(':id/cancel')
  @RequirePermissions(PERMISSIONS.QUOTATIONS_CANCEL)
  cancel(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.quotationsService.cancel(user.companyId, user.id, id);
  }

  @Post(':id/convert-to-sales-order')
  @RequirePermissions(PERMISSIONS.QUOTATIONS_CONVERT, PERMISSIONS.ORDERS_CREATE)
  convert(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: ConvertQuotationDto,
  ) {
    return this.salesOrdersService.createFromQuotation(user.companyId, user.id, id, dto);
  }
}
