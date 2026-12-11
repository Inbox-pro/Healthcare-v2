import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { idOrCodeWhere } from '../common/utils/tenant-scope.util';
import { TenantSafetyValidator } from '../database/tenant-safety.validator';
import { OwnershipService } from '../rbac/services/ownership.service';
import { randomInt } from 'crypto';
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
import {
  LAB_ORDER_STATUSES,
  LAB_ORDER_TRANSITIONS,
  LAB_RESULT_ENTERABLE,
  LAB_RESULT_STATUSES,
  LAB_RESULT_TRANSITIONS,
  LAB_SAMPLE_COLLECTABLE,
  transitionProblem,
  urgencyForPriority,
} from './lab-workflow';

/** A where-clause fragment that matches nothing (fail-closed scope). */
const MATCH_NONE = { id: { in: [] as string[] } };

@Injectable()
export class LaboratoryService {
  private readonly logger = new Logger(LaboratoryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ownershipService: OwnershipService,
  ) {}

  /**
   * Resolves the authoritative tenant hospital ID from authenticated user.
   */
  private resolveTenantHospitalId(
    currentUser: any,
    requestedHospitalId?: string,
  ): string {
    if (currentUser.role === 'super_admin') {
      return (
        requestedHospitalId ||
        (currentUser.hospitalId ? currentUser.hospitalId.toString() : '')
      );
    }
    if (!currentUser.hospitalId) {
      throw new ForbiddenException(
        'User is not associated with an authorized hospital tenant',
      );
    }
    const userHospId = currentUser.hospitalId.toString();
    if (
      requestedHospitalId &&
      requestedHospitalId.toString() !== userHospId
    ) {
      throw new ForbiddenException(
        'Cross-hospital record access is strictly prohibited.',
      );
    }
    return userHospId;
  }

  // ------------------------------------------------------------
  // Access helpers (all fail closed)
  // ------------------------------------------------------------

  /**
   * Hospital filter for list queries: undefined for Super Admin (all, optionally narrowed by
   * the hospitalId query), the user's hospital otherwise, and MATCH_NONE for a user without one.
   */
  private hospitalWhere(currentUser: any, requestedHospitalId?: string): Record<string, any> {
    if (currentUser?.role === 'super_admin') {
      return requestedHospitalId ? { hospitalId: requestedHospitalId } : {};
    }
    if (!currentUser?.hospitalId) return MATCH_NONE;
    return { hospitalId: currentUser.hospitalId.toString() };
  }

  /** A patient sees only their own records; a patient login without a patient record sees none. */
  private patientWhere(currentUser: any, requestedPatientId?: string): Record<string, any> {
    if (currentUser?.role === 'patient') {
      return currentUser.patientId ? { patientId: currentUser.patientId.toString() } : MATCH_NONE;
    }
    return requestedPatientId ? { patientId: requestedPatientId } : {};
  }

  private assertSameHospital(currentUser: any, recordHospitalId: string | null | undefined, message: string) {
    if (currentUser?.role === 'super_admin') return;
    const userHosp = currentUser?.hospitalId ? currentUser.hospitalId.toString() : '';
    const recordHosp = recordHospitalId ? recordHospitalId.toString() : '';
    if (!userHosp || !recordHosp || userHosp !== recordHosp) {
      throw new ForbiddenException(message);
    }
  }

  private assertPatientOwns(currentUser: any, recordPatientId: string | null | undefined, message: string) {
    if (currentUser?.role !== 'patient') return;
    if (!currentUser.patientId || !recordPatientId || recordPatientId !== currentUser.patientId.toString()) {
      throw new ForbiddenException(message);
    }
  }

  private actorName(currentUser: any, fallback: string): string {
    return currentUser?.name || currentUser?.email || fallback;
  }

  // ============================================================
  // 1. LAB CATEGORY MANAGEMENT
  // ============================================================

  async listCategories(currentUser: any): Promise<{ data: any[] }> {
    const categories = await this.prisma.labCategory.findMany({
      where: this.hospitalWhere(currentUser),
      orderBy: { name: 'asc' },
    });

    return { data: categories };
  }

  async getCategoryById(currentUser: any, id: string): Promise<any> {
    const category = await this.prisma.labCategory.findUnique({
      where: { id },
    });
    if (!category) {
      throw new NotFoundException(`Laboratory category not found: ${id}`);
    }

    this.assertSameHospital(currentUser, category.hospitalId, 'Access denied: Category belongs to another hospital');

    return category;
  }

  async createCategory(
    currentUser: any,
    dto: CreateLabCategoryDto,
  ): Promise<any> {
    const targetHospitalId = this.resolveTenantHospitalId(
      currentUser,
      dto.hospitalId,
    );
    if (!targetHospitalId) {
      throw new BadRequestException('Target hospitalId is required');
    }

    const existing = await this.prisma.labCategory.findFirst({
      where: {
        hospitalId: targetHospitalId,
        name: { equals: dto.name.trim(), mode: 'insensitive' },
      },
    });
    if (existing) {
      throw new ConflictException(
        `Category '${dto.name}' already exists in this hospital`,
      );
    }

    return this.prisma.labCategory.create({
      data: {
        hospitalId: targetHospitalId,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
      },
    });
  }

  async updateCategory(
    currentUser: any,
    id: string,
    dto: UpdateLabCategoryDto,
  ): Promise<any> {
    await this.getCategoryById(currentUser, id);

    return this.prisma.labCategory.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        description: dto.description?.trim(),
      },
    });
  }

  async deleteCategory(currentUser: any, id: string): Promise<any> {
    await this.getCategoryById(currentUser, id);

    return this.prisma.labCategory.delete({
      where: { id },
    });
  }

  // ============================================================
  // 2. LAB TEST CATALOG MANAGEMENT
  // ============================================================

  async listTests(
    currentUser: any,
    query: LaboratoryQueryDto,
  ): Promise<{ data: any[]; pagination: any }> {
    const where: any = { ...this.hospitalWhere(currentUser, query.hospitalId) };

    if (query.category) {
      where.category = { equals: query.category, mode: 'insensitive' };
    }

    if (query.status === 'Active' || query.status === 'active') {
      where.isActive = true;
      where.isArchived = false;
    } else if (query.status === 'Archived' || query.status === 'archived') {
      where.isArchived = true;
    }

    if (query.search && query.search.trim().length > 0) {
      const term = query.search.trim();
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { code: { contains: term, mode: 'insensitive' } },
        { category: { contains: term, mode: 'insensitive' } },
        { customId: { contains: term, mode: 'insensitive' } },
      ];
    }

    const page = Math.max(Number(query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(query.limit) || 50, 1), 100);
    const skip = (page - 1) * limit;

    const [total, tests] = await Promise.all([
      this.prisma.labTest.count({ where }),
      this.prisma.labTest.findMany({
        where,
        skip,
        take: limit,
        orderBy: { name: 'asc' },
        include: { categoryRef: true },
      }),
    ]);

    return {
      data: tests,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async getTestById(currentUser: any, id: string): Promise<any> {
    const test = await this.prisma.labTest.findFirst({
      where: {
        OR: [{ id }, { customId: id }, { code: id }],
        // Codes are only unique per hospital: look in the caller's catalogue first.
        ...(currentUser?.role !== 'super_admin' && currentUser?.hospitalId
          ? { hospitalId: currentUser.hospitalId.toString() }
          : {}),
      },
      include: { categoryRef: true },
    });

    if (!test) {
      throw new NotFoundException(`Laboratory test not found: ${id}`);
    }

    this.assertSameHospital(currentUser, test.hospitalId, 'Access denied: Laboratory test belongs to another hospital');

    return test;
  }

  async createTest(currentUser: any, dto: CreateLabTestDto): Promise<any> {
    const targetHospitalId = this.resolveTenantHospitalId(
      currentUser,
      dto.hospitalId,
    );
    if (!targetHospitalId) {
      throw new BadRequestException('Target hospitalId is required');
    }

    // Category consistency check
    if (dto.categoryId) {
      const cat = await this.prisma.labCategory.findUnique({
        where: { id: dto.categoryId },
      });
      if (!cat) {
        throw new NotFoundException(`Category not found: ${dto.categoryId}`);
      }
      TenantSafetyValidator.validateLabTestConsistency({
        testHospitalId: targetHospitalId,
        categoryHospitalId: cat.hospitalId,
      });
    }

    // Duplicate code check
    const existingCode = await this.prisma.labTest.findFirst({
      where: {
        hospitalId: targetHospitalId,
        code: { equals: dto.code.trim(), mode: 'insensitive' },
      },
    });
    if (existingCode) {
      throw new ConflictException(
        `Test with code '${dto.code}' already exists in this hospital`,
      );
    }

    const customId = `TEST-${Date.now().toString().slice(-6)}-${randomInt(100, 1000)}`;

    return this.prisma.labTest.create({
      data: {
        customId,
        hospitalId: targetHospitalId,
        name: dto.name.trim(),
        code: dto.code.trim().toUpperCase(),
        category: dto.category.trim(),
        categoryId: dto.categoryId || null,
        description: dto.description?.trim() || null,
        specimenType: dto.specimenType?.trim() || 'Blood',
        sampleType: dto.specimenType?.trim() || 'Blood',
        preparationInstructions: dto.preparationInstructions?.trim() || null,
        turnaroundTime: dto.turnaroundTime?.trim() || '24 hours',
        turnaroundHours: 24,
        price: Number(dto.price) || 0,
        normalRange: dto.normalRange?.trim() || null,
        unit: dto.unit?.trim() || null,
        units: dto.unit?.trim() || null,
        isActive: dto.isActive !== undefined ? dto.isActive : true,
      },
      include: { categoryRef: true },
    });
  }

  async updateTest(
    currentUser: any,
    id: string,
    dto: UpdateLabTestDto,
  ): Promise<any> {
    const test = await this.getTestById(currentUser, id);

    if (dto.categoryId) {
      const cat = await this.prisma.labCategory.findUnique({
        where: { id: dto.categoryId },
      });
      if (!cat) {
        throw new NotFoundException(`Category not found: ${dto.categoryId}`);
      }
      TenantSafetyValidator.validateLabTestConsistency({
        testHospitalId: test.hospitalId,
        categoryHospitalId: cat.hospitalId,
      });
    }

    return this.prisma.labTest.update({
      where: { id: test.id },
      data: {
        name: dto.name?.trim(),
        code: dto.code ? dto.code.trim().toUpperCase() : undefined,
        category: dto.category?.trim(),
        categoryId: dto.categoryId !== undefined ? dto.categoryId : undefined,
        description: dto.description?.trim(),
        specimenType: dto.specimenType?.trim(),
        sampleType: dto.specimenType?.trim(),
        preparationInstructions: dto.preparationInstructions?.trim(),
        turnaroundTime: dto.turnaroundTime?.trim(),
        price: dto.price !== undefined ? Number(dto.price) : undefined,
        normalRange: dto.normalRange?.trim(),
        unit: dto.unit?.trim(),
        units: dto.unit?.trim(),
        isActive: dto.isActive,
        isArchived: dto.isArchived,
      },
      include: { categoryRef: true },
    });
  }

  async deleteTest(currentUser: any, id: string): Promise<any> {
    const test = await this.getTestById(currentUser, id);

    return this.prisma.labTest.update({
      where: { id: test.id },
      data: {
        isArchived: true,
        isActive: false,
      },
    });
  }

  // ============================================================
  // 3. LAB ORDERS MANAGEMENT
  // ============================================================

  async listOrders(
    currentUser: any,
    query: LaboratoryQueryDto,
  ): Promise<{ data: any[]; pagination: any }> {
    const and: any[] = [
      this.hospitalWhere(currentUser, query.hospitalId),
      this.patientWhere(currentUser, query.patientId),
    ];
    const where: any = { AND: and };

    if (query.doctorId) {
      and.push({ doctorId: query.doctorId });
    }

    if (query.status) {
      and.push({ status: { equals: query.status, mode: 'insensitive' } });
    }

    if (query.priority) {
      and.push({ priority: { equals: query.priority, mode: 'insensitive' } });
    }

    if (query.search && query.search.trim().length > 0) {
      const term = query.search.trim();
      and.push({
        OR: [
          { patientName: { contains: term, mode: 'insensitive' } },
          { doctorName: { contains: term, mode: 'insensitive' } },
          { testName: { contains: term, mode: 'insensitive' } },
          { testCategory: { contains: term, mode: 'insensitive' } },
          { customId: { contains: term, mode: 'insensitive' } },
        ],
      });
    }

    const page = Math.max(Number(query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(query.limit) || 50, 1), 100);
    const skip = (page - 1) * limit;

    const [total, orders] = await Promise.all([
      this.prisma.labOrder.count({ where }),
      this.prisma.labOrder.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          items: true,
          samples: true,
          results: { include: { items: true } },
          patient: true,
          doctor: true,
        },
      }),
    ]);

    return {
      data: orders,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async getOrderById(currentUser: any, id: string): Promise<any> {
    const order = await this.prisma.labOrder.findFirst({
      where: {
        OR: [{ id }, { customId: id }],
      },
      include: {
        items: true,
        samples: true,
        results: { include: { items: true } },
        patient: true,
        doctor: true,
      },
    });

    if (!order) {
      throw new NotFoundException(`Laboratory order not found: ${id}`);
    }

    this.assertSameHospital(currentUser, order.hospitalId, 'Access denied: Laboratory order belongs to another hospital');
    this.assertPatientOwns(
      currentUser,
      order.patientId,
      'Access denied: You do not have permission to access another patient laboratory order',
    );

    return order;
  }

  /**
   * Resolves the tests of an order against the hospital catalogue. Prices always come from the
   * catalogue: a client-supplied price is ignored. A free-text test (no id) is matched to the
   * catalogue by code or name; if it is not in the catalogue it is ordered at no charge.
   */
  private async resolveOrderTests(hospitalId: string, dto: CreateLabOrderDto) {
    const findCatalogTest = async (ref: string) =>
      this.prisma.labTest.findFirst({
        where: { hospitalId, OR: [{ id: ref }, { customId: ref }, { code: ref.toUpperCase() }] },
      });

    const assertOrderable = (test: any, ref: string) => {
      if (!test) {
        throw new NotFoundException(`Lab test not found in this hospital's catalogue: ${ref}`);
      }
      if (test.isArchived || test.isActive === false) {
        throw new BadRequestException(`Lab test '${test.name}' is not active and cannot be ordered`);
      }
    };

    const items: Array<{
      labTestId: string | null;
      testName: string;
      testCode: string | null;
      specimenType: string;
      price: number;
      instructions: string | null;
      category: string | null;
    }> = [];
    const seen = new Set<string>();
    const pushCatalog = (test: any, instructions?: string | null) => {
      if (seen.has(test.id)) return;
      seen.add(test.id);
      items.push({
        labTestId: test.id,
        testName: test.name,
        testCode: test.code || null,
        specimenType: test.sampleType || test.specimenType || 'Blood',
        price: Number(test.price) || 0,
        instructions: instructions?.trim() || null,
        category: test.category || null,
      });
    };

    const ids: string[] = [];
    if (dto.testId) ids.push(dto.testId);
    if (Array.isArray(dto.testIds)) ids.push(...dto.testIds);
    for (const ref of ids) {
      const test = await findCatalogTest(ref);
      assertOrderable(test, ref);
      pushCatalog(test);
    }

    for (const t of dto.tests || []) {
      const ref = t.testId || t.testCustomId;
      if (ref) {
        const test = await findCatalogTest(ref);
        assertOrderable(test, ref);
        pushCatalog(test, t.instructions);
        continue;
      }
      const match = await this.prisma.labTest.findFirst({
        where: {
          hospitalId,
          isActive: true,
          isArchived: false,
          OR: [
            ...(t.testCode ? [{ code: { equals: t.testCode.trim(), mode: 'insensitive' as const } }] : []),
            { name: { equals: t.testName.trim(), mode: 'insensitive' as const } },
          ],
        },
      });
      if (match) {
        pushCatalog(match, t.instructions);
      } else {
        items.push({
          labTestId: null,
          testName: t.testName.trim(),
          testCode: t.testCode?.trim() || null,
          specimenType: t.specimenType?.trim() || 'Blood',
          price: 0,
          instructions: t.instructions?.trim() || null,
          category: null,
        });
      }
    }

    return items;
  }

  async createOrder(currentUser: any, dto: CreateLabOrderDto): Promise<any> {
    const allowedRoles = ['super_admin', 'hospital_admin', 'doctor'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to create laboratory orders`,
      );
    }

    let targetHospitalId = this.resolveTenantHospitalId(
      currentUser,
      dto.hospitalId,
    );

    // 1. Resolve Patient (must belong to the order's hospital; fails closed)
    const patient = await this.prisma.patient.findFirst({
      where: {
        OR: [{ id: dto.patientId }, { customId: dto.patientId }],
      },
    });

    if (!patient) {
      throw new NotFoundException(`Patient not found: ${dto.patientId}`);
    }
    if (!targetHospitalId && currentUser.role === 'super_admin') {
      targetHospitalId = patient.hospitalId || '';
    }
    if (!targetHospitalId) {
      throw new BadRequestException('Target hospitalId is required');
    }
    if (!patient.hospitalId || patient.hospitalId !== targetHospitalId) {
      throw new ForbiddenException(
        `Cross-tenant violation: Patient does not belong to the hospital of this lab order`,
      );
    }

    // 2. Resolve Doctor (must belong to the order's hospital; fails closed)
    let doctorId: string | null = null;
    let doctorName = 'Attending Physician';

    if (currentUser.role === 'doctor') {
      doctorId = currentUser.doctorId || currentUser.id;
      doctorName = currentUser.name || 'Dr. Physician';
      if (currentUser.doctorId) {
        const self = await this.prisma.doctor.findFirst({ where: { id: currentUser.doctorId } });
        if (self) {
          if (self.hospitalId !== targetHospitalId) {
            throw new ForbiddenException('Cross-tenant violation: Doctor does not belong to the hospital of this lab order');
          }
          doctorName = self.name || doctorName;
        }
      }
    } else if (dto.doctorId) {
      const doc = await this.prisma.doctor.findFirst({
        where: idOrCodeWhere(dto.doctorId, targetHospitalId),
      });
      if (!doc) {
        throw new NotFoundException(`Doctor not found: ${dto.doctorId}`);
      }
      if (!doc.hospitalId || doc.hospitalId !== targetHospitalId) {
        throw new ForbiddenException(
          'Cross-tenant violation: Doctor does not belong to the hospital of this lab order',
        );
      }
      doctorId = doc.id;
      doctorName = doc.name;
    }

    // 3. Tests and prices from this hospital's catalogue only
    const items = await this.resolveOrderTests(targetHospitalId, dto);

    const customId = `LAB-${Date.now().toString().slice(-6)}-${randomInt(100, 1000)}`;

    const testName =
      dto.testName ||
      (items.length > 0 ? items.map((t) => t.testName).join(', ') : 'General Diagnostic Profile');

    const testCategory =
      dto.testCategory ||
      items.find((t) => t.category)?.category ||
      'Hematology';

    const priority = dto.priority || 'Routine';
    const totalAmount = items.reduce((sum, t) => sum + t.price, 0);
    const hospitalId = targetHospitalId;

    return this.prisma.$transaction(async (tx) => {
      await this.prisma.applyTenantContext(tx, {
        role: currentUser?.role || 'super_admin',
        hospitalId,
      });
      const order = await tx.labOrder.create({
        data: {
          customId,
          hospitalId,
          patientId: patient.id,
          patientCustomId: patient.customId,
          patientName: `${patient.firstName} ${patient.lastName}`,
          doctorId,
          doctorName,
          orderDate: new Date().toISOString().slice(0, 10),
          status: 'Ordered',
          urgency: urgencyForPriority(priority),
          priority,
          testCategory,
          testName,
          notes: dto.clinicalNotes || dto.notes || null,
          totalAmount,
        },
      });

      if (items.length > 0) {
        for (const t of items) {
          await tx.labOrderItem.create({
            data: {
              labOrderId: order.id,
              labTestId: t.labTestId,
              testName: t.testName,
              testCode: t.testCode,
              specimenType: t.specimenType,
              price: t.price,
              status: 'Pending',
              instructions: t.instructions,
            },
          });
        }
      } else {
        await tx.labOrderItem.create({
          data: {
            labOrderId: order.id,
            testName,
            specimenType: 'Blood',
            price: 0,
            status: 'Pending',
          },
        });
      }

      this.logger.log(
        `[Laboratory] Created lab order ${order.id} (${customId}) for patient ${patient.id} in hospital ${hospitalId}`,
      );

      return tx.labOrder.findUnique({
        where: { id: order.id },
        include: {
          items: true,
          patient: true,
          doctor: true,
        },
      });
    });
  }

  private assertOrderTransition(from: string, to: string) {
    const problem = transitionProblem('lab order', LAB_ORDER_TRANSITIONS, LAB_ORDER_STATUSES, from, to);
    if (problem) throw new BadRequestException(problem);
  }

  /** Data written when an order moves to a status (who collected / verified it). */
  private orderStatusData(currentUser: any, order: any, status: string): Record<string, any> {
    const data: Record<string, any> = { status };
    if (status === 'Sample Collected' && !order.sampleCollectedAt) {
      const by = this.actorName(currentUser, 'Phlebotomist');
      data.sampleCollectedAt = new Date();
      // sampleCollectedBy is the field sample collection writes and the UI reads.
      data.sampleCollectedBy = by;
      data.collectedBy = by;
    } else if (status === 'Verified') {
      data.verifiedBy = this.actorName(currentUser, 'Pathologist');
    }
    return data;
  }

  /** Conditional on the status the order was read with, so concurrent moves cannot both apply. */
  private async applyOrderUpdate(order: any, data: Record<string, any>) {
    const res = await this.prisma.labOrder.updateMany({
      where: { id: order.id, status: order.status },
      data,
    });
    if (res.count !== 1) {
      throw new ConflictException('Laboratory order was changed by another user; reload and try again');
    }
  }

  async updateOrder(
    currentUser: any,
    id: string,
    dto: UpdateLabOrderDto,
  ): Promise<any> {
    const order = await this.getOrderById(currentUser, id);

    const data: Record<string, any> = {};
    // Urgency follows priority only when priority is actually being changed.
    if (dto.priority) {
      data.priority = dto.priority;
      data.urgency = urgencyForPriority(dto.priority);
    }
    const notes = dto.clinicalNotes ?? dto.notes;
    if (notes !== undefined) data.notes = notes;
    if (dto.status && dto.status !== order.status) {
      this.assertOrderTransition(order.status, dto.status);
      Object.assign(data, this.orderStatusData(currentUser, order, dto.status));
    }

    if (Object.keys(data).length > 0) {
      await this.applyOrderUpdate(order, data);
    }

    return this.prisma.labOrder.findUnique({
      where: { id: order.id },
      include: { items: true, patient: true, doctor: true },
    });
  }

  async updateOrderStatus(
    currentUser: any,
    id: string,
    dto: UpdateLabOrderStatusDto,
  ): Promise<any> {
    const order = await this.getOrderById(currentUser, id);

    this.assertOrderTransition(order.status, dto.status);

    const updateData: any = this.orderStatusData(currentUser, order, dto.status);
    if (dto.notes) updateData.notes = dto.notes;

    if (dto.status !== order.status || dto.notes) {
      await this.applyOrderUpdate(order, updateData);
    }

    return this.prisma.labOrder.findUnique({
      where: { id: order.id },
      include: { items: true, samples: true, results: true },
    });
  }

  // ============================================================
  // 4. SAMPLE COLLECTION MANAGEMENT
  // ============================================================

  async collectSample(
    currentUser: any,
    orderId: string,
    dto: CollectLabSampleDto,
  ): Promise<any> {
    const order = await this.getOrderById(currentUser, orderId);

    if (!LAB_SAMPLE_COLLECTABLE.includes(order.status)) {
      throw new BadRequestException(
        `A sample cannot be collected for a lab order that is ${order.status}`,
      );
    }

    const sampleCustomId = `SMP-${Date.now().toString().slice(-6)}-${randomInt(100, 1000)}`;
    const collectedAtInput = dto.collectedAt || dto.collectionTime;
    const collectedAt = collectedAtInput ? new Date(collectedAtInput) : new Date();
    if (Number.isNaN(collectedAt.getTime())) {
      throw new BadRequestException('collectedAt must be a valid date-time');
    }

    return this.prisma.$transaction(async (tx) => {
      await this.prisma.applyTenantContext(tx, {
        role: currentUser?.role || 'super_admin',
        hospitalId: order.hospitalId,
      });
      const sample = await tx.labSample.create({
        data: {
          customId: sampleCustomId,
          hospitalId: order.hospitalId,
          labOrderId: order.id,
          patientId: order.patientId,
          specimenType: dto.specimenType || dto.sampleType || 'Blood',
          sampleIdentifier:
            dto.sampleIdentifier || `BAR-${Date.now().toString().slice(-6)}`,
          collectionNotes: dto.collectionNotes || dto.notes || null,
          collectedBy: dto.collectorName || this.actorName(currentUser, 'Phlebotomist'),
          collectedAt,
          status: 'Collected',
        },
      });

      const res = await tx.labOrder.updateMany({
        where: { id: order.id, status: order.status },
        data: {
          status: 'Sample Collected',
          sampleCollectedAt: sample.collectedAt,
          sampleCollectedBy: sample.collectedBy,
          collectedBy: sample.collectedBy,
          sampleIdentifier: sample.sampleIdentifier,
          collectionNotes: sample.collectionNotes,
        },
      });
      if (res.count !== 1) {
        throw new ConflictException('Laboratory order was changed by another user; reload and try again');
      }

      const updatedOrder = await tx.labOrder.findUnique({
        where: { id: order.id },
        include: { items: true, samples: true },
      });

      return { sample, order: updatedOrder };
    });
  }

  async listSamples(currentUser: any, query: LaboratoryQueryDto): Promise<any> {
    const where = {
      AND: [
        this.hospitalWhere(currentUser, query.hospitalId),
        this.patientWhere(currentUser, query.patientId),
      ],
    };

    const samples = await this.prisma.labSample.findMany({
      where,
      orderBy: { collectedAt: 'desc' },
      include: { labOrder: true, patient: true },
    });

    return { data: samples };
  }

  async getSampleById(currentUser: any, id: string): Promise<any> {
    const sample = await this.prisma.labSample.findFirst({
      where: {
        OR: [{ id }, { customId: id }, { sampleIdentifier: id }],
        // Barcodes are not unique across hospitals: look in the caller's hospital.
        ...(currentUser?.role !== 'super_admin' && currentUser?.hospitalId
          ? { hospitalId: currentUser.hospitalId.toString() }
          : {}),
      },
      include: { labOrder: true, patient: true },
    });

    if (!sample) {
      throw new NotFoundException(`Sample not found: ${id}`);
    }

    this.assertSameHospital(currentUser, sample.hospitalId, 'Access denied: Sample belongs to another hospital');
    this.assertPatientOwns(currentUser, sample.patientId, 'Access denied: You do not have permission to access another patient sample');

    return sample;
  }

  // ============================================================
  // 5. LAB RESULTS MANAGEMENT
  // ============================================================

  async listResults(
    currentUser: any,
    query: LaboratoryQueryDto,
  ): Promise<{ data: any[]; pagination: any }> {
    const and: any[] = [
      this.hospitalWhere(currentUser, query.hospitalId),
      this.patientWhere(currentUser, query.patientId),
    ];
    if (query.doctorId) and.push({ doctorId: query.doctorId });
    if (query.status) and.push({ status: query.status });
    const where = { AND: and };

    const page = Math.max(Number(query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(query.limit) || 50, 1), 100);
    const skip = (page - 1) * limit;

    const [total, results] = await Promise.all([
      this.prisma.labResult.count({ where }),
      this.prisma.labResult.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          items: true,
          patient: true,
          doctor: true,
          labOrder: true,
        },
      }),
    ]);

    return {
      data: results,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async getResultById(currentUser: any, id: string): Promise<any> {
    const result = await this.prisma.labResult.findFirst({
      where: {
        OR: [{ id }, { customId: id }],
      },
      include: {
        items: true,
        patient: true,
        doctor: true,
        labOrder: true,
      },
    });

    if (!result) {
      throw new NotFoundException(`Laboratory result not found: ${id}`);
    }

    this.assertSameHospital(currentUser, result.hospitalId, 'Access denied: Laboratory result belongs to another hospital');
    this.assertPatientOwns(
      currentUser,
      result.patientId,
      'Access denied: You do not have permission to access another patient laboratory result',
    );

    return result;
  }

  /** Result parameter rows, plus the abnormal / critical summary they imply. */
  private resultItemsData(items: any[]) {
    let hasCritical = false;
    let anyAbnormal = false;
    const rows = items.map((it) => {
      if (it.isCritical) hasCritical = true;
      if (it.isAbnormal) anyAbnormal = true;
      return {
        parameter: (it.parameter || it.parameterName || 'Test Parameter').trim(),
        value: it.value.trim(),
        numericValue: it.numericValue !== undefined ? Number(it.numericValue) : null,
        unit: it.unit || '',
        referenceRange: it.referenceRange || '',
        isAbnormal: Boolean(it.isAbnormal),
        isCritical: Boolean(it.isCritical),
      };
    });
    return { rows, hasCritical, anyAbnormal };
  }

  async createResult(currentUser: any, dto: CreateLabResultDto): Promise<any> {
    const orderId = dto.orderId || dto.labOrderId;
    if (!orderId) {
      throw new BadRequestException('Order ID (orderId or labOrderId) is required');
    }
    const order = await this.getOrderById(currentUser, orderId);

    if (!LAB_RESULT_ENTERABLE.includes(order.status)) {
      throw new BadRequestException(
        order.status === 'Ordered' || order.status === 'Sample Pending'
          ? 'Collect the sample before entering results'
          : `Results cannot be entered for a lab order that is ${order.status}`,
      );
    }

    const customId = `RES-${Date.now().toString().slice(-6)}-${randomInt(100, 1000)}`;
    const { rows, hasCritical, anyAbnormal } = this.resultItemsData(dto.items || []);
    const derivedAbnormal = Boolean(dto.abnormalFlag && dto.abnormalFlag !== 'Normal') || anyAbnormal;
    const isAbnormal = typeof dto.isAbnormal === 'boolean' ? dto.isAbnormal : derivedAbnormal;
    const status = dto.status || 'Result Ready';

    return this.prisma.$transaction(async (tx) => {
      await this.prisma.applyTenantContext(tx, {
        role: currentUser?.role || 'super_admin',
        hospitalId: order.hospitalId,
      });
      const result = await tx.labResult.create({
        data: {
          customId,
          hospitalId: order.hospitalId,
          labOrderId: order.id,
          labTestId: dto.testId || null,
          patientId: order.patientId,
          patientName: order.patientName,
          doctorId: order.doctorId,
          doctorName: order.doctorName,
          enteredBy: this.actorName(currentUser, 'Technician'),
          testName: dto.testName || order.testName || 'Diagnostic Panel',
          resultValue: dto.resultValue || null,
          resultText: dto.resultText || null,
          unit: dto.unit || null,
          referenceRange: dto.referenceRange || null,
          abnormalFlag: dto.abnormalFlag || (isAbnormal ? 'Abnormal' : 'Normal'),
          isAbnormal,
          hasCriticalValues: hasCritical,
          resultDate: new Date().toISOString().slice(0, 10),
          status,
          notes: dto.findings || dto.notes || null,
          remarks: dto.technicianNotes || null,
          interpretation: dto.pathologistComments || null,
        },
      });

      for (const row of rows) {
        await tx.labResultItem.create({ data: { labResultId: result.id, ...row } });
      }

      if (status === 'Result Ready' && order.status !== 'Result Ready') {
        await tx.labOrder.update({
          where: { id: order.id },
          data: { status: 'Result Ready' },
        });
      }

      return tx.labResult.findUnique({
        where: { id: result.id },
        include: { items: true, patient: true, doctor: true, labOrder: true },
      });
    });
  }

  async updateResult(
    currentUser: any,
    id: string,
    dto: UpdateLabResultDto,
  ): Promise<any> {
    const result = await this.getResultById(currentUser, id);

    if (result.status === 'Cancelled') {
      throw new BadRequestException('A cancelled laboratory result cannot be modified');
    }

    // Finalized check: Once verified or finalized, only admins may correct, with a reason.
    const isSignedOff = result.status === 'Finalized' || result.status === 'Verified';
    if (isSignedOff) {
      const canAlter = ['super_admin', 'hospital_admin'].includes(currentUser.role);
      if (!canAlter) {
        throw new ForbiddenException(
          'Access denied: Finalized or verified laboratory results cannot be modified.',
        );
      }
      if (!dto.correctionReason?.trim()) {
        throw new BadRequestException(
          'correctionReason is required to correct a verified or finalized laboratory result',
        );
      }
    }

    const data: Record<string, any> = {};
    if (dto.resultValue !== undefined) data.resultValue = dto.resultValue;
    if (dto.resultText !== undefined) data.resultText = dto.resultText;
    if (dto.unit !== undefined) data.unit = dto.unit;
    if (dto.referenceRange !== undefined) data.referenceRange = dto.referenceRange;
    if (dto.abnormalFlag !== undefined) data.abnormalFlag = dto.abnormalFlag;
    const notes = dto.findings ?? dto.notes;
    if (notes !== undefined) data.notes = notes;
    const remarks = dto.remarks ?? dto.technicianNotes;
    if (remarks !== undefined) data.remarks = remarks;
    if (dto.pathologistComments !== undefined) data.interpretation = dto.pathologistComments;

    let itemRows: any[] | null = null;
    let anyAbnormal = false;
    if (dto.items) {
      const built = this.resultItemsData(dto.items);
      itemRows = built.rows;
      anyAbnormal = built.anyAbnormal;
      data.hasCriticalValues = built.hasCritical;
    }

    // isAbnormal: explicit value, else derived from whatever changed (flag and/or items).
    if (typeof dto.isAbnormal === 'boolean') {
      data.isAbnormal = dto.isAbnormal;
    } else if (dto.abnormalFlag !== undefined || itemRows) {
      const flag = dto.abnormalFlag ?? result.abnormalFlag;
      data.isAbnormal = Boolean(flag && flag !== 'Normal') || anyAbnormal;
    }

    if (isSignedOff) {
      const entry = `[Corrected by ${this.actorName(currentUser, 'admin')} on ${new Date().toISOString()}: ${dto.correctionReason!.trim()}]`;
      const base = data.remarks !== undefined ? data.remarks : result.remarks;
      data.remarks = base ? `${base}\n${entry}` : entry;
    }

    return this.prisma.$transaction(async (tx) => {
      await this.prisma.applyTenantContext(tx, {
        role: currentUser?.role || 'super_admin',
        hospitalId: result.hospitalId,
      });
      if (itemRows) {
        await tx.labResultItem.deleteMany({ where: { labResultId: result.id } });
        for (const row of itemRows) {
          await tx.labResultItem.create({ data: { labResultId: result.id, ...row } });
        }
      }
      return tx.labResult.update({
        where: { id: result.id },
        data,
        include: { items: true },
      });
    });
  }

  async updateResultStatus(
    currentUser: any,
    id: string,
    dto: UpdateLabResultStatusDto,
  ): Promise<any> {
    const result = await this.getResultById(currentUser, id);

    const problem = transitionProblem('lab result', LAB_RESULT_TRANSITIONS, LAB_RESULT_STATUSES, result.status, dto.status);
    if (problem) throw new BadRequestException(problem);

    const updateData: any = { status: dto.status };
    const actor = this.actorName(currentUser, 'Chief Pathologist');

    // Remarks are appended with who and when, never replacing the technician's remarks.
    const note = (dto.remarks ?? dto.notes)?.trim();
    if (note) {
      const entry = `[${dto.status} by ${actor} on ${new Date().toISOString()}] ${note}`;
      updateData.remarks = result.remarks ? `${result.remarks}\n${entry}` : entry;
    }

    if (dto.status === result.status && !note) {
      return result;
    }

    if (dto.status === 'Reviewed') {
      updateData.reviewedBy = actor;
      updateData.reviewedAt = new Date();
    } else if (dto.status === 'Verified') {
      updateData.verifiedBy = actor;
      updateData.verifiedById = currentUser?.id || null;
      updateData.verifiedAt = new Date();
    } else if (dto.status === 'Finalized') {
      updateData.reviewedBy = result.reviewedBy || actor;
      updateData.reviewedAt = result.reviewedAt || new Date();
    }

    return this.prisma.$transaction(async (tx) => {
      await this.prisma.applyTenantContext(tx, {
        role: currentUser?.role || 'super_admin',
        hospitalId: result.hospitalId,
      });
      const res = await tx.labResult.updateMany({
        where: { id: result.id, status: result.status },
        data: updateData,
      });
      if (res.count !== 1) {
        throw new ConflictException('Laboratory result was changed by another user; reload and try again');
      }

      if (
        (dto.status === 'Verified' || dto.status === 'Finalized') &&
        result.labOrder?.status !== 'Verified' &&
        result.labOrder?.status !== 'Cancelled'
      ) {
        await tx.labOrder.update({
          where: { id: result.labOrderId },
          data: {
            status: 'Verified',
            verifiedBy: updateData.verifiedBy || actor,
          },
        });
      }

      return tx.labResult.findUnique({ where: { id: result.id }, include: { items: true } });
    });
  }

  // ============================================================
  // 6. DASHBOARD & SUMMARY METRICS
  // ============================================================

  async getDashboardMetrics(currentUser: any): Promise<any> {
    const where: any = this.hospitalWhere(currentUser);
    // Patients only get figures about their own orders and results.
    const own: any = { ...where, ...this.patientWhere(currentUser) };
    const ownMatchesNone = own.id !== undefined;
    const scoped = (extra: any) => (ownMatchesNone ? MATCH_NONE : { ...own, ...extra });

    const [
      totalOrders,
      pendingSamples,
      samplesCollected,
      inAnalysis,
      completedOrders,
      verifiedOrders,
      abnormalResults,
      totalCatalogTests,
    ] = await Promise.all([
      this.prisma.labOrder.count({ where: scoped({}) }),
      this.prisma.labOrder.count({ where: scoped({ status: 'Ordered' }) }),
      this.prisma.labOrder.count({
        where: scoped({ status: 'Sample Collected' }),
      }),
      this.prisma.labOrder.count({
        where: scoped({ status: { in: ['In Analysis', 'Processing'] } }),
      }),
      this.prisma.labOrder.count({
        where: scoped({ status: { in: ['Completed', 'Result Ready'] } }),
      }),
      this.prisma.labOrder.count({
        where: scoped({ status: 'Verified' }),
      }),
      this.prisma.labResult.count({
        where: scoped({ isAbnormal: true }),
      }),
      this.prisma.labTest.count({
        where: where.id !== undefined ? MATCH_NONE : { ...where, isActive: true, isArchived: false },
      }),
    ]);

    return {
      totalOrders,
      pendingSamples,
      samplesCollected,
      inAnalysis,
      completedOrders,
      verifiedOrders,
      abnormalResults,
      totalCatalogTests,
    };
  }
}
