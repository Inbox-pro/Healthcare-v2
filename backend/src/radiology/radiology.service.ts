import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomInt } from 'crypto';
import { PrismaService } from '../database/prisma.service';
import { OwnershipService } from '../rbac/services/ownership.service';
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
import { assertSameHospital, codeLookupHospital, idOrCodeWhere } from '../common/utils/tenant-scope.util';

/** A where-clause that matches nothing (used when a scope resolves to no identity). */
const MATCH_NONE = { id: { in: [] as string[] } };

@Injectable()
export class RadiologyService {
  private readonly logger = new Logger(RadiologyService.name);

  constructor(
    private readonly ownershipService: OwnershipService,
    private readonly prisma: PrismaService,
  ) {}

  // =========================================================================
  // UTILITIES & FORMATTING
  // =========================================================================

  private generateCustomId(prefix: string): string {
    const timestamp = Date.now().toString().slice(-6);
    const random = randomInt(100, 1000);
    return `${prefix}-${timestamp}-${random}`;
  }

  private actorName(currentUser: any): string {
    return currentUser.name || currentUser.username || currentUser.id;
  }

  /** `_id` alias plus the legacy field names the frontend reads. */
  private formatTest(t: any): any {
    if (!t) return null;
    return {
      ...t,
      _id: t.id,
      preparationInstructions: t.preparationNotes,
    };
  }

  private formatOrder(o: any): any {
    if (!o) return null;
    const { patient, imagingTest, ...rest } = o;
    return {
      ...rest,
      _id: o.id,
      patientCustomId: patient?.customId,
      priority: o.urgency,
      tests: Array.isArray(o.tests) ? o.tests : [],
    };
  }

  private formatReport(r: any): any {
    if (!r) return null;
    const { patient, radiologyOrder, ...rest } = r;
    return {
      ...rest,
      _id: r.id,
      orderId: r.radiologyOrderId,
      imagingOrderId: r.radiologyOrderId,
      patientCustomId: patient?.customId || radiologyOrder?.patient?.customId,
      patientName: radiologyOrder?.patientName || (patient ? `${patient.firstName} ${patient.lastName}`.trim() : undefined),
      doctorCustomId: radiologyOrder?.doctorCustomId,
      doctorName: radiologyOrder?.doctorName,
    };
  }

  private static readonly ORDER_INCLUDE = { patient: true } as const;
  private static readonly REPORT_INCLUDE = { patient: true, radiologyOrder: { include: { patient: true } } } as const;

  /**
   * Throws Forbidden when a non-super-admin touches a record from another hospital. Fails
   * closed: a caller without a hospital is refused, and so is a record without one, except
   * that `allowShared` lets a caller read shared-catalogue imaging tests (hospitalId null).
   */
  private assertSameHospital(
    currentUser: any,
    recordHospitalId: string | null | undefined,
    message: string,
    options: { allowShared?: boolean } = {},
  ) {
    if (currentUser.role === 'super_admin') return;
    if (options.allowShared && !recordHospitalId && currentUser.hospitalId) return;
    assertSameHospital(currentUser, recordHospitalId, message);
  }

  /** Throws when a non-super-admin caller has no hospital (list and create endpoints). */
  private requireCallerHospital(currentUser: any): void {
    if (currentUser.role !== 'super_admin' && !currentUser.hospitalId) {
      throw new ForbiddenException('Access denied: Your account is not assigned to a hospital');
    }
  }

  private async findTestOrThrow(currentUser: any, id: string): Promise<any> {
    // Codes are unique per hospital, so a code lookup is limited to the caller's hospital.
    const where: any = { OR: [{ id }, { customId: id }, { code: id }] };
    this.requireCallerHospital(currentUser);
    if (currentUser.role !== 'super_admin') {
      where.AND = [{ OR: [{ id }, { customId: id }, { hospitalId: currentUser.hospitalId.toString() }] }];
    }
    const test = await this.prisma.imagingTest.findFirst({ where });
    if (!test) {
      throw new NotFoundException('Imaging test not found');
    }
    return test;
  }

  private async findOrderOrThrow(id: string): Promise<any> {
    const order = await this.prisma.radiologyOrder.findFirst({
      where: { OR: [{ id }, { customId: id }] },
      include: RadiologyService.ORDER_INCLUDE,
    });
    if (!order) {
      throw new NotFoundException('Imaging order not found');
    }
    return order;
  }

  /** Finds a report by its id, its customId, or the id of its order. */
  private async findReportOrThrow(id: string): Promise<any> {
    const report = await this.prisma.radiologyReport.findFirst({
      where: { OR: [{ id }, { customId: id }, { radiologyOrderId: id }] },
      include: RadiologyService.REPORT_INCLUDE,
    });
    if (!report) {
      throw new NotFoundException('Imaging report not found');
    }
    return report;
  }

  /** Returns the order's test line items with every status set to `status`. */
  private withTestStatus(order: any, status: string, onlyFrom?: string): any[] {
    const tests = Array.isArray(order.tests) ? order.tests : [];
    return tests.map((t: any) => (onlyFrom && t.status !== onlyFrom ? t : { ...t, status }));
  }

  private paginate(query: { page?: number; limit?: number }) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    return { page, limit, skip: (page - 1) * limit };
  }

  private pagination(page: number, limit: number, total: number) {
    return { page, limit, total, totalPages: Math.ceil(total / limit) || 1 };
  }

  /** Patient OWN / doctor ASSIGNED scope clauses shared by the order and report lists. */
  private scopeClauses(
    currentUser: any,
    query: RadiologyQueryDto,
    messages: { patient: string; doctor: string },
    includeRadiologist: boolean,
  ): any[] {
    const and: any[] = [];

    if (currentUser.role === 'patient') {
      const patientId = currentUser.patientId ? currentUser.patientId.toString() : '';
      const patientCode = currentUser.patientCode || '';
      if (query.patientId && query.patientId !== patientId && query.patientId !== patientCode) {
        throw new ForbiddenException(messages.patient);
      }
      const or: any[] = [];
      if (patientId) or.push({ patientId });
      if (patientCode) or.push({ patient: { customId: patientCode } });
      and.push(or.length > 0 ? { OR: or } : MATCH_NONE);
    } else if (query.patientId) {
      and.push({ OR: [{ patientId: query.patientId }, { patient: { customId: query.patientId } }] });
    }

    if (currentUser.role === 'doctor') {
      const doctorId = currentUser.doctorId ? currentUser.doctorId.toString() : '';
      const doctorCode = currentUser.doctorCode || '';
      if (query.doctorId && query.doctorId !== doctorId && query.doctorId !== doctorCode) {
        throw new ForbiddenException(messages.doctor);
      }
      const or: any[] = [];
      if (doctorId) {
        or.push({ doctorId });
        if (includeRadiologist) or.push({ radiologistId: doctorId });
      }
      if (doctorCode) {
        or.push(includeRadiologist ? { radiologyOrder: { doctorCustomId: doctorCode } } : { doctorCustomId: doctorCode });
      }
      and.push(or.length > 0 ? { OR: or } : MATCH_NONE);
    } else if (query.doctorId) {
      and.push({ doctorId: query.doctorId });
    }

    // Fails closed: a caller without a hospital is refused, not shown every hospital's records.
    this.requireCallerHospital(currentUser);
    if (currentUser.role !== 'super_admin') {
      and.push({ hospitalId: currentUser.hospitalId.toString() });
    }

    return and;
  }

  // =========================================================================
  // 1. IMAGING TEST CATALOG
  // =========================================================================

  async listTests(currentUser: any, query: RadiologyQueryDto): Promise<any> {
    const where: any = {};

    this.requireCallerHospital(currentUser);
    if (currentUser.role !== 'super_admin') {
      where.hospitalId = currentUser.hospitalId.toString();
    }

    where.isArchived = query.isArchived !== undefined ? query.isArchived : false;
    if (query.isActive !== undefined) where.isActive = query.isActive;
    if (query.category) where.category = query.category;
    if (query.modality) where.modality = query.modality;
    if (query.bodyPart) where.bodyPart = query.bodyPart;

    if (query.search && query.search.trim().length > 0) {
      const contains = { contains: query.search.trim(), mode: 'insensitive' };
      where.OR = [
        { name: contains },
        { code: contains },
        { customId: contains },
        { bodyPart: contains },
        { category: contains },
      ];
    }

    const { page, limit, skip } = this.paginate(query);

    const [data, total] = await Promise.all([
      this.prisma.imagingTest.findMany({ where, orderBy: { name: 'asc' }, skip, take: limit }),
      this.prisma.imagingTest.count({ where }),
    ]);

    return {
      data: data.map((d: any) => this.formatTest(d)),
      pagination: this.pagination(page, limit, total),
    };
  }

  async getTestById(currentUser: any, id: string): Promise<any> {
    const test = await this.findTestOrThrow(currentUser, id);
    this.assertSameHospital(currentUser, test.hospitalId, 'Access denied: Cannot access imaging test from another hospital', {
      allowShared: true,
    });
    return this.formatTest(test);
  }

  async createTest(currentUser: any, dto: CreateImagingTestDto): Promise<any> {
    const allowedRoles = ['super_admin', 'hospital_admin'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to create imaging tests in catalog`,
      );
    }

    // A super admin without a hospital creates a global (hospital-less) catalog entry.
    const hospitalId: string | null = currentUser.hospitalId ? currentUser.hospitalId.toString() : null;
    if (!hospitalId && currentUser.role !== 'super_admin') {
      throw new BadRequestException('Hospital ID is required to create an imaging test');
    }

    if (dto.price !== undefined && dto.price < 0) {
      throw new BadRequestException('Imaging test price cannot be negative');
    }

    const upperCode = dto.code.trim().toUpperCase();
    const existingCode = await this.prisma.imagingTest.findFirst({ where: { hospitalId, code: upperCode } });
    if (existingCode) {
      throw new ConflictException(
        `Imaging test with code '${upperCode}' already exists in this hospital`,
      );
    }

    const saved = await this.prisma.imagingTest.create({
      data: {
        customId: this.generateCustomId('IMG-TST'),
        hospitalId,
        name: dto.name,
        code: upperCode,
        modality: dto.modality,
        bodyPart: dto.bodyPart,
        category: dto.category,
        description: dto.description,
        preparationNotes: dto.preparationInstructions,
        contraindications: dto.contraindications,
        turnaroundTime: dto.turnaroundTime,
        price: dto.price ?? 0,
        isActive: dto.isActive !== false,
        isArchived: false,
        createdBy: this.actorName(currentUser),
        updatedBy: this.actorName(currentUser),
      },
    });

    this.logger.log(
      `[Audit-Prep] Imaging test created: ${saved.id} (${upperCode}) by actor ${currentUser.id}`,
    );
    return this.formatTest(saved);
  }

  async updateTest(currentUser: any, id: string, dto: UpdateImagingTestDto): Promise<any> {
    const allowedRoles = ['super_admin', 'hospital_admin'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to edit imaging tests`,
      );
    }

    const test = await this.findTestOrThrow(currentUser, id);
    this.assertSameHospital(currentUser, test.hospitalId, 'Access denied: Cannot edit imaging test from another hospital');

    if (dto.price !== undefined && dto.price < 0) {
      throw new BadRequestException('Imaging test price cannot be negative');
    }

    const data: any = { updatedBy: this.actorName(currentUser) };

    if (dto.code && dto.code.trim().toUpperCase() !== test.code) {
      const newUpperCode = dto.code.trim().toUpperCase();
      const existingCode = await this.prisma.imagingTest.findFirst({
        where: { hospitalId: test.hospitalId, code: newUpperCode, id: { not: test.id } },
      });
      if (existingCode) {
        throw new ConflictException(
          `Imaging test with code '${newUpperCode}' already exists in this hospital`,
        );
      }
      data.code = newUpperCode;
    }

    if (dto.name !== undefined) data.name = dto.name;
    if (dto.modality !== undefined) data.modality = dto.modality;
    if (dto.category !== undefined) data.category = dto.category;
    if (dto.bodyPart !== undefined) data.bodyPart = dto.bodyPart;
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.preparationInstructions !== undefined) data.preparationNotes = dto.preparationInstructions;
    if (dto.contraindications !== undefined) data.contraindications = dto.contraindications;
    if (dto.turnaroundTime !== undefined) data.turnaroundTime = dto.turnaroundTime;
    if (dto.price !== undefined) data.price = dto.price;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;
    if (dto.isArchived !== undefined) data.isArchived = dto.isArchived;

    const saved = await this.prisma.imagingTest.update({ where: { id: test.id }, data });
    return this.formatTest(saved);
  }

  async deleteTest(currentUser: any, id: string): Promise<any> {
    const allowedRoles = ['super_admin', 'hospital_admin'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to archive imaging tests`,
      );
    }

    const test = await this.findTestOrThrow(currentUser, id);
    this.assertSameHospital(currentUser, test.hospitalId, 'Access denied: Cannot archive imaging test from another hospital');

    const saved = await this.prisma.imagingTest.update({
      where: { id: test.id },
      data: { isArchived: true, isActive: false, updatedBy: this.actorName(currentUser) },
    });

    this.logger.log(
      `[Audit-Prep] Imaging test archived: ${saved.id} (${saved.code}) by actor ${currentUser.id}`,
    );

    return {
      success: true,
      message: 'Imaging test safely archived and deactivated',
      test: this.formatTest(saved),
    };
  }

  // =========================================================================
  // 2. IMAGING ORDERS
  // =========================================================================

  async listOrders(currentUser: any, query: RadiologyQueryDto): Promise<any> {
    const and = this.scopeClauses(
      currentUser,
      query,
      {
        patient: 'Access denied: You do not have permission to query imaging orders of another patient',
        doctor: 'Access denied: Cannot query imaging orders assigned to another doctor',
      },
      false,
    );

    if (query.status) and.push({ status: query.status });
    if (query.priority) and.push({ urgency: query.priority });
    if (query.modality) and.push({ modality: query.modality });

    if (query.dateFrom || query.dateTo) {
      const range: any = {};
      if (query.dateFrom) range.gte = query.dateFrom;
      if (query.dateTo) range.lte = query.dateTo;
      and.push({ orderDate: range });
    }

    // Search narrows the scoped result; it is ANDed so it can never widen a patient/doctor scope.
    if (query.search && query.search.trim().length > 0) {
      const contains = { contains: query.search.trim(), mode: 'insensitive' };
      and.push({
        OR: [
          { customId: contains },
          { patientName: contains },
          { doctorName: contains },
          { bodyPart: contains },
          { clinicalIndication: contains },
        ],
      });
    }

    const { page, limit, skip } = this.paginate(query);
    const where = and.length > 0 ? { AND: and } : {};

    const [data, total] = await Promise.all([
      this.prisma.radiologyOrder.findMany({
        where,
        include: RadiologyService.ORDER_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.radiologyOrder.count({ where }),
    ]);

    return {
      data: data.map((d: any) => this.formatOrder(d)),
      pagination: this.pagination(page, limit, total),
    };
  }

  async getOrderById(currentUser: any, id: string): Promise<any> {
    const order = await this.findOrderOrThrow(id);

    // Patient OWN scope check
    if (currentUser.role === 'patient') {
      const userPatientId = currentUser.patientId ? currentUser.patientId.toString() : '';
      const userPatientCode = (currentUser.patientCode || '').toLowerCase();
      const orderPatientCode = (order.patient?.customId || '').toLowerCase();
      const isOwner =
        (userPatientId !== '' && order.patientId === userPatientId) ||
        (userPatientCode !== '' && orderPatientCode === userPatientCode);
      if (!isOwner) {
        throw new ForbiddenException(
          'Access denied: You do not have permission to access imaging orders of another patient',
        );
      }
    }

    // Doctor ASSIGNED scope check
    if (currentUser.role === 'doctor') {
      const dId = currentUser.doctorId ? currentUser.doctorId.toString() : '';
      const dCode = (currentUser.doctorCode || '').toLowerCase();
      const ordDCode = (order.doctorCustomId || '').toLowerCase();
      const isAssigned =
        (dCode !== '' && ordDCode === dCode) ||
        (dId !== '' && order.doctorId === dId);
      if (!isAssigned) {
        throw new ForbiddenException(
          'Access denied: You can only view imaging orders assigned to your clinical care',
        );
      }
    }

    this.assertSameHospital(currentUser, order.hospitalId, 'Access denied: Cannot access imaging order from another hospital');

    return this.formatOrder(order);
  }

  async createOrder(currentUser: any, dto: CreateImagingOrderDto): Promise<any> {
    // 1. RBAC authorization
    const allowedRoles = ['super_admin', 'hospital_admin', 'doctor'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to author imaging orders`,
      );
    }

    // Fails closed: staff without a hospital cannot create orders. Super Admin without a
    // hospital files the order under the doctor's hospital (below).
    this.requireCallerHospital(currentUser);
    const targetHospitalId: string | undefined = currentUser.hospitalId
      ? currentUser.hospitalId.toString()
      : undefined;

    // 2. Doctor Identity Resolution
    let doctor: any = null;
    if (currentUser.role === 'doctor') {
      if (currentUser.doctorId) {
        doctor = await this.prisma.doctor.findFirst({ where: { id: currentUser.doctorId.toString() } });
      }
      if (!doctor && currentUser.doctorCode) {
        // Doctor codes repeat across hospitals: match the code in the doctor's own hospital.
        doctor = await this.prisma.doctor.findFirst({
          where: { customId: currentUser.doctorCode, hospitalId: codeLookupHospital(currentUser) ?? undefined },
        });
      }
      if (dto.doctorId && doctor) {
        const dtoDocId = dto.doctorId.toString();
        if (doctor.id !== dtoDocId && doctor.customId !== dtoDocId) {
          throw new ForbiddenException(
            'Doctor cannot author imaging orders on behalf of another doctor',
          );
        }
      }
    } else if (dto.doctorId) {
      doctor = await this.prisma.doctor.findFirst({
        where: idOrCodeWhere(dto.doctorId, targetHospitalId),
      });
    }

    if (!doctor) {
      throw new NotFoundException('Doctor not found');
    }

    if (targetHospitalId && doctor.hospitalId && doctor.hospitalId !== targetHospitalId) {
      throw new ForbiddenException('Doctor belongs to a different hospital facility');
    }

    if (doctor.status === 'Inactive') {
      throw new BadRequestException('Cannot assign imaging order to an inactive doctor');
    }

    // 3. Patient Identity Resolution
    const patient = await this.prisma.patient.findFirst({
      where: { OR: [{ id: dto.patientId }, { customId: dto.patientId }] },
    });
    if (!patient) {
      throw new NotFoundException('Patient not found');
    }

    if (targetHospitalId && patient.hospitalId && patient.hospitalId !== targetHospitalId) {
      throw new ForbiddenException('Patient belongs to a different hospital facility');
    }

    if (patient.isActive === false) {
      throw new BadRequestException('Cannot create imaging order for an inactive patient');
    }

    // 4. Appointment Link Validation (if supplied)
    let linkedAppointmentId: string | undefined;
    if (dto.appointmentId) {
      const appointment = await this.prisma.appointment.findFirst({
        where: { OR: [{ id: dto.appointmentId }, { customId: dto.appointmentId }] },
      });
      if (!appointment) {
        throw new NotFoundException('Referenced appointment not found');
      }
      if (targetHospitalId && appointment.hospitalId && appointment.hospitalId !== targetHospitalId) {
        throw new ForbiddenException('Appointment belongs to a different hospital facility');
      }
      if (appointment.patientId !== patient.id) {
        throw new BadRequestException('Appointment does not belong to the specified patient');
      }
      if (appointment.doctorId !== doctor.id) {
        throw new BadRequestException('Appointment is not assigned to the ordering doctor');
      }
      linkedAppointmentId = appointment.id;
    }

    // 5. Consultation Link Validation (if supplied)
    let linkedConsultationId: string | undefined;
    if (dto.consultationId) {
      const consultation = await this.prisma.consultation.findFirst({
        where: { OR: [{ id: dto.consultationId }, { customId: dto.consultationId }] },
      });
      if (!consultation) {
        throw new NotFoundException('Referenced consultation not found');
      }
      if (targetHospitalId && consultation.hospitalId && consultation.hospitalId !== targetHospitalId) {
        throw new ForbiddenException('Consultation belongs to a different hospital facility');
      }
      if (consultation.status === 'Cancelled') {
        throw new BadRequestException('Cannot order imaging for a cancelled consultation');
      }
      if (consultation.patientId !== patient.id) {
        throw new BadRequestException('Consultation does not belong to the specified patient');
      }
      if (consultation.doctorId !== doctor.id) {
        throw new BadRequestException('Consultation was not conducted by the ordering doctor');
      }
      linkedConsultationId = consultation.id;
    }

    const orderHospitalId = targetHospitalId || doctor.hospitalId || undefined;

    // 6. Test Items Validation & Snapshot Preservation
    const resolvedTestItems: any[] = [];
    let primaryModality: string = dto.modality || 'X-Ray';
    let primaryBodyPart = dto.bodyPart || 'Chest';
    let primaryCatalogTestId: string | undefined;

    const canPriceAdHocTests = ['hospital_admin', 'super_admin'].includes(currentUser.role);
    if (dto.tests && Array.isArray(dto.tests) && dto.tests.length > 0) {
      for (const item of dto.tests) {
        let catalogTest: any = null;
        if (item.testId) {
          catalogTest = await this.prisma.imagingTest.findFirst({
            where: { OR: [{ id: item.testId }, { customId: item.testId }, { code: item.testId }] },
          });
        } else if (item.testCode) {
          // Prefer the ordering hospital's own catalog entry for a code.
          catalogTest = await this.prisma.imagingTest.findFirst({
            where: {
              code: item.testCode.toUpperCase(),
              ...(orderHospitalId ? { OR: [{ hospitalId: orderHospitalId }, { hospitalId: null }] } : {}),
            },
          });
        }

        if (catalogTest) {
          if (targetHospitalId && catalogTest.hospitalId && catalogTest.hospitalId !== targetHospitalId) {
            throw new ForbiddenException(
              `Imaging test '${catalogTest.name}' belongs to another hospital facility`,
            );
          }
          if (catalogTest.isArchived || catalogTest.isActive === false) {
            throw new BadRequestException(
              `Imaging test '${catalogTest.name}' is archived or inactive`,
            );
          }

          primaryModality = catalogTest.modality || primaryModality;
          primaryBodyPart = catalogTest.bodyPart || primaryBodyPart;
          primaryCatalogTestId = primaryCatalogTestId || catalogTest.id;

          resolvedTestItems.push({
            testId: catalogTest.id,
            testCustomId: catalogTest.customId,
            testName: catalogTest.name,
            testCode: catalogTest.code,
            modality: catalogTest.modality,
            bodyPart: catalogTest.bodyPart,
            // Always the catalogue price: the client cannot set the price of a catalogue test.
            price: Number(catalogTest.price) || 0,
            preparationInstructions: item.preparationInstructions || catalogTest.preparationNotes,
            status: 'Ordered',
          });
        } else {
          resolvedTestItems.push({
            testName: item.testName,
            testCode: item.testCode,
            modality: item.modality || primaryModality,
            bodyPart: item.bodyPart || primaryBodyPart,
            // A test outside the catalogue has no list price. Only an administrator, who also
            // sets catalogue prices, may price it; a doctor's order is recorded at 0 for billing
            // to price.
            price: canPriceAdHocTests ? Math.max(0, Number(item.price) || 0) : 0,
            preparationInstructions: item.preparationInstructions || '',
            status: 'Ordered',
          });
        }
      }
    } else {
      resolvedTestItems.push({
        testName: `${primaryModality} ${primaryBodyPart}`,
        modality: primaryModality,
        bodyPart: primaryBodyPart,
        price: 0,
        status: 'Ordered',
      });
    }

    const customId = this.generateCustomId('IMG-ORD');
    const todayStr = dto.orderDate || new Date().toISOString().split('T')[0];
    const totalAmount = resolvedTestItems.reduce((sum, t) => sum + (Number(t.price) || 0), 0);

    const saved = await this.prisma.radiologyOrder.create({
      data: {
        customId,
        hospitalId: orderHospitalId,
        patientId: patient.id,
        patientName: `${patient.firstName} ${patient.lastName}`.trim(),
        doctorId: doctor.id,
        doctorCustomId: doctor.customId,
        doctorName: doctor.name ? (doctor.name.startsWith('Dr.') ? doctor.name : `Dr. ${doctor.name}`) : 'Doctor',
        imagingTestId: primaryCatalogTestId,
        testName: resolvedTestItems[0]?.testName,
        appointmentId: linkedAppointmentId,
        consultationId: linkedConsultationId,
        modality: primaryModality,
        bodyPart: primaryBodyPart,
        tests: resolvedTestItems,
        orderDate: todayStr,
        status: 'Ordered',
        urgency: dto.priority || 'Routine',
        clinicalIndication: dto.clinicalIndication || '',
        clinicalNotes: dto.clinicalNotes || '',
        scheduledDate: dto.scheduledDate,
        scheduledTime: dto.scheduledTime,
        totalAmount,
        orderedBy: this.actorName(currentUser),
      },
      include: RadiologyService.ORDER_INCLUDE,
    });

    this.logger.log(
      `[Audit-Prep] Imaging order created: ${saved.id} (${customId}) by actor ${currentUser.id}`,
    );
    return this.formatOrder(saved);
  }

  async updateOrder(currentUser: any, id: string, dto: UpdateImagingOrderDto): Promise<any> {
    const allowedRoles = ['super_admin', 'hospital_admin', 'doctor'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to edit imaging orders`,
      );
    }

    const order = await this.findOrderOrThrow(id);
    this.assertSameHospital(currentUser, order.hospitalId, 'Access denied: Cannot edit imaging order from another hospital');

    if (order.status === 'Reviewed' || order.status === 'Cancelled') {
      throw new BadRequestException(
        `Cannot edit imaging order in terminal status '${order.status}'`,
      );
    }

    const data: any = {};
    if (dto.priority !== undefined) data.urgency = dto.priority;
    if (dto.clinicalIndication !== undefined) data.clinicalIndication = dto.clinicalIndication;
    if (dto.clinicalNotes !== undefined) data.clinicalNotes = dto.clinicalNotes;
    if (dto.scheduledDate !== undefined) data.scheduledDate = dto.scheduledDate;
    if (dto.scheduledTime !== undefined) data.scheduledTime = dto.scheduledTime;

    const saved = await this.prisma.radiologyOrder.update({
      where: { id: order.id },
      data,
      include: RadiologyService.ORDER_INCLUDE,
    });
    return this.formatOrder(saved);
  }

  async updateOrderStatus(
    currentUser: any,
    id: string,
    dto: UpdateImagingOrderStatusDto,
  ): Promise<any> {
    const allowedRoles = ['super_admin', 'hospital_admin', 'doctor'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to change imaging order status`,
      );
    }

    const order = await this.findOrderOrThrow(id);
    this.assertSameHospital(currentUser, order.hospitalId, 'Access denied: Cannot update imaging order from another hospital');

    if (order.status === 'Cancelled' && dto.status !== 'Cancelled') {
      throw new BadRequestException('Cannot change status of a Cancelled imaging order');
    }

    if (order.status === 'Reviewed' && dto.status !== 'Reviewed') {
      throw new BadRequestException('Cannot change status of a Reviewed imaging order');
    }

    const saved = await this.prisma.radiologyOrder.update({
      where: { id: order.id },
      data: { status: dto.status },
      include: RadiologyService.ORDER_INCLUDE,
    });

    this.logger.log(
      `[Audit-Prep] Imaging order ${saved.id} status transitioned to '${dto.status}' by actor ${currentUser.id}`,
    );

    return this.formatOrder(saved);
  }

  // =========================================================================
  // 3. SCHEDULING & PROCEDURE EXECUTION
  // =========================================================================

  async scheduleOrder(
    currentUser: any,
    id: string,
    dto: ScheduleImagingOrderDto,
  ): Promise<any> {
    const allowedRoles = ['nurse', 'doctor', 'hospital_admin', 'super_admin'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to schedule imaging orders`,
      );
    }

    const order = await this.findOrderOrThrow(id);
    this.assertSameHospital(currentUser, order.hospitalId, 'Access denied: Cannot schedule imaging order from another hospital');

    if (order.status === 'Cancelled' || order.status === 'Reviewed') {
      throw new BadRequestException(
        `Cannot schedule imaging order in terminal status '${order.status}'`,
      );
    }

    const saved = await this.prisma.radiologyOrder.update({
      where: { id: order.id },
      data: {
        scheduledDate: dto.scheduledDate,
        scheduledTime: dto.scheduledTime,
        scheduledBy: this.actorName(currentUser),
        scheduledAt: new Date().toISOString(),
        status: 'Scheduled',
        tests: this.withTestStatus(order, 'Scheduled', 'Ordered'),
      },
      include: RadiologyService.ORDER_INCLUDE,
    });

    this.logger.log(
      `[Audit-Prep] Imaging order ${saved.id} scheduled for ${dto.scheduledDate} ${dto.scheduledTime} by actor ${currentUser.id}`,
    );

    return this.formatOrder(saved);
  }

  async startProcedure(
    currentUser: any,
    id: string,
    dto: StartImagingProcedureDto,
  ): Promise<any> {
    const allowedRoles = ['nurse', 'doctor', 'hospital_admin', 'super_admin'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to execute imaging procedures`,
      );
    }

    const order = await this.findOrderOrThrow(id);
    this.assertSameHospital(
      currentUser,
      order.hospitalId,
      'Access denied: Cannot start imaging procedure for order from another hospital',
    );

    if (order.status === 'Cancelled' || order.status === 'Reviewed') {
      throw new BadRequestException(
        `Cannot start procedure for order in terminal status '${order.status}'`,
      );
    }

    const data: any = {
      startedAt: dto.startedAt || new Date().toISOString(),
      performedBy: dto.performedBy || this.actorName(currentUser),
      status: 'In Progress',
      tests: this.withTestStatus(order, 'In Progress'),
    };
    if (dto.procedureNotes) data.procedureNotes = dto.procedureNotes;

    const saved = await this.prisma.radiologyOrder.update({
      where: { id: order.id },
      data,
      include: RadiologyService.ORDER_INCLUDE,
    });
    return this.formatOrder(saved);
  }

  async completeProcedure(
    currentUser: any,
    id: string,
    dto: CompleteImagingProcedureDto,
  ): Promise<any> {
    const allowedRoles = ['nurse', 'doctor', 'hospital_admin', 'super_admin'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to complete imaging procedures`,
      );
    }

    const order = await this.findOrderOrThrow(id);
    this.assertSameHospital(
      currentUser,
      order.hospitalId,
      'Access denied: Cannot complete procedure for order from another hospital',
    );

    if (order.status === 'Cancelled' || order.status === 'Reviewed') {
      throw new BadRequestException(
        `Cannot complete procedure for order in terminal status '${order.status}'`,
      );
    }

    const data: any = {
      completedAt: dto.completedAt || new Date().toISOString(),
      status: 'Completed',
      tests: this.withTestStatus(order, 'Completed'),
    };
    if (dto.performedBy) data.performedBy = dto.performedBy;
    if (dto.procedureNotes) data.procedureNotes = dto.procedureNotes;

    const saved = await this.prisma.radiologyOrder.update({
      where: { id: order.id },
      data,
      include: RadiologyService.ORDER_INCLUDE,
    });

    this.logger.log(
      `[Audit-Prep] Imaging procedure for order ${saved.id} completed by actor ${currentUser.id}`,
    );

    return this.formatOrder(saved);
  }

  // =========================================================================
  // 4. IMAGING REPORTS
  // =========================================================================

  async listReports(currentUser: any, query: RadiologyQueryDto): Promise<any> {
    const and = this.scopeClauses(
      currentUser,
      query,
      {
        patient: 'Access denied: You do not have permission to view imaging reports of another patient',
        doctor: 'Access denied: Cannot query imaging reports assigned to another doctor',
      },
      true,
    );

    if (query.status) and.push({ status: query.status });
    if (query.modality) and.push({ modality: query.modality });
    if (query.criticalFinding !== undefined) and.push({ criticalFinding: query.criticalFinding });

    if (query.dateFrom || query.dateTo) {
      const range: any = {};
      if (query.dateFrom) range.gte = query.dateFrom;
      if (query.dateTo) range.lte = query.dateTo;
      and.push({ reportDate: range });
    }

    if (query.search && query.search.trim().length > 0) {
      const contains = { contains: query.search.trim(), mode: 'insensitive' };
      and.push({
        OR: [
          { customId: contains },
          { radiologyOrder: { patientName: contains } },
          { radiologyOrder: { doctorName: contains } },
          { findings: contains },
          { impression: contains },
        ],
      });
    }

    const { page, limit, skip } = this.paginate(query);
    const where = and.length > 0 ? { AND: and } : {};

    const [data, total] = await Promise.all([
      this.prisma.radiologyReport.findMany({
        where,
        include: RadiologyService.REPORT_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.radiologyReport.count({ where }),
    ]);

    return {
      data: data.map((d: any) => this.formatReport(d)),
      pagination: this.pagination(page, limit, total),
    };
  }

  /** Doctor ASSIGNED scope for a report: the ordering doctor or the reporting radiologist. */
  private assertDoctorOnReport(currentUser: any, report: any, message: string) {
    if (currentUser.role !== 'doctor') return;
    const dId = currentUser.doctorId ? currentUser.doctorId.toString() : '';
    const dCode = (currentUser.doctorCode || '').toLowerCase();
    const resDCode = (report.radiologyOrder?.doctorCustomId || '').toLowerCase();
    const isAssigned =
      (dCode !== '' && resDCode === dCode) ||
      (dId !== '' && (report.doctorId === dId || report.radiologistId === dId));
    if (!isAssigned) throw new ForbiddenException(message);
  }

  async getReportById(currentUser: any, id: string): Promise<any> {
    const report = await this.findReportOrThrow(id);

    // Patient OWN scope check
    if (currentUser.role === 'patient') {
      const userPatientId = currentUser.patientId ? currentUser.patientId.toString() : '';
      const userPatientCode = (currentUser.patientCode || '').toLowerCase();
      const resPatientCode = (report.patient?.customId || '').toLowerCase();
      const isOwner =
        (userPatientId !== '' && report.patientId === userPatientId) ||
        (userPatientCode !== '' && resPatientCode === userPatientCode);
      if (!isOwner) {
        throw new ForbiddenException(
          'Access denied: You do not have permission to access imaging reports of another patient',
        );
      }
    }

    this.assertDoctorOnReport(
      currentUser,
      report,
      'Access denied: You can only view imaging reports assigned to your clinical care',
    );
    this.assertSameHospital(currentUser, report.hospitalId, 'Access denied: Cannot access imaging report from another hospital');

    return this.formatReport(report);
  }

  async createReport(currentUser: any, dto: CreateImagingReportDto): Promise<any> {
    const allowedRoles = ['doctor', 'hospital_admin', 'super_admin'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to create imaging reports`,
      );
    }

    // 1. Resolve Imaging Order
    const order = await this.findOrderOrThrow(dto.imagingOrderId);

    // 2. Hospital isolation check
    this.assertSameHospital(
      currentUser,
      order.hospitalId,
      'Access denied: Cannot record report for imaging order belonging to another hospital',
    );

    // 3. Duplicate Report Prevention (Section 16 & 18)
    const existingReport = await this.prisma.radiologyReport.findFirst({ where: { radiologyOrderId: order.id } });
    if (existingReport) {
      throw new ConflictException(
        'An imaging report has already been created for this order',
      );
    }

    // 4. Procedure Completion Prerequisite (Section 16)
    const validProcedureStatuses = ['Completed', 'Scan Completed', 'Report Pending', 'Report Ready'];
    if (!validProcedureStatuses.includes(order.status)) {
      throw new BadRequestException(
        `Cannot create imaging report before imaging procedure is completed (order status is '${order.status}')`,
      );
    }

    // 5. Findings & Impression Validation
    if (!dto.findings || dto.findings.trim().length === 0) {
      throw new BadRequestException('Imaging report must include valid findings');
    }
    if (!dto.impression || dto.impression.trim().length === 0) {
      throw new BadRequestException('Imaging report must include a valid clinical impression');
    }

    const customId = this.generateCustomId('IMG-REP');
    const todayStr = new Date().toISOString().split('T')[0];
    const tests = Array.isArray(order.tests) ? order.tests : [];

    const saved = await this.prisma.$transaction(async (tx: any) => {
      const created = await tx.radiologyReport.create({
        data: {
          customId,
          hospitalId: order.hospitalId,
          radiologyOrderId: order.id,
          patientId: order.patientId,
          doctorId: order.doctorId,
          radiologistId: currentUser.doctorId ? currentUser.doctorId.toString() : order.doctorId,
          radiologistName: currentUser.name || currentUser.username || order.doctorName,
          testId: dto.testId,
          testName: dto.testName || (tests[0] ? tests[0].testName : order.testName || order.bodyPart),
          modality: dto.modality || order.modality,
          bodyPart: dto.bodyPart || order.bodyPart,
          findings: dto.findings.trim(),
          impression: dto.impression.trim(),
          recommendations: dto.recommendations || '',
          reportDate: todayStr,
          status: dto.status || 'Reported',
          criticalFinding: dto.criticalFinding === true,
          dicomStudyInstanceUid: dto.dicomStudyInstanceUid,
          reportedBy: this.actorName(currentUser),
        },
        include: RadiologyService.REPORT_INCLUDE,
      });

      // Synchronize order status
      await tx.radiologyOrder.update({
        where: { id: order.id },
        data: { status: 'Reported', tests: this.withTestStatus(order, 'Reported') },
      });
      return created;
    });

    this.logger.log(
      `[Audit-Prep] Imaging report created: ${saved.id} (${customId}) for order ${order.id} by actor ${currentUser.id}`,
    );

    return this.formatReport(saved);
  }

  async updateReport(currentUser: any, id: string, dto: UpdateImagingReportDto): Promise<any> {
    const allowedRoles = ['doctor', 'hospital_admin', 'super_admin'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to edit imaging reports`,
      );
    }

    const report = await this.findReportOrThrow(id);
    this.assertSameHospital(currentUser, report.hospitalId, 'Access denied: Cannot edit imaging report from another hospital');
    // A doctor may edit only a report they ordered or wrote (as for viewing and reviewing).
    this.assertDoctorOnReport(
      currentUser,
      report,
      'Access denied: You can only edit imaging reports assigned to your clinical care',
    );

    // Section 19: Report Immutability
    const isFinalized = ['Reported', 'Reviewed', 'Completed'].includes(report.status);
    if (isFinalized && (!dto.correctionReason || dto.correctionReason.trim().length === 0)) {
      throw new BadRequestException(
        `Modifying a finalized imaging report (${report.status}) requires an explicit correctionReason for clinical audit`,
      );
    }

    const data: any = {};
    if (isFinalized && dto.correctionReason) {
      data.previousValue = JSON.stringify({
        findings: report.findings,
        impression: report.impression,
        recommendations: report.recommendations,
        criticalFinding: report.criticalFinding,
      });
      data.correctionReason = dto.correctionReason.trim();
      data.correctedBy = this.actorName(currentUser);
      data.correctedAt = new Date().toISOString();
    }

    if (dto.findings !== undefined) data.findings = dto.findings.trim();
    if (dto.impression !== undefined) data.impression = dto.impression.trim();
    if (dto.recommendations !== undefined) data.recommendations = dto.recommendations;
    if (dto.criticalFinding !== undefined) data.criticalFinding = dto.criticalFinding;
    if (dto.dicomStudyInstanceUid !== undefined) data.dicomStudyInstanceUid = dto.dicomStudyInstanceUid;

    const saved = await this.prisma.radiologyReport.update({
      where: { id: report.id },
      data,
      include: RadiologyService.REPORT_INCLUDE,
    });
    return this.formatReport(saved);
  }

  async updateReportStatus(
    currentUser: any,
    id: string,
    dto: UpdateImagingReportStatusDto,
  ): Promise<any> {
    const allowedReviewRoles = ['doctor', 'hospital_admin', 'super_admin'];
    if (!allowedReviewRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to review or approve imaging reports`,
      );
    }

    const report = await this.findReportOrThrow(id);

    this.assertDoctorOnReport(
      currentUser,
      report,
      'Access denied: You can only review imaging reports assigned to your clinical care',
    );
    this.assertSameHospital(currentUser, report.hospitalId, 'Access denied: Cannot review imaging report from another hospital');

    const reviewedAt = new Date().toISOString();

    const saved = await this.prisma.$transaction(async (tx: any) => {
      const updated = await tx.radiologyReport.update({
        where: { id: report.id },
        data: {
          status: dto.status,
          reviewedBy: this.actorName(currentUser),
          reviewedAt,
          signedOff: true,
          signedOffAt: reviewedAt,
        },
        include: RadiologyService.REPORT_INCLUDE,
      });

      // Synchronize order status to Reviewed
      if (report.radiologyOrder) {
        await tx.radiologyOrder.update({
          where: { id: report.radiologyOrder.id },
          data: { status: 'Reviewed', tests: this.withTestStatus(report.radiologyOrder, 'Reviewed') },
        });
      }
      return updated;
    });

    this.logger.log(
      `[Audit-Prep] Imaging report ${saved.id} reviewed & signed off by actor ${currentUser.id}`,
    );

    return this.formatReport(saved);
  }
}
