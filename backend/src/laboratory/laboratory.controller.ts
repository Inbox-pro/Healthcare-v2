import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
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
  CollectLabSampleDto,
  CreateLabCategoryDto,
  CreateLabOrderDto,
  CreateLabResultDto,
  CreateLabTestDto,
  LaboratoryQueryDto,
  UpdateLabCategoryDto,
  UpdateLabOrderDto,
  UpdateLabOrderStatusDto,
  UpdateLabResultDto,
  UpdateLabResultStatusDto,
  UpdateLabTestDto,
} from './dto';
import { LaboratoryService } from './laboratory.service';

@Controller('laboratory')
@UseGuards(JwtAuthGuard, PermissionsGuard, ScopeGuard)
export class LaboratoryController {
  constructor(private readonly laboratoryService: LaboratoryService) {}

  // ============================================================
  // DASHBOARD METRICS ENDPOINT
  // ============================================================

  @Get('dashboard')
  @RequirePermission('laboratory', 'VIEW')
  async getDashboardMetrics(@Req() req: any) {
    return this.laboratoryService.getDashboardMetrics(req.user);
  }

  // ============================================================
  // CATEGORIES ENDPOINTS
  // ============================================================

  @Get('categories')
  @RequirePermission('laboratory', 'VIEW')
  async listCategories(@Req() req: any) {
    return this.laboratoryService.listCategories(req.user);
  }

  @Get('categories/:id')
  @RequirePermission('laboratory', 'VIEW')
  async getCategoryById(@Req() req: any, @Param('id') id: string) {
    return this.laboratoryService.getCategoryById(req.user, id);
  }

  @Post('categories')
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('laboratory', 'CREATE')
  async createCategory(@Req() req: any, @Body() dto: CreateLabCategoryDto) {
    return this.laboratoryService.createCategory(req.user, dto);
  }

  @Patch('categories/:id')
  @RequirePermission('laboratory', 'EDIT')
  async updateCategory(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateLabCategoryDto,
  ) {
    return this.laboratoryService.updateCategory(req.user, id, dto);
  }

  @Delete('categories/:id')
  @RequirePermission('laboratory', 'DELETE')
  async deleteCategory(@Req() req: any, @Param('id') id: string) {
    return this.laboratoryService.deleteCategory(req.user, id);
  }

  // ============================================================
  // LAB TEST CATALOG ENDPOINTS
  // ============================================================

  @Get('tests')
  @RequirePermission('laboratory', 'VIEW')
  async listTests(@Req() req: any, @Query() query: LaboratoryQueryDto) {
    return this.laboratoryService.listTests(req.user, query);
  }

  @Get('tests/:id')
  @RequirePermission('laboratory', 'VIEW')
  async getTestById(@Req() req: any, @Param('id') id: string) {
    return this.laboratoryService.getTestById(req.user, id);
  }

  @Post('tests')
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('laboratory', 'CREATE')
  async createTest(@Req() req: any, @Body() dto: CreateLabTestDto) {
    return this.laboratoryService.createTest(req.user, dto);
  }

  @Patch('tests/:id')
  @RequirePermission('laboratory', 'EDIT')
  async updateTest(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateLabTestDto,
  ) {
    return this.laboratoryService.updateTest(req.user, id, dto);
  }

  @Delete('tests/:id')
  @RequirePermission('laboratory', 'DELETE')
  async deleteTest(@Req() req: any, @Param('id') id: string) {
    return this.laboratoryService.deleteTest(req.user, id);
  }

  // ============================================================
  // LAB ORDERS ENDPOINTS
  // ============================================================

  @Get('orders')
  @RequirePermission('laboratory', 'VIEW')
  async listOrders(@Req() req: any, @Query() query: LaboratoryQueryDto) {
    return this.laboratoryService.listOrders(req.user, query);
  }

  @Get('orders/:id')
  @RequirePermission('laboratory', 'VIEW')
  async getOrderById(@Req() req: any, @Param('id') id: string) {
    return this.laboratoryService.getOrderById(req.user, id);
  }

  @Post('orders')
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('laboratory', 'CREATE')
  async createOrder(@Req() req: any, @Body() dto: CreateLabOrderDto) {
    return this.laboratoryService.createOrder(req.user, dto);
  }

  @Patch('orders/:id')
  @RequirePermission('laboratory', 'EDIT')
  async updateOrder(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateLabOrderDto,
  ) {
    return this.laboratoryService.updateOrder(req.user, id, dto);
  }

  @Patch('orders/:id/status')
  @RequirePermission('laboratory', 'EDIT')
  async updateOrderStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateLabOrderStatusDto,
  ) {
    return this.laboratoryService.updateOrderStatus(req.user, id, dto);
  }

  // ============================================================
  // SAMPLES & SAMPLE COLLECTION ENDPOINTS
  // ============================================================

  @Get('samples')
  @RequirePermission('laboratory', 'VIEW')
  async listSamples(@Req() req: any, @Query() query: LaboratoryQueryDto) {
    return this.laboratoryService.listSamples(req.user, query);
  }

  @Get('samples/:id')
  @RequirePermission('laboratory', 'VIEW')
  async getSampleById(@Req() req: any, @Param('id') id: string) {
    return this.laboratoryService.getSampleById(req.user, id);
  }

  @Post('orders/:id/sample')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('laboratory', 'EDIT')
  async collectSample(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: CollectLabSampleDto,
  ) {
    return this.laboratoryService.collectSample(req.user, id, dto);
  }

  // ============================================================
  // LAB RESULTS ENDPOINTS
  // ============================================================

  @Get('results')
  @RequirePermission('laboratory', 'VIEW')
  async listResults(@Req() req: any, @Query() query: LaboratoryQueryDto) {
    return this.laboratoryService.listResults(req.user, query);
  }

  @Get('results/:id')
  @RequirePermission('laboratory', 'VIEW')
  async getResultById(@Req() req: any, @Param('id') id: string) {
    return this.laboratoryService.getResultById(req.user, id);
  }

  @Post('results')
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('laboratory', 'CREATE')
  async createResult(@Req() req: any, @Body() dto: CreateLabResultDto) {
    return this.laboratoryService.createResult(req.user, dto);
  }

  @Patch('results/:id')
  @RequirePermission('laboratory', 'EDIT')
  async updateResult(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateLabResultDto,
  ) {
    return this.laboratoryService.updateResult(req.user, id, dto);
  }

  @Patch('results/:id/status')
  @RequirePermission('laboratory', 'APPROVE')
  async updateResultStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateLabResultStatusDto,
  ) {
    return this.laboratoryService.updateResultStatus(req.user, id, dto);
  }
}
