import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { TenantSafetyValidator } from '../database/tenant-safety.validator';
import { randomInt } from 'crypto';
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
import { assertSameHospital, hospitalScope } from '../common/utils/tenant-scope.util';

const STOCK_IN_TYPES = ['STOCK_IN', 'ADJUSTMENT_ADD', 'RETURN'];
const STOCK_OUT_TYPES = ['DISPENSE', 'ADJUSTMENT_SUB'];
const PRESCRIPTION_CLOSED_STATUSES = ['Dispensed', 'Cancelled', 'Completed'];

@Injectable()
export class PharmacyService {
  private readonly logger = new Logger(PharmacyService.name);

  constructor(
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Resolves target hospital ID strictly enforcing multi-tenant isolation.
   */
  private resolveTenantHospitalId(
    currentUser: any,
    requestedHospitalId?: string,
  ): string {
    if (currentUser.role === 'super_admin') {
      if (requestedHospitalId) return requestedHospitalId;
      if (currentUser.hospitalId) return currentUser.hospitalId.toString();
      return '';
    }

    if (!currentUser.hospitalId) {
      throw new ForbiddenException('Staff user has no assigned hospital ID');
    }

    const tenantId = currentUser.hospitalId.toString();
    if (requestedHospitalId && requestedHospitalId !== tenantId) {
      throw new ForbiddenException(
        `Cross-hospital access violation: User belonging to hospital '${tenantId}' cannot target hospital '${requestedHospitalId}'`,
      );
    }

    return tenantId;
  }

  // ============================================================
  // STOCK HELPERS
  //
  // Every change to a medicine's stock runs in a transaction that first locks the medicine
  // row (SELECT ... FOR UPDATE). Batch quantities are only changed under that lock, so the
  // medicine total and its batches move together and concurrent changes are serialised.
  // Stock not held in any batch (e.g. a medicine's opening stock) is "unbatched":
  // stockQuantity minus the sum of its active batches.
  // ============================================================

  private stockStatusFor(qty: number, minStockLevel: number): string {
    return qty <= 0 ? 'Out of Stock' : qty <= minStockLevel ? 'Low Stock' : 'In Stock';
  }

  /** Locks the medicine row and returns its live stock and dispensability fields. */
  private async lockMedicine(tx: any, med: any) {
    const rows: any[] = await tx.$queryRaw`
      SELECT id, "stockQuantity", "expiryDate", "isActive", "isArchived"
      FROM medicines WHERE id = ${med.id} FOR UPDATE
    `;
    const r = rows?.[0];
    return {
      stockQuantity: r?.stockQuantity !== undefined ? Number(r.stockQuantity) : Number(med.stockQuantity) || 0,
      expiryDate: r?.expiryDate !== undefined ? r.expiryDate : med.expiryDate,
      isActive: r?.isActive !== undefined ? r.isActive : med.isActive,
      isArchived: r?.isArchived !== undefined ? r.isArchived : med.isArchived,
    };
  }

  private isUsableBatch(b: any, today: string): boolean {
    return (!b.expiryDate || b.expiryDate >= today) && b.status !== 'Quarantined';
  }

  /**
   * Applies a stock change to a locked medicine and its batches.
   *
   * - In: to the given batch (which must be this medicine's), else to the newest usable batch,
   *   else as unbatched stock.
   * - Out: from the given batch (it must hold the quantity), else first-expiry-first-out across
   *   batches (only usable ones when `usableOnly`), the rest from unbatched stock. Never clamps:
   *   if the stock is not there, nothing is changed and the request fails.
   */
  private async applyStockChange(
    tx: any,
    args: {
      med: any;
      hospitalId: string;
      liveStock: number;
      direction: 'in' | 'out';
      quantity: number;
      batchId?: string | null;
      usableOnly: boolean;
      today: string;
    },
  ): Promise<{ slices: Array<{ batchId: string | null; quantity: number }>; newStock: number; updatedMed: any }> {
    const { med, hospitalId, liveStock, direction, quantity, batchId, usableOnly, today } = args;
    const slices: Array<{ batchId: string | null; quantity: number }> = [];

    if (direction === 'out' && liveStock < quantity) {
      throw new BadRequestException(
        `Insufficient stock for medicine '${med.name}'. Available: ${liveStock}, Requested reduction: ${quantity}`,
      );
    }

    if (batchId) {
      const batch = await tx.medicineBatch.findFirst({
        where: { id: batchId, medicineId: med.id, hospitalId, isActive: true },
      });
      if (!batch) {
        throw new NotFoundException(`Batch '${batchId}' not found for medicine '${med.name}' in this hospital`);
      }
      if (direction === 'in') {
        await tx.medicineBatch.update({
          where: { id: batch.id },
          data: { currentQuantity: batch.currentQuantity + quantity, status: batch.status === 'Depleted' ? 'Active' : batch.status },
        });
      } else {
        if (usableOnly && !this.isUsableBatch(batch, today)) {
          throw new BadRequestException(`Batch ${batch.batchNumber} is expired or quarantined and cannot be dispensed`);
        }
        if (batch.currentQuantity < quantity) {
          throw new BadRequestException(
            `Batch ${batch.batchNumber} holds only ${batch.currentQuantity} units; requested reduction: ${quantity}`,
          );
        }
        const left = batch.currentQuantity - quantity;
        await tx.medicineBatch.update({
          where: { id: batch.id },
          data: { currentQuantity: left, status: left === 0 ? 'Depleted' : batch.status },
        });
      }
      slices.push({ batchId: batch.id, quantity });
    } else if (direction === 'in') {
      const target = (
        await tx.medicineBatch.findMany({
          where: { medicineId: med.id, hospitalId, isActive: true },
          orderBy: { createdAt: 'desc' },
        })
      ).find((b: any) => this.isUsableBatch(b, today));
      if (target) {
        await tx.medicineBatch.update({
          where: { id: target.id },
          data: { currentQuantity: target.currentQuantity + quantity, status: 'Active' },
        });
      }
      slices.push({ batchId: target?.id || null, quantity });
    } else {
      const active: any[] = await tx.medicineBatch.findMany({
        where: { medicineId: med.id, hospitalId, isActive: true, currentQuantity: { gt: 0 } },
        orderBy: { expiryDate: 'asc' },
      });
      const batchTotal = active.reduce((sum, b) => sum + b.currentQuantity, 0);
      const unbatched = Math.max(0, liveStock - batchTotal);
      const candidates = usableOnly ? active.filter((b) => this.isUsableBatch(b, today)) : active;

      let remaining = quantity;
      for (const b of candidates) {
        if (remaining <= 0) break;
        const take = Math.min(b.currentQuantity, remaining);
        const left = b.currentQuantity - take;
        await tx.medicineBatch.update({
          where: { id: b.id },
          data: { currentQuantity: left, status: left === 0 ? 'Depleted' : b.status },
        });
        slices.push({ batchId: b.id, quantity: take });
        remaining -= take;
      }
      if (remaining > 0) {
        if (remaining > unbatched) {
          const usable = quantity - remaining + unbatched;
          throw new ConflictException(
            `Only ${usable} units of '${med.name}' are ${usableOnly ? 'in usable (unexpired, not quarantined) stock' : 'available across its batches'}; requested: ${quantity}`,
          );
        }
        slices.push({ batchId: null, quantity: remaining });
      }
    }

    const newStock = direction === 'in' ? liveStock + quantity : liveStock - quantity;
    const updatedMed = await tx.medicine.update({
      where: { id: med.id },
      data: { stockQuantity: newStock, status: this.stockStatusFor(newStock, med.minStockLevel) },
    });
    return { slices, newStock, updatedMed };
  }

  // ============================================================
  // MEDICINE CATEGORIES
  // ============================================================

  async listCategories(currentUser: any): Promise<any[]> {
    const hospitalId = this.resolveTenantHospitalId(currentUser);
    const where: any = { isActive: true };
    if (currentUser.role !== 'super_admin' || hospitalId) {
      where.hospitalId = hospitalId;
    }

    return this.prisma.medicineCategory.findMany({
      where,
      orderBy: { name: 'asc' },
    });
  }

  async getCategoryById(currentUser: any, id: string): Promise<any> {
    const category = await this.prisma.medicineCategory.findUnique({
      where: { id },
    });

    if (!category) {
      throw new NotFoundException('Medicine category not found');
    }

    // Fails closed: a caller or record without a hospital is refused too.
    assertSameHospital(currentUser, category.hospitalId, 'Access denied: Cannot access category belonging to another hospital');

    return category;
  }

  async createCategory(currentUser: any, dto: CreateCategoryDto): Promise<any> {
    const allowedRoles = ['super_admin', 'hospital_admin', 'pharmacist'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to create medicine categories`,
      );
    }

    const targetHospitalId = this.resolveTenantHospitalId(
      currentUser,
      dto.hospitalId,
    );
    if (!targetHospitalId) {
      throw new BadRequestException('Target hospitalId is required for category creation');
    }

    const existing = await this.prisma.medicineCategory.findFirst({
      where: {
        hospitalId: targetHospitalId,
        name: { equals: dto.name.trim(), mode: 'insensitive' },
      },
    });

    if (existing) {
      throw new ConflictException(
        `Category '${dto.name.trim()}' already exists in hospital ${targetHospitalId}`,
      );
    }

    return this.prisma.medicineCategory.create({
      data: {
        hospitalId: targetHospitalId,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        status: 'Active',
        isActive: true,
      },
    });
  }

  async updateCategory(
    currentUser: any,
    id: string,
    dto: UpdateCategoryDto,
  ): Promise<any> {
    const category = await this.getCategoryById(currentUser, id);

    return this.prisma.medicineCategory.update({
      where: { id: category.id },
      data: {
        name: dto.name !== undefined ? dto.name.trim() : undefined,
        description: dto.description !== undefined ? dto.description.trim() : undefined,
        status: dto.status !== undefined ? dto.status : undefined,
      },
    });
  }

  async deleteCategory(currentUser: any, id: string): Promise<any> {
    const allowedRoles = ['super_admin', 'hospital_admin'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to delete categories`,
      );
    }

    const category = await this.getCategoryById(currentUser, id);

    return this.prisma.medicineCategory.update({
      where: { id: category.id },
      data: {
        isActive: false,
        status: 'Inactive',
      },
    });
  }

  // ============================================================
  // SUPPLIERS
  // ============================================================

  async listSuppliers(currentUser: any): Promise<any[]> {
    const hospitalId = this.resolveTenantHospitalId(currentUser);
    const where: any = { isActive: true };
    if (currentUser.role !== 'super_admin' || hospitalId) {
      where.hospitalId = hospitalId;
    }

    return this.prisma.supplier.findMany({
      where,
      orderBy: { name: 'asc' },
    });
  }

  async getSupplierById(currentUser: any, id: string): Promise<any> {
    const supplier = await this.prisma.supplier.findUnique({
      where: { id },
    });

    if (!supplier) {
      throw new NotFoundException('Supplier not found');
    }

    // Fails closed: a caller or record without a hospital is refused too.
    assertSameHospital(currentUser, supplier.hospitalId, 'Access denied: Cannot access supplier belonging to another hospital');

    return supplier;
  }

  async createSupplier(currentUser: any, dto: CreateSupplierDto): Promise<any> {
    const allowedRoles = ['super_admin', 'hospital_admin', 'pharmacist'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to create suppliers`,
      );
    }

    const targetHospitalId = this.resolveTenantHospitalId(
      currentUser,
      dto.hospitalId,
    );
    if (!targetHospitalId) {
      throw new BadRequestException('Target hospitalId is required for supplier creation');
    }

    const existing = await this.prisma.supplier.findFirst({
      where: {
        hospitalId: targetHospitalId,
        name: { equals: dto.name.trim(), mode: 'insensitive' },
      },
    });

    if (existing) {
      throw new ConflictException(
        `Supplier '${dto.name.trim()}' already exists in hospital ${targetHospitalId}`,
      );
    }

    return this.prisma.supplier.create({
      data: {
        hospitalId: targetHospitalId,
        name: dto.name.trim(),
        contactPerson: dto.contactPerson?.trim() || null,
        email: dto.email?.trim() || null,
        phone: dto.phone?.trim() || null,
        address: dto.address?.trim() || null,
        status: 'Active',
        isActive: true,
      },
    });
  }

  async updateSupplier(
    currentUser: any,
    id: string,
    dto: UpdateSupplierDto,
  ): Promise<any> {
    const supplier = await this.getSupplierById(currentUser, id);

    return this.prisma.supplier.update({
      where: { id: supplier.id },
      data: {
        name: dto.name !== undefined ? dto.name.trim() : undefined,
        contactPerson: dto.contactPerson !== undefined ? dto.contactPerson.trim() : undefined,
        email: dto.email !== undefined ? dto.email.trim() : undefined,
        phone: dto.phone !== undefined ? dto.phone.trim() : undefined,
        address: dto.address !== undefined ? dto.address.trim() : undefined,
        status: dto.status !== undefined ? dto.status : undefined,
      },
    });
  }

  // ============================================================
  // MEDICINE FORMULARY & CATALOG
  // ============================================================

  async listMedicines(
    currentUser: any,
    query: PharmacyQueryDto,
  ): Promise<{
    data: any[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  }> {
    const hospitalId = this.resolveTenantHospitalId(
      currentUser,
      query.hospitalId,
    );
    const where: any = {};

    if (currentUser.role !== 'super_admin' || hospitalId) {
      where.hospitalId = hospitalId;
    }

    if (query.isArchived !== undefined) {
      where.isArchived = String(query.isArchived) === 'true';
    } else {
      where.isArchived = false;
    }

    if (query.category && (query.category as string) !== 'all') {
      const cat = query.category as string;
      if (cat === 'Antihypertensive' || cat === 'Antihypertensives') {
        where.category = { in: ['Antihypertensive', 'Antihypertensives'] };
      } else if (cat === 'Antidiabetic' || cat === 'Antidiabetics') {
        where.category = { in: ['Antidiabetic', 'Antidiabetics'] };
      } else {
        where.category = cat;
      }
    }

    if (query.search && query.search.trim().length > 0) {
      const term = query.search.trim();
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { genericName: { contains: term, mode: 'insensitive' } },
        { manufacturer: { contains: term, mode: 'insensitive' } },
        { batchNumber: { contains: term, mode: 'insensitive' } },
        { customId: { contains: term, mode: 'insensitive' } },
      ];
    }

    // Low stock is filtered in the database (stock <= the medicine's own minimum), so the
    // total and the pages agree.
    if (String(query.lowStock) === 'true') {
      where.stockQuantity = { lte: this.prisma.medicine.fields.minStockLevel };
    }

    const page = Math.max(Number(query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(query.limit) || 50, 1), 100);
    const skip = (page - 1) * limit;

    const [total, medicines] = await Promise.all([
      this.prisma.medicine.count({ where }),
      this.prisma.medicine.findMany({
        where,
        skip,
        take: limit,
        orderBy: { name: 'asc' },
        include: { categoryRef: true },
      }),
    ]);

    return {
      data: medicines,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async getMedicineById(currentUser: any, id: string): Promise<any> {
    const medicine = await this.prisma.medicine.findFirst({
      where: {
        OR: [{ id }, { customId: id }],
      },
      include: {
        categoryRef: true,
        batches: { where: { isActive: true } },
      },
    });

    if (!medicine) {
      throw new NotFoundException('Medicine not found');
    }

    // Central catalogue entries (no hospital) are readable by any hospital user; anything else
    // must be the user's own hospital's. Fails closed for users without a hospital.
    if (currentUser.role !== 'super_admin') {
      if (!currentUser.hospitalId) {
        throw new ForbiddenException('Staff user has no assigned hospital ID');
      }
      const userHosp = currentUser.hospitalId.toString();
      if (medicine.hospitalId && medicine.hospitalId !== userHosp) {
        throw new ForbiddenException(
          'Access denied: Cannot access medicine belonging to another hospital',
        );
      }
    }

    return medicine;
  }

  async createMedicine(currentUser: any, dto: CreateMedicineDto): Promise<any> {
    const allowedRoles = ['super_admin', 'hospital_admin', 'pharmacist'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to create medicines in the formulary`,
      );
    }

    const targetHospitalId = this.resolveTenantHospitalId(
      currentUser,
      dto.hospitalId,
    );
    if (!targetHospitalId) {
      throw new BadRequestException('Target hospitalId is required for medicine creation');
    }

    if (dto.stockQuantity !== undefined && dto.stockQuantity < 0) {
      throw new BadRequestException('Stock quantity cannot be negative');
    }

    // Validate category relationship if categoryId is provided
    if (dto.categoryId) {
      const cat = await this.prisma.medicineCategory.findUnique({
        where: { id: dto.categoryId },
      });
      if (!cat) {
        throw new NotFoundException(`Category not found: ${dto.categoryId}`);
      }
      TenantSafetyValidator.validateMedicineCategoryConsistency({
        medicineHospitalId: targetHospitalId,
        categoryHospitalId: cat.hospitalId,
      });
    }

    const customId = `MED-${Date.now().toString().slice(-6)}-${randomInt(100, 1000)}`;

    const initialStock = Number(dto.stockQuantity) || 0;

    return this.prisma.$transaction(async (tx) => {
      await this.prisma.applyTenantContext(tx, {
        role: currentUser?.role || 'super_admin',
        hospitalId: targetHospitalId,
      });
      const med = await tx.medicine.create({
        data: {
          customId,
          hospitalId: targetHospitalId,
          categoryId: dto.categoryId || null,
          name: dto.name.trim(),
          genericName: dto.genericName.trim(),
          category: dto.category,
          manufacturer: dto.manufacturer.trim(),
          batchNumber: dto.batchNumber.trim(),
          expiryDate: dto.expiryDate.trim(),
          purchasePrice: Number(dto.purchasePrice) || 0,
          sellingPrice: Number(dto.sellingPrice) || 0,
          unitPrice: Number(dto.unitPrice !== undefined ? dto.unitPrice : dto.sellingPrice) || 0,
          stockQuantity: initialStock,
          minStockLevel: Number(dto.minStockLevel !== undefined ? dto.minStockLevel : 20),
          unit: dto.unit || 'Tablets',
          status: initialStock > 0 ? 'In Stock' : 'Out of Stock',
          isArchived: false,
          isActive: true,
        },
      });

      if (initialStock > 0) {
        await tx.stockMovement.create({
          data: {
            hospitalId: targetHospitalId,
            medicineId: med.id,
            movementType: 'STOCK_IN',
            quantity: initialStock,
            balanceAfter: initialStock,
            reference: 'Initial catalog inventory',
            createdBy: currentUser.id || currentUser._id,
          },
        });
      }

      this.logger.log(
        `[Pharmacy] Created medicine ${med.id} (${med.name}) in hospital ${targetHospitalId}`,
      );

      return med;
    });
  }

  async updateMedicine(
    currentUser: any,
    id: string,
    dto: UpdateMedicineDto,
  ): Promise<any> {
    const allowedRoles = ['super_admin', 'hospital_admin', 'pharmacist'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to update medicines`,
      );
    }

    const medicine = await this.getMedicineById(currentUser, id);

    if (dto.stockQuantity !== undefined && dto.stockQuantity < 0) {
      throw new BadRequestException('Stock quantity cannot be negative');
    }

    if (dto.categoryId) {
      const cat = await this.prisma.medicineCategory.findUnique({
        where: { id: dto.categoryId },
      });
      if (!cat) {
        throw new NotFoundException(`Category not found: ${dto.categoryId}`);
      }
      TenantSafetyValidator.validateMedicineCategoryConsistency({
        medicineHospitalId: medicine.hospitalId || '',
        categoryHospitalId: cat.hospitalId,
      });
    }

    const fieldData = {
        name: dto.name !== undefined ? dto.name.trim() : undefined,
        genericName: dto.genericName !== undefined ? dto.genericName.trim() : undefined,
        category: dto.category !== undefined ? dto.category : undefined,
        categoryId: dto.categoryId !== undefined ? dto.categoryId : undefined,
        manufacturer: dto.manufacturer !== undefined ? dto.manufacturer.trim() : undefined,
        batchNumber: dto.batchNumber !== undefined ? dto.batchNumber.trim() : undefined,
        expiryDate: dto.expiryDate !== undefined ? dto.expiryDate.trim() : undefined,
        purchasePrice: dto.purchasePrice !== undefined ? Number(dto.purchasePrice) : undefined,
        sellingPrice: dto.sellingPrice !== undefined ? Number(dto.sellingPrice) : undefined,
        unitPrice: dto.unitPrice !== undefined ? Number(dto.unitPrice) : undefined,
        minStockLevel: dto.minStockLevel !== undefined ? Number(dto.minStockLevel) : undefined,
        unit: dto.unit !== undefined ? dto.unit.trim() : undefined,
        isArchived: dto.isArchived !== undefined ? dto.isArchived : undefined,
    };

    // stockQuantity is never written directly. The edit form re-sends the quantity it showed:
    // unchanged means "no stock change"; a different value is a stock count correction,
    // recorded as an ADJUSTMENT movement through the batches like any other.
    const requestedStock = dto.stockQuantity !== undefined ? Number(dto.stockQuantity) : undefined;
    const correction = requestedStock !== undefined && requestedStock !== Number(medicine.stockQuantity);
    if (correction && !medicine.hospitalId) {
      throw new BadRequestException('Stock cannot be held on a central catalogue medicine');
    }

    return this.prisma.$transaction(async (tx) => {
      await this.prisma.applyTenantContext(tx, {
        role: currentUser?.role || 'super_admin',
        hospitalId: medicine.hospitalId,
      });
      let updated = await tx.medicine.update({ where: { id: medicine.id }, data: fieldData });

      if (correction) {
        const live = await this.lockMedicine(tx, medicine);
        const delta = requestedStock! - live.stockQuantity;
        if (delta !== 0) {
          const minStockLevel = fieldData.minStockLevel ?? medicine.minStockLevel;
          const change = await this.applyStockChange(tx, {
            med: { ...medicine, minStockLevel },
            hospitalId: medicine.hospitalId,
            liveStock: live.stockQuantity,
            direction: delta > 0 ? 'in' : 'out',
            quantity: Math.abs(delta),
            usableOnly: false,
            today: new Date().toISOString().slice(0, 10),
          });
          for (const slice of change.slices) {
            await tx.stockMovement.create({
              data: {
                hospitalId: medicine.hospitalId,
                medicineId: medicine.id,
                batchId: slice.batchId,
                movementType: delta > 0 ? 'ADJUSTMENT_ADD' : 'ADJUSTMENT_SUB',
                quantity: slice.quantity,
                balanceAfter: change.newStock,
                reference: 'Stock count correction (medicine edit)',
                notes: `Stock set from ${live.stockQuantity} to ${requestedStock}`,
                createdBy: currentUser.id || currentUser._id,
              },
            });
          }
          updated = change.updatedMed;
        }
      }
      return updated;
    });
  }

  async deleteMedicine(
    currentUser: any,
    id: string,
  ): Promise<{ success: boolean; message: string; medicine: any }> {
    const allowedRoles = ['super_admin', 'hospital_admin'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to archive medicines`,
      );
    }

    const medicine = await this.getMedicineById(currentUser, id);

    const updated = await this.prisma.medicine.update({
      where: { id: medicine.id },
      data: {
        isArchived: true,
        isActive: false,
      },
    });

    return {
      success: true,
      message: 'Medicine safely archived in PostgreSQL',
      medicine: updated,
    };
  }

  // ============================================================
  // MEDICINE BATCHES
  // ============================================================

  async listBatches(currentUser: any, medicineId?: string): Promise<any[]> {
    const hospitalId = this.resolveTenantHospitalId(currentUser);
    const where: any = { isActive: true };
    if (currentUser.role !== 'super_admin' || hospitalId) {
      where.hospitalId = hospitalId;
    }
    if (medicineId) {
      where.medicineId = medicineId;
    }

    return this.prisma.medicineBatch.findMany({
      where,
      include: {
        medicine: true,
        supplier: true,
      },
      orderBy: { expiryDate: 'asc' },
    });
  }

  async createBatch(currentUser: any, dto: CreateBatchDto): Promise<any> {
    const allowedRoles = ['super_admin', 'hospital_admin', 'pharmacist'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to create medicine batches`,
      );
    }

    const medicine = await this.getMedicineById(currentUser, dto.medicineId);
    const targetHospitalId = medicine.hospitalId;
    if (!targetHospitalId) {
      throw new BadRequestException('Target medicine has no assigned hospital');
    }

    if (dto.supplierId) {
      const sup = await this.getSupplierById(currentUser, dto.supplierId);
      if (sup.hospitalId !== targetHospitalId) {
        throw new ForbiddenException(
          'Supplier belongs to a different hospital facility',
        );
      }
    }

    const existingBatch = await this.prisma.medicineBatch.findFirst({
      where: {
        hospitalId: targetHospitalId,
        medicineId: medicine.id,
        batchNumber: dto.batchNumber.trim(),
      },
    });

    if (existingBatch) {
      throw new ConflictException(
        `Batch '${dto.batchNumber.trim()}' already exists for medicine '${medicine.name}'`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      await this.prisma.applyTenantContext(tx, {
        role: currentUser?.role || 'super_admin',
        hospitalId: targetHospitalId,
      });
      const batch = await tx.medicineBatch.create({
        data: {
          hospitalId: targetHospitalId,
          medicineId: medicine.id,
          supplierId: dto.supplierId || null,
          batchNumber: dto.batchNumber.trim(),
          expiryDate: dto.expiryDate.trim(),
          purchasePrice: Number(dto.purchasePrice) || medicine.purchasePrice,
          sellingPrice: Number(dto.sellingPrice) || medicine.sellingPrice,
          initialQuantity: Number(dto.initialQuantity),
          currentQuantity: Number(dto.initialQuantity),
          status: 'Active',
          isActive: true,
        },
      });

      const updatedMed = await tx.medicine.update({
        where: { id: medicine.id },
        data: {
          stockQuantity: { increment: Number(dto.initialQuantity) },
          status: 'In Stock',
        },
      });

      await tx.stockMovement.create({
        data: {
          hospitalId: targetHospitalId,
          medicineId: medicine.id,
          batchId: batch.id,
          movementType: 'STOCK_IN',
          quantity: Number(dto.initialQuantity),
          balanceAfter: updatedMed.stockQuantity,
          reference: `Batch entry #${batch.batchNumber}`,
          createdBy: currentUser.id || currentUser._id,
        },
      });

      return batch;
    });
  }

  // ============================================================
  // STOCK MANAGEMENT & AUDIT MOVEMENTS
  // ============================================================

  async listStock(currentUser: any): Promise<any[]> {
    const hospitalId = this.resolveTenantHospitalId(currentUser);
    const where: any = { isArchived: false };
    if (currentUser.role !== 'super_admin' || hospitalId) {
      where.hospitalId = hospitalId;
    }

    const medicines = await this.prisma.medicine.findMany({
      where,
      include: {
        batches: { where: { isActive: true } },
      },
      orderBy: { name: 'asc' },
    });

    return medicines.map((m) => ({
      ...m,
      stockStatus:
        m.stockQuantity <= 0
          ? 'Out of Stock'
          : m.stockQuantity <= m.minStockLevel
          ? 'Low Stock'
          : 'In Stock',
    }));
  }

  async listStockMovements(currentUser: any): Promise<any[]> {
    const hospitalId = this.resolveTenantHospitalId(currentUser);
    const where: any = {};
    if (currentUser.role !== 'super_admin' || hospitalId) {
      where.hospitalId = hospitalId;
    }

    return this.prisma.stockMovement.findMany({
      where,
      include: {
        medicine: true,
        batch: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async createStockMovement(
    currentUser: any,
    dto: CreateStockMovementDto,
  ): Promise<any> {
    const allowedRoles = ['super_admin', 'hospital_admin', 'pharmacist'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized for stock management or adjustments`,
      );
    }

    const medicine = await this.getMedicineById(currentUser, dto.medicineId);
    const targetHospitalId = medicine.hospitalId;
    if (!targetHospitalId) {
      throw new BadRequestException('Target medicine has no assigned hospital');
    }

    const direction = STOCK_IN_TYPES.includes(dto.movementType)
      ? 'in'
      : STOCK_OUT_TYPES.includes(dto.movementType)
      ? 'out'
      : null;
    if (!direction) {
      throw new BadRequestException(`Invalid movementType: ${dto.movementType}`);
    }

    return this.prisma.$transaction(async (tx) => {
      await this.prisma.applyTenantContext(tx, {
        role: currentUser?.role || 'super_admin',
        hospitalId: targetHospitalId,
      });
      // Live, locked stock: concurrent movements and dispenses are serialised.
      const live = await this.lockMedicine(tx, medicine);
      const change = await this.applyStockChange(tx, {
        med: medicine,
        hospitalId: targetHospitalId,
        liveStock: live.stockQuantity,
        direction,
        quantity: dto.quantity,
        batchId: dto.batchId || null,
        // Stock dispensed outside a prescription must still be usable; write-offs may take any batch.
        usableOnly: dto.movementType === 'DISPENSE',
        today: new Date().toISOString().slice(0, 10),
      });

      // One audit row per batch touched.
      const movements: any[] = [];
      for (const slice of change.slices) {
        movements.push(
          await tx.stockMovement.create({
            data: {
              hospitalId: targetHospitalId,
              medicineId: medicine.id,
              batchId: slice.batchId,
              movementType: dto.movementType,
              quantity: slice.quantity,
              balanceAfter: change.newStock,
              reference: dto.reference || 'Manual stock adjustment',
              notes: dto.notes || null,
              createdBy: currentUser.id || currentUser._id,
            },
          }),
        );
      }

      return {
        movement: movements[0],
        movements,
        medicine: change.updatedMed,
      };
    });
  }

  /**
   * Authoritative calculation of usable stock for a medicine within a hospital,
   * strictly excluding expired (expiryDate < today) and quarantined batches.
   */
  async getAvailableStock(medicine: any, targetHospitalId: string): Promise<number> {
    const today = new Date().toISOString().slice(0, 10);

    if (medicine.isArchived === true || medicine.isActive === false) {
      return 0;
    }
    if (medicine.expiryDate && medicine.expiryDate < today) {
      return 0;
    }

    const batches = await this.prisma.medicineBatch.findMany({
      where: {
        medicineId: medicine.id,
        hospitalId: targetHospitalId,
        isActive: true,
      },
    });

    if (batches.length === 0) {
      return Math.max(0, Number(medicine.stockQuantity) || 0);
    }

    const validBatches = batches.filter((b) => {
      const notExpired = !b.expiryDate || b.expiryDate >= today;
      const notQuarantined = b.status !== 'Quarantined';
      const positiveQty = b.currentQuantity > 0;
      return notExpired && notQuarantined && positiveQty;
    });

    const validBatchSum = validBatches.reduce((acc, b) => acc + b.currentQuantity, 0);
    return Math.max(0, Math.min(medicine.stockQuantity, validBatchSum));
  }

  // ============================================================
  // DISPENSING WORKFLOW & ATOMIC STOCK DEDUCTION
  // ============================================================

  async dispensePrescription(
    currentUser: any,
    prescriptionId: string,
    dto: DispensePrescriptionDto,
  ): Promise<{
    success: boolean;
    message: string;
    transaction: any;
    prescription: any;
  }> {
    const allowedRoles = ['super_admin', 'hospital_admin', 'pharmacist'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to dispense prescriptions`,
      );
    }

    const prescription = await this.prisma.prescription.findFirst({
      where: {
        OR: [{ id: prescriptionId }, { customId: prescriptionId }],
      },
      include: {
        items: true,
        patient: true,
        doctor: true,
        dispenses: true,
      },
    });

    if (!prescription) {
      throw new NotFoundException('Prescription not found');
    }

    // Dispensing draws on the prescription's own hospital's stock. A prescription without a
    // hospital is refused rather than adopted into the caller's hospital, and a non-super-admin
    // caller must belong to that hospital (fails closed when the caller has none).
    const targetHospitalId = prescription.hospitalId;
    if (!targetHospitalId) {
      throw new BadRequestException('Prescription has no assigned hospital facility');
    }
    assertSameHospital(
      currentUser,
      targetHospitalId,
      'Access denied: Cannot dispense prescription belonging to another hospital facility',
    );

    if (prescription.isDispensed === true || prescription.status === 'Dispensed') {
      throw new ConflictException('Prescription has already been dispensed');
    }
    if (prescription.status === 'Cancelled') {
      throw new BadRequestException('Cannot dispense a cancelled prescription');
    }
    if (prescription.status === 'Completed') {
      throw new BadRequestException('Cannot dispense an already completed prescription');
    }
    if (!prescription.items || prescription.items.length === 0) {
      throw new BadRequestException('Prescription contains no medicine line items to dispense');
    }

    // Map previously dispensed quantities across all previous partial dispenses
    const itemDispensedMap = new Map<string, number>();
    if (prescription.dispenses && prescription.dispenses.length > 0) {
      for (const disp of prescription.dispenses) {
        const dispItems = Array.isArray(disp.items) ? (disp.items as any[]) : [];
        for (const di of dispItems) {
          if (di.medicineId) {
            itemDispensedMap.set(
              di.medicineId,
              (itemDispensedMap.get(di.medicineId) || 0) + (Number(di.quantity) || 0),
            );
          }
          if (di.medicineName) {
            const nameKey = di.medicineName.toLowerCase().trim();
            itemDispensedMap.set(
              nameKey,
              (itemDispensedMap.get(nameKey) || 0) + (Number(di.quantity) || 0),
            );
          }
        }
      }
    }

    if (dto?.items && dto.items.length > 0) {
      for (const overrideItem of dto.items) {
        if (overrideItem.quantity !== undefined && overrideItem.quantity <= 0) {
          throw new BadRequestException(`Invalid dispensing quantity: ${overrideItem.quantity}`);
        }
        if (overrideItem.medicineId) {
          const med = await this.prisma.medicine.findFirst({
            where: {
              OR: [{ id: overrideItem.medicineId }, { customId: overrideItem.medicineId }],
            },
          });
          if (med && med.hospitalId && med.hospitalId !== targetHospitalId) {
            throw new ForbiddenException(
              `Medicine '${med.name}' belongs to a different hospital facility`,
            );
          }
        }
      }
    }

    const today = new Date().toISOString().slice(0, 10);
    const plannedDeductions: Array<{
      item: any;
      med: any;
      requestedQty: number;
      dispenseQty: number;
      unitPrice: number;
      remappingNeeded: boolean;
      priorDispensed: number;
      newTotalDispensed: number;
      remainingAfterThis: number;
      isFullyDispensed: boolean;
    }> = [];

    let hasPendingItems = false;

    for (const item of prescription.items) {
      const priorDispensed =
        (item.medicineId && itemDispensedMap.get(item.medicineId)) ||
        (item.medicineName && itemDispensedMap.get(item.medicineName.toLowerCase().trim())) ||
        0;

      const prescribedQty = item.quantity || 1;
      const remainingPrescribedQty = Math.max(0, prescribedQty - priorDispensed);

      if (remainingPrescribedQty <= 0) {
        // Line item already completely fulfilled in prior dispense(s)
        continue;
      }

      hasPendingItems = true;

      let med: any = null;
      let foreignCandidate: any = null;
      let centralCandidate: any = null;

      // 1. If item.medicineId is specified, use it when it is this hospital's medicine. A central
      // catalogue entry (no hospital) holds no stock and has no batches here: it is only used to
      // find this hospital's own stocked equivalent below.
      if (item.medicineId) {
        const candidate = await this.prisma.medicine.findFirst({
          where: {
            OR: [{ id: item.medicineId }, { customId: item.medicineId }],
          },
        });

        if (candidate) {
          if (candidate.hospitalId === targetHospitalId) {
            med = candidate;
          } else if (!candidate.hospitalId) {
            centralCandidate = candidate;
          } else {
            foreignCandidate = candidate;
          }
        }
      }
      const refCandidate = foreignCandidate || centralCandidate;

      // 2. If not yet resolved to an authorized medicine at targetHospitalId,
      // look up matching active medicine within targetHospitalId formulary (or shared catalog)
      if (!med) {
        const searchName = item.medicineName?.trim() || refCandidate?.name?.trim();
        if (searchName) {
          // Search this hospital's active inventory only
          med = await this.prisma.medicine.findFirst({
            where: {
              hospitalId: targetHospitalId,
              isArchived: false,
              isActive: true,
              OR: [
                { name: { equals: searchName, mode: 'insensitive' as const } },
                { genericName: { equals: searchName, mode: 'insensitive' as const } },
                ...(refCandidate?.genericName
                  ? [{ genericName: { equals: refCandidate.genericName, mode: 'insensitive' as const } }]
                  : []),
              ],
            },
          });
        }
      }

      // 3. Handle resolution failure
      if (!med) {
        const searchName = item.medicineName?.trim() || refCandidate?.name?.trim();
        if (searchName) {
          const inactive = await this.prisma.medicine.findFirst({
            where: {
              hospitalId: targetHospitalId,
              name: { equals: searchName, mode: 'insensitive' },
            },
          });
          if (inactive && (inactive.isArchived === true || inactive.isActive === false)) {
            throw new BadRequestException(`Medicine is archived/inactive: ${inactive.name}`);
          }
        }

        const central =
          centralCandidate ||
          (searchName
            ? await this.prisma.medicine.findFirst({
                where: { hospitalId: null, name: { equals: searchName, mode: 'insensitive' } },
              })
            : null);
        if (central) {
          throw new BadRequestException(
            `Medicine '${central.name}' is in the central catalogue but is not stocked at this hospital. Add it to this hospital's formulary and receive stock before dispensing.`,
          );
        }

        if (foreignCandidate) {
          throw new ForbiddenException(
            `Medicine '${foreignCandidate.name}' belongs to a different hospital facility and no matching active inventory exists at this facility`,
          );
        }

        throw new NotFoundException(
          `Medicine not found in hospital inventory: ${item.medicineName}`,
        );
      }

      // 4. Validate active & archived status
      if (med.isArchived === true || med.isActive === false) {
        throw new BadRequestException(`Medicine is archived/inactive: ${med.name}`);
      }

      // 5. Strict facility boundary validation (never dispense from another facility or the
      // stockless central catalogue)
      if (!med.hospitalId || med.hospitalId !== targetHospitalId) {
        throw new ForbiddenException(
          `Medicine '${med.name}' belongs to a different hospital facility`,
        );
      }

      // 6. Expiry date validation
      if (med.expiryDate && med.expiryDate < today) {
        throw new BadRequestException(
          `Cannot dispense expired medicine: ${med.name} (Expired on: ${med.expiryDate})`,
        );
      }

      // 7. Quantity determination
      let requestedQty = remainingPrescribedQty;
      if (dto.items && dto.items.length > 0) {
        const override = dto.items.find(
          (o) =>
            o.medicineId === med.id ||
            o.medicineId === med.customId ||
            (item.medicineId && o.medicineId === item.medicineId),
        );
        if (override && override.quantity) {
          requestedQty = Math.min(override.quantity, remainingPrescribedQty);
        }
      }

      if (requestedQty <= 0) {
        throw new BadRequestException(`Invalid dispensing quantity: ${requestedQty}`);
      }

      // 8. Authoritative available stock calculation
      const availableStock = await this.getAvailableStock(med, targetHospitalId);

      let actualDispenseQty = requestedQty;
      if (availableStock < requestedQty) {
        const shortage = requestedQty - availableStock;
        if (dto.allowPartial !== true) {
          throw new ConflictException(
            `Insufficient stock for medicine: ${med.name}. Requested: ${requestedQty} units. Available: ${availableStock} units. Shortage: ${shortage} units. Receive additional stock or use the approved partial-dispensing workflow.`,
          );
        }

        if (availableStock <= 0) {
          throw new ConflictException(
            `Insufficient stock for medicine: ${med.name}. Requested: ${requestedQty} units. Available: 0 units. Shortage: ${shortage} units. Receive additional stock or use the approved partial-dispensing workflow.`,
          );
        }

        actualDispenseQty = Math.min(requestedQty, availableStock);
      }

      const newTotalDispensed = priorDispensed + actualDispenseQty;
      const remainingAfterThis = Math.max(0, prescribedQty - newTotalDispensed);
      const isFullyDispensed = newTotalDispensed >= prescribedQty;

      plannedDeductions.push({
        item,
        med,
        requestedQty,
        dispenseQty: actualDispenseQty,
        unitPrice: med.sellingPrice || med.unitPrice || 0,
        remappingNeeded: item.medicineId !== med.id,
        priorDispensed,
        newTotalDispensed,
        remainingAfterThis,
        isFullyDispensed,
      });
    }

    if (!hasPendingItems) {
      throw new ConflictException('Prescription has already been fully dispensed');
    }

    return this.prisma.$transaction(async (tx) => {
      await this.prisma.applyTenantContext(tx, {
        role: currentUser?.role || 'super_admin',
        hospitalId: targetHospitalId,
      });

      // Lock the prescription: a second dispense of the same prescription waits here, then sees
      // the first one's result and is refused instead of dispensing the same lines again.
      await tx.$queryRaw`SELECT id FROM prescriptions WHERE id = ${prescription.id} FOR UPDATE`;
      const freshRx = await tx.prescription.findFirst({
        where: { id: prescription.id },
        select: { status: true, isDispensed: true },
      });
      const dispenseCount = await tx.pharmacyDispense.count({ where: { prescriptionId: prescription.id } });
      if (
        !freshRx ||
        freshRx.isDispensed === true ||
        PRESCRIPTION_CLOSED_STATUSES.includes(freshRx.status) ||
        dispenseCount !== (prescription.dispenses?.length || 0)
      ) {
        throw new ConflictException(
          'Prescription was dispensed or changed by another user while this dispense was being prepared; reload and try again',
        );
      }

      // Expiry is re-checked against the time of the transaction, not of the request.
      const txToday = new Date().toISOString().slice(0, 10);

      for (const d of plannedDeductions) {
        // Atomic row-level lock and live re-check of stock and dispensability
        const live = await this.lockMedicine(tx, d.med);
        const currentStock = live.stockQuantity;

        if (live.isArchived === true || live.isActive === false) {
          throw new BadRequestException(`Medicine is archived/inactive: ${d.med.name}`);
        }
        if (live.expiryDate && live.expiryDate < txToday) {
          throw new BadRequestException(
            `Cannot dispense expired medicine: ${d.med.name} (Expired on: ${live.expiryDate})`,
          );
        }

        if (currentStock < d.dispenseQty) {
          const shortage = d.dispenseQty - currentStock;
          throw new ConflictException(
            `Insufficient stock for medicine: ${d.med.name}. Requested: ${d.dispenseQty} units. Available: ${currentStock} units. Shortage: ${shortage} units. Receive additional stock or use the approved partial-dispensing workflow.`,
          );
        }

        // Remap prescription item if needed, and update isDispensed status
        // Note: d.item.quantity is preserved as the original prescribed quantity!
        await tx.prescriptionItem.update({
          where: { id: d.item.id },
          data: {
            ...(d.remappingNeeded ? { medicineId: d.med.id } : {}),
            isDispensed: d.isFullyDispensed,
          },
        });

        // Stock decrement from unexpired, unquarantined batches first-expiry-first-out; any rest
        // must be unbatched stock, never an expired batch.
        const change = await this.applyStockChange(tx, {
          med: d.med,
          hospitalId: targetHospitalId,
          liveStock: currentStock,
          direction: 'out',
          quantity: d.dispenseQty,
          usableOnly: true,
          today: txToday,
        });

        // Stock movement audit records, one per batch touched
        for (const slice of change.slices) {
          await tx.stockMovement.create({
            data: {
              hospitalId: targetHospitalId,
              medicineId: d.med.id,
              batchId: slice.batchId,
              movementType: 'DISPENSE',
              quantity: slice.quantity,
              balanceAfter: change.newStock,
              reference: `Dispense Rx #${prescription.customId || prescription.id}`,
              notes: d.isFullyDispensed
                ? 'Complete line-item fulfillment'
                : `Partial dispense: ${d.dispenseQty} dispensed, ${d.remainingAfterThis} units pending restock`,
              createdBy: currentUser.id || currentUser._id,
            },
          });
        }
      }

      const totalAmount = plannedDeductions.reduce(
        (sum, curr) => sum + curr.dispenseQty * curr.unitPrice,
        0,
      );

      const dispenseCustomId = `DSP-${Date.now().toString().slice(-6)}-${randomInt(100, 1000)}`;

      const itemsJson = plannedDeductions.map((d) => ({
        medicineId: d.med.id,
        medicineName: d.med.name,
        quantity: d.dispenseQty,
        unitPrice: d.unitPrice,
        total: d.dispenseQty * d.unitPrice,
        isPartial: !d.isFullyDispensed,
        remainingAfterDispense: d.remainingAfterThis,
        prescribedQuantity: d.item.quantity,
      }));

      const dispenseRecord = await tx.pharmacyDispense.create({
        data: {
          customId: dispenseCustomId,
          hospitalId: targetHospitalId,
          prescriptionId: prescription.id,
          patientId: prescription.patientId,
          pharmacistId: currentUser.id || currentUser._id,
          pharmacistName: currentUser.name || 'Pharmacist',
          totalAmount,
          status: 'Completed',
          dispensedAt: new Date(),
          items: itemsJson,
        },
      });

      // Check whether all line items of the prescription are now completely dispensed
      const allItemsFullyDispensed = prescription.items.every((it) => {
        const planned = plannedDeductions.find((d) => d.item.id === it.id);
        if (planned) {
          return planned.isFullyDispensed;
        }
        const prior =
          (it.medicineId && itemDispensedMap.get(it.medicineId)) ||
          (it.medicineName && itemDispensedMap.get(it.medicineName.toLowerCase().trim())) ||
          0;
        return prior >= it.quantity;
      });

      const updatedRx = await tx.prescription.update({
        where: { id: prescription.id },
        data: {
          isDispensed: allItemsFullyDispensed,
          status: allItemsFullyDispensed ? 'Dispensed' : 'Partially Dispensed',
          dispensedAt: new Date(),
          dispensedBy: currentUser.id || currentUser._id,
        },
        include: { items: true, dispenses: true },
      });

      // Record PostgreSQL audit log for governance
      try {
        let validUserId: string | undefined;
        if (currentUser?.id) {
          const userExists = await tx.user.findFirst({ where: { id: currentUser.id } });
          if (userExists) validUserId = currentUser.id;
        }
        await tx.auditLog.create({
          data: {
            hospitalId: targetHospitalId,
            userId: validUserId,
            userName: currentUser.name || currentUser.email || 'Pharmacist',
            userRole: currentUser.role || 'pharmacist',
            action: allItemsFullyDispensed ? 'DISPENSE_COMPLETE' : 'DISPENSE_PARTIAL',
            module: 'pharmacy',
            details: `Prescription #${prescription.customId || prescription.id} ${
              allItemsFullyDispensed ? 'fully dispensed' : 'partially dispensed'
            } (${plannedDeductions.length} line items)`,
          },
        });
      } catch (auditErr: any) {
        this.logger.warn(`Failed to record audit log during dispense: ${auditErr.message}`);
      }

      return {
        success: true,
        message: allItemsFullyDispensed
          ? `Prescription #${prescription.customId || prescription.id} dispensed successfully.`
          : `Prescription #${prescription.customId || prescription.id} partially dispensed. Remaining medications are pending restock.`,
        transaction: dispenseRecord,
        prescription: updatedRx,
      };
    });
  }

  // ============================================================
  // PHARMACY DASHBOARD & DYNAMIC METRICS
  // ============================================================

  async getDashboardMetrics(currentUser: any): Promise<{
    totalMedicines: number;
    lowStockCount: number;
    expiredCount: number;
    todayDispensed: number;
    totalStockValue: number;
  }> {
    const hospitalId = this.resolveTenantHospitalId(currentUser);
    const where: any = { isArchived: false };
    if (currentUser.role !== 'super_admin' || hospitalId) {
      where.hospitalId = hospitalId;
    }

    const today = new Date().toISOString().slice(0, 10);
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [totalMedicines, medicinesForMetrics, todayDispensed] =
      await Promise.all([
        this.prisma.medicine.count({ where }),
        this.prisma.medicine.findMany({
          where,
          select: {
            stockQuantity: true,
            minStockLevel: true,
            expiryDate: true,
            sellingPrice: true,
            unitPrice: true,
          },
        }),
        this.prisma.pharmacyDispense.count({
          where: {
            ...(currentUser.role !== 'super_admin' || hospitalId
              ? { hospitalId }
              : {}),
            dispensedAt: { gte: todayStart },
          },
        }),
      ]);

    let lowStockCount = 0;
    let expiredCount = 0;
    let totalStockValue = 0;

    for (const m of medicinesForMetrics) {
      if (m.stockQuantity <= m.minStockLevel) {
        lowStockCount++;
      }
      if (m.expiryDate && m.expiryDate < today) {
        expiredCount++;
      }
      totalStockValue += m.stockQuantity * (m.sellingPrice || m.unitPrice || 0);
    }

    return {
      totalMedicines,
      lowStockCount,
      expiredCount,
      todayDispensed,
      totalStockValue: Math.round(totalStockValue * 100) / 100,
    };
  }

  // ============================================================
  // TRANSACTIONS
  // ============================================================

  private parseDateBound(value: string | undefined, field: string, endOfDay: boolean): Date | undefined {
    if (!value) return undefined;
    const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
    const d = new Date(isDateOnly ? `${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z` : value);
    if (Number.isNaN(d.getTime())) {
      throw new BadRequestException(`${field} must be a date (YYYY-MM-DD) or date-time`);
    }
    return d;
  }

  async listTransactions(currentUser: any, query: PharmacyQueryDto): Promise<any> {
    const hospitalId = this.resolveTenantHospitalId(
      currentUser,
      query.hospitalId,
    );
    const where: any = {};
    if (currentUser.role !== 'super_admin' || hospitalId) {
      where.hospitalId = hospitalId;
    }

    // Patients only ever see their own dispenses; a patient login without a record sees none.
    if (currentUser.role === 'patient') {
      if (!currentUser.patientId) return [];
      where.patientId = currentUser.patientId.toString();
    } else if (query.patientId) {
      where.patientId = query.patientId;
    }

    if (query.prescriptionId) {
      where.prescription = { OR: [{ id: query.prescriptionId }, { customId: query.prescriptionId }] };
    }

    const from = this.parseDateBound(query.dateFrom, 'dateFrom', false);
    const to = this.parseDateBound(query.dateTo, 'dateTo', true);
    if (from && to && from > to) {
      throw new BadRequestException('dateFrom must be on or before dateTo');
    }
    if (from || to) {
      where.dispensedAt = { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) };
    }

    if (query.search && query.search.trim().length > 0) {
      const term = query.search.trim();
      where.OR = [
        { customId: { contains: term, mode: 'insensitive' } },
        { pharmacistName: { contains: term, mode: 'insensitive' } },
        { prescription: { customId: { contains: term, mode: 'insensitive' } } },
        { patient: { firstName: { contains: term, mode: 'insensitive' } } },
        { patient: { lastName: { contains: term, mode: 'insensitive' } } },
      ];
    }

    const page = Math.max(Number(query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(query.limit) || 50, 1), 100);

    return this.prisma.pharmacyDispense.findMany({
      where,
      include: {
        prescription: true,
        patient: true,
      },
      orderBy: { dispensedAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    });
  }

  async getTransactionById(currentUser: any, id: string): Promise<any> {
    const tx = await this.prisma.pharmacyDispense.findFirst({
      where: {
        OR: [{ id }, { customId: id }],
      },
      include: {
        prescription: true,
        patient: true,
      },
    });

    if (!tx) {
      throw new NotFoundException('Transaction not found');
    }

    if (currentUser.role !== 'super_admin') {
      const userHosp = currentUser.hospitalId ? currentUser.hospitalId.toString() : '';
      if (!userHosp || !tx.hospitalId || tx.hospitalId !== userHosp) {
        throw new ForbiddenException(
          'Access denied: Cannot access transaction belonging to another hospital',
        );
      }
    }
    if (
      currentUser.role === 'patient' &&
      (!currentUser.patientId || tx.patientId !== currentUser.patientId.toString())
    ) {
      throw new ForbiddenException("Access denied: Cannot access another patient's pharmacy transaction");
    }

    return tx;
  }

  // ============================================================
  // LEGACY INVENTORY SUPPORT
  // ============================================================

  async listInventory(currentUser: any, _query: InventoryQueryDto): Promise<any> {
    const where: Record<string, any> = {};
    // Fails closed: a user without a hospital sees no inventory, not every hospital's.
    const scope = hospitalScope(currentUser);
    if (scope === null) return { data: [], total: 0 };
    if (scope) where.hospitalId = scope.hospitalId;
    const items = await this.prisma.inventory.findMany({ where, orderBy: { itemName: 'asc' } });
    return { data: items, total: items.length };
  }

  async updateInventory(
    currentUser: any,
    id: string,
    dto: UpdateInventoryDto,
  ): Promise<any> {
    const item = await this.prisma.inventory.findFirst({
      where: { OR: [{ id }, { customId: id }] },
    });
    if (!item) throw new NotFoundException('Inventory item not found');

    const isSuperAdmin = currentUser.role === 'super_admin';
    if (!isSuperAdmin && item.hospitalId && item.hospitalId !== currentUser.hospitalId) {
      throw new ForbiddenException('Access denied: cross-hospital inventory update');
    }

    // UpdateInventoryDto keeps its original field names; map them onto the relational columns.
    const data: Record<string, any> = {};
    if (dto.name !== undefined) data.itemName = dto.name;
    if (dto.category !== undefined) data.category = dto.category;
    if (dto.supplier !== undefined) data.supplier = dto.supplier;
    if (dto.quantity !== undefined) data.quantityInStock = dto.quantity;
    if (dto.unit !== undefined) data.unit = dto.unit;
    if (dto.minStock !== undefined) data.reorderPoint = dto.minStock;
    if (dto.unitPrice !== undefined) data.unitCost = dto.unitPrice;
    if (dto.status !== undefined) data.status = dto.status;
    // Only a super admin may move an item to another hospital.
    if (dto.hospitalId !== undefined && isSuperAdmin) data.hospitalId = dto.hospitalId;

    return this.prisma.inventory.update({ where: { id: item.id }, data });
  }
}
