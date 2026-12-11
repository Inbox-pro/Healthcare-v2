import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomInt } from 'crypto';
import { OwnershipService } from '../rbac/services/ownership.service';
import { consultationStatusFilter, normalizeConsultationStatus } from './consultation-status';
import { PrismaService } from '../database/prisma.service';
import { codeLookupHospital, idOrCodeWhere } from '../common/utils/tenant-scope.util';
import {
  ConsultationQueryDto,
  CreateConsultationDto,
  UpdateConsultationDto,
  UpdateConsultationStatusDto,
} from './dto';

@Injectable()
export class ConsultationsService {
  private readonly logger = new Logger(ConsultationsService.name);

  constructor(
    private readonly ownershipService: OwnershipService,
    private readonly prisma: PrismaService,
  ) {}

  private static readonly INCLUDE = { patient: true, doctor: true } as const;

  /**
   * Shapes a PostgreSQL consultation (with patient and doctor) into the response the frontend uses.
   * `_id` aliases `id`; `treatmentPlan` aliases `clinicalNotes`. Patient/doctor names, codes and
   * the department come from the related rows because the consultations table does not copy them.
   */
  private formatConsultation(c: any): any {
    if (!c) return null;
    const { patient, doctor, ...rest } = c;
    return {
      ...rest,
      _id: c.id,
      patientCustomId: patient?.customId,
      patientName: patient ? `${patient.firstName} ${patient.lastName || ''}`.trim() : undefined,
      doctorCustomId: doctor?.customId,
      doctorName: doctor?.name,
      department: doctor?.department,
      treatmentPlan: c.clinicalNotes,
      // Legacy rows written by AppointmentsService hold 'In_Consultation'.
      status: normalizeConsultationStatus(c.status),
    };
  }

  private async findConsultationOrThrow(id: string): Promise<any> {
    const consultation = await this.prisma.consultation.findFirst({
      where: { OR: [{ id }, { customId: id }] },
      include: ConsultationsService.INCLUDE,
    });
    if (!consultation) {
      throw new NotFoundException('Consultation not found');
    }
    return this.formatConsultation(consultation);
  }

  /**
   * The doctor ids a doctor-role user acts under. Consultations created by a doctor whose token
   * carries no doctorId are stored under their user id (see finalize/create), so it counts too.
   */
  private doctorIdsOf(currentUser: any): string[] {
    return [currentUser.doctorId, currentUser.id]
      .filter((v) => v !== undefined && v !== null && v !== '')
      .map((v) => v.toString());
  }

  private assertDoctorAssigned(currentUser: any, c: any, message: string): void {
    if (currentUser.role !== 'doctor') return;
    const authorizedDocIds = this.doctorIdsOf(currentUser);
    const authorizedDocCode = (currentUser.doctorCode || '').toLowerCase();
    const cDocCode = (c.doctorCustomId || '').toLowerCase();
    const isAssigned =
      (c.doctorId && authorizedDocIds.includes(c.doctorId.toString())) ||
      (authorizedDocCode !== '' && cDocCode === authorizedDocCode);
    if (!isAssigned) {
      throw new ForbiddenException(message);
    }
  }

  /** Fails closed: outside Super Admin, the caller and the record must share a hospital. */
  private assertSameHospital(currentUser: any, c: any, message: string): void {
    if (currentUser.role === 'super_admin') return;
    const userHosp = currentUser.hospitalId ? currentUser.hospitalId.toString() : '';
    const recordHosp = c?.hospitalId ? c.hospitalId.toString() : '';
    if (!userHosp || !recordHosp || userHosp !== recordHosp) {
      throw new ForbiddenException(message);
    }
  }

  /**
   * A consultation already on file for this encounter may only be rewritten by the same doctor,
   * and never once cancelled.
   */
  private assertExistingEncounterWritable(existing: any, pgDoctor: any): void {
    if (existing.doctorId !== pgDoctor.id) {
      throw new ConflictException(
        'A consultation for this appointment was already recorded by another doctor',
      );
    }
    if (normalizeConsultationStatus(existing.status) === 'Cancelled') {
      throw new BadRequestException('Cannot modify a cancelled consultation encounter');
    }
  }

  /**
   * Resolves and validates everything a new consultation is recorded against, for both the
   * simple create and the atomic finalize paths: the hospital, the doctor (a doctor always acts
   * as themselves), the patient, and the optional appointment. Every record must belong to the
   * same hospital (fails closed), and the appointment must be this patient's and this doctor's.
   */
  private async resolveEncounter(
    currentUser: any,
    dto: CreateConsultationDto,
    verb: 'create' | 'finalize',
  ): Promise<{ targetHospitalId: string; pgDoctor: any; pgPatient: any; pgAppointment: any }> {
    const allowedRoles = ['super_admin', 'hospital_admin', 'doctor'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to ${verb} clinical consultations`,
      );
    }

    // 1. Hospital: the caller's own, or for Super Admin the one requested (else the patient's).
    let targetHospitalId: string | undefined;
    if (currentUser.role === 'super_admin') {
      targetHospitalId = dto.hospitalId || currentUser.hospitalId?.toString() || undefined;
    } else {
      if (!currentUser.hospitalId) {
        throw new ForbiddenException('Staff user does not have an assigned hospital ID');
      }
      targetHospitalId = currentUser.hospitalId.toString();
    }

    // 2. Doctor identity
    let targetDoctorId: string;
    if (currentUser.role === 'doctor') {
      const authDocId = currentUser.doctorId ? currentUser.doctorId.toString() : currentUser.id.toString();
      const authDocCode = currentUser.doctorCode || '';
      if (
        dto.doctorId &&
        dto.doctorId !== authDocId &&
        dto.doctorId !== currentUser.id &&
        dto.doctorId !== authDocCode
      ) {
        throw new ForbiddenException(
          `Doctors may only ${verb} consultations under their own clinical identity`,
        );
      }
      targetDoctorId = authDocId;
    } else {
      if (!dto.doctorId) {
        throw new BadRequestException(
          `doctorId is required for administrative consultation ${verb === 'create' ? 'creation' : 'finalization'}`,
        );
      }
      targetDoctorId = dto.doctorId;
    }

    const pgDoctor = await this.ensurePostgresDoctor(targetDoctorId, targetHospitalId);
    if (!pgDoctor) {
      throw new NotFoundException(`Doctor not found: ${targetDoctorId}`);
    }

    // 3. Patient
    const pgPatient = await this.ensurePostgresPatient(dto.patientId, targetHospitalId);
    if (!pgPatient) {
      throw new NotFoundException(`Patient not found: ${dto.patientId}`);
    }

    // Super Admin without a hospital: the encounter belongs to the patient's hospital. There is
    // no "first hospital" fallback; records must never be filed under an arbitrary facility.
    if (!targetHospitalId) {
      targetHospitalId = pgPatient.hospitalId || undefined;
    }
    if (!targetHospitalId) {
      throw new BadRequestException(
        'Cannot determine the hospital for this consultation; supply hospitalId',
      );
    }

    // 4. Same-hospital checks (fail closed: a record with no hospital is refused too)
    if (pgDoctor.hospitalId !== targetHospitalId) {
      throw new ForbiddenException('Doctor belongs to a different hospital facility');
    }
    if (pgDoctor.isBlocked || pgDoctor.status === 'Inactive') {
      throw new BadRequestException('Cannot record a consultation with an inactive or blocked doctor');
    }
    if (pgPatient.hospitalId !== targetHospitalId) {
      throw new ForbiddenException('Patient belongs to a different hospital facility');
    }
    if (pgPatient.isActive === false) {
      throw new BadRequestException('Cannot record a consultation for an inactive or archived patient');
    }

    // 5. Appointment (optional): must exist and be this patient's visit with this doctor
    let pgAppointment: any = null;
    if (dto.appointmentId) {
      pgAppointment = await this.ensurePostgresAppointment(dto.appointmentId);
      if (!pgAppointment) {
        throw new NotFoundException('Appointment not found');
      }
      if (pgAppointment.hospitalId !== targetHospitalId) {
        throw new ForbiddenException('Appointment belongs to a different hospital facility');
      }
      if (pgAppointment.patientId !== pgPatient.id) {
        throw new BadRequestException('Appointment does not belong to this patient');
      }
      if (pgAppointment.doctorId && pgAppointment.doctorId !== pgDoctor.id) {
        throw new BadRequestException('Appointment is assigned to a different doctor');
      }
      if (pgAppointment.status === 'Cancelled' || pgAppointment.status === 'No_show') {
        throw new BadRequestException(
          'Cannot record a consultation for a cancelled or no-show appointment',
        );
      }
    }

    return { targetHospitalId, pgDoctor, pgPatient, pgAppointment };
  }

  /** Narrative fields written only when supplied, so a retry or partial update never blanks them. */
  private narrativeFields(dto: { historyOfPresentIllness?: string; assessment?: string; followUpDays?: number }) {
    return {
      ...(dto.historyOfPresentIllness !== undefined ? { historyOfPresentIllness: dto.historyOfPresentIllness.trim() } : {}),
      ...(dto.assessment !== undefined ? { assessment: dto.assessment.trim() } : {}),
      ...(dto.followUpDays !== undefined ? { followUpDays: dto.followUpDays } : {}),
    };
  }

  private computeFollowUpDate(followUpDate: string | undefined, followUpDays: number | undefined, defaultDays: number): string {
    if (followUpDate) return followUpDate;
    const days = typeof followUpDays === 'number' && followUpDays >= 0 ? followUpDays : defaultDays;
    return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
  }

  /**
   * Lists consultations with role-based scoping, search, and pagination.
   */
  async listConsultations(
    currentUser: any,
    query: ConsultationQueryDto,
  ): Promise<{
    data: any[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  }> {
    const and: any[] = [];
    const idOrCode = (field: 'patient' | 'doctor', value: string) => ({
      OR: [{ [`${field}Id`]: value }, { [field]: { customId: value } }],
    });

    // 1. Patient OWN scope isolation
    if (currentUser.role === 'patient') {
      const authorizedCode = currentUser.patientCode || '';
      const authorizedId = currentUser.patientId ? currentUser.patientId.toString() : '';

      if (query.patientId && query.patientId !== authorizedCode && query.patientId !== authorizedId) {
        throw new ForbiddenException(
          'Access denied: You do not have permission to view consultations of another patient',
        );
      }

      // An empty OR matches nothing, so a patient without an identity sees no records.
      and.push({
        OR: [
          ...(authorizedId ? [{ patientId: authorizedId }] : []),
          ...(authorizedCode ? [{ patient: { customId: authorizedCode } }] : []),
        ],
      });
    } else if (currentUser.role === 'doctor') {
      // 2. Doctor ASSIGNED scope isolation
      const authorizedDocIds = this.doctorIdsOf(currentUser);
      const authorizedDocCode = currentUser.doctorCode || '';

      if (query.doctorId && !authorizedDocIds.includes(query.doctorId) && query.doctorId !== authorizedDocCode) {
        throw new ForbiddenException('Access denied: Doctors may only view consultations assigned to them');
      }

      and.push({
        OR: [
          ...authorizedDocIds.map((id) => ({ doctorId: id })),
          ...(authorizedDocCode
          ? [{ doctor: { customId: authorizedDocCode, hospitalId: codeLookupHospital(currentUser) ?? undefined } }]
          : []),
        ],
      });
      // Doctors are also held to their own hospital.
      if (currentUser.hospitalId) {
        and.push({ hospitalId: currentUser.hospitalId.toString() });
      }
    } else {
      // 3. Facility staff hospital isolation (fails closed: no hospital, no records)
      if (currentUser.role !== 'super_admin') {
        if (!currentUser.hospitalId) {
          return {
            data: [],
            pagination: {
              page: Math.max(query.page || 1, 1),
              limit: Math.min(Math.max(query.limit || 20, 1), 100),
              total: 0,
              totalPages: 1,
            },
          };
        }
        and.push({ hospitalId: currentUser.hospitalId.toString() });
      }
      if (query.patientId) and.push(idOrCode('patient', query.patientId));
      if (query.doctorId) and.push(idOrCode('doctor', query.doctorId));
    }

    // 4. Whitelisted query filters
    if (query.status) and.push({ status: consultationStatusFilter(query.status) });
    if (query.date) and.push({ date: query.date.trim() });
    if (query.dateFrom || query.dateTo) {
      and.push({
        date: {
          ...(query.dateFrom ? { gte: query.dateFrom.trim() } : {}),
          ...(query.dateTo ? { lte: query.dateTo.trim() } : {}),
        },
      });
    }
    if (query.department) and.push({ doctor: { department: query.department.trim() } });
    if (query.diagnosis) and.push({ diagnosis: query.diagnosis.trim() });
    if (query.appointmentId) {
      and.push({
        OR: [{ appointmentId: query.appointmentId }, { appointment: { customId: query.appointmentId } }],
      });
    }

    // 5. Safe search over whitelisted fields
    if (query.search && query.search.trim().length > 0) {
      const contains = { contains: query.search.trim(), mode: 'insensitive' as const };
      and.push({
        OR: [
          { patient: { firstName: contains } },
          { patient: { lastName: contains } },
          { doctor: { name: contains } },
          { doctor: { department: contains } },
          { chiefComplaint: contains },
          { diagnosis: contains },
          { customId: contains },
        ],
      });
    }

    const page = Math.max(query.page || 1, 1);
    const limit = Math.min(Math.max(query.limit || 20, 1), 100);
    const skip = (page - 1) * limit;
    const where = and.length > 0 ? { AND: and } : {};

    const [total, consultations] = await Promise.all([
      this.prisma.consultation.count({ where }),
      this.prisma.consultation.findMany({
        where,
        include: ConsultationsService.INCLUDE,
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: limit,
      }),
    ]);

    return {
      data: consultations.map((c) => this.formatConsultation(c)),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  /**
   * Retrieves single consultation by ID with role-based and multi-tenant scoping.
   */
  async getConsultationById(currentUser: any, id: string): Promise<any> {
    const consultation = await this.findConsultationOrThrow(id);

    // 1. Patient OWN isolation check
    if (currentUser.role === 'patient') {
      const authorizedCode = (currentUser.patientCode || '').toLowerCase();
      const authorizedId = currentUser.patientId ? currentUser.patientId.toString() : '';
      const cPatCode = (consultation.patientCustomId || '').toLowerCase();

      const isOwner =
        (authorizedCode !== '' && cPatCode === authorizedCode) ||
        (authorizedId !== '' && consultation.patientId === authorizedId);

      if (!isOwner) {
        throw new ForbiddenException(
          'Access denied: You do not have permission to view consultations of another patient',
        );
      }
    }

    // 2. Doctor ASSIGNED scope isolation check
    this.assertDoctorAssigned(
      currentUser,
      consultation,
      'Access denied: Doctors may only view consultations assigned to them',
    );

    // 3. Hospital isolation check
    this.assertSameHospital(
      currentUser,
      consultation,
      'Access denied: Cannot access consultation belonging to another hospital',
    );

    return consultation;
  }

  /**
   * Ensures doctor exists in PostgreSQL to satisfy relational constraints.
   */
  public async ensurePostgresDoctor(
    doctorIdOrCode: string,
    hospitalId?: string,
  ): Promise<any> {
    if (!doctorIdOrCode || !this.prisma || !this.prisma.isAvailable) return null;

    let doctor = await this.prisma.doctor.findFirst({
      // Doctor codes repeat across hospitals: a code (or email) matches in the given hospital.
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
        : (hospitalId ? await this.prisma.hospital.findFirst({ where: { id: hospitalId } }) : null);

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
   * Ensures appointment exists in PostgreSQL to satisfy relational constraints.
   */
  public async ensurePostgresAppointment(
    appointmentIdOrCode: string,
  ): Promise<any> {
    if (!appointmentIdOrCode) return null;

    let appointment = await this.prisma.appointment.findFirst({
      where: {
        OR: [
          { id: appointmentIdOrCode },
          { customId: appointmentIdOrCode },
        ],
      },
    });

    if (appointment) return appointment;

    return null;
  }

  /**
   * Matches a requested study to this hospital's imaging catalog (or a shared, hospital-less
   * entry): by explicit id/code when given (must exist and be active), else by exact name.
   * Unmatched names are ordered as free text; the catalog is never extended from here.
   */
  private async resolveImagingTest(
    tx: any,
    item: { testId?: string; testName: string },
    hospitalId: string,
  ): Promise<any | null> {
    const scope = { OR: [{ hospitalId }, { hospitalId: null }] };
    if (item.testId) {
      const ref = item.testId.trim();
      const test = await tx.imagingTest.findFirst({
        where: { AND: [scope, { OR: [{ id: ref }, { customId: ref }, { code: ref.toUpperCase() }] }] },
      });
      if (!test) {
        throw new BadRequestException(`Imaging test '${ref}' not found in this hospital's catalog`);
      }
      if (test.isArchived || test.isActive === false) {
        throw new BadRequestException(`Imaging test '${test.name}' is archived or inactive`);
      }
      return test;
    }
    return tx.imagingTest.findFirst({
      where: {
        AND: [scope, { name: { equals: item.testName.trim(), mode: 'insensitive' } }],
        isActive: true,
        isArchived: false,
      },
    });
  }

  /**
   * Creates (or, on retry, completes) the radiology order for a consultation. Every requested
   * study is kept: studies already on the consultation's order are not duplicated, new ones are
   * added while the order is still 'Ordered', and otherwise go on a new order.
   */
  private async upsertConsultationRadiologyOrder(
    tx: any,
    ctx: {
      items: Array<{ testId?: string; testName: string; modality?: string; bodyPart?: string; priority?: string; clinicalIndication?: string }>;
      consultationId: string;
      appointmentId: string | null;
      hospitalId: string;
      patient: any;
      doctor: any;
      date: string;
      diagnosis: string;
    },
  ): Promise<any> {
    if (!ctx.items.length) return null;

    // Resolve every study and drop repeats within the request (same name, any case).
    const requested: any[] = [];
    const seen = new Set<string>();
    for (const item of ctx.items) {
      const name = item.testName.trim();
      const key = name.toLowerCase();
      if (!name || seen.has(key)) continue;
      seen.add(key);
      const catalog = await this.resolveImagingTest(tx, item, ctx.hospitalId);
      requested.push({
        ...(catalog ? { testId: catalog.id, testCustomId: catalog.customId, testCode: catalog.code } : {}),
        testName: catalog?.name || name,
        modality: catalog?.modality || item.modality || 'X-Ray',
        bodyPart: catalog?.bodyPart || item.bodyPart || 'Chest',
        price: catalog ? Number(catalog.price) || 0 : 0,
        priority: item.priority || 'Routine',
        clinicalIndication: item.clinicalIndication || '',
        status: 'Ordered',
      });
    }
    if (!requested.length) return null;

    const testsOf = (order: any): any[] => (Array.isArray(order?.tests) ? order.tests : []);
    const keyOf = (t: any) => String(t?.testName || '').trim().toLowerCase();
    const totalOf = (tests: any[]) => tests.reduce((sum, t) => sum + (Number(t.price) || 0), 0);

    // Existing orders for this consultation only: another visit's order on the same day for the
    // same patient and doctor is a different encounter.
    const existing: any[] = await tx.radiologyOrder.findMany({
      where: { consultationId: ctx.consultationId },
      orderBy: { createdAt: 'asc' },
    });
    const alreadyOrdered = new Set(existing.flatMap((o) => [...testsOf(o).map(keyOf), keyOf(o)]));
    const missing = requested.filter((t) => !alreadyOrdered.has(keyOf(t)));
    if (!missing.length) return existing[0];

    const open = existing.find((o) => o.status === 'Ordered');
    if (open) {
      const tests = [...testsOf(open), ...missing];
      return tx.radiologyOrder.update({
        where: { id: open.id },
        data: { tests, totalAmount: totalOf(tests) },
      });
    }

    const first = missing[0];
    const urgent = missing.some((t) => /stat|urgent|emergency/i.test(t.priority));
    return tx.radiologyOrder.create({
      data: {
        customId: `RAD-${Date.now().toString().slice(-6)}-${randomInt(100, 1000)}`,
        hospitalId: ctx.hospitalId,
        patientId: ctx.patient.id,
        patientName: `${ctx.patient.firstName} ${ctx.patient.lastName || ''}`.trim(),
        doctorId: ctx.doctor.id,
        doctorCustomId: ctx.doctor.customId,
        doctorName: ctx.doctor.name,
        appointmentId: ctx.appointmentId,
        consultationId: ctx.consultationId,
        imagingTestId: first.testId || null,
        testName: missing.map((t) => t.testName).join(', '),
        modality: first.modality,
        bodyPart: first.bodyPart,
        tests: missing,
        orderDate: ctx.date,
        status: 'Ordered',
        urgency: urgent ? missing.find((t) => /stat|urgent|emergency/i.test(t.priority)).priority : first.priority,
        clinicalIndication: first.clinicalIndication || ctx.diagnosis,
        clinicalNotes: missing
          .map((t) => (t.clinicalIndication ? `${t.testName}: ${t.clinicalIndication}` : t.testName))
          .join('; '),
        totalAmount: totalOf(missing),
      },
    });
  }

  /**
   * Finalizes consultation, prescription, medicines, and investigations atomically.
   * Persists all related records in PostgreSQL within a single Prisma transaction.
   * Deduplicates on retry so clicking finalize multiple times succeeds safely.
   */
  async finalizeConsultation(currentUser: any, dto: CreateConsultationDto): Promise<any> {
    // 1-4. Hospital, doctor, patient and appointment, all verified to share one hospital
    const { targetHospitalId, pgDoctor, pgPatient, pgAppointment } = await this.resolveEncounter(
      currentUser,
      dto,
      'finalize',
    );
    const consultationStatus = normalizeConsultationStatus(dto.status || 'Completed');

    // 5. Follow-Up Date Resolution
    let computedFollowUpDate = dto.followUpDate;
    if (!computedFollowUpDate) {
      const days = typeof dto.followUpDays === 'number' && dto.followUpDays >= 0 ? dto.followUpDays : 14;
      computedFollowUpDate = new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
    }

    // 6. Medication items validation
    const validatedMeds: Array<{
      medicineId: string | null;
      medicineName: string;
      dosage: string;
      frequency: string;
      duration: string;
      route: string;
      instructions: string | null;
      quantity: number;
    }> = [];

    if (dto.medicines && Array.isArray(dto.medicines) && dto.medicines.length > 0) {
      for (const m of dto.medicines) {
        const medName = m.medicineName?.trim();
        if (!medName) throw new BadRequestException('medicineName is required for each prescription item');
        const dosage = m.dosage?.trim();
        if (!dosage) throw new BadRequestException(`dosage is required for medicine '${medName}'`);
        const freq = m.frequency?.trim();
        if (!freq) throw new BadRequestException(`frequency is required for medicine '${medName}'`);
        const dur = m.duration?.trim();
        if (!dur) throw new BadRequestException(`duration is required for medicine '${medName}'`);
        const durNum = parseInt(dur, 10);
        if (dur.startsWith('-') || durNum === 0 || dur === '0' || dur.toLowerCase().startsWith('0 ')) {
          throw new BadRequestException(`Duration must be a positive time period for medicine '${medName}'`);
        }
        let matchedMedId: string | null = null;
        if (m.medicineId) {
          let medRecord = await this.prisma.medicine.findFirst({
            where: {
              OR: [{ id: m.medicineId }, { customId: m.medicineId }],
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
          if (!medRecord && medName) {
            medRecord = await this.prisma.medicine.findFirst({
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
          if (medRecord) matchedMedId = medRecord.id;
        } else if (medName) {
          const medRecord = await this.prisma.medicine.findFirst({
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
          if (medRecord) matchedMedId = medRecord.id;
        }
        validatedMeds.push({
          medicineId: matchedMedId,
          medicineName: medName,
          dosage,
          frequency: freq,
          duration: dur,
          route: m.route?.trim() || 'Oral',
          instructions: m.instructions?.trim() || null,
          quantity: m.quantity && Number(m.quantity) > 0 ? Number(m.quantity) : 1,
        });
      }
    }

    // 7. Atomic Prisma Transaction
    const tenantCtx = {
      hospitalId: targetHospitalId,
      role: currentUser?.role || 'doctor',
      userId: currentUser?.userId || currentUser?.id,
    };

    let resultTx: any;
    try {
      resultTx = await this.prisma.withTenantContext(tenantCtx, async (tx) => {
        // A. Consultation Upsert / Deduplication. With an appointment, the encounter is that
        // appointment's consultation; without one, a retry matches the same doctor, patient and
        // day among consultations not tied to any appointment (and not cancelled).
        let consultationRecord = pgAppointment
          ? await tx.consultation.findFirst({ where: { appointmentId: pgAppointment.id } })
          : await tx.consultation.findFirst({
              where: {
                appointmentId: null,
                patientId: pgPatient.id,
                doctorId: pgDoctor.id,
                date: dto.date,
                status: { not: 'Cancelled' },
              },
            });
        if (consultationRecord) {
          this.assertExistingEncounterWritable(consultationRecord, pgDoctor);
        }

        const cnsCustomId = consultationRecord?.customId || `CNS-${Date.now().toString().slice(-6)}-${randomInt(100, 1000)}`;
        const clinicalNotes = dto.clinicalNotes || dto.treatmentPlan || dto.assessment || dto.historyOfPresentIllness || 'Clinical consultation visit';

        if (consultationRecord) {
          consultationRecord = await tx.consultation.update({
            where: { id: consultationRecord.id },
            data: {
              chiefComplaint: dto.chiefComplaint || consultationRecord.chiefComplaint,
              clinicalNotes,
              diagnosis: dto.diagnosis,
              icd10Code: dto.icd10Code || consultationRecord.icd10Code,
              followUpDate: computedFollowUpDate,
              ...this.narrativeFields(dto),
              status: consultationStatus,
            },
          });
        } else {
          consultationRecord = await tx.consultation.create({
            data: {
              customId: cnsCustomId,
              hospitalId: targetHospitalId,
              appointmentId: pgAppointment?.id || null,
              patientId: pgPatient.id,
              doctorId: pgDoctor.id,
              date: dto.date,
              chiefComplaint: dto.chiefComplaint,
              clinicalNotes,
              diagnosis: dto.diagnosis,
              icd10Code: dto.icd10Code || null,
              followUpDate: computedFollowUpDate,
              ...this.narrativeFields(dto),
              status: consultationStatus,
            },
          });
        }

        // B. Prescription & Medicines
        let prescriptionRecord: any = null;
        if (validatedMeds.length > 0) {
          prescriptionRecord = await tx.prescription.findFirst({
            where: {
              OR: [
                { consultationId: consultationRecord.id },
                ...(pgAppointment?.id ? [{ appointmentId: pgAppointment.id }] : []),
              ],
            },
          });

          const rxCustomId = prescriptionRecord?.customId || `RX-${Date.now().toString().slice(-6)}-${randomInt(100, 1000)}`;

          if (prescriptionRecord) {
            prescriptionRecord = await tx.prescription.update({
              where: { id: prescriptionRecord.id },
              data: {
                date: dto.date,
                diagnosis: dto.diagnosis,
                notes: clinicalNotes,
                status: 'Issued',
              },
            });
            await tx.prescriptionItem.deleteMany({ where: { prescriptionId: prescriptionRecord.id } });
          } else {
            prescriptionRecord = await tx.prescription.create({
              data: {
                customId: rxCustomId,
                hospitalId: targetHospitalId,
                consultationId: consultationRecord.id,
                appointmentId: pgAppointment?.id || null,
                patientId: pgPatient.id,
                patientName: `${pgPatient.firstName} ${pgPatient.lastName}`.trim(),
                doctorId: pgDoctor.id,
                doctorName: pgDoctor.name,
                date: dto.date,
                diagnosis: dto.diagnosis,
                notes: clinicalNotes,
                status: 'Issued',
                isDispensed: false,
              },
            });
          }

          for (const item of validatedMeds) {
            await tx.prescriptionItem.create({
              data: {
                prescriptionId: prescriptionRecord.id,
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

          await tx.consultation.update({
            where: { id: consultationRecord.id },
            data: { prescriptionId: prescriptionRecord.id },
          });

          prescriptionRecord = await tx.prescription.findUnique({
            where: { id: prescriptionRecord.id },
            include: { items: true },
          });
        }

        // C. Laboratory Investigations
        let labOrderRecord: any = null;
        if (dto.labInvestigations && Array.isArray(dto.labInvestigations) && dto.labInvestigations.length > 0) {
          labOrderRecord = await tx.labOrder.findFirst({
            where: {
              OR: [
                { consultationId: consultationRecord.id },
                ...(pgAppointment?.id ? [{ appointmentId: pgAppointment.id }] : []),
              ],
            },
          });

          if (!labOrderRecord) {
            const labCustomId = `LAB-${Date.now().toString().slice(-6)}-${randomInt(100, 1000)}`;
            const allTestNames = dto.labInvestigations.map((l) => l.testName).join(', ');
            labOrderRecord = await tx.labOrder.create({
              data: {
                customId: labCustomId,
                hospitalId: targetHospitalId,
                patientId: pgPatient.id,
                patientCustomId: pgPatient.customId,
                patientName: `${pgPatient.firstName} ${pgPatient.lastName}`.trim(),
                doctorId: pgDoctor.id,
                doctorCustomId: pgDoctor.customId,
                doctorName: pgDoctor.name,
                appointmentId: pgAppointment?.id || null,
                consultationId: consultationRecord.id,
                orderDate: dto.date,
                status: 'Ordered',
                urgency: 'Routine',
                priority: dto.labInvestigations[0]?.priority || 'Normal',
                testCategory: dto.labInvestigations[0]?.category || 'Hematology',
                testName: allTestNames,
                notes: dto.labInvestigations[0]?.clinicalNotes || `Clinical order: ${allTestNames}`,
              },
            });

            for (const item of dto.labInvestigations) {
              await tx.labOrderItem.create({
                data: {
                  labOrderId: labOrderRecord.id,
                  labTestId: item.testId || null,
                  testName: item.testName,
                  specimenType: 'Blood',
                  price: 0,
                  status: 'Pending',
                  instructions: item.clinicalNotes || null,
                },
              });
            }
          }
        }

        // D. Radiology Investigations: one order for this consultation listing every requested
        // study in `tests` (the radiology module's own shape), deduplicated by consultation.
        const radOrderRecord = await this.upsertConsultationRadiologyOrder(tx, {
          items: dto.radiologyInvestigations || [],
          consultationId: consultationRecord.id,
          appointmentId: pgAppointment?.id || null,
          hospitalId: targetHospitalId,
          patient: pgPatient,
          doctor: pgDoctor,
          date: dto.date,
          diagnosis: dto.diagnosis,
        });

        // E. Complete the appointment, but only when the consultation itself is completed: a
        // draft or in-progress note must not close the visit.
        if (pgAppointment && consultationStatus === 'Completed') {
          await tx.appointment.update({
            where: { id: pgAppointment.id },
            data: { status: 'Completed' },
          });
        }

        return {
          consultation: consultationRecord,
          prescription: prescriptionRecord,
          labOrder: labOrderRecord,
          radiologyOrder: radOrderRecord,
        };
      });
    } catch (err: any) {
      this.logger.error(`Consultation finalization failed: ${err.message}`, err.stack);
      if (
        err instanceof BadRequestException ||
        err instanceof ForbiddenException ||
        err instanceof NotFoundException ||
        err instanceof ConflictException
      ) {
        throw err;
      }
      throw new BadRequestException(
        `Failed to finalize consultation: ${err.message || 'Database transaction error'}`,
      );
    }

    return {
      success: true,
      message: 'Consultation finalized and prescription issued successfully',
      data: resultTx,
    };
  }

  /**
   * Creates a clinical consultation encounter with relationship and tenancy validation.
   */
  async createConsultation(currentUser: any, dto: CreateConsultationDto): Promise<any> {
    // If medicines or investigation orders are included, route to atomic finalization
    if (
      (dto.medicines && dto.medicines.length > 0) ||
      (dto.labInvestigations && dto.labInvestigations.length > 0) ||
      (dto.radiologyInvestigations && dto.radiologyInvestigations.length > 0)
    ) {
      return this.finalizeConsultation(currentUser, dto);
    }

    // 1-5. Hospital, doctor, patient and appointment, all verified to share one hospital
    const { targetHospitalId, pgDoctor, pgPatient, pgAppointment } = await this.resolveEncounter(
      currentUser,
      dto,
      'create',
    );
    const status = normalizeConsultationStatus(dto.status || 'Completed');
    // clinicalNotes is the stored column; treatmentPlan is its alias (same precedence as finalize).
    const notesInput = dto.clinicalNotes || dto.treatmentPlan;

    const customId = `CNS-${Date.now().toString().slice(-6)}-${randomInt(100, 1000)}`;
    const followUpDate = this.computeFollowUpDate(dto.followUpDate, dto.followUpDays, 7);

    const saved = await this.prisma.$transaction(async (tx: any) => {
      let record: any = null;

      // A consultation already recorded for this appointment is updated instead of duplicated,
      // with the same ownership checks and appointment completion as a new one.
      const existingConsultation = pgAppointment
        ? await tx.consultation.findFirst({ where: { appointmentId: pgAppointment.id } })
        : null;
      if (existingConsultation) {
        this.assertExistingEncounterWritable(existingConsultation, pgDoctor);
        record = await tx.consultation.update({
          where: { id: existingConsultation.id },
          data: {
            diagnosis: dto.diagnosis.trim(),
            chiefComplaint: dto.chiefComplaint.trim(),
            clinicalNotes: (notesInput || existingConsultation.clinicalNotes || 'Observation and follow-up').trim(),
            ...(dto.icd10Code !== undefined ? { icd10Code: dto.icd10Code.trim() } : {}),
            status,
            ...this.narrativeFields(dto),
            ...(dto.followUpDays !== undefined || dto.followUpDate ? { followUpDate } : {}),
          },
          include: ConsultationsService.INCLUDE,
        });
      } else {
        record = await tx.consultation.create({
          data: {
            customId,
            hospitalId: targetHospitalId,
            appointmentId: pgAppointment?.id || null,
            patientId: pgPatient.id,
            doctorId: pgDoctor.id,
            date: dto.date.trim(),
            chiefComplaint: dto.chiefComplaint.trim(),
            clinicalNotes: (notesInput || 'Observation and clinical monitoring').trim(),
            diagnosis: dto.diagnosis.trim(),
            icd10Code: dto.icd10Code ? dto.icd10Code.trim() : '',
            followUpDate,
            historyOfPresentIllness: dto.historyOfPresentIllness ? dto.historyOfPresentIllness.trim() : '',
            assessment: dto.assessment ? dto.assessment.trim() : '',
            followUpDays: dto.followUpDays !== undefined ? dto.followUpDays : 7,
            status,
          },
          include: ConsultationsService.INCLUDE,
        });
      }

      // The linked appointment is completed in the same transaction, and only once the
      // consultation is: a draft or in-progress note must not close the visit.
      if (pgAppointment && status === 'Completed') {
        await tx.appointment.update({
          where: { id: pgAppointment.id },
          data: { status: 'Completed' },
        });
      }
      return record;
    });
    this.logger.log(
      `[Audit-Prep] Consultation encounter created: ${saved.id} (${saved.customId}) on ${saved.date} by actor ${currentUser.id}`,
    );

    return this.formatConsultation(saved);
  }

  /**
   * Updates clinical consultation encounter with protected field and ownership enforcement.
   */
  async updateConsultation(currentUser: any, id: string, dto: UpdateConsultationDto): Promise<any> {
    const consultation = await this.findConsultationOrThrow(id);

    // 1. IMMUTABILITY ENFORCEMENT
    if (dto.customId && dto.customId !== consultation.customId) {
      throw new BadRequestException('Consultation customId is immutable and cannot be changed');
    }
    if (
      dto.patientId &&
      dto.patientId !== consultation.patientId &&
      dto.patientId !== consultation.patientCustomId
    ) {
      throw new ForbiddenException('Consultation patient ownership cannot be transferred');
    }
    if (
      dto.doctorId &&
      dto.doctorId !== consultation.doctorId &&
      dto.doctorId !== consultation.doctorCustomId
    ) {
      throw new ForbiddenException('Consultation doctor assignment cannot be transferred');
    }
    if (dto.appointmentId && consultation.appointmentId && dto.appointmentId !== consultation.appointmentId) {
      throw new ForbiddenException('Consultation appointment link cannot be modified');
    }
    if (dto.hospitalId && dto.hospitalId !== (consultation.hospitalId || '')) {
      throw new ForbiddenException('Cannot transfer consultation across hospital facilities');
    }

    // 2. Patient role rejection: Patients cannot edit clinical consultation records
    if (currentUser.role === 'patient') {
      throw new ForbiddenException('Patients are not authorized to modify clinical consultation records');
    }

    // 3. Role authorization check
    const allowedRoles = ['super_admin', 'hospital_admin', 'doctor'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to modify clinical consultations`,
      );
    }

    // 4. Doctor ASSIGNED scope check
    this.assertDoctorAssigned(
      currentUser,
      consultation,
      'Access denied: Doctors may only edit consultations assigned to them',
    );

    // 5. Hospital isolation check
    this.assertSameHospital(
      currentUser,
      consultation,
      'Access denied: Cannot modify consultation belonging to another hospital',
    );

    // 6. Terminal status check: Cancelled consultations cannot be modified
    if (consultation.status === 'Cancelled') {
      throw new BadRequestException('Cannot modify a cancelled consultation encounter');
    }

    // 7. Clinical fields modification
    const data: any = {};
    if (dto.chiefComplaint !== undefined) data.chiefComplaint = dto.chiefComplaint.trim();
    if (dto.diagnosis !== undefined) data.diagnosis = dto.diagnosis.trim();
    if (dto.icd10Code !== undefined) data.icd10Code = dto.icd10Code.trim();
    // clinicalNotes is the stored column and treatmentPlan its alias; clinicalNotes wins if both are sent.
    if (dto.clinicalNotes !== undefined) data.clinicalNotes = dto.clinicalNotes.trim();
    else if (dto.treatmentPlan !== undefined) data.clinicalNotes = dto.treatmentPlan.trim();
    if (dto.historyOfPresentIllness !== undefined) data.historyOfPresentIllness = dto.historyOfPresentIllness.trim();
    if (dto.assessment !== undefined) data.assessment = dto.assessment.trim();
    if (dto.followUpDays !== undefined) data.followUpDays = dto.followUpDays;
    // An explicit follow-up date wins; otherwise a new day count recomputes it.
    if (dto.followUpDate !== undefined) data.followUpDate = dto.followUpDate;
    else if (dto.followUpDays !== undefined) data.followUpDate = this.computeFollowUpDate(undefined, dto.followUpDays, 7);
    if (dto.date !== undefined) data.date = dto.date.trim();
    if (dto.status !== undefined) data.status = normalizeConsultationStatus(dto.status);

    const saved = await this.prisma.consultation.update({
      where: { id: consultation.id },
      data,
      include: ConsultationsService.INCLUDE,
    });
    this.logger.log(
      `[Audit-Prep] Consultation updated: ${saved.id} (${saved.customId}) by actor ${currentUser.id}`,
    );

    return this.formatConsultation(saved);
  }

  /**
   * Updates consultation status with lifecycle transition validation.
   */
  async updateConsultationStatus(
    currentUser: any,
    id: string,
    dto: UpdateConsultationStatusDto,
  ): Promise<any> {
    const consultation = await this.findConsultationOrThrow(id);

    // Patient cannot alter status
    if (currentUser.role === 'patient') {
      throw new ForbiddenException('Patients are not authorized to modify consultation clinical status');
    }

    // Role check
    const allowedRoles = ['super_admin', 'hospital_admin', 'doctor'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to modify consultation status`,
      );
    }

    // Doctor ASSIGNED scope check
    this.assertDoctorAssigned(
      currentUser,
      consultation,
      'Access denied: Doctors may only modify status of consultations assigned to them',
    );

    // Hospital isolation check
    this.assertSameHospital(
      currentUser,
      consultation,
      'Access denied: Cannot modify consultation belonging to another hospital',
    );

    const currentStatus = consultation.status;
    const targetStatus = dto.status;

    if (currentStatus === 'Completed' && targetStatus === 'Draft') {
      throw new BadRequestException('Cannot revert completed consultation to draft');
    }
    if (currentStatus === 'Cancelled') {
      throw new BadRequestException('Cannot change status of a cancelled consultation encounter');
    }

    const saved = await this.prisma.consultation.update({
      where: { id: consultation.id },
      data: { status: normalizeConsultationStatus(targetStatus) },
      include: ConsultationsService.INCLUDE,
    });

    this.logger.log(
      `[Audit-Prep] Consultation status transition: ${saved.id} (${saved.customId}) ${currentStatus} -> ${targetStatus} by actor ${currentUser.id}`,
    );

    return this.formatConsultation(saved);
  }

  /**
   * Safe archive/cancellation of consultation without hard deletion.
   */
  async deleteConsultation(
    currentUser: any,
    id: string,
  ): Promise<{ success: boolean; message: string; consultation: any }> {
    const consultation = await this.findConsultationOrThrow(id);

    const allowedRoles = ['super_admin', 'hospital_admin'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to cancel or archive consultations`,
      );
    }

    this.assertSameHospital(
      currentUser,
      consultation,
      'Access denied: Cannot archive consultation belonging to another hospital',
    );

    const saved = await this.prisma.consultation.update({
      where: { id: consultation.id },
      data: { status: 'Cancelled' },
      include: ConsultationsService.INCLUDE,
    });

    this.logger.log(
      `[Audit-Prep] Consultation cancelled/archived: ${saved.id} (${saved.customId}) by actor ${currentUser.id}`,
    );

    return {
      success: true,
      message: 'Consultation safely cancelled and archived',
      consultation: this.formatConsultation(saved),
    };
  }
}
