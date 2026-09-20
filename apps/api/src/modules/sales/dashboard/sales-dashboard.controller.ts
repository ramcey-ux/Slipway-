import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SalesDashboardService } from './sales-dashboard.service';
import { RequirePermissions } from '../../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../../common/permissions';
import {
  CurrentUser,
  AuthenticatedUser,
} from '../../../common/decorators/current-user.decorator';

@ApiTags('sales/dashboard')
@Controller('sales/dashboard')
export class SalesDashboardController {
  constructor(private readonly salesDashboardService: SalesDashboardService) {}

  @Get('summary')
  @RequirePermissions(PERMISSIONS.ORDERS_VIEW)
  summary(@CurrentUser() user: AuthenticatedUser) {
    return this.salesDashboardService.getSummary(user.companyId);
  }
}
