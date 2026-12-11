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
  CancelPrescriptionDto,
  CreatePrescriptionDto,
  PrescriptionQueryDto,
  UpdatePrescriptionDto,
  UpdatePrescriptionStatusDto,
} from './dto';
import { resolveRoleScope } from '../rbac/constants/scopes.constants';
import { assertSameHospital, codeLookupHospital, hospitalScope, idOrCodeWhere } from '../common/utils/tenant-scope.util';

/**
 * Status moves allowed through the generic status endpoint (PATCH /prescriptions/:id/status).
 * Issued and Cancelled go through issuePrescription and cancelPrescription; Dispensed and
 * Partially Dispensed are set only by pharmacy dispensing; nothing returns to Draft.
 * Active is treated as a synonym of Issued. Completed closes a course of treatment.
 */
const PRESCRIPTION_STATUS_TRANSITIONS: Record<string, string[]> = {
  Draft: [], // only via issuePrescription
  Issued: ['Active', 'Completed'],
  Active: ['Completed'],
  'Partially Dispensed': ['Completed'],
  Completed: [],
};

@Injectable()
export class PrescriptionsService {
  private readonly logger = new Logger(PrescriptionsService.name);

  constructor(
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Resolves target hospital ID strictly enforcing multi-tenant isolation.
   */
  public resolveTenantHospitalId(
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

  /**
   * Helper to write structured audit log events for governance in PostgreSQL.
   */
  private async recordAuditLog(
    currentUser: any,
    action: string,
    prescription: any,
    details?: string,
  ): Promise<void> {
    try {
      let validUserId: string | undefined;
      if (currentUser?.id) {
        const userExists = await this.prisma.user.findFirst({ where: { id: currentUser.id } });
        if (userExists) validUserId = currentUser.id;
      }

      await this.prisma.auditLog.create({
        data: {
          hospitalId: prescription?.hospitalId || currentUser?.hospitalId,
          userId: validUserId,
          userName: currentUser?.name || currentUser?.email || 'System User',
          userRole: currentUser?.role || 'system',
          action,
          module: 'prescriptions',
          details: details || `Prescription ${prescription?.customId || prescription?.id} ${action}`,
        },
      });
    } catch (err: any) {
      this.logger.warn(`Failed to record PostgreSQL audit log: ${err.message}`);
    }
  }

  /**
   * Ensures doctor exists in PostgreSQL to satisfy relational constraints.
   */
  public async ensurePostgresDoctor(
    doctorIdOrCode: string,
    hospitalId?: string,
  ): Promise<any> {
    if (!doctorIdOrCode) return null;

    // Doctor codes repeat across hospitals: a code (or email) matches in the given hospital.
    let doctor = await this.prisma.doctor.findFirst({
      where: idOrCodeWhere(doctorIdOrCode, hospitalId, ['customId', 'email']),
    });

    if (doctor) return doctor;

    const userDoc = await this.prisma.user.findFirst({
      where: {
        OR: [
          { id: doctorIdOrCode, role: 'doctor' },
          { doctorId: doctorIdOrCode },
          { doctorCode: doctorIdOrCode, ...(hospitalId ? { hospitalId } : {}) },
          { email: doctorIdOrCode, role: 'doctor' },
        ],
      },
    });

    if (userDoc) {
      const hosp = userDoc.hospitalId
        ? await this.prisma.hospital.findFirst({ where: { id: userDoc.hospitalId } })
        : null;
      // A doctor must belong to a hospital: without one there is nothing to create.
      if (!hosp) return null;

      doctor = await this.prisma.doctor.upsert({
        where: { id: userDoc.doctorId || userDoc.id },
        update: {
          name: userDoc.name,
          email: userDoc.email,
          phone: userDoc.phone || '+1 555-010-0000',
          department: userDoc.department || 'General Medicine',
          hospitalId: hosp.id,
          status: 'Active',
        },
        create: {
          id: userDoc.doctorId || userDoc.id,
          customId: userDoc.doctorCode || `DOC-${Date.now().toString().slice(-4)}`,
          name: userDoc.name,
          email: userDoc.email,
          phone: userDoc.phone || '+1 555-010-0000',
          department: userDoc.department || 'General Medicine',
          specialization: 'General Practice',
          qualification: 'MD',
          hospitalId: hosp.id,
          isAvailable: true,
          status: 'Active',
        },
      });

      if (!userDoc.doctorId) {
        await this.prisma.user
          .update({
            where: { id: userDoc.id },
            data: { doctorId: doctor.id, doctorCode: doctor.customId },
          })
          .catch(() => {});
      }

      return doctor;
    }

    return null;
  }

  /**
   * Ensures patient exists in PostgreSQL to satisfy relational constraints.
   */
  public async ensurePostgresPatient(
    patientIdOrCode: string,
    hospitalId?: string,
  ): Promise<any> {
    if (!patientIdOrCode) return null;

    let patient = await this.prisma.patient.findFirst({
      where: {
        OR: [
          { id: patientIdOrCode },
          { customId: patientIdOrCode },
        ],
      },
    });

    if (patient) return patient;

    return null;
  }

  /**
   * Ensures consultation exists in PostgreSQL to satisfy relational constraints.
   */
  public async ensurePostgresConsultation(
    consultationIdOrCode: string,
  ): Promise<any> {
    if (!consultationIdOrCode) return null;

    let consultation = await this.prisma.consultation.findFirst({
      where: {
        OR: [
          { id: consultationIdOrCode },
          { customId: consultationIdOrCode },
        ],
      },
    });

    if (consultation) return consultation;

    return null;
  }

  /**
   * Lists prescriptions with role-based filtering and multi-tenant isolation.
   */
  async listPrescriptions(
    currentUser: any,
    query: PrescriptionQueryDto,
  ): Promise<{
    data: any[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  }> {
    const hospitalId = this.resolveTenantHospitalId(currentUser);
    const where: any = {};

    if (currentUser.role !== 'super_admin' || hospitalId) {
      where.hospitalId = hospitalId;
    }

    // Role-based visibility isolation:
    if (currentUser.role === 'patient') {
      const authorizedCode = currentUser.patientCode || '';
      const authorizedId = currentUser.patientId ? currentUser.patientId.toString() : (currentUser.id ? currentUser.id.toString() : '');

      // Patient attempting to query another patient's ID is rejected
      if (
        query.patientId &&
        query.patientId !== authorizedCode &&
        query.patientId !== authorizedId
      ) {
        throw new ForbiddenException(
          "Access denied: You do not have permission to view another patient's prescriptions",
        );
      }

      where.OR = [
        { patientId: authorizedId },
        { patient: { customId: authorizedCode } },
        { patient: { id: authorizedId } },
      ];
    } else if (currentUser.role === 'doctor') {
      const authorizedDocId = currentUser.doctorId ? currentUser.doctorId.toString() : currentUser.id.toString();
      const authorizedDocCode = currentUser.doctorCode || '';

      if (query.doctorId) {
        if (
          query.doctorId !== authorizedDocId &&
          query.doctorId !== authorizedDocCode &&
          resolveRoleScope(currentUser) === 'ASSIGNED'
        ) {
          throw new ForbiddenException(
            'Access denied: Doctors may only view prescriptions assigned to them',
          );
        }
        where.doctorId = query.doctorId;
      } else if (resolveRoleScope(currentUser) === 'ASSIGNED') {
        where.OR = [
          { doctorId: authorizedDocId },
          // Doctor codes repeat across hospitals: only the doctor's own hospital's code.
          { doctor: { customId: authorizedDocCode, hospitalId: codeLookupHospital(currentUser) ?? undefined } },
        ];
      }

      if (query.patientId) {
        where.patientId = query.patientId;
      }
    } else {
      // Administrative / Pharmacy / Nursing staff
      if (query.patientId) {
        where.patientId = query.patientId;
      }
      if (query.doctorId) {
        where.doctorId = query.doctorId;
      }
    }

    if (query.consultationId) {
      where.consultationId = query.consultationId;
    }

    if (query.status && (query.status as string) !== 'all') {
      where.status = query.status;
    }

    if (query.date) {
      where.date = query.date.trim();
    }

    if (query.search && query.search.trim().length > 0) {
      const term = query.search.trim();
      const searchConditions = [
        { patientName: { contains: term, mode: 'insensitive' } },
        { doctorName: { contains: term, mode: 'insensitive' } },
        { diagnosis: { contains: term, mode: 'insensitive' } },
        { customId: { contains: term, mode: 'insensitive' } },
        { items: { some: { medicineName: { contains: term, mode: 'insensitive' } } } },
      ];

      if (where.OR) {
        where.AND = [
          { OR: where.OR },
          { OR: searchConditions },
        ];
        delete where.OR;
      } else {
        where.OR = searchConditions;
      }
    }

    const page = Math.max(Number(query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
    const skip = (page - 1) * limit;

    const [total, prescriptions] = await Promise.all([
      this.prisma.prescription.count({ where }),
      this.prisma.prescription.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          items: true,
          patient: true,
          doctor: true,
          consultation: true,
          dispenses: true,
        },
      }),
    ]);

    const enrichedPrescriptions = await this.enrichPrescriptionsWithStockAndDispenseInfo(
      prescriptions,
      hospitalId,
    );

    return {
      data: enrichedPrescriptions,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  /**
   * Retrieves single prescription by ID with tenant and patient privacy protection.
   */
  async getPrescriptionById(currentUser: any, id: string): Promise<any> {
    const prescription = await this.prisma.prescription.findFirst({
      where: {
        OR: [{ id }, { customId: id }],
      },
      include: {
        items: true,
        patient: true,
        doctor: true,
        consultation: true,
        dispenses: true,
      },
    });

    if (!prescription) {
      throw new NotFoundException('Prescription not found');
    }

    // Hospital tenant check (fails closed: a caller or prescription without a hospital is refused)
    assertSameHospital(
      currentUser,
      prescription.hospitalId,
      'Access denied: Cannot access prescription belonging to another hospital',
    );

    // Patient privacy isolation
    if (currentUser.role === 'patient') {
      const patientIdentifier = currentUser.patientId || currentUser.id;
      const patientCode = currentUser.patientCode || '';
      const rxPatId = prescription.patientId;
      const rxPatCustomId = prescription.patient?.customId;
      if (
        rxPatId !== patientIdentifier &&
        rxPatId !== currentUser.id &&
        rxPatCustomId !== patientIdentifier &&
        rxPatCustomId !== patientCode
      ) {
        throw new ForbiddenException(
          "Access denied: You do not have permission to access another patient's prescription",
        );
      }
    }

    // Doctor ASSIGNED scope check
    if (currentUser.role === 'doctor' && resolveRoleScope(currentUser) === 'ASSIGNED') {
      const authorizedDocId = currentUser.doctorId ? currentUser.doctorId.toString() : currentUser.id.toString();
      const authorizedDocCode = currentUser.doctorCode || '';
      const rxDocId = prescription.doctorId;
      const rxDocCustomId = prescription.doctor?.customId;

      if (
        rxDocId !== authorizedDocId &&
        rxDocId !== currentUser.id &&
        rxDocCustomId !== authorizedDocCode &&
        rxDocCustomId !== authorizedDocId
      ) {
        throw new ForbiddenException(
          'Access denied: Doctors may only view prescriptions assigned to them',
        );
      }
    }

    const [enriched] = await this.enrichPrescriptionsWithStockAndDispenseInfo(
      [prescription],
      prescription.hospitalId || undefined,
    );
    return enriched;
  }

  /**
   * Enriches prescriptions with live available stock and cumulative dispense details.
   */
  private async enrichPrescriptionsWithStockAndDispenseInfo(
    prescriptions: any[],
    targetHospitalId?: string,
  ): Promise<any[]> {
    if (!prescriptions || prescriptions.length === 0) return [];

    const today = new Date().toISOString().slice(0, 10);

    const medicineIds = new Set<string>();
    const medicineNames = new Set<string>();

    for (const rx of prescriptions) {
      for (const item of rx.items || []) {
        if (item.medicineId) medicineIds.add(item.medicineId);
        if (item.medicineName) medicineNames.add(item.medicineName.toLowerCase().trim());
      }
    }

    const whereConditions: any[] = [];
    if (medicineIds.size > 0) {
      whereConditions.push({ id: { in: Array.from(medicineIds) } });
      whereConditions.push({ customId: { in: Array.from(medicineIds) } });
    }
    if (medicineNames.size > 0) {
      whereConditions.push({ name: { in: Array.from(medicineNames), mode: 'insensitive' } });
    }

    let medicines: any[] = [];
    if (whereConditions.length > 0) {
      const medWhere: any = {
        isArchived: false,
        isActive: true,
        OR: whereConditions,
      };
      if (targetHospitalId) {
        medWhere.hospitalId = targetHospitalId;
      }
      medicines = await this.prisma.medicine.findMany({
        where: medWhere,
        include: {
          batches: {
            where: {
              isActive: true,
              status: { not: 'Quarantined' },
              currentQuantity: { gt: 0 },
              expiryDate: { gte: today },
            },
          },
        },
      });
    }

    const medMap = new Map<string, any>();
    for (const m of medicines) {
      medMap.set(m.id, m);
      if (m.customId) medMap.set(m.customId, m);
      if (m.name) medMap.set(m.name.toLowerCase().trim(), m);
      if (m.genericName) medMap.set(m.genericName.toLowerCase().trim(), m);
    }

    return prescriptions.map((rx) => {
      const itemDispensedMap = new Map<string, number>();
      if (rx.dispenses && rx.dispenses.length > 0) {
        for (const disp of rx.dispenses) {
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

      const enrichedItems = (rx.items || []).map((item: any) => {
        const dispensedQty =
          (item.medicineId && itemDispensedMap.get(item.medicineId)) ||
          (item.medicineName && itemDispensedMap.get(item.medicineName.toLowerCase().trim())) ||
          0;
        const prescribedQty = item.quantity || 1;
        const remainingQty = Math.max(0, prescribedQty - dispensedQty);

        const med =
          (item.medicineId && medMap.get(item.medicineId)) ||
          (item.medicineName && medMap.get(item.medicineName.toLowerCase().trim())) ||
          null;

        let availableStock = 0;
        if (med) {
          if (!med.expiryDate || med.expiryDate >= today) {
            if (med.batches && med.batches.length > 0) {
              const batchSum = med.batches.reduce(
                (acc: number, b: any) => acc + (b.currentQuantity || 0),
                0,
              );
              availableStock = Math.max(0, Math.min(med.stockQuantity, batchSum));
            } else {
              availableStock = Math.max(0, med.stockQuantity || 0);
            }
          }
        }

        return {
          ...item,
          prescribedQuantity: prescribedQty,
          dispensedQuantity: dispensedQty,
          remainingQuantity: remainingQty,
          availableStock,
          isDispensed: dispensedQty >= prescribedQty,
        };
      });

      return {
        ...rx,
        items: enrichedItems,
        medicines: enrichedItems,
      };
    });
  }

  /**
   * Creates a new prescription with relational items and strict tenant consistency.
   */
  async createPrescription(
    currentUser: any,
    dto: CreatePrescriptionDto,
  ): Promise<any> {
    const allowedRoles = ['super_admin', 'hospital_admin', 'doctor'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to create prescriptions`,
      );
    }

    let targetHospitalId = this.resolveTenantHospitalId(currentUser, dto.hospitalId);

    // 1. Resolve & Validate Patient
    let patient = await this.prisma.patient.findFirst({
      where: {
        OR: [{ id: dto.patientId }, { customId: dto.patientId }],
      },
    });

    if (!patient) {
      patient = await this.ensurePostgresPatient(dto.patientId, targetHospitalId);
    }

    // If super_admin caller did not provide hospitalId, fall back to patient's hospital facility
    if (!targetHospitalId && patient?.hospitalId) {
      targetHospitalId = patient.hospitalId;
    }

    if (!targetHospitalId) {
      throw new BadRequestException('Target hospitalId is required for prescription creation');
    }

    if (!patient) {
      throw new NotFoundException(`Patient not found: ${dto.patientId}`);
    }

    if (patient.hospitalId && patient.hospitalId !== targetHospitalId) {
      throw new ForbiddenException('Patient belongs to a different hospital facility');
    }

    if (patient.isActive === false) {
      throw new BadRequestException('Cannot create prescription for an inactive or discharged patient');
    }

    TenantSafetyValidator.validatePrescriptionConsistency({
      tenantHospitalId: targetHospitalId,
      patientHospitalId: patient.hospitalId,
    });

    // 2. Resolve & Validate Doctor Identity
    let doctorId = dto.doctorId;
    let doctorName = 'Attending Physician';
    let doctor: any;

    if (currentUser.role === 'doctor') {
      const authDocId = currentUser.doctorId ? currentUser.doctorId.toString() : currentUser.id.toString();
      const authDocCode = currentUser.doctorCode || '';

      // Impersonation prevention (Security Test #6):
      if (
        dto.doctorId &&
        dto.doctorId !== authDocId &&
        dto.doctorId !== currentUser.id &&
        dto.doctorId !== authDocCode
      ) {
        throw new ForbiddenException('Doctors may only create prescriptions under their own clinical identity');
      }

      doctorId = authDocId;
      doctor = await this.ensurePostgresDoctor(doctorId, targetHospitalId);
      if (!doctor) {
        doctor = await this.prisma.doctor.findFirst({
          where: idOrCodeWhere(doctorId, targetHospitalId),
        });
      }
      doctorName = doctor ? doctor.name : (currentUser.name || 'Dr. Attending');
    } else {
      if (!doctorId) {
        throw new BadRequestException('doctorId is required for prescription creation');
      }
      doctor = await this.ensurePostgresDoctor(doctorId, targetHospitalId);
      if (!doctor) {
        doctor = await this.prisma.doctor.findFirst({
          where: idOrCodeWhere(doctorId, targetHospitalId),
        });
      }
      if (!doctor) {
        throw new NotFoundException(`Doctor not found: ${doctorId}`);
      }
      if (doctor.hospitalId && doctor.hospitalId !== targetHospitalId) {
        throw new ForbiddenException('Doctor belongs to a different hospital facility');
      }
      doctorName = doctor.name;
      doctorId = doctor.id;
    }

    TenantSafetyValidator.validatePrescriptionConsistency({
      tenantHospitalId: targetHospitalId,
      doctorHospitalId: doctor?.hospitalId,
    });

    // 3. Consultation Linkage Validation
    let linkedConsultation: any = null;
    if (dto.consultationId) {
      linkedConsultation = await this.ensurePostgresConsultation(dto.consultationId);
      if (!linkedConsultation) {
        linkedConsultation = await this.prisma.consultation.findFirst({
          where: {
            OR: [{ id: dto.consultationId }, { customId: dto.consultationId }],
          },
        });
      }

      if (!linkedConsultation) {
        throw new NotFoundException(`Consultation not found: ${dto.consultationId}`);
      }

      // Validate consultation belongs to target hospital
      if (linkedConsultation.hospitalId && linkedConsultation.hospitalId !== targetHospitalId) {
        throw new ForbiddenException('Consultation belongs to a different hospital facility');
      }

      // Validate consultation belongs to this patient
      if (
        linkedConsultation.patientId !== patient.id &&
        linkedConsultation.patientId !== patient.customId
      ) {
        throw new BadRequestException('Consultation belongs to a different patient than requested prescription');
      }

      // Validate consultation belongs to this doctor if doctor caller
      if (currentUser.role === 'doctor') {
        const authDocId = currentUser.doctorId ? currentUser.doctorId.toString() : currentUser.id.toString();
        const authDocCode = currentUser.doctorCode || '';
        const cDocId = linkedConsultation.doctorId;

        if (
          cDocId !== authDocId &&
          cDocId !== currentUser.id &&
          cDocId !== authDocCode &&
          cDocId !== doctor?.id &&
          cDocId !== doctor?.customId
        ) {
          throw new ForbiddenException('Doctor is not authorized for this consultation encounter');
        }
      }
    }

    // 4. Validate Prescription Items
    if (!dto.medicines || !Array.isArray(dto.medicines) || dto.medicines.length === 0) {
      throw new BadRequestException('Prescription must contain at least one medicine item');
    }

    const validatedItems: Array<{
      medicineId: string | null;
      medicineName: string;
      dosage: string;
      frequency: string;
      duration: string;
      route: string;
      instructions: string | null;
      quantity: number;
    }> = [];

    const allowedRoutes = [
      'Oral',
      'IV',
      'IM',
      'Subcutaneous',
      'Topical',
      'Inhalation',
      'Ophthalmic',
      'Otic',
      'Rectal',
      'Sublingual',
      'Transdermal',
    ];

    for (const item of dto.medicines) {
      const medName = item.medicineName?.trim();
      if (!medName) {
        throw new BadRequestException('medicineName is required for each prescription item');
      }

      const dosage = item.dosage?.trim();
      if (!dosage) {
        throw new BadRequestException(`dosage is required for medicine '${medName}'`);
      }

      const frequency = item.frequency?.trim();
      if (!frequency) {
        throw new BadRequestException(`frequency is required for medicine '${medName}'`);
      }

      const duration = item.duration?.trim();
      if (!duration) {
        throw new BadRequestException(`duration is required for medicine '${medName}'`);
      }

      // Duration validation: must not be 0 or negative
      const durationNum = parseInt(duration, 10);
      if (duration.startsWith('-') || durationNum === 0 || duration === '0' || duration.toLowerCase().startsWith('0 ')) {
        throw new BadRequestException(`Duration must be a positive time period for medicine '${medName}'`);
      }

      const quantity = item.quantity !== undefined ? Number(item.quantity) : 1;
      if (isNaN(quantity) || quantity <= 0) {
        throw new BadRequestException(`Quantity must be a positive integer for medicine '${medName}'`);
      }

      const route = item.route?.trim() || 'Oral';
      if (!allowedRoutes.map(r => r.toLowerCase()).includes(route.toLowerCase())) {
        throw new BadRequestException(`Invalid route '${route}' for medicine '${medName}'. Supported routes: ${allowedRoutes.join(', ')}`);
      }

      let matchedMedId: string | null = null;
      if (item.medicineId) {
        let med = await this.prisma.medicine.findFirst({
          where: {
            OR: [{ id: item.medicineId }, { customId: item.medicineId }],
            AND: [
              {
                OR: [
                  { hospitalId: targetHospitalId },
                  { hospitalId: null },
                ],
              },
            ],
          },
        });
        if (!med && medName) {
          med = await this.prisma.medicine.findFirst({
            where: {
              AND: [
                {
                  OR: [
                    { hospitalId: targetHospitalId },
                    { hospitalId: null },
                  ],
                },
                {
                  OR: [
                    { name: { equals: medName, mode: 'insensitive' as const } },
                    { genericName: { equals: medName, mode: 'insensitive' as const } },
                  ],
                },
              ],
              isArchived: false,
              isActive: true,
            },
          });
        }
        if (!med) {
          const foreignMed = await this.prisma.medicine.findFirst({
            where: {
              OR: [{ id: item.medicineId }, { customId: item.medicineId }],
            },
          });
          if (foreignMed && foreignMed.hospitalId && foreignMed.hospitalId !== targetHospitalId) {
            throw new ForbiddenException(
              `Medicine '${foreignMed.name}' belongs to a different hospital facility and is not available in this facility's formulary`,
            );
          }
          throw new BadRequestException(`Invalid medication: medicine not found '${item.medicineId}'`);
        }
        matchedMedId = med.id;
      } else if (medName) {
        const med = await this.prisma.medicine.findFirst({
          where: {
            AND: [
              {
                OR: [
                  { hospitalId: targetHospitalId },
                  { hospitalId: null },
                ],
              },
              {
                OR: [
                  { name: { equals: medName, mode: 'insensitive' as const } },
                  { genericName: { equals: medName, mode: 'insensitive' as const } },
                ],
              },
            ],
            isArchived: false,
            isActive: true,
          },
        });
        if (med) {
          matchedMedId = med.id;
        }
      }

      validatedItems.push({
        medicineId: matchedMedId,
        medicineName: medName,
        dosage,
        frequency,
        duration,
        route,
        instructions: item.instructions?.trim() || null,
        quantity,
      });
    }

    const customId = `RX-${Date.now().toString().slice(-6)}-${randomInt(100, 1000)}`;

    const initialStatus = dto.status || 'Issued';

    // 5. Verify Appointment ID against PostgreSQL to prevent foreign key crashes
    let verifiedAppointmentId: string | null = null;
    const rawApptId = dto.appointmentId || (linkedConsultation?.appointmentId || null);
    if (rawApptId) {
      const pgAppt = await this.prisma.appointment.findFirst({
        where: {
          OR: [
            { id: rawApptId },
            { customId: rawApptId },
          ],
        },
      });
      if (pgAppt) {
        verifiedAppointmentId = pgAppt.id;
      }
    }

    // 6. Atomic PostgreSQL persistence with scoped RLS tenant context and deduplication on retry
    const tenantCtx = {
      hospitalId: targetHospitalId,
      role: currentUser?.role || 'doctor',
      userId: currentUser?.userId || currentUser?.id,
    };

    let savedRx: any;
    try {
      savedRx = await this.prisma.withTenantContext(tenantCtx, async (tx) => {
        // Prevent duplicate prescriptions on retry for same appointment or consultation
        let rx = await tx.prescription.findFirst({
          where: {
            OR: [
              ...(verifiedAppointmentId ? [{ appointmentId: verifiedAppointmentId }] : []),
              ...(linkedConsultation ? [{ consultationId: linkedConsultation.id }] : []),
            ],
          },
        });

        if (rx) {
          rx = await tx.prescription.update({
            where: { id: rx.id },
            data: {
              date: dto.date,
              diagnosis: dto.diagnosis,
              notes: dto.notes || rx.notes,
              status: initialStatus,
            },
          });

          await tx.prescriptionItem.deleteMany({
            where: { prescriptionId: rx.id },
          });
        } else {
          rx = await tx.prescription.create({
            data: {
              customId,
              hospitalId: targetHospitalId,
              consultationId: linkedConsultation ? linkedConsultation.id : null,
              appointmentId: verifiedAppointmentId,
              patientId: patient.id,
              patientName: `${patient.firstName} ${patient.lastName}`.trim(),
              doctorId: doctor ? doctor.id : doctorId,
              doctorName,
              date: dto.date,
              diagnosis: dto.diagnosis,
              notes: dto.notes || null,
              status: initialStatus,
              isDispensed: false,
            },
          });
        }

        for (const item of validatedItems) {
          await tx.prescriptionItem.create({
            data: {
              prescriptionId: rx.id,
              medicineId: item.medicineId,
              medicineName: item.medicineName,
              dosage: item.dosage,
              frequency: item.frequency,
              duration: item.duration,
              instructions: item.instructions,
              quantity: item.quantity,
              isDispensed: false,
            },
          });
        }

        if (linkedConsultation) {
          await tx.consultation.update({
            where: { id: linkedConsultation.id },
            data: { prescriptionId: rx.id },
          });
        }

        return tx.prescription.findUnique({
          where: { id: rx.id },
          include: {
            items: true,
            patient: true,
            doctor: true,
            consultation: true,
          },
        });
      });
    } catch (err: any) {
      this.logger.error(`Failed to persist prescription in PostgreSQL: ${err.message}`, err.stack);
      if (
        err instanceof BadRequestException ||
        err instanceof ForbiddenException ||
        err instanceof NotFoundException ||
        err instanceof ConflictException
      ) {
        throw err;
      }
      throw new BadRequestException(
        `Prescription creation failed: ${err.message || 'Database transaction error'}`,
      );
    }


    // 7. Governance Audit Log
    await this.recordAuditLog(
      currentUser,
      'PRESCRIPTION_CREATED',
      savedRx,
      `Prescription ${savedRx.customId} created for patient ${patient.firstName} ${patient.lastName} with ${validatedItems.length} medication items`,
    );

    return savedRx;
  }

  /**
   * Issues an e-prescription (transitions from Draft to Issued).
   */
  async issuePrescription(currentUser: any, id: string): Promise<any> {
    const allowedRoles = ['super_admin', 'hospital_admin', 'doctor'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to issue prescriptions`,
      );
    }

    const prescription = await this.getPrescriptionById(currentUser, id);

    if (prescription.status === 'Cancelled') {
      throw new BadRequestException('Cannot issue a cancelled prescription');
    }

    if (prescription.status === 'Dispensed' || prescription.isDispensed) {
      throw new BadRequestException('Prescription has already been dispensed');
    }

    if (prescription.status === 'Issued' || prescription.status === 'Active') {
      return prescription;
    }

    const updated = await this.prisma.prescription.update({
      where: { id: prescription.id },
      data: {
        status: 'Issued',
      },
      include: {
        items: true,
        patient: true,
        doctor: true,
        consultation: true,
      },
    });


    await this.recordAuditLog(
      currentUser,
      'PRESCRIPTION_ISSUED',
      updated,
      `Prescription ${updated.customId} issued by ${currentUser.name || currentUser.email}`,
    );

    return updated;
  }

  /**
   * Cancels a prescription with cancellation reason and immutable protection.
   */
  async cancelPrescription(
    currentUser: any,
    id: string,
    dto?: CancelPrescriptionDto,
  ): Promise<any> {
    const allowedRoles = ['super_admin', 'hospital_admin', 'doctor'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to cancel prescriptions`,
      );
    }

    const prescription = await this.getPrescriptionById(currentUser, id);

    if (prescription.isDispensed === true || prescription.status === 'Dispensed') {
      throw new BadRequestException('Cannot cancel an already dispensed prescription');
    }

    if (prescription.status === 'Cancelled') {
      return prescription;
    }

    const reason = dto?.reason?.trim() || 'Prescription cancelled by attending clinician';
    const updatedNotes = prescription.notes
      ? `${prescription.notes}\n[Cancelled on ${new Date().toISOString().slice(0, 10)}: ${reason}]`
      : `[Cancelled on ${new Date().toISOString().slice(0, 10)}: ${reason}]`;

    const updated = await this.prisma.prescription.update({
      where: { id: prescription.id },
      data: {
        status: 'Cancelled',
        notes: updatedNotes,
      },
      include: {
        items: true,
        patient: true,
        doctor: true,
        consultation: true,
      },
    });


    await this.recordAuditLog(
      currentUser,
      'PRESCRIPTION_CANCELLED',
      updated,
      `Prescription ${updated.customId} cancelled: ${reason}`,
    );

    return updated;
  }

  /**
   * Updates prescription while ensuring issued/dispensed/cancelled protection.
   */
  async updatePrescription(
    currentUser: any,
    id: string,
    dto: UpdatePrescriptionDto,
  ): Promise<any> {
    const allowedRoles = ['super_admin', 'hospital_admin', 'doctor'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to update prescriptions`,
      );
    }

    const prescription = await this.getPrescriptionById(currentUser, id);

    // Modification Protection: Only Draft prescriptions can have clinical contents edited
    if (prescription.status !== 'Draft') {
      throw new BadRequestException(
        `Cannot modify an issued, active, dispensed, or cancelled prescription. Current status is '${prescription.status}'. Only draft prescriptions may be edited.`,
      );
    }

    const tenantCtx = {
      hospitalId: prescription.hospitalId,
      role: currentUser?.role || 'super_admin',
      userId: currentUser?.userId || currentUser?.id,
    };
    return this.prisma.withTenantContext(tenantCtx, async (tx) => {
      if (dto.medicines && dto.medicines.length > 0) {
        await tx.prescriptionItem.deleteMany({
          where: { prescriptionId: prescription.id },
        });

        for (const item of dto.medicines) {
          await tx.prescriptionItem.create({
            data: {
              prescriptionId: prescription.id,
              medicineId: item.medicineId || null,
              medicineName: item.medicineName.trim(),
              dosage: item.dosage.trim(),
              frequency: item.frequency.trim(),
              duration: item.duration.trim(),
              instructions: item.instructions?.trim() || null,
              quantity: item.quantity ? Number(item.quantity) : 1,
              isDispensed: false,
            },
          });
        }
      }

      const updated = await tx.prescription.update({
        where: { id: prescription.id },
        data: {
          diagnosis: dto.diagnosis !== undefined ? dto.diagnosis : undefined,
          notes: dto.notes !== undefined ? dto.notes : undefined,
          status: dto.status !== undefined ? dto.status : undefined,
        },
        include: {
          items: true,
          patient: true,
          doctor: true,
          consultation: true,
        },
      });

      await this.recordAuditLog(
        currentUser,
        'PRESCRIPTION_UPDATED',
        updated,
        `Draft prescription ${updated.customId} updated by actor ${currentUser.id}`,
      );

      return updated;
    });
  }

  /**
   * Updates prescription status.
   */
  async updatePrescriptionStatus(
    currentUser: any,
    id: string,
    dto: UpdatePrescriptionStatusDto,
  ): Promise<any> {
    const allowedRoles = ['super_admin', 'hospital_admin', 'doctor'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to update prescription status`,
      );
    }

    const prescription = await this.getPrescriptionById(currentUser, id);

    if (prescription.status === 'Cancelled') {
      throw new BadRequestException('Cannot change status of a cancelled prescription');
    }
    if (prescription.status === 'Dispensed' || prescription.isDispensed) {
      throw new BadRequestException('Cannot change status of an already dispensed prescription');
    }

    const target = dto.status as string;
    if (target === prescription.status) {
      return prescription;
    }
    // Issuing and cancelling have their own rules (cancellation reason, audit entry), so the
    // generic endpoint hands them to those actions instead of writing the status directly.
    if (target === 'Issued') {
      return this.issuePrescription(currentUser, id);
    }
    if (target === 'Cancelled') {
      return this.cancelPrescription(currentUser, id);
    }
    const allowed = PRESCRIPTION_STATUS_TRANSITIONS[prescription.status] ?? [];
    if (!allowed.includes(target)) {
      const reason =
        target === 'Dispensed'
          ? 'a prescription becomes Dispensed only when the pharmacy dispenses it'
          : target === 'Draft'
            ? 'an issued prescription cannot return to Draft; cancel it and write a new one'
            : `allowed from '${prescription.status}': ${allowed.length ? allowed.join(', ') : 'none'} (plus Issued/Cancelled via their own actions)`;
      throw new BadRequestException(
        `Cannot change prescription status from '${prescription.status}' to '${target}': ${reason}`,
      );
    }

    const updated = await this.prisma.prescription.update({
      where: { id: prescription.id },
      data: {
        status: dto.status,
      },
      include: {
        items: true,
        patient: true,
        doctor: true,
        consultation: true,
      },
    });

    await this.recordAuditLog(
      currentUser,
      'PRESCRIPTION_STATUS_CHANGED',
      updated,
      `Prescription ${updated.customId} status changed from ${prescription.status} to ${dto.status}`,
    );

    return updated;
  }

  /**
   * Deletes a draft prescription. Issued or dispensed prescriptions cannot be deleted.
   */
  async deletePrescription(
    currentUser: any,
    id: string,
  ): Promise<{ success: boolean; message: string }> {
    const allowedRoles = ['super_admin', 'hospital_admin'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to delete prescriptions`,
      );
    }

    const prescription = await this.getPrescriptionById(currentUser, id);

    if (prescription.status !== 'Draft') {
      throw new BadRequestException(
        `Cannot delete an issued, active, dispensed, or cancelled prescription. Current status is '${prescription.status}'. Please cancel it instead.`,
      );
    }

    const tenantCtx = {
      hospitalId: prescription.hospitalId,
      role: currentUser?.role || 'super_admin',
      userId: currentUser?.userId || currentUser?.id,
    };
    await this.prisma.withTenantContext(tenantCtx, async (tx) => {
      await tx.prescriptionItem.deleteMany({
        where: { prescriptionId: prescription.id },
      });
      await tx.prescription.delete({
        where: { id: prescription.id },
      });
    });

    await this.recordAuditLog(
      currentUser,
      'PRESCRIPTION_DELETED',
      prescription,
      `Draft prescription ${prescription.customId} deleted by ${currentUser.name || currentUser.email}`,
    );

    return {
      success: true,
      message: 'Draft prescription deleted successfully',
    };
  }

  /**
   * Lists clinical medications from PostgreSQL formulary master.
   */
  async listMedications(
    currentUser: any,
    query: any,
  ): Promise<{
    data: any[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  }> {
    const hospitalId = this.resolveTenantHospitalId(currentUser);
    const where: any = { isArchived: false, isActive: true };

    if (currentUser.role !== 'super_admin' || hospitalId) {
      where.hospitalId = hospitalId;
    }

    if (query.category && query.category !== 'all') {
      where.category = query.category;
    }

    if (query.search && query.search.trim().length > 0) {
      const term = query.search.trim();
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { genericName: { contains: term, mode: 'insensitive' } },
        { manufacturer: { contains: term, mode: 'insensitive' } },
        { customId: { contains: term, mode: 'insensitive' } },
      ];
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

  /**
   * Retrieves single medication by ID from PostgreSQL formulary.
   */
  async getMedicationById(currentUser: any, id: string): Promise<any> {
    const medicine = await this.prisma.medicine.findFirst({
      where: {
        OR: [{ id }, { customId: id }],
      },
      include: { categoryRef: true },
    });

    if (!medicine) {
      throw new NotFoundException('Medication not found');
    }

    if (currentUser.role !== 'super_admin') {
      // Fails closed for a caller without a hospital. A medicine without a hospital belongs
      // to the shared catalogue and stays readable by every hospital.
      if (!currentUser.hospitalId) {
        throw new ForbiddenException('Access denied: Your account is not assigned to a hospital');
      }
      const userHosp = currentUser.hospitalId.toString();
      if (medicine.hospitalId && medicine.hospitalId !== userHosp) {
        throw new ForbiddenException(
          'Access denied: Cannot access medication belonging to another hospital',
        );
      }
    }

    return medicine;
  }
}
