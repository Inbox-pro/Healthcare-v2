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
  CreateBatchDto,
  CreateCategoryDto,
  CreateMedicineDto,
  CreateStockMovementDto,
  CreateSupplierDto,
  DispensePrescriptionDto,
  InventoryQueryDto,
  PharmacyQueryDto,
  UpdateCategoryDto,
  UpdateInventoryDto,
  UpdateMedicineDto,
  UpdateSupplierDto,
} from './dto';
import { PharmacyService } from './pharmacy.service';

@Controller('pharmacy')
@UseGuards(JwtAuthGuard, PermissionsGuard, ScopeGuard)
export class PharmacyController {
  constructor(private readonly pharmacyService: PharmacyService) {}

  // ============================================================
  // DASHBOARD METRICS
  // ============================================================

  @Get('dashboard')
  @RequirePermission('pharmacy', 'VIEW')
  async getDashboardMetrics(@Req() req: any) {
    return this.pharmacyService.getDashboardMetrics(req.user);
  }

  // ============================================================
  // MEDICINE CATEGORIES
  // ============================================================

  @Get('categories')
  @RequirePermission('pharmacy', 'VIEW')
  async listCategories(@Req() req: any) {
    return this.pharmacyService.listCategories(req.user);
  }

  @Get('categories/:id')
  @RequirePermission('pharmacy', 'VIEW')
  async getCategoryById(@Req() req: any, @Param('id') id: string) {
    return this.pharmacyService.getCategoryById(req.user, id);
  }

  @Post('categories')
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('pharmacy', 'CREATE')
  async createCategory(@Req() req: any, @Body() dto: CreateCategoryDto) {
    return this.pharmacyService.createCategory(req.user, dto);
  }

  @Patch('categories/:id')
  @RequirePermission('pharmacy', 'EDIT')
  async updateCategory(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateCategoryDto,
  ) {
    return this.pharmacyService.updateCategory(req.user, id, dto);
  }

  @Delete('categories/:id')
  @RequirePermission('pharmacy', 'DELETE')
  async deleteCategory(@Req() req: any, @Param('id') id: string) {
    return this.pharmacyService.deleteCategory(req.user, id);
  }

  // ============================================================
  // SUPPLIERS
  // ============================================================

  @Get('suppliers')
  @RequirePermission('pharmacy', 'VIEW')
  async listSuppliers(@Req() req: any) {
    return this.pharmacyService.listSuppliers(req.user);
  }

  @Get('suppliers/:id')
  @RequirePermission('pharmacy', 'VIEW')
  async getSupplierById(@Req() req: any, @Param('id') id: string) {
    return this.pharmacyService.getSupplierById(req.user, id);
  }

  @Post('suppliers')
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('pharmacy', 'CREATE')
  async createSupplier(@Req() req: any, @Body() dto: CreateSupplierDto) {
    return this.pharmacyService.createSupplier(req.user, dto);
  }

  @Patch('suppliers/:id')
  @RequirePermission('pharmacy', 'EDIT')
  async updateSupplier(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateSupplierDto,
  ) {
    return this.pharmacyService.updateSupplier(req.user, id, dto);
  }

  // ============================================================
  // MEDICINES FORMULARY ENDPOINTS
  // ============================================================

  @Get('medicines')
  @RequirePermission('pharmacy', 'VIEW')
  async listMedicines(@Req() req: any, @Query() query: PharmacyQueryDto) {
    return this.pharmacyService.listMedicines(req.user, query);
  }

  @Get('medicines/:id')
  @RequirePermission('pharmacy', 'VIEW')
  async getMedicineById(@Req() req: any, @Param('id') id: string) {
    return this.pharmacyService.getMedicineById(req.user, id);
  }

  @Post('medicines')
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('pharmacy', 'CREATE')
  async createMedicine(@Req() req: any, @Body() dto: CreateMedicineDto) {
    return this.pharmacyService.createMedicine(req.user, dto);
  }

  @Patch('medicines/:id')
  @RequirePermission('pharmacy', 'EDIT')
  async updateMedicine(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateMedicineDto,
  ) {
    return this.pharmacyService.updateMedicine(req.user, id, dto);
  }

  @Delete('medicines/:id')
  @RequirePermission('pharmacy', 'DELETE')
  async deleteMedicine(@Req() req: any, @Param('id') id: string) {
    return this.pharmacyService.deleteMedicine(req.user, id);
  }

  // ============================================================
  // MEDICINE BATCHES
  // ============================================================

  @Get('batches')
  @RequirePermission('pharmacy', 'VIEW')
  async listBatches(@Req() req: any, @Query('medicineId') medicineId?: string) {
    return this.pharmacyService.listBatches(req.user, medicineId);
  }

  @Post('batches')
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('pharmacy', 'CREATE')
  async createBatch(@Req() req: any, @Body() dto: CreateBatchDto) {
    return this.pharmacyService.createBatch(req.user, dto);
  }

  // ============================================================
  // STOCK MANAGEMENT & AUDIT MOVEMENTS
  // ============================================================

  @Get('stock')
  @RequirePermission('pharmacy', 'VIEW')
  async listStock(@Req() req: any) {
    return this.pharmacyService.listStock(req.user);
  }

  @Get('stock/movements')
  @RequirePermission('pharmacy', 'VIEW')
  async listStockMovements(@Req() req: any) {
    return this.pharmacyService.listStockMovements(req.user);
  }

  @Post('stock/movements')
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('pharmacy', 'CREATE')
  async createStockMovement(@Req() req: any, @Body() dto: CreateStockMovementDto) {
    return this.pharmacyService.createStockMovement(req.user, dto);
  }

  // ============================================================
  // DISPENSING WORKFLOW ENDPOINT
  // ============================================================

  @Post('dispense/:prescriptionId')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('pharmacy', 'DISPENSE')
  async dispensePrescription(
    @Req() req: any,
    @Param('prescriptionId') prescriptionId: string,
    @Body() dto: DispensePrescriptionDto,
  ) {
    return this.pharmacyService.dispensePrescription(req.user, prescriptionId, dto);
  }

  // ============================================================
  // PHARMACY TRANSACTIONS ENDPOINTS
  // ============================================================

  @Get('transactions')
  @RequirePermission('pharmacy', 'VIEW')
  async listTransactions(@Req() req: any, @Query() query: PharmacyQueryDto) {
    return this.pharmacyService.listTransactions(req.user, query);
  }

  @Get('transactions/:id')
  @RequirePermission('pharmacy', 'VIEW')
  async getTransactionById(@Req() req: any, @Param('id') id: string) {
    return this.pharmacyService.getTransactionById(req.user, id);
  }

  // ============================================================
  // GENERAL HOSPITAL INVENTORY ENDPOINTS
  // ============================================================

  @Get('inventory')
  @RequirePermission('inventory', 'VIEW')
  async listInventory(@Req() req: any, @Query() query: InventoryQueryDto) {
    return this.pharmacyService.listInventory(req.user, query);
  }

  @Patch('inventory/:id')
  @RequirePermission('inventory', 'EDIT')
  async updateInventory(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateInventoryDto,
  ) {
    return this.pharmacyService.updateInventory(req.user, id, dto);
  }
}
