import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RequirePermission } from '../rbac/decorators/permissions.decorator';
import { PermissionsGuard } from '../rbac/guards/permissions.guard';
import { ScopeGuard } from '../rbac/guards/scope.guard';
import {
  CompleteImagingProcedureDto,
  CreateImagingOrderDto,
  CreateImagingReportDto,
  CreateImagingTestDto,
  RadiologyQueryDto,
  ScheduleImagingOrderDto,
  StartImagingProcedureDto,
  UpdateImagingOrderDto,
  UpdateImagingOrderStatusDto,
  UpdateImagingReportDto,
  UpdateImagingReportStatusDto,
  UpdateImagingTestDto,
} from './dto';
import { RadiologyService } from './radiology.service';

@Controller('radiology')
@UseGuards(JwtAuthGuard, PermissionsGuard, ScopeGuard)
export class RadiologyController {
  constructor(private readonly radiologyService: RadiologyService) {}

  // =========================================================================
  // 1. IMAGING TEST CATALOG
  // =========================================================================

  @Get('tests')
  @RequirePermission('radiology', 'VIEW')
  async listTests(
    @Req() req: any,
    @Query() query: RadiologyQueryDto,
  ): Promise<any> {
    return this.radiologyService.listTests(req.user, query);
  }

  @Get('tests/:id')
  @RequirePermission('radiology', 'VIEW')
  async getTestById(
    @Req() req: any,
    @Param('id') id: string,
  ): Promise<any> {
    return this.radiologyService.getTestById(req.user, id);
  }

  @Post('tests')
  @RequirePermission('radiology', 'CREATE')
  async createTest(
    @Req() req: any,
    @Body() dto: CreateImagingTestDto,
  ): Promise<any> {
    return this.radiologyService.createTest(req.user, dto);
  }

  @Patch('tests/:id')
  @RequirePermission('radiology', 'EDIT')
  async updateTest(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateImagingTestDto,
  ): Promise<any> {
    return this.radiologyService.updateTest(req.user, id, dto);
  }

  @Delete('tests/:id')
  @RequirePermission('radiology', 'DELETE')
  async deleteTest(
    @Req() req: any,
    @Param('id') id: string,
  ): Promise<any> {
    return this.radiologyService.deleteTest(req.user, id);
  }

  // =========================================================================
  // 2. IMAGING ORDERS
  // =========================================================================

  @Get('orders')
  @RequirePermission('radiology', 'VIEW')
  async listOrders(
    @Req() req: any,
    @Query() query: RadiologyQueryDto,
  ): Promise<any> {
    return this.radiologyService.listOrders(req.user, query);
  }

  @Get('orders/:id')
  @RequirePermission('radiology', 'VIEW')
  async getOrderById(
    @Req() req: any,
    @Param('id') id: string,
  ): Promise<any> {
    return this.radiologyService.getOrderById(req.user, id);
  }

  @Post('orders')
  @RequirePermission('radiology', 'CREATE')
  async createOrder(
    @Req() req: any,
    @Body() dto: CreateImagingOrderDto,
  ): Promise<any> {
    return this.radiologyService.createOrder(req.user, dto);
  }

  @Patch('orders/:id')
  @RequirePermission('radiology', 'EDIT')
  async updateOrder(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateImagingOrderDto,
  ): Promise<any> {
    return this.radiologyService.updateOrder(req.user, id, dto);
  }

  @Patch('orders/:id/status')
  @RequirePermission('radiology', 'EDIT')
  async updateOrderStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateImagingOrderStatusDto,
  ): Promise<any> {
    return this.radiologyService.updateOrderStatus(req.user, id, dto);
  }

  // =========================================================================
  // 3. SCHEDULING & PROCEDURE EXECUTION
  // =========================================================================

  @Post('orders/:id/schedule')
  @RequirePermission('radiology', 'EDIT')
  async scheduleOrder(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: ScheduleImagingOrderDto,
  ): Promise<any> {
    return this.radiologyService.scheduleOrder(req.user, id, dto);
  }

  @Post('orders/:id/start')
  @RequirePermission('radiology', 'EDIT')
  async startProcedure(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: StartImagingProcedureDto,
  ): Promise<any> {
    return this.radiologyService.startProcedure(req.user, id, dto);
  }

  @Post('orders/:id/complete')
  @RequirePermission('radiology', 'EDIT')
  async completeProcedure(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: CompleteImagingProcedureDto,
  ): Promise<any> {
    return this.radiologyService.completeProcedure(req.user, id, dto);
  }

  // =========================================================================
  // 4. IMAGING REPORTS
  // =========================================================================

  @Get('reports')
  @RequirePermission('radiology', 'VIEW')
  async listReports(
    @Req() req: any,
    @Query() query: RadiologyQueryDto,
  ): Promise<any> {
    return this.radiologyService.listReports(req.user, query);
  }

  @Get('reports/:id')
  @RequirePermission('radiology', 'VIEW')
  async getReportById(
    @Req() req: any,
    @Param('id') id: string,
  ): Promise<any> {
    return this.radiologyService.getReportById(req.user, id);
  }

  @Post('reports')
  @RequirePermission('radiology', 'CREATE')
  async createReport(
    @Req() req: any,
    @Body() dto: CreateImagingReportDto,
  ): Promise<any> {
    return this.radiologyService.createReport(req.user, dto);
  }

  @Patch('reports/:id')
  @RequirePermission('radiology', 'EDIT')
  async updateReport(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateImagingReportDto,
  ): Promise<any> {
    return this.radiologyService.updateReport(req.user, id, dto);
  }

  @Patch('reports/:id/status')
  @RequirePermission('radiology', 'APPROVE')
  async updateReportStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateImagingReportStatusDto,
  ): Promise<any> {
    return this.radiologyService.updateReportStatus(req.user, id, dto);
  }
}
