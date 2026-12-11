import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { PrismaService } from '../database/prisma.service';
import { OwnershipService } from '../rbac/services/ownership.service';
import {
  CreatePatientDto,
  PatientQueryDto,
  UpdatePatientDto,
  UpdatePatientStatusDto,
} from './dto';

function toPrismaBloodGroup(bg?: string): any {
  if (!bg) return 'O_POS';
  const map: Record<string, string> = {
    'A+': 'A_POS',
    'A-': 'A_NEG',
    'B+': 'B_POS',
    'B-': 'B_NEG',
    'AB+': 'AB_POS',
    'AB-': 'AB_NEG',
    'O+': 'O_POS',
    'O-': 'O_NEG',
  };
  return map[bg] || (bg.includes('_') ? bg : 'O_POS');
}

function fromPrismaBloodGroup(bg?: string): string {
  if (!bg) return 'O+';
  const map: Record<string, string> = {
    A_POS: 'A+',
    A_NEG: 'A-',
    B_POS: 'B+',
    B_NEG: 'B-',
    AB_POS: 'AB+',
    AB_NEG: 'AB-',
    O_POS: 'O+',
    O_NEG: 'O-',
  };
  return map[bg] || bg;
}

@Injectable()
export class PatientsService {
  private readonly logger = new Logger(PatientsService.name);
  private readonly bcryptSaltRounds = 10;

  constructor(
    private readonly ownershipService: OwnershipService,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Resolves a valid user ID for PostgreSQL audit logging foreign key reference.
   */
  private async resolveValidPgUserId(actor: any): Promise<string | null> {
    if (!actor || !this.prisma || !this.prisma.isAvailable) return null;
    const actorId = actor.id || (actor._id ? actor._id.toString() : null);
    try {
      if (actorId) {
        const found = await this.prisma.user.findUnique({
          where: { id: actorId },
          select: { id: true },
        });
        if (found) return found.id;
      }
      if (actor.email) {
        const foundByEmail = await this.prisma.user.findUnique({
          where: { email: actor.email.toLowerCase().trim() },
          select: { id: true },
        });
        if (foundByEmail) return foundByEmail.id;
      }
      return null;
    } catch {
      return null;
    }
  }

  /**
   * Hospital tenant isolation for a single patient record. Fails closed: a non-super-admin
   * with no hospital assignment, or a patient with no hospital, cannot be matched and is denied.
   * (Comparing only when both values are present let unassigned users reach any patient.)
   */
  private assertPatientHospitalAccess(currentUser: any, patient: any, message: string): void {
    if (currentUser?.role === 'super_admin') return;
    const userHosp = currentUser?.hospitalId ? currentUser.hospitalId.toString() : '';
    const patHosp = patient?.hospitalId ? patient.hospitalId.toString() : '';
    if (!userHosp || !patHosp || userHosp !== patHosp) {
      throw new ForbiddenException(message);
    }
  }

  /**
   * Rejects a departmentId that does not exist in the patient's hospital, so a patient cannot
   * be linked to another tenant's department.
   */
  private async assertDepartmentInHospital(departmentId: string, hospitalId?: string | null): Promise<void> {
    const department = await this.prisma.department.findFirst({
      where: { id: departmentId, ...(hospitalId ? { hospitalId } : {}) },
      select: { id: true },
    });
    if (!department) {
      throw new BadRequestException('departmentId does not match a department of this hospital');
    }
  }

  /**
   * Maps nested `insurance` fields onto the flat Prisma columns. Flat insuranceProvider /
   * insurancePolicyNumber, when also given, take precedence (applied by the callers).
   */
  private insuranceColumns(insurance?: {
    provider?: string;
    policyNumber?: string;
    coverageAmount?: number;
    validUntil?: string;
    validTill?: string;
  }): Record<string, any> {
    const data: Record<string, any> = {};
    if (!insurance) return data;
    if (insurance.provider !== undefined) data.insuranceProvider = insurance.provider.trim() || null;
    if (insurance.policyNumber !== undefined) data.insurancePolicyNumber = insurance.policyNumber.trim() || null;
    if (insurance.coverageAmount !== undefined) data.insuranceCoverageAmount = insurance.coverageAmount;
    const validUntil = insurance.validUntil ?? insurance.validTill;
    if (validUntil !== undefined) data.insuranceValidUntil = validUntil.trim() || null;
    return data;
  }

  /**
   * Loads a patient by id or customId. A database failure is reported as a 500, never
   * masked as "not found" (which would hide outages and mislead callers).
   */
  private async loadPatient(id: string, include?: any): Promise<any> {
    let patient: any = null;
    try {
      patient = await this.prisma.patient.findFirst({
        where: { OR: [{ id }, { customId: id }] },
        ...(include ? { include } : {}),
      });
    } catch (err: any) {
      this.logger.error(`Patient lookup failed: ${err.message}`);
      throw new InternalServerErrorException('Patient records are temporarily unavailable');
    }
    if (!patient) {
      throw new NotFoundException('Patient not found');
    }
    return patient;
  }

  /**
   * True only when the record is the authenticated patient's own. Exact comparison against the
   * record actually loaded: customId uniqueness is case-sensitive, so a case-insensitive match
   * could hand one patient another patient's record ('P100' vs 'p100').
   */
  private isOwnPatientRecord(currentUser: any, patient: any): boolean {
    const authorizedId = currentUser?.patientId ? currentUser.patientId.toString() : '';
    const authorizedCode = currentUser?.patientCode ? String(currentUser.patientCode) : '';
    const patId = patient?.id ? patient.id.toString() : '';
    const patCode = patient?.customId ? String(patient.customId) : '';
    return (authorizedId !== '' && patId === authorizedId) || (authorizedCode !== '' && patCode === authorizedCode);
  }

  /**
   * Validates a YYYY-MM-DD style date of birth (parseable, not in the future) and returns the
   * age in whole years as of today, accounting for whether the birthday has passed this year.
   */
  private ageFromDateOfBirth(dateOfBirth: string): number {
    const dob = new Date(dateOfBirth);
    if (isNaN(dob.getTime())) {
      throw new BadRequestException('Invalid dateOfBirth format');
    }
    const today = new Date();
    const endOfToday = new Date(today);
    endOfToday.setHours(23, 59, 59, 999);
    if (dob > endOfToday) {
      throw new BadRequestException('Date of birth cannot be in the future');
    }
    let age = today.getUTCFullYear() - dob.getUTCFullYear();
    const beforeBirthday =
      today.getUTCMonth() < dob.getUTCMonth() ||
      (today.getUTCMonth() === dob.getUTCMonth() && today.getUTCDate() < dob.getUTCDate());
    if (beforeBirthday) age--;
    return Math.max(age, 0);
  }

  /**
   * Resolves an assigned doctor (by Doctor id or customId) within the patient's hospital and
   * returns the canonical Doctor id. Doctors' patient access is keyed on assignedDoctorId,
   * so an unchecked value could point at another tenant's doctor or at nothing at all.
   */
  private async resolveAssignedDoctorId(doctorRef: string, hospitalId?: string | null): Promise<string> {
    const doctor = await this.prisma.doctor.findFirst({
      where: {
        OR: [{ id: doctorRef }, { customId: doctorRef }],
        ...(hospitalId ? { hospitalId } : {}),
      },
      select: { id: true },
    });
    if (!doctor) {
      throw new BadRequestException('assignedDoctorId does not match a doctor of this hospital');
    }
    return doctor.id;
  }

  /**
   * Random initial portal password: 16 base64url characters (96 bits) plus a fixed suffix so
   * it also satisfies the upper/lower/digit/symbol complexity policy.
   */
  private generatePortalPassword(): string {
    return `${randomBytes(12).toString('base64url')}Aa1!`;
  }

  /** Address/contact columns shared by staff and patient self-service updates. */
  private addressColumns(dto: {
    address?: string;
    city?: string;
    state?: string;
    country?: string;
    postalCode?: string;
  }): Record<string, any> {
    const data: Record<string, any> = {};
    if (dto.address !== undefined) data.address = dto.address.trim();
    if (dto.city !== undefined) data.city = dto.city.trim();
    if (dto.state !== undefined) data.state = dto.state.trim() || null;
    if (dto.country !== undefined) data.country = dto.country.trim() || null;
    if (dto.postalCode !== undefined) data.postalCode = dto.postalCode.trim() || null;
    return data;
  }

  /** Lowercased unique-constraint target(s) of a Prisma P2002 error, as one string. */
  private uniqueTarget(err: any): string {
    const target = err?.meta?.target;
    return (Array.isArray(target) ? target.join(',') : String(target ?? '')).toLowerCase();
  }

  /**
   * Proposes the next sequential patient identifier (P10001, P10002, ...). Not race-free on
   * its own: createPatient retries on a customId unique violation.
   */
  private async nextPatientCustomId(): Promise<string> {
    let seq = 10001;
    try {
      seq += await this.prisma.patient.count();
    } catch {}
    for (;;) {
      const candidate = `P${seq}`;
      let taken = false;
      try {
        // Case-insensitive: never issue an ID that differs from an existing one only by case.
        taken = Boolean(
          await this.prisma.patient.findFirst({
            where: { customId: { equals: candidate, mode: 'insensitive' } },
            select: { id: true },
          }),
        );
      } catch {}
      if (!taken) return candidate;
      seq++;
    }
  }

  /**
   * Helper to format Prisma patient records to standard API schema.
   */
  private formatPrismaPatient(p: any): any {
    if (!p) return null;
    return {
      id: p.id,
      _id: p.id,
      customId: p.customId,
      hospitalId: p.hospitalId,
      firstName: p.firstName,
      middleName: p.middleName || undefined,
      lastName: p.lastName,
      name: `${p.firstName} ${p.lastName}`.trim(),
      email: p.email || '',
      phone: p.phone,
      dateOfBirth: p.dateOfBirth,
      age: p.age,
      gender: p.gender,
      bloodGroup: fromPrismaBloodGroup(p.bloodGroup),
      address: p.address,
      city: p.city || 'New York',
      state: p.state || undefined,
      country: p.country || 'USA',
      postalCode: p.postalCode || undefined,
      emergencyContact: {
        name: p.emergencyContactName,
        relationship: p.emergencyContactRelation,
        relation: p.emergencyContactRelation,
        phone: p.emergencyContactPhone,
      },
      allergies: p.allergies && p.allergies.length > 0 ? p.allergies : ['None'],
      chronicConditions: p.chronicConditions || [],
      insurance: {
        provider: p.insuranceProvider || '',
        policyNumber: p.insurancePolicyNumber || '',
        coverageAmount: p.insuranceCoverageAmount || 0,
        validUntil: p.insuranceValidUntil || '',
      },
      insuranceProvider: p.insuranceProvider || '',
      insurancePolicyNumber: p.insurancePolicyNumber || '',
      departmentId: p.departmentId || undefined,
      assignedDoctorId: p.assignedDoctorId || undefined,
      assignedDoctorName: p.assignedDoctorName || undefined,
      status: p.status,
      totalVisits: p.totalVisits || 0,
      outstandingBalance: p.outstandingBalance || 0,
      registeredDate:
        p.registeredDate ||
        (p.createdAt ? new Date(p.createdAt).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10)),
      isActive: p.isActive,
      userId: p.user ? p.user.id : undefined,
      createdAt: p.createdAt ? new Date(p.createdAt).toISOString() : undefined,
      updatedAt: p.updatedAt ? new Date(p.updatedAt).toISOString() : undefined,
    };
  }

  /**
   * Helper to sanitize patient object, removing sensitive user credentials if populated.
   */
  private sanitizePatientResponse(patient: any): any {
    if (!patient) return null;
    const obj = patient.toObject ? patient.toObject() : { ...patient };
    delete obj.__v;
    if (obj.userId && typeof obj.userId === 'object') {
      delete obj.userId.password;
      delete obj.userId.passwordHash;
      delete obj.userId.refreshTokens;
    }
    return obj;
  }

  /**
   * Lists patients with secure pagination, search, and scoping.
   * PostgreSQL is the primary authoritative source of truth.
   */
  async listPatients(
    currentUser: any,
    query: PatientQueryDto,
  ): Promise<{
    data: any[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  }> {
    const page = Math.max(query.page || 1, 1);
    const limit = Math.min(Math.max(query.limit || 20, 1), 100);
    const skip = (page - 1) * limit;

    // 1. Try PostgreSQL Prisma first
    try {
      const where: any = {};

      // Scope enforcement
      if (currentUser.role === 'patient') {
        const authorizedCode = currentUser.patientCode ? String(currentUser.patientCode) : '';
        const authorizedId = currentUser.patientId ? currentUser.patientId.toString() : '';
        // A filter naming the patient themself is fine in any letter case; the result set
        // below is fixed to their own record regardless.
        const isSelf = (value: string) =>
          value === authorizedId || (authorizedCode !== '' && value.toLowerCase() === authorizedCode.toLowerCase());

        if ((query.patientId && !isSelf(query.patientId)) || (query.customId && !isSelf(query.customId))) {
          throw new ForbiddenException(
            'Access denied: You do not have permission to access records of another patient',
          );
        }

        // Exact matches only: customId uniqueness is case-sensitive, so a case-insensitive
        // match could include another patient whose ID differs only by case.
        where.OR = [
          ...(authorizedId ? [{ id: authorizedId }] : []),
          ...(authorizedCode ? [{ customId: authorizedCode }] : []),
        ];
      } else {
        // Fail closed: staff and doctors without a hospital assignment see no patients,
        // instead of patients across every hospital.
        if (currentUser.role !== 'super_admin') {
          if (!currentUser.hospitalId) {
            return { data: [], pagination: { page, limit, total: 0, totalPages: 1 } };
          }
          where.hospitalId = currentUser.hospitalId.toString();
        }
      }

      if (currentUser.role === 'doctor') {
        const docId = currentUser.doctorId ? currentUser.doctorId.toString() : '';
        where.OR = [
          ...(docId ? [{ assignedDoctorId: docId }] : []),
          ...(currentUser.doctorCode ? [{ assignedDoctorName: currentUser.doctorCode }] : []),
        ];
      } else if (currentUser.role !== 'patient') {
        if (query.patientId || query.customId) {
          const target = (query.patientId || query.customId || '').trim();
          where.OR = [
            { id: target },
            { customId: { equals: target, mode: 'insensitive' } },
          ];
        }
      }

      // Filters ('all' is normalized to undefined by PatientQueryDto)
      if (query.status) {
        where.status = query.status as any;
      }
      if (query.gender) {
        where.gender = query.gender as any;
      }
      if (query.bloodGroup) {
        where.bloodGroup = toPrismaBloodGroup(query.bloodGroup);
      }
      if (query.department) {
        // Accept a department id, name or code; patients only store departmentId.
        const dep = query.department.trim();
        const departments = await this.prisma.department.findMany({
          where: {
            ...(where.hospitalId ? { hospitalId: where.hospitalId } : {}),
            OR: [
              { id: dep },
              { name: { equals: dep, mode: 'insensitive' } },
              { code: { equals: dep, mode: 'insensitive' } },
            ],
          },
          select: { id: true },
        });
        where.departmentId = { in: Array.from(new Set([dep, ...departments.map((d) => d.id)])) };
      }

      // Search term
      if (query.search && query.search.trim().length > 0) {
        const term = query.search.trim();
        // Insurance staff only ever see minimum-claim fields; letting them search by phone or
        // email would reveal those hidden values one guess at a time.
        const searchable =
          currentUser.role === 'insurance_staff'
            ? ['firstName', 'lastName', 'customId']
            : ['firstName', 'lastName', 'customId', 'phone', 'email'];
        where.AND = [
          {
            OR: searchable.map((field) => ({ [field]: { contains: term, mode: 'insensitive' } })),
          },
        ];
      }

      const [total, pgPatients] = await Promise.all([
        this.prisma.patient.count({ where }),
        this.prisma.patient.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
          include: { user: { select: { id: true, email: true, role: true, status: true } } },
        }),
      ]);

      let results = pgPatients.map((p) => this.formatPrismaPatient(p));

      if (currentUser.role === 'insurance_staff') {
        results = results.map((p) => this.ownershipService.sanitizeForMinimumClaim(p));
      }

      return {
        data: results,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit) || 1,
        },
      };
    } catch (err: any) {
      if (!(err instanceof ForbiddenException)) {
        this.logger.error(`Prisma listPatients error: ${err.message}`);
      }
      throw err;
    }
  }

  /**
   * Retrieves single patient by ID or customId with tenant & self-ownership validation.
   * PostgreSQL is the primary authoritative source of truth.
   */
  async getPatientById(currentUser: any, id: string): Promise<any> {
    let patient: any = null;

    // 1. Check PostgreSQL first within scoped tenant context
    try {
      patient = await this.prisma.withTenantContext(
        {
          role: currentUser?.role || 'super_admin',
          hospitalId: currentUser?.hospitalId ? currentUser.hospitalId.toString() : null,
          userId: currentUser?.id ? currentUser.id.toString() : null,
        },
        async (tx) => {
          return tx.patient.findFirst({
            where: {
              OR: [
                { id },
                // Patients get an exact match so a case-variant ID of someone else is never
                // the record found; staff keep the forgiving case-insensitive lookup.
                currentUser?.role === 'patient'
                  ? { customId: id }
                  : { customId: { equals: id, mode: 'insensitive' } },
              ],
            },
            include: { user: { select: { id: true, email: true, role: true, status: true } } },
          });
        },
      );
      if (patient) {
        patient = this.formatPrismaPatient(patient);
      }
    } catch (err: any) {
      // A database failure is not "not found".
      this.logger.error(`Prisma getPatientById error: ${err.message}`);
      throw new InternalServerErrorException('Patient records are temporarily unavailable');
    }

    if (!patient) {
      throw new NotFoundException('Patient not found');
    }

    // Doctor ASSIGNED scope check
    if (currentUser.role === 'doctor') {
      const docId = currentUser.doctorId ? currentUser.doctorId.toString() : '';
      const patDocId = patient.assignedDoctorId ? patient.assignedDoctorId.toString() : '';
      const patDocName = patient.assignedDoctorName || '';
      const isAssigned =
        (docId && patDocId === docId) ||
        (currentUser.doctorCode && patDocName === currentUser.doctorCode);
      if (!isAssigned) {
        throw new ForbiddenException(
          'Access denied: Physician is not assigned to this patient',
        );
      }
    }

    // Patient OWN isolation check, against the record actually loaded. (The previous fallback
    // re-checked the requested id string instead, and compared codes case-insensitively.)
    if (currentUser.role === 'patient' && !this.isOwnPatientRecord(currentUser, patient)) {
      throw new ForbiddenException(
        'Access denied: You do not have permission to access or modify records of another patient.',
      );
    }

    // Hospital isolation check (patients are bound by the stricter ownership check above)
    if (currentUser.role !== 'patient') {
      this.assertPatientHospitalAccess(
        currentUser,
        patient,
        'Access denied: Cannot access patient belonging to another hospital',
      );
    }

    // Minimum claim data reduction for insurance staff
    if (currentUser.role === 'insurance_staff') {
      return this.ownershipService.sanitizeForMinimumClaim(patient);
    }

    return patient;
  }

  /**
   * Creates a new patient record with multi-tenant and role validation.
   * PostgreSQL is the primary authoritative source of truth.
   * Optionally provisions a real patient portal user account in PostgreSQL users table.
   */
  async createPatient(currentUser: any, dto: CreatePatientDto): Promise<any> {
    // 1. Role verification for patient creation (matches the permission matrix: doctors
    //    have VIEW only on patients)
    const allowedRoles = ['super_admin', 'hospital_admin', 'nurse', 'receptionist'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to register new patients`,
      );
    }

    // 2. Authoritative hospital tenancy derivation
    let targetHospitalId: string | undefined;
    if (currentUser.role === 'super_admin') {
      if (dto.hospitalId) {
        // Verify the facility: an unknown id would fail on the foreign key with a 500,
        // and an inactive one should not receive new registrations.
        const hosp = await this.prisma.hospital.findUnique({ where: { id: dto.hospitalId.toString() } });
        if (!hosp || !hosp.isActive) {
          throw new BadRequestException('The selected hospital facility does not exist or is inactive');
        }
        targetHospitalId = hosp.id;
      } else {
        // Deterministic default: oldest active hospital (id breaks ties).
        const defaultHosp = await this.prisma.hospital.findFirst({
          where: { isActive: true },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        });
        if (defaultHosp) targetHospitalId = defaultHosp.id;
      }
      // Never create a patient with no hospital: no staff member could ever reach it.
      if (!targetHospitalId) {
        throw new BadRequestException('A hospital facility is required to register a patient');
      }
    } else {
      if (!currentUser.hospitalId) {
        throw new ForbiddenException('Staff user does not have an assigned hospital ID');
      }
      targetHospitalId = currentUser.hospitalId.toString();

      if (dto.hospitalId && dto.hospitalId.toString() !== currentUser.hospitalId.toString()) {
        throw new ForbiddenException('Cannot create patient in another hospital');
      }
    }

    // 3. Email normalization and demo account protection
    const normalizedEmail = dto.email ? dto.email.toLowerCase().trim() : '';
    const isProduction = process.env.NODE_ENV === 'production';
    if (isProduction && normalizedEmail && normalizedEmail.endsWith('@demo.com')) {
      throw new BadRequestException('Demo domain accounts (@demo.com) are prohibited in production.');
    }

    // 4. Requested customId: early, friendly duplicate check. The unique constraint enforced
    //    during the insert below is authoritative. Auto-generated IDs are allocated there.
    const requestedCustomId = dto.customId ? dto.customId.trim() : '';
    if (requestedCustomId) {
      try {
        // Case-insensitive: 'p100' next to an existing 'P100' would make lookups ambiguous.
        const existingPg = await this.prisma.patient.findFirst({
          where: { customId: { equals: requestedCustomId, mode: 'insensitive' } },
          select: { id: true },
        });
        if (existingPg) {
          throw new ConflictException(`Patient custom ID '${requestedCustomId}' is already assigned`);
        }
      } catch (e) {
        if (e instanceof ConflictException) throw e;
      }
    }

    if (dto.departmentId && dto.departmentId.trim()) {
      await this.assertDepartmentInHospital(dto.departmentId.trim(), targetHospitalId);
    }

    let assignedDoctorId: string | null = null;
    if (dto.assignedDoctorId && dto.assignedDoctorId.trim()) {
      assignedDoctorId = await this.resolveAssignedDoctorId(dto.assignedDoctorId.trim(), targetHospitalId);
    }

    // 5. Validate DOB and derive age from it. A client-supplied age is only used when there is
    //    no date of birth, so the two can never disagree (the old year-only arithmetic was also
    //    off by one before the birthday).
    const age = dto.dateOfBirth ? this.ageFromDateOfBirth(dto.dateOfBirth) : dto.age;

    // 6. Validate the portal account request BEFORE writing anything, so a bad request
    //    cannot leave a patient behind without the account that was asked for.
    let tempPassword: string | undefined = undefined;
    let portalPasswordHash: string | undefined = undefined;

    const wantsPortal = Boolean(dto.createPortalAccount || dto.password || dto.portalPassword);
    if (wantsPortal) {
      if (!normalizedEmail) {
        throw new BadRequestException('A valid email address is required to provision a patient portal account');
      }

      // Early duplicate check; the users.email unique constraint is authoritative.
      try {
        const existingPgUser = await this.prisma.user.findUnique({ where: { email: normalizedEmail } });
        if (existingPgUser) {
          throw new ConflictException('A user account with this email address already exists');
        }
      } catch (e) {
        if (e instanceof ConflictException) throw e;
      }

      const suppliedPassword = dto.password || dto.portalPassword;
      const portalPassword = suppliedPassword || this.generatePortalPassword();
      if (portalPassword.length < 8) {
        throw new BadRequestException('Portal password must be at least 8 characters long');
      }
      // Only a generated password is returned (the caller has to hand it to the patient);
      // a password the caller chose is never echoed back in the response.
      tempPassword = suppliedPassword ? undefined : portalPassword;

      portalPasswordHash = await bcrypt.hash(portalPassword, this.bcryptSaltRounds);
    }

    // 7. Create the patient and (optionally) its portal account in ONE transaction: either
    //    both exist or neither does. An auto-generated customId can collide with a concurrent
    //    registration; the unique constraint rejects it and the whole transaction is retried
    //    with a fresh ID.
    const MAX_CUSTOM_ID_ATTEMPTS = 5;
    let createdPatient: any = null;
    let portalUserCreated: any = null;

    for (let attempt = 1; ; attempt++) {
      const customId = requestedCustomId || (await this.nextPatientCustomId());
      try {
        const result = await this.prisma.withTenantContext(
          {
            role: currentUser?.role || 'super_admin',
            hospitalId: targetHospitalId,
          },
          async (tx) => {
            const patient = await tx.patient.create({
              data: {
                customId,
                hospitalId: targetHospitalId!,
                firstName: dto.firstName.trim(),
                middleName: dto.middleName ? dto.middleName.trim() : null,
                lastName: dto.lastName.trim(),
                email: normalizedEmail,
                phone: dto.phone.trim(),
                dateOfBirth: dto.dateOfBirth.trim(),
                age: age || 0,
                gender: dto.gender as any,
                bloodGroup: toPrismaBloodGroup(dto.bloodGroup),
                address: dto.address.trim(),
                city: dto.city ? dto.city.trim() : 'New York',
                state: dto.state ? dto.state.trim() || null : null,
                ...(dto.country && dto.country.trim() ? { country: dto.country.trim() } : {}),
                postalCode: dto.postalCode ? dto.postalCode.trim() || null : null,
                emergencyContactName: dto.emergencyContact.name.trim(),
                emergencyContactRelation:
                  dto.emergencyContact.relationship || dto.emergencyContact.relation || 'Family',
                emergencyContactPhone: dto.emergencyContact.phone.trim(),
                allergies: dto.allergies && dto.allergies.length > 0 ? dto.allergies : ['None'],
                chronicConditions: dto.chronicConditions || [],
                ...this.insuranceColumns(dto.insurance),
                // Flat fields take precedence over the nested insurance object.
                ...(dto.insuranceProvider ? { insuranceProvider: dto.insuranceProvider.trim() } : {}),
                ...(dto.insurancePolicyNumber ? { insurancePolicyNumber: dto.insurancePolicyNumber.trim() } : {}),
                departmentId: dto.departmentId ? dto.departmentId.trim() || null : null,
                assignedDoctorId,
                assignedDoctorName: dto.assignedDoctorName || null,
                status: (dto.status as any) || 'Active',
                registeredDate: new Date().toISOString().slice(0, 10),
                isActive: dto.isActive !== false,
              },
            });

            let portalUser: any = null;
            if (wantsPortal) {
              portalUser = await tx.user.create({
                data: {
                  name: `${dto.firstName.trim()} ${dto.lastName.trim()}`,
                  email: normalizedEmail,
                  passwordHash: portalPasswordHash!,
                  role: 'patient',
                  hospitalId: targetHospitalId,
                  patientId: patient.id,
                  patientCode: patient.customId,
                  phone: dto.phone.trim(),
                  status: 'Active',
                  isActive: true,
                },
              });
            }
            return { patient, portalUser };
          },
        );
        createdPatient = result.patient;
        portalUserCreated = result.portalUser;
        break;
      } catch (pgErr: any) {
        if (pgErr?.code === 'P2002') {
          const target = this.uniqueTarget(pgErr);
          if (target.includes('customid')) {
            if (!requestedCustomId && attempt < MAX_CUSTOM_ID_ATTEMPTS) {
              continue; // lost the race for this auto-generated ID: allocate another
            }
            throw new ConflictException(
              requestedCustomId
                ? `Patient custom ID '${requestedCustomId}' is already assigned`
                : 'Could not allocate a unique patient ID. Please retry.',
            );
          }
          if (target.includes('email') || target.includes('patientid') || target.includes('patientcode')) {
            throw new ConflictException('A user account with this email address already exists');
          }
        }
        this.logger.error(`PostgreSQL createPatient error: ${pgErr.message}`);
        throw pgErr;
      }
    }
    const customId = createdPatient.customId;

    // 8. Record PostgreSQL Audit Log
    try {
      const auditUserId = await this.resolveValidPgUserId(currentUser);
      await this.prisma.auditLog.create({
        data: {
          hospitalId: targetHospitalId,
          userId: auditUserId,
          userName: currentUser.name || null,
          userRole: currentUser.role || null,
          action: 'CREATE',
          module: 'patients',
          details: `Registered patient ${dto.firstName} ${dto.lastName} (ID: ${customId})${
            portalUserCreated ? ' with portal login account' : ''
          }`,
        },
      });
    } catch (aErr: any) {
      this.logger.warn(`Patient audit log creation warning: ${aErr.message}`);
    }

    this.logger.log(
      `[Audit] Patient registered: ${createdPatient.id || createdPatient._id} (${customId}) by actor ${currentUser.id}`,
    );

    const formatted = (createdPatient && 'emergencyContactName' in createdPatient)
      ? this.formatPrismaPatient(createdPatient)
      : this.sanitizePatientResponse(createdPatient);
    return {
      ...formatted,
      portalAccountCreated: Boolean(portalUserCreated),
      temporaryPassword: tempPassword,
    };
  }

  /**
   * Provisions a patient portal account for an existing patient.
   * PostgreSQL is the authoritative source of truth.
   */
  async createPatientPortalAccount(
    currentUser: any,
    patientId: string,
    dto: { password?: string },
  ): Promise<{
    success: boolean;
    message: string;
    patientId: string;
    email: string;
    temporaryPassword?: string;
  }> {
    // Only authorized staff can provision patient portal accounts
    const allowedRoles = ['super_admin', 'hospital_admin', 'nurse', 'receptionist'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to provision patient portal accounts`,
      );
    }

    // 1. Locate patient
    const patient: any = await this.loadPatient(patientId);

    // 2. Hospital isolation check
    this.assertPatientHospitalAccess(
      currentUser,
      patient,
      'Cannot manage patient belonging to another hospital facility',
    );

    // An archived patient must not get a fresh, active login.
    if (patient.isActive === false) {
      throw new BadRequestException('Cannot provision a portal account for an archived patient record');
    }

    // 3. Email requirement
    const patientEmail = (patient.email || '').trim().toLowerCase();
    if (!patientEmail) {
      throw new BadRequestException('Patient record does not have an institutional email address. Please update contact details first.');
    }

    // 4. Duplicate portal account check
    try {
      const existingUser = await this.prisma.user.findFirst({
        where: {
          OR: [
            { email: patientEmail },
            { patientId: patient.id },
          ],
        },
      });
      if (existingUser) {
        throw new ConflictException('A portal account already exists for this patient or email');
      }
    } catch (e) {
      if (e instanceof ConflictException) throw e;
      this.logger.warn(`Prisma user check warning: ${e.message}`);
    }

    const portalPassword = dto.password || this.generatePortalPassword();
    if (portalPassword.length < 8) {
      throw new BadRequestException('Password must be at least 8 characters long');
    }
    // Only a generated password is returned; a caller-chosen one is never echoed back.
    const tempPassword = dto.password ? undefined : portalPassword;

    const passwordHash = await bcrypt.hash(portalPassword, this.bcryptSaltRounds);

    // 5. Create user in PostgreSQL. The unique email / patientId constraints are the
    //    authoritative duplicate check (the lookup above can race with a concurrent request).
    let createdUser: any = null;
    try {
      createdUser = await this.prisma.user.create({
        data: {
          name: `${patient.firstName} ${patient.lastName}`.trim(),
          email: patientEmail,
          passwordHash,
          role: 'patient',
          hospitalId: patient.hospitalId ? patient.hospitalId.toString() : null,
          patientId: patient.id,
          patientCode: patient.customId,
          phone: patient.phone,
          status: 'Active',
          isActive: true,
        },
      });
    } catch (err: any) {
      if (err?.code === 'P2002') {
        throw new ConflictException('A portal account already exists for this patient or email');
      }
      this.logger.error(`PostgreSQL createPatientPortalAccount error: ${err.message}`);
      throw err;
    }

    // 6. Audit Log
    try {
      const auditUserId = await this.resolveValidPgUserId(currentUser);
      await this.prisma.auditLog.create({
        data: {
          hospitalId: patient.hospitalId ? patient.hospitalId.toString() : null,
          userId: auditUserId,
          userName: currentUser.name || null,
          userRole: currentUser.role || null,
          action: 'CREATE',
          module: 'patients',
          details: `Provisioned portal account for patient ${patient.firstName} ${patient.lastName} (${patientEmail})`,
        },
      });
    } catch (aErr: any) {
      this.logger.warn(`Audit log warning: ${aErr.message}`);
    }

    return {
      success: true,
      message: 'Patient portal account successfully provisioned in PostgreSQL',
      patientId: patient.id,
      email: patientEmail,
      temporaryPassword: tempPassword,
    };
  }

  /**
   * Updates patient record with protected field enforcement and immutability checks.
   * PostgreSQL is the primary authoritative source of truth.
   */
  async updatePatient(
    currentUser: any,
    id: string,
    dto: UpdatePatientDto,
  ): Promise<any> {
    // 1. Locate patient
    const patient: any = await this.loadPatient(id);

    // Invariant: customId / patientId cannot be changed
    if (dto.customId && dto.customId !== patient.customId) {
      throw new ForbiddenException('Patient custom ID is immutable and cannot be changed');
    }
    if (dto.patientId && dto.patientId !== patient.customId && dto.patientId !== patient.id) {
      throw new ForbiddenException('Patient identifier is immutable and cannot be modified');
    }

    // Hospital tenant isolation: hospitalId is never changed here, so any value that differs
    // from the record's (including a record with no hospital) is rejected.
    if (
      dto.hospitalId &&
      dto.hospitalId.toString() !== (patient.hospitalId ? patient.hospitalId.toString() : '')
    ) {
      throw new ForbiddenException('Cannot move patient across hospital facilities');
    }

    if (currentUser.role !== 'patient') {
      this.assertPatientHospitalAccess(
        currentUser,
        patient,
        'Access denied: Cannot modify patient belonging to another hospital',
      );
    }

    // Prepare update data
    const updateData: any = {};

    // status / isActive have side effects (portal login sync, archiving) that only the
    // dedicated endpoints perform, and archiving needs DELETE permission. Setting them here
    // let EDIT-only roles archive patients and left the linked login out of sync.
    if (dto.status !== undefined || dto.isActive !== undefined) {
      throw new BadRequestException(
        'Use PATCH /patients/:id/status to change status, and DELETE /patients/:id to archive a patient',
      );
    }

    if (currentUser.role === 'patient') {
      // Patient self-scope check, against the loaded record (not the requested id string)
      if (!this.isOwnPatientRecord(currentUser, patient)) {
        throw new ForbiddenException(
          'Access denied: You do not have permission to access or modify records of another patient.',
        );
      }

      const protectedFields = [
        'firstName',
        'middleName',
        'lastName',
        'dateOfBirth',
        'age',
        'gender',
        'bloodGroup',
        'allergies',
        'chronicConditions',
        'insurance',
        'insuranceProvider',
        'insurancePolicyNumber',
        'departmentId',
        'assignedDoctorId',
        'assignedDoctorName',
        'status',
        'isActive',
        'hospitalId',
      ];

      for (const field of protectedFields) {
        if ((dto as any)[field] !== undefined) {
          throw new ForbiddenException(
            `Patients may only update their non-clinical contact details. Field '${field}' is protected.`,
          );
        }
      }

      if (dto.phone !== undefined) updateData.phone = dto.phone.trim();
      if (dto.email !== undefined) updateData.email = dto.email.toLowerCase().trim();
      Object.assign(updateData, this.addressColumns(dto));
      if (dto.emergencyContact !== undefined) {
        updateData.emergencyContactName = dto.emergencyContact.name.trim();
        updateData.emergencyContactRelation =
          dto.emergencyContact.relationship || dto.emergencyContact.relation || 'Family';
        updateData.emergencyContactPhone = dto.emergencyContact.phone.trim();
      }
    } else if (currentUser.role === 'insurance_staff') {
      const forbiddenForInsurance = [
        'firstName',
        'middleName',
        'lastName',
        'phone',
        'email',
        'dateOfBirth',
        'age',
        'gender',
        'bloodGroup',
        'address',
        'city',
        'state',
        'country',
        'postalCode',
        'emergencyContact',
        'allergies',
        'chronicConditions',
        'status',
        'assignedDoctorId',
      ];

      for (const field of forbiddenForInsurance) {
        if ((dto as any)[field] !== undefined) {
          throw new ForbiddenException(
            `Insurance staff may only update insurance policy information. Field '${field}' is restricted.`,
          );
        }
      }

      Object.assign(updateData, this.insuranceColumns(dto.insurance));
      if (dto.insuranceProvider !== undefined) updateData.insuranceProvider = dto.insuranceProvider.trim();
      if (dto.insurancePolicyNumber !== undefined)
        updateData.insurancePolicyNumber = dto.insurancePolicyNumber.trim();
    } else {
      // Authorized staff edits
      if (dto.firstName !== undefined) updateData.firstName = dto.firstName.trim();
      if (dto.middleName !== undefined) updateData.middleName = dto.middleName.trim() || null;
      if (dto.lastName !== undefined) updateData.lastName = dto.lastName.trim();
      if (dto.email !== undefined) updateData.email = dto.email.toLowerCase().trim();
      if (dto.phone !== undefined) updateData.phone = dto.phone.trim();
      if (dto.dateOfBirth !== undefined) {
        // Same validation as registration; age always follows the date of birth.
        updateData.dateOfBirth = dto.dateOfBirth.trim();
        updateData.age = this.ageFromDateOfBirth(updateData.dateOfBirth);
      } else if (dto.age !== undefined) {
        updateData.age = dto.age;
      }
      if (dto.gender !== undefined) updateData.gender = dto.gender as any;
      if (dto.bloodGroup !== undefined) updateData.bloodGroup = toPrismaBloodGroup(dto.bloodGroup);
      Object.assign(updateData, this.addressColumns(dto));
      if (dto.emergencyContact !== undefined) {
        updateData.emergencyContactName = dto.emergencyContact.name.trim();
        updateData.emergencyContactRelation =
          dto.emergencyContact.relationship || dto.emergencyContact.relation || 'Family';
        updateData.emergencyContactPhone = dto.emergencyContact.phone.trim();
      }
      if (dto.allergies !== undefined) updateData.allergies = dto.allergies;
      if (dto.chronicConditions !== undefined) updateData.chronicConditions = dto.chronicConditions;
      if (dto.departmentId !== undefined) {
        const departmentId = dto.departmentId.trim();
        if (departmentId) {
          await this.assertDepartmentInHospital(departmentId, patient.hospitalId);
        }
        updateData.departmentId = departmentId || null; // empty string unassigns
      }
      Object.assign(updateData, this.insuranceColumns(dto.insurance));
      if (dto.insuranceProvider !== undefined) updateData.insuranceProvider = dto.insuranceProvider.trim();
      if (dto.insurancePolicyNumber !== undefined)
        updateData.insurancePolicyNumber = dto.insurancePolicyNumber.trim();
      if (dto.assignedDoctorId !== undefined) {
        const doctorRef = dto.assignedDoctorId.trim();
        updateData.assignedDoctorId = doctorRef
          ? await this.resolveAssignedDoctorId(doctorRef, patient.hospitalId)
          : null; // empty string unassigns
      }
      if (dto.assignedDoctorName !== undefined) updateData.assignedDoctorName = dto.assignedDoctorName;
    }

    let updatedPatient: any = null;

    // Update in PostgreSQL
    updatedPatient = await this.prisma.patient.update({
      where: { id: patient.id },
      data: updateData,
    });

    // Audit Log
    try {
      const auditUserId = await this.resolveValidPgUserId(currentUser);
      await this.prisma.auditLog.create({
        data: {
          hospitalId: patient.hospitalId ? patient.hospitalId.toString() : null,
          userId: auditUserId,
          userName: currentUser.name || null,
          userRole: currentUser.role || null,
          action: 'UPDATE',
          module: 'patients',
          details: `Updated patient details for ${patient.firstName} ${patient.lastName} (${patient.customId})`,
        },
      });
    } catch (aErr: any) {
      this.logger.warn(`Patient audit log update warning: ${aErr.message}`);
    }

    return (updatedPatient && 'emergencyContactName' in updatedPatient)
      ? this.formatPrismaPatient(updatedPatient)
      : this.sanitizePatientResponse(updatedPatient || patient);
  }

  /**
   * Updates patient status (Active, Inpatient, Discharged, Critical).
   * Synchronizes status to linked portal user account.
   */
  async updatePatientStatus(
    currentUser: any,
    id: string,
    dto: UpdatePatientStatusDto,
  ): Promise<any> {
    if (currentUser.role === 'patient') {
      throw new ForbiddenException('Patients are not authorized to modify their own clinical status');
    }
    if (currentUser.role === 'insurance_staff') {
      throw new ForbiddenException('Insurance staff are not authorized to modify patient status');
    }

    const patient: any = await this.loadPatient(id);

    this.assertPatientHospitalAccess(
      currentUser,
      patient,
      'Access denied: Cannot modify patient belonging to another hospital',
    );

    // An archived record (DELETE /patients/:id) may only be restored by roles that can archive.
    const canArchive = currentUser.role === 'super_admin' || currentUser.role === 'hospital_admin';
    const isArchived = patient.isActive === false;
    if (isArchived && !canArchive) {
      throw new ForbiddenException('This patient record is archived; only an administrator can restore it');
    }

    const patientData: any = { status: dto.status as any };
    if (isArchived && dto.status === 'Active') {
      patientData.isActive = true; // administrator restoring an archived record
    }

    // Update the patient and its linked portal account atomically (in the request's tenant
    // context), so a failure cannot leave e.g. a discharged patient with an active login.
    const updatedPatient: any = await this.prisma.withTenantContext(async (tx) => {
      const updated = await tx.patient.update({
        where: { id: patient.id },
        data: patientData,
      });

      if (dto.status === 'Discharged') {
        await tx.user.updateMany({
          where: { patientId: patient.id },
          data: { isActive: false, status: 'Inactive' },
        });
      } else if (dto.status === 'Active') {
        // Only undo the deactivation done on discharge/archive. A login an administrator
        // locked or suspended stays that way.
        await tx.user.updateMany({
          where: { patientId: patient.id, status: 'Inactive' },
          data: { isActive: true, status: 'Active' },
        });
      }
      return updated;
    });

    // Audit Log
    try {
      const auditUserId = await this.resolveValidPgUserId(currentUser);
      await this.prisma.auditLog.create({
        data: {
          hospitalId: patient.hospitalId ? patient.hospitalId.toString() : null,
          userId: auditUserId,
          userName: currentUser.name || null,
          userRole: currentUser.role || null,
          action: 'STATUS_CHANGE',
          module: 'patients',
          details: `Status set to ${dto.status} for patient ${patient.firstName} ${patient.lastName} (${patient.customId})`,
        },
      });
    } catch (aErr: any) {
      this.logger.warn(`Patient audit log status change warning: ${aErr.message}`);
    }

    return (updatedPatient && 'emergencyContactName' in updatedPatient)
      ? this.formatPrismaPatient(updatedPatient)
      : this.sanitizePatientResponse(updatedPatient || patient);
  }

  /**
   * Safely deactivates and archives a patient without hard-deleting historical records.
   */
  async deletePatient(
    currentUser: any,
    id: string,
  ): Promise<{ success: boolean; message: string; patient: any }> {
    const patient: any = await this.loadPatient(id);

    this.assertPatientHospitalAccess(
      currentUser,
      patient,
      'Access denied: Cannot delete patient belonging to another hospital',
    );

    // Archive the patient and deactivate the linked portal user atomically.
    const archivedPatient: any = await this.prisma.withTenantContext(async (tx) => {
      const archived = await tx.patient.update({
        where: { id: patient.id },
        data: { status: 'Discharged', isActive: false },
      });
      await tx.user.updateMany({
        where: { patientId: patient.id },
        data: { isActive: false, status: 'Inactive' },
      });
      return archived;
    });

    try {
      const auditUserId = await this.resolveValidPgUserId(currentUser);
      await this.prisma.auditLog.create({
        data: {
          hospitalId: patient.hospitalId ? patient.hospitalId.toString() : null,
          userId: auditUserId,
          userName: currentUser.name || null,
          userRole: currentUser.role || null,
          action: 'DELETE',
          module: 'patients',
          details: `Archived patient record for ${patient.firstName} ${patient.lastName} (${patient.customId})`,
        },
      });
    } catch (aErr: any) {
      this.logger.warn(`Patient audit log archive warning: ${aErr.message}`);
    }

    return {
      success: true,
      message: 'Patient record safely archived and deactivated',
      patient: (archivedPatient && 'emergencyContactName' in archivedPatient)
        ? this.formatPrismaPatient(archivedPatient)
        : this.sanitizePatientResponse(archivedPatient || patient),
    };
  }
}
