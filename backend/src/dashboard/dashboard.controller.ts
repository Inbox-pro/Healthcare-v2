import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RequirePermission } from '../rbac/decorators/permissions.decorator';
import { PermissionsGuard } from '../rbac/guards/permissions.guard';
import { ScopeGuard } from '../rbac/guards/scope.guard';
import { DashboardService } from './dashboard.service';

@Controller('dashboard')
@UseGuards(JwtAuthGuard, PermissionsGuard, ScopeGuard)
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('stats')
  @RequirePermission('dashboard', 'VIEW')
  async getStats(
    @Req() req: any,
    @Query('date') date?: string,
    @Query('tz') tz?: string,
  ) {
    return this.dashboardService.getStats(req.user, { date, tz });
  }

  @Get('weekly-trend')
  @RequirePermission('dashboard', 'VIEW')
  async getWeeklyTrend(
    @Req() req: any,
    @Query('days') days?: string,
    @Query('tz') tz?: string,
  ) {
    const daysNum = days ? parseInt(days, 10) : 7;
    return this.dashboardService.getWeeklyTrend(req.user, daysNum, tz);
  }

  @Get('traffic-trend')
  @RequirePermission('dashboard', 'VIEW')
  async getTrafficTrend(
    @Req() req: any,
    @Query('days') days?: string,
    @Query('tz') tz?: string,
  ) {
    const daysNum = days ? parseInt(days, 10) : 7;
    return this.dashboardService.getWeeklyTrend(req.user, daysNum, tz);
  }

  @Get('monthly-financials')
  @RequirePermission('dashboard', 'VIEW')
  async getMonthlyFinancials(
    @Req() req: any,
    @Query('months') months?: string,
  ) {
    const monthsNum = months ? parseInt(months, 10) : 6;
    return this.dashboardService.getMonthlyFinancials(req.user, monthsNum);
  }

  @Get('department-stats')
  @RequirePermission('dashboard', 'VIEW')
  async getDepartmentStats(@Req() req: any) {
    return this.dashboardService.getDepartmentStats(req.user);
  }
}
