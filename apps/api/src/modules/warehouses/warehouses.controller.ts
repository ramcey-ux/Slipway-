import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { WarehousesService } from './warehouses.service';
import { CreateWarehouseDto, CreateWarehouseLocationDto } from './dto/create-warehouse.dto';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../common/permissions';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';

@ApiTags('warehouses')
@Controller('warehouses')
export class WarehousesController {
  constructor(private readonly warehousesService: WarehousesService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.WAREHOUSES_VIEW)
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.warehousesService.list(user.companyId);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.WAREHOUSES_VIEW)
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.warehousesService.findById(user.companyId, id);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.WAREHOUSES_MANAGE)
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateWarehouseDto) {
    return this.warehousesService.create(user.companyId, dto);
  }

  @Get(':id/locations')
  @RequirePermissions(PERMISSIONS.WAREHOUSES_VIEW)
  listLocations(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.warehousesService.listLocations(user.companyId, id);
  }

  @Post(':id/locations')
  @RequirePermissions(PERMISSIONS.WAREHOUSES_MANAGE)
  createLocation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: CreateWarehouseLocationDto,
  ) {
    return this.warehousesService.createLocation(user.companyId, id, dto);
  }
}
