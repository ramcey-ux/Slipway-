import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ItemsService } from './items.service';
import { CreateItemDto } from './dto/create-item.dto';
import { AdjustStockDto } from './dto/adjust-stock.dto';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../common/permissions';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { PaginationQueryDto } from '../../common/pagination/pagination.dto';

@ApiTags('items')
@Controller('items')
export class ItemsController {
  constructor(private readonly itemsService: ItemsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.ITEMS_VIEW)
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: PaginationQueryDto,
    @Query('search') search?: string,
  ) {
    return this.itemsService.list(user.companyId, { ...query, search });
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.ITEMS_VIEW)
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.itemsService.findById(user.companyId, id);
  }

  @Get(':id/stock')
  @RequirePermissions(PERMISSIONS.ITEMS_VIEW)
  stock(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.itemsService.getStockAvailability(user.companyId, id);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.ITEMS_MANAGE)
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateItemDto) {
    return this.itemsService.create(user.companyId, dto);
  }

  @Post(':id/stock/adjust')
  @RequirePermissions(PERMISSIONS.ITEMS_MANAGE)
  adjustStock(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: AdjustStockDto,
  ) {
    return this.itemsService.adjustStock(user.companyId, user.id, id, dto);
  }
}
