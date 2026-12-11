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
import {
  CreateEmergencyDto,
  EmergencyQueryDto,
  TransferEmergencyDto,
  UpdateEmergencyStatusDto,
  UpdateEmergencyTriageDto,
} from './dto';
import { randomInt } from 'crypto';
import { recordModuleAuditLog } from '../common';

/** Numeric query value, or the fallback when it is missing or not a finite number. */
function toInt(value: unknown, fallback: number): number {
  const n = typeof value === 'number' ? value : parseInt(String(value ?? ''), 10);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

@Injectable()
export class EmergencyService {
  private readonly logger = new Logger(EmergencyService.name);

  constructor(
    private readonly prisma: PrismaService,
  ) {}

  private async createAuditLog(user: any, action: string, details: string) {
    return recordModuleAuditLog({
      user,
      action,
      module: 'Emergency',
      details,
      userAgent: 'HMS Emergency Service',
      prisma: this.prisma,
      logger: this.logger,
    });
  }

  /**
   * Fails closed: outside Super Admin, the caller and the case must both have a hospital and
   * it must be the same one.
   */
  private assertSameHospital(user: any, recordHospitalId: string | null | undefined, message: string) {
    if (user?.role === 'super_admin') return;
    const userHosp = user?.hospitalId ? user.hospitalId.toString() : '';
    const recordHosp = recordHospitalId ? recordHospitalId.toString() : '';
    if (!userHosp || !recordHosp || userHosp !== recordHosp) {
      throw new ForbiddenException(message);
    }
  }

  private async findCaseOrThrow(id: string): Promise<any> {
    const erCase = await this.prisma.emergency.findFirst({
      where: { OR: [{ id }, { customId: id }] },
    });
    if (!erCase) {
      throw new NotFoundException(`Emergency case ${id} not found`);
    }
    return erCase;
  }

  /** A transferred case has left the ER (and may hold a bed): it is no longer edited here. */
  private assertNotTransferred(erCase: any) {
    if (erCase.status === 'Transferred') {
      throw new BadRequestException(
        `Emergency case ${erCase.customId || erCase.id} has been transferred and can no longer be updated`,
      );
    }
  }

  async listCases(user: any, query: EmergencyQueryDto) {
    // Validated by the DTO; parsed defensively too, so a bad value can never reach Prisma as NaN.
    const limit = Math.min(Math.max(toInt(query.limit, 50), 1), 100);
    const skip = Math.max(toInt(query.skip, 0), 0);

    const isPatient = user?.role === 'patient';
    const effectivePatientId = isPatient ? user.patientId : query.patientId;

    if (isPatient && query.patientId && query.patientId !== user.patientId) {
      throw new ForbiddenException('Patients can only view their own emergency records');
    }

    const where: any = {};

    if (user?.role !== 'super_admin') {
      // Fail closed: a user without a hospital sees no cases, not every hospital's.
      if (!user?.hospitalId) {
        return { cases: [], total: 0, limit, skip };
      }
      where.hospitalId = user.hospitalId;
    }

    if (isPatient && !effectivePatientId) {
      // A patient login without a patient record has no cases.
      return { cases: [], total: 0, limit, skip };
    }
    if (effectivePatientId) {
      where.patientId = effectivePatientId;
    }

    if (query.status) {
      where.status = query.status;
    }

    if (query.triagePriority) {
      where.triagePriority = query.triagePriority;
    }

    if (query.search) {
      where.OR = [
        { patientName: { contains: query.search, mode: 'insensitive' } },
        { chiefComplaint: { contains: query.search, mode: 'insensitive' } },
        { customId: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [cases, total] = await Promise.all([
      this.prisma.emergency.findMany({
        where,
        orderBy: { arrivalTime: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.emergency.count({ where }),
    ]);

    return { cases, total, limit, skip };
  }

  async getCaseById(user: any, id: string) {
    const erCase = await this.findCaseOrThrow(id);

    this.assertSameHospital(user, erCase.hospitalId, 'Access denied: cross-hospital emergency case access');

    if (user?.role === 'patient' && (!user.patientId || erCase.patientId !== user.patientId)) {
      throw new ForbiddenException('Access denied: patients cannot view other emergency cases');
    }

    return erCase;
  }

  async createCase(user: any, dto: CreateEmergencyDto) {
    if (user?.role !== 'super_admin' && !user?.hospitalId) {
      throw new ForbiddenException('Staff user does not have an assigned hospital ID');
    }
    let hospitalId: string | null = user?.hospitalId ? user.hospitalId.toString() : null;

    // 1. Registered patient (optional): must exist. A dangling id would orphan the case.
    let patientId: string | null = null;
    if (dto.patientId) {
      const pat = await this.prisma.patient.findFirst({
        where: { OR: [{ id: dto.patientId }, { customId: dto.patientId }] },
      });
      if (!pat) {
        throw new NotFoundException(`Patient '${dto.patientId}' not found`);
      }
      // Super Admin without a hospital files the case under the patient's hospital.
      if (!hospitalId) hospitalId = pat.hospitalId || null;
      if (!hospitalId || pat.hospitalId !== hospitalId) {
        throw new ForbiddenException('Cannot create emergency case for patient from another hospital');
      }
      patientId = pat.id;
    }

    // 2. Assigned doctor (optional): must exist, be in the same hospital and be active.
    let doctorId: string | null = null;
    let docName = dto.assignedDoctorName?.trim() || null;
    if (dto.assignedDoctorId) {
      const doc = await this.prisma.doctor.findFirst({
        // Doctor codes repeat across hospitals: match a code in the case's hospital.
        where: idOrCodeWhere(dto.assignedDoctorId, hospitalId),
      });
      if (!doc) {
        throw new NotFoundException(`Doctor '${dto.assignedDoctorId}' not found`);
      }
      if (!hospitalId) hospitalId = doc.hospitalId || null;
      if (!hospitalId || doc.hospitalId !== hospitalId) {
        throw new ForbiddenException('Assigned doctor belongs to a different hospital facility');
      }
      if (doc.isBlocked || doc.status === 'Inactive') {
        throw new BadRequestException('Cannot assign an inactive or blocked doctor to an emergency case');
      }
      doctorId = doc.id;
      docName = doc.name;
    }

    if (!hospitalId) {
      throw new BadRequestException(
        'Cannot determine the hospital for this emergency case; register it from a hospital account or link a patient',
      );
    }

    const customId = `EMG-${Date.now().toString().slice(-4)}-${randomInt(1000, 10000)}`;
    const triageVal = dto.triagePriority || 'Medium';

    const created = await this.prisma.emergency.create({
      data: {
        customId,
        hospitalId,
        patientId,
        patientName: dto.patientName.trim(),
        age: dto.age,
        gender: (dto.gender || 'Male') as any,
        triagePriority: triageVal,
        chiefComplaint: dto.chiefComplaint.trim(),
        vitals: dto.vitals ? ({ ...dto.vitals } as any) : undefined,
        assignedDoctorId: doctorId,
        assignedDoctorName: docName,
        arrivalMode: dto.arrivalMode || 'Ambulance',
        arrivalTime: new Date(),
        status: dto.status || 'Triage',
      },
    });

    await this.createAuditLog(
      user,
      'EMERGENCY_CASE_REGISTERED',
      `Registered Emergency Case ${customId} for ${dto.patientName} (Triage: ${triageVal})`,
    );

    return created;
  }

  async updateStatus(user: any, id: string, dto: UpdateEmergencyStatusDto) {
    const erCase = await this.findCaseOrThrow(id);
    this.assertSameHospital(user, erCase.hospitalId, 'Access denied: cross-hospital emergency case modification');
    this.assertNotTransferred(erCase);

    const updated = await this.prisma.emergency.update({
      where: { id: erCase.id },
      data: { status: dto.status },
    });

    await this.createAuditLog(
      user,
      'EMERGENCY_STATUS_UPDATED',
      `Updated Emergency Case ${erCase.customId || erCase.id} status to ${dto.status}`,
    );

    return updated;
  }

  async updateTriage(user: any, id: string, dto: UpdateEmergencyTriageDto) {
    const erCase = await this.findCaseOrThrow(id);
    this.assertSameHospital(user, erCase.hospitalId, 'Access denied: cross-hospital emergency case modification');
    this.assertNotTransferred(erCase);

    const updateData: any = {};
    if (dto.triagePriority) {
      updateData.triagePriority = dto.triagePriority;
    }
    if (dto.status) {
      updateData.status = dto.status;
    }
    if (dto.vitals) {
      updateData.vitals = { ...dto.vitals } as any;
    }

    const updated = await this.prisma.emergency.update({
      where: { id: erCase.id },
      data: updateData,
    });

    await this.createAuditLog(
      user,
      'EMERGENCY_TRIAGE_UPDATED',
      `Updated triage for case ${erCase.customId || erCase.id}: Priority=${dto.triagePriority || erCase.triagePriority}`,
    );

    return updated;
  }

  async transferCase(user: any, id: string, dto: TransferEmergencyDto) {
    if (!dto.destination) {
      throw new BadRequestException('Transfer destination is required (e.g. IPD, ICU, OT)');
    }

    const erCase = await this.findCaseOrThrow(id);
    this.assertSameHospital(user, erCase.hospitalId, 'Access denied: cross-hospital emergency transfer');
    this.assertNotTransferred(erCase);
    if (erCase.status === 'Discharged') {
      throw new BadRequestException('A discharged emergency case cannot be transferred');
    }

    // The destination bed must be in the case's own hospital, and (if a ward was named) in that ward.
    let bed: any = null;
    if (dto.bedId) {
      if (!erCase.hospitalId) {
        throw new BadRequestException('Emergency case has no hospital; a bed cannot be assigned');
      }
      bed = await this.prisma.bed.findFirst({
        where: { hospitalId: erCase.hospitalId, OR: [{ id: dto.bedId }, { customId: dto.bedId }] },
      });
      if (!bed) {
        throw new NotFoundException(`Bed '${dto.bedId}' not found in this hospital facility`);
      }
      if (dto.wardType && bed.wardType !== dto.wardType) {
        throw new BadRequestException(
          `Bed ${bed.bedNumber} is in ${bed.wardType}, not the requested ward ${dto.wardType}`,
        );
      }
    }

    const tenantCtx = {
      hospitalId: erCase.hospitalId || user?.hospitalId,
      role: user?.role,
      userId: user?.userId || user?.id,
    };
    const result = await this.prisma.withTenantContext(tenantCtx, async (tx) => {
      // Claim the case first, conditional on it not being transferred already, so two
      // concurrent transfers cannot both take a bed.
      const claimed = await tx.emergency.updateMany({
        where: { id: erCase.id, status: { not: 'Transferred' } },
        data: {
          status: 'Transferred',
          transferredTo: dto.destination,
          transferredAt: new Date(),
        },
      });
      if (claimed.count !== 1) {
        throw new ConflictException('Emergency case was already transferred by another user');
      }

      // Occupy the bed only if it is still Available: an occupied bed is never overwritten.
      // Failures are not swallowed: the whole transfer rolls back.
      if (bed) {
        const occupied = await tx.bed.updateMany({
          where: { id: bed.id, hospitalId: erCase.hospitalId, status: 'Available' },
          data: {
            status: 'Occupied',
            patientId: erCase.patientId || null,
            patientName: erCase.patientName,
            doctorId: erCase.assignedDoctorId || null,
            doctorName: erCase.assignedDoctorName || null,
            admissionDate: new Date().toISOString().split('T')[0],
          },
        });
        if (occupied.count !== 1) {
          throw new ConflictException(`Bed ${bed.bedNumber} is not available (status: ${bed.status})`);
        }
      }

      return tx.emergency.findFirst({ where: { id: erCase.id } });
    });

    // wardType and notes have no columns on the emergency record: they are kept in the audit trail.
    const detail = [
      `Transferred Emergency Case ${erCase.customId || erCase.id} (${erCase.patientName}) to ${dto.destination}`,
      bed ? `bed ${bed.bedNumber} (${bed.wardType})` : dto.wardType ? `ward ${dto.wardType}` : '',
      dto.notes?.trim() ? `notes: ${dto.notes.trim()}` : '',
    ]
      .filter(Boolean)
      .join('; ');
    await this.createAuditLog(user, 'EMERGENCY_CASE_TRANSFERRED', detail);

    return result;
  }

  async getStats(user: any) {
    const where: any = {};
    if (user?.role !== 'super_admin') {
      if (!user?.hospitalId) {
        return { total: 0, triage: 0, critical: 0, admitted: 0, transferred: 0 };
      }
      where.hospitalId = user.hospitalId;
    }
    // Patients only ever see figures about their own cases, never the hospital's ER load.
    if (user?.role === 'patient') {
      if (!user.patientId) {
        return { total: 0, triage: 0, critical: 0, admitted: 0, transferred: 0 };
      }
      where.patientId = user.patientId;
    }

    const [total, triage, critical, admitted, transferred] = await Promise.all([
      this.prisma.emergency.count({ where }),
      this.prisma.emergency.count({ where: { ...where, status: 'Triage' } }),
      this.prisma.emergency.count({ where: { ...where, triagePriority: 'Critical' } }),
      this.prisma.emergency.count({ where: { ...where, status: 'Admitted' } }),
      this.prisma.emergency.count({ where: { ...where, status: 'Transferred' } }),
    ]);

    return {
      total,
      triage,
      critical,
      admitted,
      transferred,
    };
  }
}
