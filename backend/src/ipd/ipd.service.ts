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
import { codeLookupHospital, idOrCodeWhere } from '../common/utils/tenant-scope.util';
import { OwnershipService } from '../rbac/services/ownership.service';
import {
  AssignBedDto,
  CreateAdmissionDto,
  CreateDischargeSummaryDto,
  IpdQueryDto,
  TransferPatientDto,
  UpdateAdmissionDto,
  UpdateAdmissionStatusDto,
  UpdateDischargeStatusDto,
  UpdateDischargeSummaryDto,
  UpdateIpdVitalsDto,
  CreateBedDto,
  UpdateBedDto,
  UpdateBedStatusDto,
  CreateRoomDto,
  UpdateRoomDto,
} from './dto';

/** Admission statuses in which the patient still holds a bed / an open admission (DB enum spelling). */
const ACTIVE_ADMISSION_STATUSES = [
  'Admitted',
  'Bed_Assigned',
  'Under_Treatment',
  'Under_Observation',
  'Transferred',
  'Ready_for_Discharge',
] as const;

const DB_INPATIENT_STATUSES = [...ACTIVE_ADMISSION_STATUSES, 'Discharged', 'Cancelled'];
const ADMISSION_TYPES = ['Emergency', 'Planned', 'Referral', 'Transfer'];
const BED_STATUSES = ['Available', 'Occupied', 'Reserved', 'Cleaning', 'Maintenance'];
const ROOM_STATUSES = ['Available', 'Occupied', 'Cleaning', 'Maintenance'];

/** A where-clause that matches nothing (used when a scope resolves to no identity). */
const MATCH_NONE = { id: { in: [] as string[] } };

@Injectable()
export class IpdService {
  private readonly logger = new Logger(IpdService.name);

  private static readonly ADMISSION_INCLUDE = { patient: true, doctor: true } as const;
  private static readonly SUMMARY_INCLUDE = { patient: true, doctor: true, admission: true } as const;
  private static readonly ROOM_INCLUDE = { _count: { select: { beds: true } } } as const;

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

  /** API status ('Bed Assigned') -> PostgreSQL enum ('Bed_Assigned'). */
  private toDbStatus(status: string): string {
    return status.replace(/ /g, '_');
  }

  /** PostgreSQL enum ('Bed_Assigned') -> API status ('Bed Assigned'). */
  private fromDbStatus(status: string | null | undefined): string {
    return (status || '').replace(/_/g, ' ');
  }

  private actorName(currentUser: any): string {
    return currentUser.name || currentUser.username || currentUser.id;
  }

  private patientFullName(patient: any): string {
    return `${patient.firstName || ''} ${patient.lastName || ''}`.trim();
  }

  /**
   * Shapes an admission row into the response the frontend expects. Patient and doctor
   * identity fields come from the relations; `_id`, `department` and `ward` are aliases.
   */
  private formatAdmission(a: any): any {
    if (!a) return null;
    const { patient, doctor, ...rest } = a;
    return {
      ...rest,
      _id: a.id,
      status: this.fromDbStatus(a.status),
      patientCustomId: patient?.customId,
      age: patient?.age ?? 0,
      gender: patient?.gender ?? 'Other',
      doctorCustomId: doctor?.customId,
      department: a.departmentName || doctor?.department || '',
      ward: a.wardType || '',
      transfers: Array.isArray(a.transfers) ? a.transfers : [],
    };
  }

  private formatBed(b: any, currentUser?: any): any {
    if (!b) return null;
    const bed = {
      ...b,
      _id: b.id,
      ward: b.wardType,
      currentPatientId: b.patientId,
      currentPatientName: b.patientName,
      currentAdmissionId: b.admissionId,
      assignedDoctorName: b.doctorName,
    };
    // A patient may see bed availability, but who occupies a bed is another patient's PHI:
    // occupant fields are only shown on the patient's own bed.
    if (currentUser?.role === 'patient' && !this.isOwnPatient(currentUser, b.patientId)) {
      for (const k of [
        'patientId', 'patientName', 'admissionId', 'admissionDate', 'doctorId', 'doctorName',
        'currentPatientId', 'currentPatientName', 'currentAdmissionId', 'assignedDoctorName',
      ]) {
        bed[k] = null;
      }
    }
    return bed;
  }

  /** True when a patient-role user is the patient with this id. */
  private isOwnPatient(currentUser: any, patientId: string | null | undefined): boolean {
    const own = currentUser?.patientId ? currentUser.patientId.toString() : '';
    return own !== '' && !!patientId && patientId === own;
  }

  private formatRoom(r: any): any {
    if (!r) return null;
    const { _count, ...rest } = r;
    return { ...rest, _id: r.id, roomType: r.wardType, totalBeds: _count?.beds ?? 0 };
  }

  private formatVital(v: any): any {
    if (!v) return null;
    const { patient, ...rest } = v;
    const [sys, dia] = (v.bloodPressure || '').split('/').map((x: string) => parseInt(x, 10));
    return {
      ...rest,
      _id: v.id,
      patientName: patient ? this.patientFullName(patient) : undefined,
      patientCustomId: patient?.customId,
      pulse: v.heartRate,
      spo2: v.oxygenSaturation,
      bloodPressureSystolic: Number.isFinite(sys) ? sys : undefined,
      bloodPressureDiastolic: Number.isFinite(dia) ? dia : undefined,
    };
  }

  private formatSummary(s: any): any {
    if (!s) return null;
    const { patient, doctor, admission, ...rest } = s;
    return {
      ...rest,
      _id: s.id,
      patientName: patient ? this.patientFullName(patient) : admission?.patientName,
      patientCustomId: patient?.customId,
      doctorName: admission?.doctorName || doctor?.name,
      attendingDoctorId: admission?.attendingDoctorId,
      department: admission?.departmentName || doctor?.department,
      dischargeStatus: s.status,
      dischargeDiagnosis: s.finalDiagnosis,
      postDischargeMedications: s.medicationSummary,
      followUpAdvice: s.followUpInstructions,
    };
  }

  /**
   * Throws Forbidden when a non-super-admin touches a record from another hospital. Fails
   * closed: a caller or record without a hospital is refused too.
   */
  private assertSameHospital(currentUser: any, recordHospitalId: string | null | undefined, message: string) {
    if (currentUser.role === 'super_admin') return;
    const userHosp = currentUser.hospitalId ? currentUser.hospitalId.toString() : '';
    const recordHosp = recordHospitalId ? recordHospitalId.toString() : '';
    if (!userHosp || !recordHosp || userHosp !== recordHosp) {
      throw new ForbiddenException(message);
    }
  }

  /** Hospital filter for list queries: none for Super Admin, null (= return nothing) if unassigned. */
  private hospitalScope(currentUser: any): { hospitalId: string } | null | undefined {
    if (currentUser.role === 'super_admin') return undefined;
    return currentUser.hospitalId ? { hospitalId: currentUser.hospitalId.toString() } : null;
  }

  /** Patient OWN scope: a patient may only see their own admission. */
  private assertPatientOwner(currentUser: any, admission: any, message: string) {
    if (currentUser.role !== 'patient') return;
    const userPatientId = currentUser.patientId ? currentUser.patientId.toString() : '';
    const userPatientCode = (currentUser.patientCode || '').toLowerCase();
    const admPatientCode = (admission.patient?.customId || '').toLowerCase();
    const isOwner =
      (userPatientId !== '' && admission.patientId === userPatientId) ||
      (userPatientCode !== '' && admPatientCode === userPatientCode);
    if (!isOwner) throw new ForbiddenException(message);
  }

  /** Doctor ASSIGNED scope: a doctor may only see admissions in their care. */
  private assertDoctorAssigned(currentUser: any, admission: any, message: string, includeAttending = true) {
    if (currentUser.role !== 'doctor') return;
    const dId = currentUser.doctorId ? currentUser.doctorId.toString() : '';
    const dCode = (currentUser.doctorCode || '').toLowerCase();
    const admDCode = (admission.doctor?.customId || '').toLowerCase();
    const isAssigned =
      (dCode !== '' && admDCode === dCode) ||
      (dId !== '' && (admission.doctorId === dId || (includeAttending && admission.attendingDoctorId === dId)));
    if (!isAssigned) throw new ForbiddenException(message);
  }

  private async findAdmissionOrThrow(id: string, client: any = this.prisma): Promise<any> {
    const admission = await client.iPDAdmission.findFirst({
      where: { OR: [{ id }, { customId: id }] },
      include: IpdService.ADMISSION_INCLUDE,
    });
    if (!admission) {
      throw new NotFoundException('IPD admission not found');
    }
    return admission;
  }

  /**
   * Resolves a bed by id, customId or bed number. Bed numbers are only unique per hospital,
   * so the lookup is limited to the caller's hospital unless they are a super admin.
   */
  private async findBed(currentUser: any, id: string): Promise<any> {
    const where: any = { OR: [{ id }, { customId: id }, { bedNumber: id }] };
    if (currentUser.role !== 'super_admin' && currentUser.hospitalId) {
      where.AND = [{ OR: [{ id }, { customId: id }, { hospitalId: currentUser.hospitalId.toString() }] }];
    }
    return this.prisma.bed.findFirst({ where });
  }

  private async findRoom(currentUser: any, id: string): Promise<any> {
    const where: any = { OR: [{ id }, { customId: id }, { roomNumber: id }] };
    if (currentUser.role !== 'super_admin' && currentUser.hospitalId) {
      where.AND = [{ OR: [{ id }, { customId: id }, { hospitalId: currentUser.hospitalId.toString() }] }];
    }
    return this.prisma.room.findFirst({ where, include: IpdService.ROOM_INCLUDE });
  }

  /**
   * Clears occupancy from a bed and makes it available. With an admission id, only if the bed
   * is still held by that admission (or by none), so a stale reference never frees a bed that
   * now belongs to someone else.
   */
  private releaseBed(client: any, bedId: string, admissionId?: string) {
    return client.bed.updateMany({
      where: {
        id: bedId,
        ...(admissionId ? { OR: [{ admissionId }, { admissionId: null }] } : {}),
      },
      data: {
        status: 'Available',
        patientId: null,
        patientName: null,
        admissionId: null,
        admissionDate: null,
        doctorId: null,
        doctorName: null,
      },
    });
  }

  /**
   * Occupies a bed only if it is still Available (conditional update), so two concurrent
   * allocations cannot both succeed. Returns true when this call won the bed.
   */
  private async occupyBed(client: any, bedId: string, admission: any): Promise<boolean> {
    const result = await client.bed.updateMany({
      where: { id: bedId, status: 'Available' },
      data: {
        status: 'Occupied',
        patientId: admission.patientId,
        patientName: admission.patientName,
        admissionId: admission.id,
        admissionDate: admission.admissionDate,
        doctorId: admission.doctorId,
        doctorName: admission.doctorName,
      },
    });
    return result.count > 0;
  }

  /**
   * Closes an admission: releases its bed and marks admission and patient. The admission update
   * is conditional on it still being open, so two concurrent discharges cannot both run.
   */
  private async closeAdmission(
    tx: any,
    admission: any,
    outcome: 'Discharged' | 'Cancelled',
    extra: Record<string, any> = {},
  ): Promise<void> {
    const claimed = await tx.iPDAdmission.updateMany({
      where: { id: admission.id, status: { in: [...ACTIVE_ADMISSION_STATUSES] as any } },
      data: {
        status: outcome,
        ...(outcome === 'Discharged'
          ? { dischargeDate: extra.dischargeDate || new Date().toISOString().split('T')[0] }
          : {}),
        ...(extra.reason ? { dischargeReason: extra.reason } : {}),
      },
    });
    if (claimed.count !== 1) {
      throw new ConflictException('Admission was already closed or changed by another user; reload and retry');
    }
    if (admission.bedId) {
      await this.releaseBed(tx, admission.bedId, admission.id);
    }
    // A discharged patient is 'Discharged'; a cancelled admission returns them to 'Active'.
    await tx.patient.update({
      where: { id: admission.patientId },
      data: { status: outcome === 'Discharged' ? 'Discharged' : 'Active' },
    });
  }

  private paginate(query: { page?: number; limit?: number }, defaultLimit: number, maxLimit: number) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(maxLimit, Math.max(1, query.limit || defaultLimit));
    return { page, limit, skip: (page - 1) * limit };
  }

  private pagination(page: number, limit: number, total: number) {
    return { page, limit, total, totalPages: Math.ceil(total / limit) || 1 };
  }

  // =========================================================================
  // 1. IPD ADMISSIONS
  // =========================================================================

  async listAdmissions(currentUser: any, query: IpdQueryDto): Promise<any> {
    const and: any[] = [];

    // Patient OWN scope
    if (currentUser.role === 'patient') {
      const patientId = currentUser.patientId ? currentUser.patientId.toString() : '';
      const patientCode = currentUser.patientCode || '';

      if (query.patientId && query.patientId !== patientId && query.patientId !== patientCode) {
        throw new ForbiddenException(
          'Access denied: You do not have permission to query admissions of another patient',
        );
      }

      const or: any[] = [];
      if (patientId) or.push({ patientId });
      if (patientCode) or.push({ patient: { customId: patientCode } });
      and.push(or.length > 0 ? { OR: or } : MATCH_NONE);
    } else if (query.patientId) {
      and.push({ OR: [{ patientId: query.patientId }, { patient: { customId: query.patientId } }] });
    }

    // Doctor ASSIGNED scope
    if (currentUser.role === 'doctor') {
      const doctorId = currentUser.doctorId ? currentUser.doctorId.toString() : '';
      const doctorCode = currentUser.doctorCode || '';

      if (query.doctorId && query.doctorId !== doctorId && query.doctorId !== doctorCode) {
        throw new ForbiddenException(
          'Access denied: Cannot query admissions assigned to another doctor',
        );
      }

      const or: any[] = [];
      if (doctorId) {
        or.push({ doctorId });
        or.push({ attendingDoctorId: doctorId });
      }
      // Doctor codes repeat across hospitals: only the doctor's own hospital's code.
      if (doctorCode) {
        or.push({ doctor: { customId: doctorCode, hospitalId: codeLookupHospital(currentUser) ?? undefined } });
      }
      and.push(or.length > 0 ? { OR: or } : MATCH_NONE);
    } else if (query.doctorId) {
      and.push({
        OR: [
          { doctorId: query.doctorId },
          { doctor: { customId: query.doctorId, hospitalId: codeLookupHospital(currentUser) ?? undefined } },
        ],
      });
    }

    // Hospital multi-tenant isolation (fails closed: no hospital, no records)
    const hospScope = this.hospitalScope(currentUser);
    if (hospScope === null) {
      and.push(MATCH_NONE);
    } else if (hospScope) {
      and.push(hospScope);
    } else if (query.hospitalId) {
      and.push({ hospitalId: query.hospitalId });
    }

    if (query.status) {
      const dbStatus = this.toDbStatus(query.status);
      and.push(DB_INPATIENT_STATUSES.includes(dbStatus) ? { status: dbStatus } : MATCH_NONE);
    }

    if (query.admissionType) {
      and.push(ADMISSION_TYPES.includes(query.admissionType) ? { admissionType: query.admissionType } : MATCH_NONE);
    }

    if (query.department) {
      and.push({ departmentName: query.department });
    }

    if (query.dateFrom || query.dateTo) {
      const range: any = {};
      if (query.dateFrom) range.gte = query.dateFrom;
      if (query.dateTo) range.lte = query.dateTo;
      and.push({ admissionDate: range });
    }

    // Search narrows the scoped result; it is ANDed so it can never widen a patient/doctor scope.
    if (query.search && query.search.trim().length > 0) {
      const contains = { contains: query.search.trim(), mode: 'insensitive' };
      and.push({
        OR: [
          { customId: contains },
          { patientName: contains },
          { doctorName: contains },
          { roomNumber: contains },
          { bedNumber: contains },
          { reasonForAdmission: contains },
          { admissionDiagnosis: contains },
        ],
      });
    }

    const { page, limit, skip } = this.paginate(query, 20, 100);
    const where = and.length > 0 ? { AND: and } : {};

    const [data, total] = await Promise.all([
      this.prisma.iPDAdmission.findMany({
        where,
        include: IpdService.ADMISSION_INCLUDE,
        orderBy: [{ admissionDate: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: limit,
      }),
      this.prisma.iPDAdmission.count({ where }),
    ]);

    return {
      data: data.map((d: any) => this.formatAdmission(d)),
      pagination: this.pagination(page, limit, total),
    };
  }

  async getAdmissionById(currentUser: any, id: string): Promise<any> {
    const admission = await this.findAdmissionOrThrow(id);

    this.assertPatientOwner(
      currentUser,
      admission,
      'Access denied: You do not have permission to access admission records of another patient',
    );
    this.assertDoctorAssigned(
      currentUser,
      admission,
      'Access denied: You can only view admissions assigned to your clinical care',
    );
    this.assertSameHospital(
      currentUser,
      admission.hospitalId,
      'Access denied: Cannot access IPD admission from another hospital',
    );

    return this.formatAdmission(admission);
  }

  async createAdmission(currentUser: any, dto: CreateAdmissionDto): Promise<any> {
    // 1. RBAC authorization (Section 6)
    const allowedRoles = ['super_admin', 'hospital_admin', 'doctor', 'receptionist'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to create inpatient admissions`,
      );
    }

    if (currentUser.role !== 'super_admin' && !currentUser.hospitalId) {
      throw new ForbiddenException('Staff user does not have an assigned hospital ID');
    }
    let targetHospitalId: string | undefined = currentUser.hospitalId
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
            'Doctor cannot create inpatient admissions on behalf of another doctor',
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

    // Super Admin without a hospital admits into the doctor's hospital. Every record must then
    // belong to that hospital; a doctor or patient without one is refused (fails closed).
    if (!targetHospitalId) targetHospitalId = doctor.hospitalId || undefined;
    if (!targetHospitalId) {
      throw new BadRequestException('Cannot determine the hospital for this admission');
    }
    if (doctor.hospitalId !== targetHospitalId) {
      throw new ForbiddenException('Doctor belongs to a different hospital facility');
    }

    if (doctor.status === 'Inactive') {
      throw new BadRequestException('Cannot assign inpatient admission to an inactive doctor');
    }

    // 3. Patient Identity Resolution
    const patient = await this.prisma.patient.findFirst({
      where: { OR: [{ id: dto.patientId }, { customId: dto.patientId }] },
    });
    if (!patient) {
      throw new NotFoundException('Patient not found');
    }

    if (patient.hospitalId !== targetHospitalId) {
      throw new ForbiddenException('Patient belongs to a different hospital facility');
    }

    if (patient.isActive === false) {
      throw new BadRequestException('Cannot create admission for an inactive patient');
    }

    // 4. Duplicate Active Admission Prevention (Section 29)
    const existingActiveAdmission = await this.prisma.iPDAdmission.findFirst({
      where: { patientId: patient.id, status: { in: [...ACTIVE_ADMISSION_STATUSES] as any } },
    });
    if (existingActiveAdmission) {
      throw new ConflictException(
        `Patient already has an active inpatient admission (${existingActiveAdmission.customId || existingActiveAdmission.id})`,
      );
    }

    const admissionHospitalId = targetHospitalId;

    // 5. Department resolution (same hospital only)
    let resolvedDepartment = dto.department || doctor.department || 'General Medicine';
    let resolvedDepartmentId: string | undefined;
    if (dto.departmentId) {
      const dept = await this.prisma.department.findFirst({
        where: { OR: [{ id: dto.departmentId }, { code: dto.departmentId }] },
      });
      if (dept && (!admissionHospitalId || !dept.hospitalId || dept.hospitalId === admissionHospitalId)) {
        resolvedDepartment = dept.name;
        resolvedDepartmentId = dept.id;
      }
    }

    // 6. Bed allocation if provided at admission
    let assignedBed: any = null;
    if (dto.bedId) {
      const bed = await this.findBed(currentUser, dto.bedId);
      if (!bed) {
        throw new NotFoundException('Specified bed not found');
      }
      if (bed.hospitalId !== targetHospitalId) {
        throw new ForbiddenException('Bed belongs to a different hospital facility');
      }
      if (bed.status !== 'Available') {
        throw new ConflictException(`Bed '${bed.bedNumber}' is not available (status: ${bed.status})`);
      }
      assignedBed = bed;
    }

    const customId = this.generateCustomId('IPD-ADM');
    const todayStr = dto.admissionDate || new Date().toISOString().split('T')[0];
    const patientName = this.patientFullName(patient);
    const doctorName = doctor.name ? (doctor.name.startsWith('Dr.') ? doctor.name : `Dr. ${doctor.name}`) : 'Doctor';

    const saved = await this.prisma.$transaction(async (tx: any) => {
      // Mark the patient first: the UPDATE takes a row lock on the patient, so a concurrent
      // admission for the same patient waits here and then sees this one in the re-check below
      // (the check above, outside the transaction, can race).
      await tx.patient.update({ where: { id: patient.id }, data: { status: 'Inpatient' } });
      const concurrent = await tx.iPDAdmission.findFirst({
        where: { patientId: patient.id, status: { in: [...ACTIVE_ADMISSION_STATUSES] as any } },
      });
      if (concurrent) {
        throw new ConflictException(
          `Patient already has an active inpatient admission (${concurrent.customId || concurrent.id})`,
        );
      }

      const created = await tx.iPDAdmission.create({
        data: {
          customId,
          hospitalId: admissionHospitalId,
          patientId: patient.id,
          patientName,
          doctorId: doctor.id,
          doctorName,
          attendingDoctorId: doctor.id,
          departmentId: resolvedDepartmentId,
          departmentName: resolvedDepartment,
          admissionDate: todayStr,
          admissionTime: dto.admissionTime || '10:00 AM',
          admissionType: (dto.admissionType || 'Planned') as any,
          reasonForAdmission: dto.reasonForAdmission,
          admissionDiagnosis: dto.admissionDiagnosis || '',
          status: (assignedBed ? 'Bed_Assigned' : 'Admitted') as any,
          roomId: assignedBed ? assignedBed.roomId : undefined,
          roomNumber: assignedBed ? assignedBed.roomNumber || '' : '',
          bedId: assignedBed ? assignedBed.id : undefined,
          bedNumber: assignedBed ? assignedBed.bedNumber : '',
          wardType: assignedBed ? assignedBed.wardType : undefined,
          initialDeposit: dto.initialDeposit || 0,
          attendantName: dto.attendantName || '',
          attendantPhone: dto.attendantPhone || '',
          insuranceCovered: dto.insuranceCovered === true,
          notes: dto.notes || '',
          transfers: [],
          createdBy: this.actorName(currentUser),
          updatedBy: this.actorName(currentUser),
        },
      });

      // If a bed was requested, occupy it atomically; losing the race rolls the admission back (Section 10 & 30)
      if (assignedBed && !(await this.occupyBed(tx, assignedBed.id, created))) {
        throw new ConflictException(
          `Bed '${assignedBed.bedNumber}' is not available or was concurrently allocated by another user`,
        );
      }

      return tx.iPDAdmission.findFirst({ where: { id: created.id }, include: IpdService.ADMISSION_INCLUDE });
    });

    this.logger.log(
      `[Audit-Prep] Inpatient admission created: ${saved.id} (${customId}) for patient ${patient.id} by actor ${currentUser.id}`,
    );

    return this.formatAdmission(saved);
  }

  async updateAdmission(currentUser: any, id: string, dto: UpdateAdmissionDto): Promise<any> {
    const allowedRoles = ['super_admin', 'hospital_admin', 'doctor'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to edit inpatient admissions`,
      );
    }

    const admission = await this.findAdmissionOrThrow(id);
    this.assertSameHospital(
      currentUser,
      admission.hospitalId,
      'Access denied: Cannot edit IPD admission from another hospital',
    );
    this.assertDoctorAssigned(
      currentUser,
      admission,
      'Access denied: You can only edit admissions assigned to your clinical care',
    );

    if (admission.status === 'Discharged' || admission.status === 'Cancelled') {
      throw new BadRequestException(
        `Cannot edit admission in terminal status '${admission.status}'`,
      );
    }

    const data: any = { updatedBy: this.actorName(currentUser) };
    if (dto.reasonForAdmission !== undefined) data.reasonForAdmission = dto.reasonForAdmission;
    if (dto.admissionDiagnosis !== undefined) data.admissionDiagnosis = dto.admissionDiagnosis;
    if (dto.doctorNotes !== undefined) data.doctorNotes = dto.doctorNotes;
    if (dto.notes !== undefined) data.notes = dto.notes;
    if (dto.attendantName !== undefined) data.attendantName = dto.attendantName;
    if (dto.attendantPhone !== undefined) data.attendantPhone = dto.attendantPhone;
    if (dto.insuranceCovered !== undefined) data.insuranceCovered = dto.insuranceCovered;
    if (dto.initialDeposit !== undefined) data.initialDeposit = dto.initialDeposit;

    const saved = await this.prisma.iPDAdmission.update({
      where: { id: admission.id },
      data,
      include: IpdService.ADMISSION_INCLUDE,
    });
    return this.formatAdmission(saved);
  }

  async updateAdmissionStatus(
    currentUser: any,
    id: string,
    dto: UpdateAdmissionStatusDto,
  ): Promise<any> {
    const allowedRoles = ['super_admin', 'hospital_admin', 'doctor'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to change admission status`,
      );
    }

    const admission = await this.findAdmissionOrThrow(id);
    this.assertSameHospital(
      currentUser,
      admission.hospitalId,
      'Access denied: Cannot update IPD admission from another hospital',
    );
    this.assertDoctorAssigned(
      currentUser,
      admission,
      'Access denied: You can only change the status of admissions assigned to your clinical care',
    );

    const target = this.toDbStatus(dto.status);
    const isTerminal = (st: string) => st === 'Discharged' || st === 'Cancelled';

    if (isTerminal(admission.status)) {
      // Repeating the same terminal status is a harmless retry; anything else is refused.
      if (admission.status === target) return this.formatAdmission(admission);
      throw new BadRequestException(`Cannot change status of a ${admission.status} admission`);
    }
    if (target === 'Bed_Assigned' && !admission.bedId) {
      throw new BadRequestException('Assign a bed through the bed allocation endpoint first');
    }
    if (target === 'Transferred') {
      throw new BadRequestException('Use the transfer endpoint to move a patient to another bed');
    }

    const saved = await this.prisma.$transaction(async (tx: any) => {
      if (isTerminal(target)) {
        // Discharge or cancel: free the bed and update the patient together with the admission.
        await this.closeAdmission(tx, admission, target as 'Discharged' | 'Cancelled', { reason: dto.reason });
      } else {
        const data: any = { status: target };
        if (dto.reason) data.dischargeReason = dto.reason;
        const res = await tx.iPDAdmission.updateMany({ where: { id: admission.id, status: admission.status }, data });
        if (res.count !== 1) {
          throw new ConflictException('Admission was changed by another user; reload and retry');
        }
      }
      return tx.iPDAdmission.findFirst({ where: { id: admission.id }, include: IpdService.ADMISSION_INCLUDE });
    });

    this.logger.log(
      `[Audit-Prep] Inpatient admission ${saved.id} status transitioned to '${dto.status}' by actor ${currentUser.id}`,
    );

    return this.formatAdmission(saved);
  }

  // =========================================================================
  // 2. BEDS & ROOMS CRUD & OCCUPANCY
  // =========================================================================

  async listBeds(currentUser: any, query: IpdQueryDto): Promise<any> {
    const and: any[] = [];

    const hospScope = this.hospitalScope(currentUser);
    if (hospScope === null) {
      and.push(MATCH_NONE);
    } else if (hospScope) {
      and.push(hospScope);
    } else if (query.hospitalId) {
      and.push({ hospitalId: query.hospitalId });
    }

    if (query.status && query.status !== 'all') {
      and.push(BED_STATUSES.includes(query.status) ? { status: query.status } : MATCH_NONE);
    }

    const wardFilter = query.wardType || query.ward;
    if (wardFilter && wardFilter !== 'all') {
      and.push({ wardType: wardFilter });
    }

    if (query.roomId) {
      and.push({ roomId: query.roomId });
    }

    if (query.search && query.search.trim()) {
      const contains = { contains: query.search.trim(), mode: 'insensitive' };
      and.push({
        OR: [
          { bedNumber: contains },
          { roomNumber: contains },
          { wardType: contains },
          // Patients may not look other patients up by name through the bed list.
          ...(currentUser.role === 'patient' ? [] : [{ patientName: contains }]),
        ],
      });
    }

    const { page, limit, skip } = this.paginate(query, 200, 500);
    const where = and.length > 0 ? { AND: and } : {};

    const [data, total] = await Promise.all([
      this.prisma.bed.findMany({
        where,
        orderBy: [{ roomNumber: 'asc' }, { bedNumber: 'asc' }],
        skip,
        take: limit,
      }),
      this.prisma.bed.count({ where }),
    ]);

    return {
      data: data.map((d: any) => this.formatBed(d, currentUser)),
      pagination: this.pagination(page, limit, total),
    };
  }

  async getBedById(currentUser: any, id: string): Promise<any> {
    const bed = await this.findBed(currentUser, id);
    if (!bed) {
      throw new NotFoundException(`Bed '${id}' not found`);
    }
    this.assertSameHospital(currentUser, bed.hospitalId, 'Access denied: Bed belongs to another hospital facility');
    return this.formatBed(bed, currentUser);
  }

  /**
   * Resolves the room a bed goes in, within the bed's hospital: by id (wins) or by number.
   * Returns null when neither was given; throws when a given room does not exist there.
   */
  private async resolveRoomRef(hospitalId: string, roomId?: string, roomNumber?: string): Promise<any | null> {
    if (roomId) {
      const room = await this.prisma.room.findFirst({ where: { id: roomId, hospitalId } });
      if (!room) throw new NotFoundException(`Room '${roomId}' not found in this hospital facility`);
      return room;
    }
    if (roomNumber && roomNumber.trim()) {
      return this.prisma.room.findFirst({ where: { hospitalId, roomNumber: roomNumber.trim() } });
    }
    return null;
  }

  /** Resolves the hospital a bed/room is created in. Super admins must name one explicitly. */
  private resolveTargetHospital(currentUser: any, dtoHospitalId: string | undefined, what: string): string {
    let targetHospitalId = currentUser.hospitalId?.toString();
    if (currentUser.role === 'super_admin') {
      targetHospitalId = dtoHospitalId || targetHospitalId;
    }
    if (!targetHospitalId) {
      throw new BadRequestException(`Hospital ID is required to register a ${what}`);
    }
    return targetHospitalId;
  }

  async createBed(currentUser: any, dto: CreateBedDto): Promise<any> {
    const allowedRoles = ['super_admin', 'hospital_admin', 'nurse'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to create hospital beds`,
      );
    }

    const targetHospitalId = this.resolveTargetHospital(currentUser, dto.hospitalId, 'bed');
    const cleanBedNumber = dto.bedNumber.trim();

    // 1. Duplicate Bed Number check within this hospital
    const existing = await this.prisma.bed.findFirst({
      where: { hospitalId: targetHospitalId, bedNumber: cleanBedNumber },
    });
    if (existing) {
      throw new ConflictException(
        `Bed number '${cleanBedNumber}' already exists in this hospital facility`,
      );
    }

    // 2. Validate initial status: Cannot create occupied bed directly without admission
    if (dto.status === 'Occupied') {
      throw new BadRequestException(
        'Cannot create a bed with initial status Occupied. Bed occupancy must be assigned via patient admission.',
      );
    }

    // 3. Resolve the room (an unknown roomId is an error, not a silent fallback), or
    //    auto-provision one from a room number (a bed always belongs to a room)
    const wardType = dto.wardType || (dto.ward as any) || undefined;
    let room: any = await this.resolveRoomRef(targetHospitalId, dto.roomId, dto.roomNumber);
    if (!room && !dto.roomId && dto.roomNumber) {
      room = await this.prisma.room.create({
        data: {
          customId: this.generateCustomId('RM'),
          hospitalId: targetHospitalId,
          roomNumber: dto.roomNumber.trim(),
          wardType: wardType || 'General Ward',
          floor: dto.floor || 1,
          capacity: 4,
          status: 'Available',
          isActive: true,
        },
      });
    }
    if (!room) {
      throw new BadRequestException('A valid room is required to register a bed');
    }

    const assignedWard = wardType || room.wardType || 'General Ward';
    const assignedFloor = dto.floor !== undefined ? Number(dto.floor) : room.floor || 1;

    // 4. Create bed
    const newBed = await this.prisma.bed.create({
      data: {
        customId: dto.customId || this.generateCustomId('BED'),
        hospitalId: targetHospitalId,
        roomId: room.id,
        roomNumber: room.roomNumber,
        bedNumber: cleanBedNumber,
        wardType: assignedWard,
        floor: assignedFloor,
        type: dto.type || 'Standard',
        dailyRate: dto.dailyRate !== undefined ? Number(dto.dailyRate) : 150,
        status: (dto.status || 'Available') as any,
        hasOxygen: dto.hasOxygen !== false,
        hasVentilator: Boolean(dto.hasVentilator),
      },
    });

    this.logger.log(`[Beds] Created bed ${newBed.bedNumber} (ID: ${newBed.id}) in hospital ${targetHospitalId}`);
    return this.formatBed(newBed);
  }

  /** Throws when a bed still has a patient or an open admission on it. */
  private async assertBedVacant(bed: any, message: (admRef: string) => string, directMessage: string) {
    if (bed.patientId || bed.admissionId) {
      throw new BadRequestException(directMessage);
    }
    const activeAdm = await this.prisma.iPDAdmission.findFirst({
      where: { bedId: bed.id, status: { in: [...ACTIVE_ADMISSION_STATUSES] as any } },
    });
    if (activeAdm) {
      throw new BadRequestException(message(activeAdm.customId || activeAdm.id));
    }
  }

  async updateBed(currentUser: any, id: string, dto: UpdateBedDto): Promise<any> {
    const allowedRoles = ['super_admin', 'hospital_admin', 'nurse'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to edit hospital beds`,
      );
    }

    const bed = await this.findBed(currentUser, id);
    if (!bed) {
      throw new NotFoundException(`Bed '${id}' not found`);
    }
    this.assertSameHospital(currentUser, bed.hospitalId, 'Access denied: Bed belongs to another hospital facility');

    const data: any = {};

    // 1. Duplicate check if bedNumber is modified
    if (dto.bedNumber && dto.bedNumber.trim() !== bed.bedNumber) {
      const cleanBedNum = dto.bedNumber.trim();
      const duplicate = await this.prisma.bed.findFirst({
        where: { id: { not: bed.id }, hospitalId: bed.hospitalId, bedNumber: cleanBedNum },
      });
      if (duplicate) {
        throw new ConflictException(
          `Bed number '${cleanBedNum}' already exists in this hospital facility`,
        );
      }
      data.bedNumber = cleanBedNum;
    }

    // 2. Validate status update if bed is currently occupied
    if (dto.status && dto.status !== bed.status) {
      if (bed.status === 'Occupied' && dto.status === 'Available') {
        await this.assertBedVacant(
          bed,
          (ref) =>
            `Cannot set bed status to Available while it is occupied by an active inpatient admission (${ref}). Please discharge or transfer the patient first.`,
          'Cannot set bed status to Available while it is occupied by an active patient. Please discharge or transfer the patient first.',
        );
      }
      data.status = dto.status;
    }

    // 3. Move to another room (by roomId, or by roomNumber). The room must exist in the bed's
    //    hospital: roomId and roomNumber are always changed together, never one alone.
    let movedTo: any = null;
    const roomChanged =
      (dto.roomId && dto.roomId !== bed.roomId) ||
      (!dto.roomId && dto.roomNumber && dto.roomNumber.trim() !== bed.roomNumber);
    if (roomChanged) {
      movedTo = await this.resolveRoomRef(bed.hospitalId, dto.roomId, dto.roomNumber);
      if (!movedTo) {
        throw new NotFoundException(
          `Room '${dto.roomNumber!.trim()}' not found in this hospital facility; create the room first`,
        );
      }
      data.roomId = movedTo.id;
      data.roomNumber = movedTo.roomNumber;
    }

    const wardType = dto.wardType || (dto.ward as any);
    if (wardType) data.wardType = wardType;
    if (dto.floor !== undefined) data.floor = Number(dto.floor);
    if (dto.dailyRate !== undefined) data.dailyRate = Number(dto.dailyRate);
    if (dto.type) data.type = dto.type;
    if (dto.hasOxygen !== undefined) data.hasOxygen = Boolean(dto.hasOxygen);
    if (dto.hasVentilator !== undefined) data.hasVentilator = Boolean(dto.hasVentilator);

    const saved = await this.prisma.$transaction(async (tx: any) => {
      const updated = await tx.bed.update({ where: { id: bed.id }, data });
      // An occupied bed carries its admission with it: keep the admission's location in step.
      if (bed.admissionId && (movedTo || data.bedNumber || data.wardType)) {
        await tx.iPDAdmission.updateMany({
          where: { id: bed.admissionId, bedId: bed.id },
          data: {
            ...(movedTo ? { roomId: movedTo.id, roomNumber: movedTo.roomNumber } : {}),
            ...(data.bedNumber ? { bedNumber: data.bedNumber } : {}),
            ...(data.wardType ? { wardType: data.wardType } : {}),
          },
        });
      }
      return updated;
    });

    this.logger.log(`[Beds] Updated bed ${saved.bedNumber} (${saved.id})`);
    return this.formatBed(saved);
  }

  async updateBedStatus(currentUser: any, id: string, dto: UpdateBedStatusDto): Promise<any> {
    const allowedRoles = ['super_admin', 'hospital_admin', 'nurse', 'doctor'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to update bed status`,
      );
    }

    const bed = await this.findBed(currentUser, id);
    if (!bed) {
      throw new NotFoundException(`Bed '${id}' not found`);
    }
    this.assertSameHospital(currentUser, bed.hospitalId, 'Access denied: Bed belongs to another hospital facility');

    // Doctors may only change beds held by their own patients' admissions.
    if (currentUser.role === 'doctor') {
      const admission = bed.admissionId
        ? await this.prisma.iPDAdmission.findFirst({ where: { id: bed.admissionId }, include: IpdService.ADMISSION_INCLUDE })
        : null;
      if (!admission) {
        throw new ForbiddenException('Doctors may only update beds occupied by patients in their care');
      }
      this.assertDoctorAssigned(
        currentUser,
        admission,
        'Access denied: This bed is occupied by a patient assigned to another doctor',
      );
    }

    const data: any = { status: dto.status };
    if (bed.status === 'Occupied' && dto.status === 'Available') {
      await this.assertBedVacant(
        bed,
        (ref) =>
          `Cannot mark occupied bed as Available while active admission (${ref}) is assigned. Please discharge or transfer the patient first.`,
        'Cannot mark occupied bed with an active patient as Available. Please discharge or transfer the patient first.',
      );
      Object.assign(data, {
        patientId: null,
        patientName: null,
        admissionId: null,
        admissionDate: null,
        doctorId: null,
        doctorName: null,
      });
    }
    if (dto.status === 'Cleaning') data.lastCleanedAt = new Date();

    const saved = await this.prisma.bed.update({ where: { id: bed.id }, data });
    return this.formatBed(saved, currentUser);
  }

  async deleteBed(currentUser: any, id: string): Promise<any> {
    const allowedRoles = ['super_admin', 'hospital_admin'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to delete hospital beds`,
      );
    }

    const bed = await this.findBed(currentUser, id);
    if (!bed) {
      throw new NotFoundException(`Bed '${id}' not found`);
    }
    this.assertSameHospital(currentUser, bed.hospitalId, 'Access denied: Bed belongs to another hospital facility');

    // 1. Prevent deleting occupied beds
    if (bed.status === 'Occupied' || bed.patientId || bed.admissionId) {
      throw new BadRequestException(
        'Cannot delete bed that is currently occupied or assigned to an inpatient',
      );
    }

    // 2. Prevent deleting bed referenced by any active admission
    const activeAdm = await this.prisma.iPDAdmission.findFirst({
      where: { bedId: bed.id, status: { in: [...ACTIVE_ADMISSION_STATUSES] as any } },
    });
    if (activeAdm) {
      throw new BadRequestException(
        'Cannot delete bed that is referenced by an active inpatient admission',
      );
    }

    await this.prisma.bed.delete({ where: { id: bed.id } });

    this.logger.log(`[Beds] Deleted bed ${bed.bedNumber} (${bed.id})`);
    return {
      success: true,
      message: `Bed ${bed.bedNumber} successfully deleted`,
      deletedBedId: bed.id,
    };
  }

  async listRooms(currentUser: any, query: IpdQueryDto): Promise<any> {
    const and: any[] = [];

    const hospScope = this.hospitalScope(currentUser);
    if (hospScope === null) {
      and.push(MATCH_NONE);
    } else if (hospScope) {
      and.push(hospScope);
    } else if (query.hospitalId) {
      and.push({ hospitalId: query.hospitalId });
    }

    if (query.status && query.status !== 'all') {
      and.push(ROOM_STATUSES.includes(query.status) ? { status: query.status } : MATCH_NONE);
    }

    // The frontend sends `type`; `roomType` is the documented name.
    const roomType = query.roomType || query.type;
    if (roomType && roomType !== 'all') {
      and.push({ wardType: roomType });
    }

    if (query.floor !== undefined) {
      and.push({ floor: query.floor });
    }

    if (query.search && query.search.trim()) {
      const contains = { contains: query.search.trim(), mode: 'insensitive' };
      and.push({ OR: [{ roomNumber: contains }, { wardType: contains }, { departmentName: contains }] });
    }

    const { page, limit, skip } = this.paginate(query, 100, 500);
    const where = and.length > 0 ? { AND: and } : {};

    const [data, total] = await Promise.all([
      this.prisma.room.findMany({
        where,
        include: IpdService.ROOM_INCLUDE,
        orderBy: { roomNumber: 'asc' },
        skip,
        take: limit,
      }),
      this.prisma.room.count({ where }),
    ]);

    return {
      data: data.map((d: any) => this.formatRoom(d)),
      pagination: this.pagination(page, limit, total),
    };
  }

  async getRoomById(currentUser: any, id: string): Promise<any> {
    const room = await this.findRoom(currentUser, id);
    if (!room) {
      throw new NotFoundException(`Room '${id}' not found`);
    }
    this.assertSameHospital(currentUser, room.hospitalId, 'Access denied: Room belongs to another hospital facility');
    return this.formatRoom(room);
  }

  async createRoom(currentUser: any, dto: CreateRoomDto): Promise<any> {
    const allowedRoles = ['super_admin', 'hospital_admin'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to create hospital rooms`,
      );
    }

    const targetHospitalId = this.resolveTargetHospital(currentUser, dto.hospitalId, 'room');
    const cleanRoomNumber = dto.roomNumber.trim();

    const existing = await this.prisma.room.findFirst({
      where: { hospitalId: targetHospitalId, roomNumber: cleanRoomNumber },
    });
    if (existing) {
      throw new ConflictException(
        `Room '${cleanRoomNumber}' already exists in this hospital facility`,
      );
    }

    const newRoom = await this.prisma.room.create({
      data: {
        customId: dto.customId || this.generateCustomId('RM'),
        hospitalId: targetHospitalId,
        roomNumber: cleanRoomNumber,
        wardType: dto.roomType || 'General Ward',
        floor: dto.floor !== undefined ? Number(dto.floor) : 1,
        capacity: dto.capacity !== undefined ? Number(dto.capacity) : 4,
        status: (dto.status || 'Available') as any,
        departmentId: dto.departmentId || undefined,
        departmentName: dto.departmentName || '',
        isActive: true,
      },
      include: IpdService.ROOM_INCLUDE,
    });

    this.logger.log(`[Rooms] Created room ${newRoom.roomNumber} (${newRoom.id})`);
    return this.formatRoom(newRoom);
  }

  async updateRoom(currentUser: any, id: string, dto: UpdateRoomDto): Promise<any> {
    const allowedRoles = ['super_admin', 'hospital_admin'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to update hospital rooms`,
      );
    }

    const room = await this.findRoom(currentUser, id);
    if (!room) {
      throw new NotFoundException(`Room '${id}' not found`);
    }
    this.assertSameHospital(currentUser, room.hospitalId, 'Access denied: Room belongs to another hospital facility');

    const data: any = {};
    if (dto.roomNumber && dto.roomNumber.trim() !== room.roomNumber) {
      const cleanRoomNum = dto.roomNumber.trim();
      const duplicate = await this.prisma.room.findFirst({
        where: { id: { not: room.id }, hospitalId: room.hospitalId, roomNumber: cleanRoomNum },
      });
      if (duplicate) {
        throw new ConflictException(
          `Room '${cleanRoomNum}' already exists in this hospital facility`,
        );
      }
      data.roomNumber = cleanRoomNum;
    }

    if (dto.roomType) data.wardType = dto.roomType;
    if (dto.floor !== undefined) data.floor = Number(dto.floor);
    if (dto.capacity !== undefined) data.capacity = Number(dto.capacity);
    if (dto.status) data.status = dto.status;
    if (dto.departmentId !== undefined) data.departmentId = dto.departmentId || null;
    if (dto.departmentName !== undefined) data.departmentName = dto.departmentName;

    const saved = await this.prisma.$transaction(async (tx: any) => {
      const updated = await tx.room.update({ where: { id: room.id }, data, include: IpdService.ROOM_INCLUDE });
      // Beds carry a denormalised room number; keep it in step with a rename.
      if (data.roomNumber) {
        await tx.bed.updateMany({ where: { roomId: room.id }, data: { roomNumber: data.roomNumber } });
      }
      return updated;
    });

    return this.formatRoom(saved);
  }

  async deleteRoom(currentUser: any, id: string): Promise<any> {
    const allowedRoles = ['super_admin', 'hospital_admin'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to delete hospital rooms`,
      );
    }

    const room = await this.findRoom(currentUser, id);
    if (!room) {
      throw new NotFoundException(`Room '${id}' not found`);
    }
    this.assertSameHospital(currentUser, room.hospitalId, 'Access denied: Room belongs to another hospital facility');

    // Check if room has occupied beds
    const occupiedBed = await this.prisma.bed.findFirst({
      where: { roomId: room.id, OR: [{ status: 'Occupied' }, { admissionId: { not: null } }] },
    });
    if (occupiedBed) {
      throw new BadRequestException(
        `Cannot delete room '${room.roomNumber}' because bed '${occupiedBed.bedNumber}' inside it is currently occupied`,
      );
    }

    // Delete the (unoccupied) beds inside this room together with the room
    await this.prisma.$transaction(async (tx: any) => {
      await tx.bed.deleteMany({ where: { roomId: room.id } });
      await tx.room.delete({ where: { id: room.id } });
    });

    return {
      success: true,
      message: `Room ${room.roomNumber} successfully deleted`,
    };
  }

  /** Resolves an optional explicit room for bed allocation, limited to the bed's hospital. */
  private async resolveRoomForBed(roomId: string | undefined, bed: any): Promise<{ roomId: string; roomNumber: string }> {
    if (roomId) {
      const room = await this.prisma.room.findFirst({ where: { id: roomId, hospitalId: bed.hospitalId } });
      if (room) return { roomId: room.id, roomNumber: room.roomNumber };
    }
    return { roomId: bed.roomId, roomNumber: bed.roomNumber || '' };
  }

  /**
   * Optimistic update of an admission's location: applies only if the admission is still open
   * and still on the bed it was read with. Otherwise another change won the race: 409.
   */
  private async claimAdmissionMove(tx: any, admission: any, data: Record<string, any>): Promise<void> {
    const res = await tx.iPDAdmission.updateMany({
      where: {
        id: admission.id,
        bedId: admission.bedId ?? null,
        status: { in: [...ACTIVE_ADMISSION_STATUSES] as any },
      },
      data,
    });
    if (res.count !== 1) {
      throw new ConflictException('Admission was changed by another user (bed or status); reload and retry');
    }
  }

  async assignBed(currentUser: any, admissionId: string, dto: AssignBedDto): Promise<any> {
    const allowedRoles = ['nurse', 'doctor', 'hospital_admin', 'super_admin'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to allocate inpatient beds`,
      );
    }

    const admission = await this.findAdmissionOrThrow(admissionId);
    this.assertSameHospital(
      currentUser,
      admission.hospitalId,
      'Access denied: Cannot allocate bed for admission belonging to another hospital',
    );
    this.assertDoctorAssigned(
      currentUser,
      admission,
      'Access denied: You can only allocate beds for admissions assigned to your clinical care',
    );

    if (admission.status === 'Discharged' || admission.status === 'Cancelled') {
      throw new BadRequestException(
        `Cannot allocate bed to admission in terminal status '${admission.status}'`,
      );
    }

    const bed = await this.findBed(currentUser, dto.bedId);
    if (!bed) {
      throw new NotFoundException('Bed not found');
    }
    this.assertSameHospital(currentUser, bed.hospitalId, 'Bed belongs to a different hospital facility');

    const room = await this.resolveRoomForBed(dto.roomId, bed);

    const saved = await this.prisma.$transaction(async (tx: any) => {
      // 1. Claim the admission, conditional on it still holding the bed we read and still being
      //    open. This locks the admission row, so two concurrent allocations for one admission
      //    cannot both succeed and leave a bed occupied by nobody's record.
      await this.claimAdmissionMove(tx, admission, {
        bedId: bed.id,
        bedNumber: bed.bedNumber,
        roomId: room.roomId,
        roomNumber: room.roomNumber,
        wardType: bed.wardType,
        ...(admission.status === 'Admitted' ? { status: 'Bed_Assigned' } : {}),
      });

      // 2. Section 10 & 30: occupy the new bed only if it is still Available
      if (!(await this.occupyBed(tx, bed.id, admission))) {
        throw new ConflictException(
          `Bed '${bed.bedNumber}' is not available or was concurrently allocated by another user`,
        );
      }

      // 3. Free the previous bed, if it is still held by this admission
      if (admission.bedId && admission.bedId !== bed.id) {
        await this.releaseBed(tx, admission.bedId, admission.id);
      }

      return tx.iPDAdmission.findFirst({ where: { id: admission.id }, include: IpdService.ADMISSION_INCLUDE });
    });

    this.logger.log(
      `[Audit-Prep] Bed ${bed.bedNumber} allocated to admission ${admission.id} by actor ${currentUser.id}`,
    );

    return this.formatAdmission(saved);
  }

  async transferPatient(
    currentUser: any,
    admissionId: string,
    dto: TransferPatientDto,
  ): Promise<any> {
    const allowedRoles = ['nurse', 'doctor', 'hospital_admin', 'super_admin'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to transfer inpatient patients`,
      );
    }

    const admission = await this.findAdmissionOrThrow(admissionId);
    this.assertSameHospital(
      currentUser,
      admission.hospitalId,
      'Access denied: Cannot transfer patient for admission belonging to another hospital',
    );
    this.assertDoctorAssigned(
      currentUser,
      admission,
      'Access denied: You can only transfer patients assigned to your clinical care',
    );

    if (admission.status === 'Discharged' || admission.status === 'Cancelled') {
      throw new BadRequestException(
        `Cannot transfer patient in terminal status '${admission.status}'`,
      );
    }

    const destinationBed = await this.findBed(currentUser, dto.newBedId);
    if (!destinationBed) {
      throw new NotFoundException('Destination bed not found');
    }
    this.assertSameHospital(
      currentUser,
      destinationBed.hospitalId,
      'Destination bed belongs to a different hospital facility',
    );

    const room = await this.resolveRoomForBed(dto.newRoomId, destinationBed);

    const transfer = {
      transferredAt: new Date().toISOString(),
      transferredBy: this.actorName(currentUser),
      previousRoomId: admission.roomId,
      previousRoomNumber: admission.roomNumber,
      previousBedId: admission.bedId,
      previousBedNumber: admission.bedNumber,
      newRoomId: room.roomId,
      newRoomNumber: room.roomNumber,
      newBedId: destinationBed.id,
      newBedNumber: destinationBed.bedNumber,
      reason: dto.reason,
    };

    if (destinationBed.id === admission.bedId) {
      throw new BadRequestException('Patient is already in this bed');
    }

    const saved = await this.prisma.$transaction(async (tx: any) => {
      // 1. Claim the admission (still open, still on the source bed): see claimAdmissionMove.
      const previousTransfers = Array.isArray(admission.transfers) ? admission.transfers : [];
      await this.claimAdmissionMove(tx, admission, {
        bedId: destinationBed.id,
        bedNumber: destinationBed.bedNumber,
        roomId: room.roomId,
        roomNumber: room.roomNumber,
        wardType: destinationBed.wardType,
        status: 'Transferred',
        transfers: [...previousTransfers, transfer],
      });

      // 2. Section 12 & 30: occupy the destination only if it is still Available
      if (!(await this.occupyBed(tx, destinationBed.id, admission))) {
        throw new ConflictException(
          `Destination bed '${destinationBed.bedNumber}' is not available or concurrently occupied`,
        );
      }

      // 3. Release the source bed, if it is still held by this admission
      if (admission.bedId) {
        await this.releaseBed(tx, admission.bedId, admission.id);
      }

      return tx.iPDAdmission.findFirst({ where: { id: admission.id }, include: IpdService.ADMISSION_INCLUDE });
    });

    this.logger.log(
      `[Audit-Prep] Patient ${admission.patientName} transferred from bed ${admission.bedNumber} to ${destinationBed.bedNumber} by actor ${currentUser.id}`,
    );

    return this.formatAdmission(saved);
  }

  // =========================================================================
  // 3. IPD VITALS
  // =========================================================================

  async listVitals(currentUser: any, admissionId: string, query: IpdQueryDto): Promise<any> {
    const admission = await this.findAdmissionOrThrow(admissionId);

    this.assertPatientOwner(
      currentUser,
      admission,
      'Access denied: You do not have permission to access vitals of another patient',
    );
    this.assertDoctorAssigned(
      currentUser,
      admission,
      'Access denied: You can only view vitals of patients assigned to your clinical care',
      false,
    );
    this.assertSameHospital(
      currentUser,
      admission.hospitalId,
      'Access denied: Cannot access vitals from another hospital',
    );

    const where: any = { admissionId: admission.id };
    const from = query.dateFrom ? new Date(query.dateFrom) : null;
    const to = query.dateTo ? new Date(query.dateTo) : null;
    if ((from && !isNaN(from.getTime())) || (to && !isNaN(to.getTime()))) {
      where.recordedAt = {};
      if (from && !isNaN(from.getTime())) where.recordedAt.gte = from;
      if (to && !isNaN(to.getTime())) where.recordedAt.lte = to;
    }

    const { page, limit, skip } = this.paginate(query, 20, 100);

    const [data, total] = await Promise.all([
      this.prisma.vital.findMany({
        where,
        include: { patient: true },
        orderBy: { recordedAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.vital.count({ where }),
    ]);

    return {
      data: data.map((d: any) => this.formatVital(d)),
      pagination: this.pagination(page, limit, total),
    };
  }

  async recordVitals(
    currentUser: any,
    admissionId: string,
    dto: UpdateIpdVitalsDto,
  ): Promise<any> {
    const allowedRoles = ['nurse', 'doctor', 'hospital_admin', 'super_admin'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to record inpatient vitals`,
      );
    }

    const admission = await this.findAdmissionOrThrow(admissionId);
    this.assertSameHospital(
      currentUser,
      admission.hospitalId,
      'Access denied: Cannot record vitals for admission from another hospital',
    );
    this.assertDoctorAssigned(
      currentUser,
      admission,
      'Access denied: You can only record vitals for patients assigned to your clinical care',
    );

    if (admission.status === 'Discharged' || admission.status === 'Cancelled') {
      throw new BadRequestException(
        `Cannot record vitals for admission in terminal status '${admission.status}'`,
      );
    }

    const systolic = dto.bloodPressureSystolic || 120;
    const diastolic = dto.bloodPressureDiastolic || 80;

    const saved = await this.prisma.vital.create({
      data: {
        hospitalId: admission.hospitalId || (currentUser.hospitalId ? currentUser.hospitalId.toString() : undefined),
        admissionId: admission.id,
        patientId: admission.patientId,
        temperature: dto.temperature || 37.0,
        heartRate: Math.round(dto.pulse || 72),
        respiratoryRate: Math.round(dto.respiratoryRate || 16),
        bloodPressure: dto.bloodPressure || `${systolic}/${diastolic}`,
        oxygenSaturation: Math.round(dto.oxygenSaturation || 98),
        weight: dto.weight,
        height: dto.height,
        painScore: dto.painScore || 0,
        notes: dto.notes || '',
        recordedBy: this.actorName(currentUser),
      },
      include: { patient: true },
    });

    return this.formatVital(saved);
  }

  async updateVital(currentUser: any, id: string, dto: UpdateIpdVitalsDto): Promise<any> {
    const allowedRoles = ['nurse', 'doctor', 'hospital_admin', 'super_admin'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to edit inpatient vitals`,
      );
    }

    const vital = await this.prisma.vital.findFirst({
      where: { id },
      include: { admission: { include: IpdService.ADMISSION_INCLUDE } },
    });
    if (!vital) {
      throw new NotFoundException('Vital record not found');
    }

    this.assertSameHospital(
      currentUser,
      vital.hospitalId || vital.admission?.hospitalId,
      'Access denied: Cannot edit vital record from another hospital',
    );
    if (currentUser.role === 'doctor') {
      if (!vital.admission) {
        throw new ForbiddenException('Doctors may only correct vitals recorded on their own admissions');
      }
      this.assertDoctorAssigned(
        currentUser,
        vital.admission,
        'Access denied: You can only correct vitals of patients assigned to your clinical care',
      );
    }

    // Section 17: Preserving clinical observations without silent rewriting
    if (!dto.correctionReason || dto.correctionReason.trim().length === 0) {
      throw new BadRequestException(
        'Modifying historical clinical vitals requires an explicit correctionReason for medical audit',
      );
    }

    const data: any = {
      previousValue: JSON.stringify({
        temperature: vital.temperature,
        pulse: vital.heartRate,
        respiratoryRate: vital.respiratoryRate,
        bloodPressure: vital.bloodPressure,
        oxygenSaturation: vital.oxygenSaturation,
      }),
      isCorrection: true,
      correctionReason: dto.correctionReason.trim(),
    };

    if (dto.temperature !== undefined) data.temperature = dto.temperature;
    if (dto.pulse !== undefined) data.heartRate = Math.round(dto.pulse);
    if (dto.respiratoryRate !== undefined) data.respiratoryRate = Math.round(dto.respiratoryRate);
    if (dto.bloodPressure !== undefined) {
      data.bloodPressure = dto.bloodPressure;
    } else if (dto.bloodPressureSystolic !== undefined || dto.bloodPressureDiastolic !== undefined) {
      const [sys, dia] = (vital.bloodPressure || '120/80').split('/');
      data.bloodPressure = `${dto.bloodPressureSystolic ?? sys}/${dto.bloodPressureDiastolic ?? dia}`;
    }
    if (dto.oxygenSaturation !== undefined) data.oxygenSaturation = Math.round(dto.oxygenSaturation);
    if (dto.painScore !== undefined) data.painScore = dto.painScore;
    if (dto.notes !== undefined) data.notes = dto.notes;

    const saved = await this.prisma.vital.update({
      where: { id: vital.id },
      data,
      include: { patient: true },
    });
    return this.formatVital(saved);
  }

  // =========================================================================
  // 4. DISCHARGE SUMMARY & WORKFLOW
  // =========================================================================

  async getDischargeSummary(currentUser: any, admissionId: string): Promise<any> {
    const admission = await this.findAdmissionOrThrow(admissionId);

    this.assertPatientOwner(
      currentUser,
      admission,
      'Access denied: You do not have permission to view discharge summary of another patient',
    );
    this.assertDoctorAssigned(
      currentUser,
      admission,
      'Access denied: You can only view discharge summaries for patients assigned to your clinical care',
      false,
    );
    this.assertSameHospital(
      currentUser,
      admission.hospitalId,
      'Access denied: Cannot access discharge summary from another hospital',
    );

    const summary = await this.prisma.dischargeSummary.findFirst({
      where: { admissionId: admission.id },
      include: IpdService.SUMMARY_INCLUDE,
    });
    if (!summary) {
      throw new NotFoundException('Discharge summary not found for this admission');
    }

    return this.formatSummary(summary);
  }

  async createDischargeSummary(
    currentUser: any,
    admissionId: string,
    dto: CreateDischargeSummaryDto,
  ): Promise<any> {
    const allowedRoles = ['doctor', 'hospital_admin', 'super_admin'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to create discharge summaries`,
      );
    }

    const admission = await this.findAdmissionOrThrow(admissionId);
    this.assertSameHospital(
      currentUser,
      admission.hospitalId,
      'Access denied: Cannot author discharge summary for admission from another hospital',
    );
    this.assertDoctorAssigned(
      currentUser,
      admission,
      'Access denied: You can only author discharge summaries for patients assigned to your clinical care',
    );

    if (admission.status === 'Cancelled') {
      throw new BadRequestException('Cannot author a discharge summary for a cancelled admission');
    }

    // Creating a summary already marked Approved/Discharged is an approval: it executes the
    // discharge in the same transaction, exactly as approving it afterwards would.
    const initialStatus = dto.status || 'Draft';
    const executesDischarge = initialStatus === 'Approved' || initialStatus === 'Discharged';

    // Duplicate discharge summary check
    const existing = await this.prisma.dischargeSummary.findFirst({ where: { admissionId: admission.id } });
    if (existing) {
      throw new ConflictException(
        'A discharge summary has already been created for this admission',
      );
    }

    const customId = this.generateCustomId('DIS');
    const saved = await this.prisma.$transaction(async (tx: any) => {
      const created = await tx.dischargeSummary.create({
        data: {
          customId,
          hospitalId: admission.hospitalId,
          admissionId: admission.id,
          patientId: admission.patientId,
          doctorId: admission.doctorId,
          admissionDate: admission.admissionDate,
          dischargeDate: dto.dischargeDate,
          dischargeType: dto.dischargeType || 'Normal',
          finalDiagnosis: dto.finalDiagnosis,
          admissionDiagnosis: dto.admissionDiagnosis || admission.admissionDiagnosis,
          treatmentSummary: dto.treatmentSummary || '',
          proceduresPerformed: dto.proceduresPerformed || '',
          investigationSummary: dto.investigationSummary || '',
          medicationSummary: dto.medicationSummary || '',
          conditionAtDischarge: dto.conditionAtDischarge || 'Stable',
          dischargeInstructions: dto.dischargeInstructions || '',
          followUpInstructions: dto.followUpInstructions || '',
          followUpDate: dto.followUpDate,
          notes: dto.notes || '',
          status: initialStatus,
          preparedBy: this.actorName(currentUser),
          ...(executesDischarge
            ? { approvedBy: this.actorName(currentUser), approvedAt: new Date().toISOString() }
            : {}),
        },
        include: IpdService.SUMMARY_INCLUDE,
      });

      if (admission.status !== 'Discharged') {
        if (executesDischarge) {
          await this.closeAdmission(tx, admission, 'Discharged', { dischargeDate: dto.dischargeDate });
        } else {
          // Advance the open admission to 'Ready for Discharge'
          await tx.iPDAdmission.update({ where: { id: admission.id }, data: { status: 'Ready_for_Discharge' } });
        }
      }
      return created;
    });

    this.logger.log(
      `[Audit-Prep] Discharge summary authored: ${saved.id} (${customId}) for admission ${admission.id} by actor ${currentUser.id}`,
    );

    return this.formatSummary(saved);
  }

  /** Finds a discharge summary by its id, its customId, or the id of its admission. */
  private async findSummaryOrThrow(id: string): Promise<any> {
    const summary = await this.prisma.dischargeSummary.findFirst({
      where: { OR: [{ id }, { customId: id }, { admissionId: id }] },
      include: IpdService.SUMMARY_INCLUDE,
    });
    if (!summary) {
      throw new NotFoundException('Discharge summary not found');
    }
    return summary;
  }

  async updateDischargeSummary(
    currentUser: any,
    id: string,
    dto: UpdateDischargeSummaryDto,
  ): Promise<any> {
    const allowedRoles = ['doctor', 'hospital_admin', 'super_admin'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to edit discharge summaries`,
      );
    }

    const summary = await this.findSummaryOrThrow(id);
    this.assertSameHospital(
      currentUser,
      summary.hospitalId,
      'Access denied: Cannot edit discharge summary from another hospital',
    );
    this.assertDoctorAssigned(
      currentUser,
      { ...(summary.admission || {}), doctorId: summary.admission?.doctorId ?? summary.doctorId, doctor: summary.doctor },
      'Access denied: You can only edit discharge summaries for patients assigned to your clinical care',
    );

    if (summary.status === 'Discharged') {
      throw new BadRequestException('Cannot edit a finalized/discharged summary');
    }

    const data: any = {};
    if (dto.dischargeDate !== undefined) data.dischargeDate = dto.dischargeDate;
    if (dto.dischargeType !== undefined) data.dischargeType = dto.dischargeType;
    if (dto.finalDiagnosis !== undefined) data.finalDiagnosis = dto.finalDiagnosis;
    if (dto.admissionDiagnosis !== undefined) data.admissionDiagnosis = dto.admissionDiagnosis;
    if (dto.treatmentSummary !== undefined) data.treatmentSummary = dto.treatmentSummary;
    if (dto.proceduresPerformed !== undefined) data.proceduresPerformed = dto.proceduresPerformed;
    if (dto.investigationSummary !== undefined) data.investigationSummary = dto.investigationSummary;
    if (dto.medicationSummary !== undefined) data.medicationSummary = dto.medicationSummary;
    if (dto.conditionAtDischarge !== undefined) data.conditionAtDischarge = dto.conditionAtDischarge;
    if (dto.dischargeInstructions !== undefined) data.dischargeInstructions = dto.dischargeInstructions;
    if (dto.followUpInstructions !== undefined) data.followUpInstructions = dto.followUpInstructions;
    if (dto.followUpDate !== undefined) data.followUpDate = dto.followUpDate;
    if (dto.notes !== undefined) data.notes = dto.notes;

    const saved = await this.prisma.dischargeSummary.update({
      where: { id: summary.id },
      data,
      include: IpdService.SUMMARY_INCLUDE,
    });
    return this.formatSummary(saved);
  }

  async updateDischargeStatus(
    currentUser: any,
    id: string,
    dto: UpdateDischargeStatusDto,
  ): Promise<any> {
    const allowedReviewRoles = ['doctor', 'hospital_admin', 'super_admin'];
    if (!allowedReviewRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to approve or execute clinical discharge`,
      );
    }

    const summary = await this.findSummaryOrThrow(id);

    // Doctor ASSIGNED scope check for approval (treating or attending doctor)
    this.assertDoctorAssigned(
      currentUser,
      { ...(summary.admission || {}), doctorId: summary.admission?.doctorId ?? summary.doctorId, doctor: summary.doctor },
      'Access denied: You can only approve discharge summaries for patients assigned to your care',
    );

    this.assertSameHospital(
      currentUser,
      summary.hospitalId,
      'Access denied: Cannot approve discharge summary from another hospital',
    );

    const admission = summary.admission;
    if (admission?.status === 'Cancelled') {
      throw new BadRequestException('Cannot approve or discharge a cancelled admission');
    }
    if (summary.status === 'Discharged') {
      throw new BadRequestException('This discharge summary is already final');
    }

    // Remarks have no column of their own: they are kept, attributed and dated, in notes.
    const remarks = dto.remarks?.trim();
    const notes = remarks
      ? [summary.notes, `[${dto.status} by ${this.actorName(currentUser)} on ${new Date().toISOString()}] ${remarks}`]
          .filter(Boolean)
          .join('\n')
      : undefined;

    const savedSummary = await this.prisma.$transaction(async (tx: any) => {
      const updated = await tx.dischargeSummary.update({
        where: { id: summary.id },
        data: {
          status: dto.status,
          approvedBy: this.actorName(currentUser),
          approvedAt: new Date().toISOString(),
          ...(notes !== undefined ? { notes } : {}),
        },
        include: IpdService.SUMMARY_INCLUDE,
      });

      // Section 11 & 19: If status is 'Discharged' or 'Approved', execute final discharge
      if ((dto.status === 'Discharged' || dto.status === 'Approved') && admission && admission.status !== 'Discharged') {
        await this.closeAdmission(tx, admission, 'Discharged', { dischargeDate: summary.dischargeDate });
        this.logger.log(
          `[Audit-Prep] Patient ${admission.patientName} discharged, bed released, and record finalized by actor ${currentUser.id}`,
        );
      }

      return updated;
    });

    return this.formatSummary(savedSummary);
  }
}
