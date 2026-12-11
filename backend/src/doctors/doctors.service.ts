import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { CreateDoctorDto, UpdateDoctorDto } from './dto';
import { codeLookupHospital, idOrCodeWhere } from '../common/utils/tenant-scope.util';

const DEFAULT_SCHEDULE_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

@Injectable()
export class DoctorsService {
  private readonly logger = new Logger(DoctorsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Shapes a PostgreSQL doctor row into the response the frontend expects.
   * `_id`, `specialty`, `qualifications` and `isActive` are kept as aliases for existing clients.
   */
  private formatDoctor(d: any) {
    if (!d) return d;
    return {
      ...d,
      _id: d.id,
      specialty: d.specialization,
      qualifications: d.qualification,
      isActive: d.status !== 'Inactive',
    };
  }

  /**
   * Fails closed: both sides must have a hospital and it must be the same one. Skipping the
   * check when either was empty let unassigned users reach every doctor, and let doctors or
   * users without a hospital be linked across tenants.
   */
  private assertSameHospital(entityHospitalId: string | null | undefined, hospitalId: string | null | undefined, message: string) {
    const entity = entityHospitalId ? entityHospitalId.toString() : '';
    const scope = hospitalId ? hospitalId.toString() : '';
    if (!entity || !scope || entity !== scope) {
      throw new ForbiddenException(message);
    }
  }

  /** Fields a doctor may change on their own profile (scheduling / availability / contact). */
  private static readonly DOCTOR_SELF_EDITABLE = new Set([
    'phone',
    'avatar',
    'isAvailable',
    'scheduleDays',
    'workingHours',
    'opdTimings',
    'opdDays',
  ]);

  /**
   * Resolves a department by id/code/name (when an explicit departmentId is given) or by name
   * within the doctor's hospital. Returns undefined when only a free-text name matches nothing.
   */
  private async resolveDepartment(
    departmentIdOrCode: string | undefined,
    departmentName: string | undefined,
    hospitalId: string | null | undefined,
  ): Promise<{ id: string; name: string } | undefined> {
    if (departmentIdOrCode) {
      const dept = await this.prisma.department.findFirst({
        where: {
          OR: [{ id: departmentIdOrCode }, { code: departmentIdOrCode }, { name: departmentIdOrCode }],
          // A code or name is only unique per hospital, so prefer the doctor's hospital.
          ...(hospitalId ? { hospitalId } : {}),
        },
      });
      if (!dept) {
        const elsewhere = hospitalId
          ? await this.prisma.department.findFirst({ where: { id: departmentIdOrCode } })
          : null;
        if (elsewhere) {
          throw new ForbiddenException('Department belongs to a different hospital facility');
        }
        throw new NotFoundException('Department not found');
      }
      return { id: dept.id, name: dept.name };
    }

    if (departmentName) {
      const dept = await this.prisma.department.findFirst({
        where: { name: departmentName, ...(hospitalId ? { hospitalId } : {}) },
      });
      if (dept) return { id: dept.id, name: dept.name };
    }
    return undefined;
  }

  /**
   * Lists doctors with optional filtering, respecting hospital scope.
   */
  async listDoctors(
    currentUser: any,
    options?: {
      department?: string;
      isAvailable?: boolean;
      isBlocked?: boolean;
      search?: string;
      limit?: number;
      skip?: number;
    },
  ): Promise<{ doctors: any[]; total: number }> {
    const where: any = { status: { not: 'Inactive' } };

    if (currentUser.role !== 'super_admin') {
      // Fail closed: a user without a hospital sees no doctors, not every hospital's.
      if (!currentUser.hospitalId) {
        return { doctors: [], total: 0 };
      }
      where.hospitalId = currentUser.hospitalId.toString();
    }
    if (options?.department) {
      where.department = options.department;
    }
    if (options?.isAvailable !== undefined) {
      where.isAvailable = options.isAvailable;
    }
    if (options?.isBlocked !== undefined) {
      where.isBlocked = options.isBlocked;
    }
    if (options?.search && options.search.trim()) {
      const term = options.search.trim();
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { customId: { contains: term, mode: 'insensitive' } },
        { specialization: { contains: term, mode: 'insensitive' } },
        { email: { contains: term, mode: 'insensitive' } },
      ];
    }

    const limit = Math.min(Math.max(options?.limit || 50, 1), 100);
    const skip = Math.max(options?.skip || 0, 0);

    const [total, doctors] = await Promise.all([
      this.prisma.doctor.count({ where }),
      this.prisma.doctor.findMany({ where, orderBy: { name: 'asc' }, skip, take: limit }),
    ]);

    return { doctors: doctors.map((d) => this.formatDoctor(d)), total };
  }

  /**
   * Retrieves a doctor by id or customId.
   */
  async getDoctorById(currentUser: any, id: string): Promise<any> {
    const doctor = await this.prisma.doctor.findFirst({
      where: idOrCodeWhere(id, codeLookupHospital(currentUser)),
    });
    if (!doctor) {
      throw new NotFoundException('Doctor not found');
    }

    // Hospital isolation check (fails closed when either side has no hospital)
    if (currentUser.role !== 'super_admin') {
      this.assertSameHospital(
        doctor.hospitalId,
        currentUser.hospitalId,
        'Access denied: Cannot access doctor belonging to another hospital',
      );
    }

    // Doctor self-scope check: if caller is doctor, can only access own profile
    if (currentUser.role === 'doctor') {
      const isSelf =
        (currentUser.doctorId && currentUser.doctorId.toString() === doctor.id) ||
        (currentUser.doctorCode &&
          doctor.customId &&
          currentUser.doctorCode.toLowerCase() === doctor.customId.toLowerCase());
      if (!isSelf) {
        throw new ForbiddenException('Access denied: Doctors may only access their own clinical profile');
      }
    }

    return this.formatDoctor(doctor);
  }

  /**
   * Creates a new Doctor profile and links the user identity if one is given.
   */
  async createDoctor(currentUser: any, dto: CreateDoctorDto): Promise<any> {
    if (currentUser.role !== 'super_admin' && currentUser.role !== 'hospital_admin') {
      throw new ForbiddenException('Only Hospital Admin or Super Admin can create doctor profiles');
    }

    // 1. Hospital scope derivation
    let targetHospitalId: string | undefined;
    if (currentUser.role === 'hospital_admin') {
      if (!currentUser.hospitalId) {
        throw new ForbiddenException('Hospital Admin does not have an assigned hospital ID');
      }
      targetHospitalId = currentUser.hospitalId.toString();
      if (dto.hospitalId && dto.hospitalId !== targetHospitalId) {
        throw new ForbiddenException('Cannot create doctor in another hospital');
      }
    } else if (dto.hospitalId) {
      targetHospitalId = dto.hospitalId.toString();
    } else {
      // Super Admin without an explicit hospital (the UI does not send one): same
      // deterministic default as patient registration, the oldest active hospital.
      const defaultHosp = await this.prisma.hospital.findFirst({
        where: { isActive: true },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: { id: true },
      });
      targetHospitalId = defaultHosp?.id;
    }

    // A doctor with no hospital could never be reached by any facility user (isolation fails
    // closed), so one is required.
    if (!targetHospitalId) {
      throw new BadRequestException('hospitalId is required to create a doctor profile');
    }
    const hospital = await this.prisma.hospital.findUnique({ where: { id: targetHospitalId } });
    if (!hospital) {
      throw new BadRequestException('Hospital not found for the supplied hospitalId');
    }

    // Canonical fields win; the aliases are accepted when the canonical one is absent.
    const specialization = (dto.specialization ?? dto.specialty ?? '').trim();
    const qualification = (dto.qualification ?? dto.qualifications ?? '').trim();
    if (!specialization) {
      throw new BadRequestException('Specialization is required');
    }
    if (!qualification) {
      throw new BadRequestException('Qualification is required');
    }

    // 2. CustomId uniqueness check (codes are unique within a hospital)
    const customId = dto.customId.trim();
    const existingCode = await this.prisma.doctor.findUnique({
      where: { hospitalId_customId: { hospitalId: targetHospitalId, customId } },
    });
    if (existingCode) {
      throw new ConflictException(`Doctor code '${dto.customId}' is already assigned`);
    }

    // 3. Department validation and resolution
    const departmentName = dto.department ? dto.department.trim() : undefined;
    const dept = await this.resolveDepartment(dto.departmentId, departmentName, targetHospitalId);
    const department = departmentName || dept?.name;
    if (!department) {
      throw new BadRequestException('Department is required');
    }

    // 4. User identity relationship validation if provided
    let linkedUser: any = null;
    if (dto.userId) {
      linkedUser = await this.prisma.user.findFirst({
        where: { OR: [{ id: dto.userId }, { customId: dto.userId }] },
      });
      if (!linkedUser) {
        throw new NotFoundException('Linked User identity not found');
      }
      if (linkedUser.role !== 'doctor') {
        throw new BadRequestException(
          `User role must be 'doctor' to link a Doctor profile (found: ${linkedUser.role})`,
        );
      }
      this.assertSameHospital(
        linkedUser.hospitalId,
        targetHospitalId,
        'User identity belongs to a different hospital facility',
      );
      if (linkedUser.doctorId) {
        throw new ConflictException('User identity is already linked to another doctor profile');
      }
    }

    // 5. Create doctor (and link the user) in one tenant-scoped transaction. The unique
    //    constraints are authoritative for the checks above, which can race.
    const savedDoctor = await this.prisma.withTenantContext(
      { role: currentUser?.role || 'super_admin', hospitalId: targetHospitalId },
      async (tx) => {
        const created = await tx.doctor.create({
          data: {
            customId,
            name: dto.name.trim(),
            title: dto.title ? dto.title.trim() : 'Consultant Specialist',
            specialization,
            qualification,
            department,
            departmentId: dept?.id,
            hospitalId: targetHospitalId,
            experienceYears: dto.experienceYears || 0,
            consultationFee: dto.consultationFee || 0,
            email: dto.email.toLowerCase().trim(),
            phone: dto.phone.trim(),
            isAvailable: dto.isAvailable !== false,
            avatar: dto.avatar ? dto.avatar.trim() : '',
            roomNumber: dto.roomNumber ? dto.roomNumber.trim() : '',
            scheduleDays: dto.scheduleDays || DEFAULT_SCHEDULE_DAYS,
            workingHours: dto.workingHours || '09:00 AM - 05:00 PM',
            licenseNumber: dto.licenseNumber ? dto.licenseNumber.trim() : '',
            opdTimings: dto.opdTimings || '10:00 AM - 01:00 PM',
            opdDays: dto.opdDays || ['Monday', 'Wednesday', 'Friday'],
            status: dto.status || 'Active',
            rating: dto.rating !== undefined ? dto.rating : 5.0,
            totalConsultations: dto.totalConsultations !== undefined ? dto.totalConsultations : 0,
            isBlocked: dto.isBlocked === true,
            blockReason: dto.blockReason ? dto.blockReason.trim() : '',
          },
        });

        if (linkedUser) {
          await tx.user.update({
            where: { id: linkedUser.id },
            data: { doctorId: created.id, doctorCode: created.customId },
          });
        }
        return created;
      },
    ).catch((err: any) => {
      if (err?.code === 'P2002') {
        const target = String(
          Array.isArray(err?.meta?.target) ? err.meta.target.join(',') : err?.meta?.target ?? '',
        ).toLowerCase();
        if (target.includes('customid')) {
          throw new ConflictException(`Doctor code '${customId}' is already assigned`);
        }
        if (target.includes('doctorid') || target.includes('doctorcode')) {
          throw new ConflictException('User identity is already linked to another doctor profile');
        }
      }
      throw err;
    });

    this.logger.log(
      `[Audit-Prep] Doctor created: ${savedDoctor.id} (${savedDoctor.customId}) by actor ${currentUser.id}`,
    );

    return this.formatDoctor(savedDoctor);
  }

  /**
   * Updates an existing doctor profile.
   */
  async updateDoctor(currentUser: any, id: string, dto: UpdateDoctorDto): Promise<any> {
    if (
      currentUser.role !== 'super_admin' &&
      currentUser.role !== 'hospital_admin' &&
      currentUser.role !== 'doctor'
    ) {
      throw new ForbiddenException(
        'Only Hospital Admin, Super Admin, or the assigned Doctor can modify this doctor profile',
      );
    }

    const doctor = await this.getDoctorById(currentUser, id);

    // Prevent doctor role from editing another doctor or performing admin edits
    if (currentUser.role === 'doctor') {
      const isSelf = currentUser.doctorId && currentUser.doctorId.toString() === doctor.id;
      if (!isSelf) {
        throw new ForbiddenException('Access denied: You cannot edit another physician profile');
      }

      // Field-level restriction: a doctor may maintain their schedule, availability and contact
      // details, but not administrative or credential fields (blocking, status, ratings,
      // consultation counts, fees, department, license, qualifications, ...).
      const restricted = Object.keys(dto).filter(
        (key) => (dto as any)[key] !== undefined && !DoctorsService.DOCTOR_SELF_EDITABLE.has(key),
      );
      if (restricted.length > 0) {
        throw new ForbiddenException(
          `Doctors may only update their schedule, availability and contact details. Restricted field(s): ${restricted.join(', ')}`,
        );
      }
    }

    const data: any = {};

    const departmentName =
      dto.department !== undefined && dto.department !== null ? dto.department.trim() : undefined;
    if (departmentName !== undefined) data.department = departmentName;

    if (dto.departmentId || departmentName) {
      const dept = await this.resolveDepartment(dto.departmentId, departmentName, doctor.hospitalId);
      if (dept) {
        data.departmentId = dept.id;
        if (!departmentName && !doctor.department) data.department = dept.name;
      }
    }

    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.title !== undefined) data.title = dto.title.trim();
    if (dto.specialization !== undefined) data.specialization = dto.specialization.trim();
    else if (dto.specialty !== undefined) data.specialization = dto.specialty.trim();
    if (dto.qualification !== undefined) data.qualification = dto.qualification.trim();
    else if (dto.qualifications !== undefined) data.qualification = dto.qualifications.trim();
    if (dto.experienceYears !== undefined) data.experienceYears = dto.experienceYears;
    if (dto.consultationFee !== undefined) data.consultationFee = dto.consultationFee;
    if (dto.email !== undefined) data.email = dto.email.toLowerCase().trim();
    if (dto.phone !== undefined) data.phone = dto.phone.trim();
    if (dto.isAvailable !== undefined) data.isAvailable = dto.isAvailable;
    if (dto.avatar !== undefined) data.avatar = dto.avatar.trim();
    if (dto.roomNumber !== undefined) data.roomNumber = dto.roomNumber.trim();
    if (dto.scheduleDays !== undefined) data.scheduleDays = dto.scheduleDays;
    if (dto.workingHours !== undefined) data.workingHours = dto.workingHours.trim();
    if (dto.licenseNumber !== undefined) data.licenseNumber = dto.licenseNumber.trim();
    if (dto.opdTimings !== undefined) data.opdTimings = dto.opdTimings.trim();
    if (dto.opdDays !== undefined) data.opdDays = dto.opdDays;
    if (dto.isBlocked !== undefined) data.isBlocked = dto.isBlocked;
    if (dto.blockReason !== undefined) data.blockReason = dto.blockReason.trim();
    if (dto.rating !== undefined) data.rating = dto.rating;
    if (dto.totalConsultations !== undefined) data.totalConsultations = dto.totalConsultations;
    if (dto.status !== undefined) data.status = dto.status.trim();

    const updated = await this.prisma.doctor.update({ where: { id: doctor.id }, data });
    this.logger.log(`[Audit-Prep] Doctor updated: ${updated.id} by actor ${currentUser.id}`);

    return this.formatDoctor(updated);
  }

  /**
   * Blocks or unblocks a doctor's booking ability.
   */
  async setDoctorBlockStatus(
    currentUser: any,
    id: string,
    isBlocked: boolean,
    blockReason?: string,
  ): Promise<any> {
    const doctor = await this.getDoctorById(currentUser, id);
    const updated = await this.prisma.doctor.update({
      where: { id: doctor.id },
      data: { isBlocked, blockReason: blockReason ? blockReason.trim() : '' },
    });
    this.logger.log(
      `[Audit-Prep] Doctor block status set: ${updated.id} (blocked: ${isBlocked}) by actor ${currentUser.id}`,
    );
    return this.formatDoctor(updated);
  }

  /**
   * Safely deactivates / archives a doctor profile.
   * Does not hard-delete to protect historical consultations, prescriptions, and billing.
   */
  async deleteDoctor(
    currentUser: any,
    id: string,
  ): Promise<{ success: boolean; message: string; doctor: any }> {
    if (currentUser.role !== 'super_admin' && currentUser.role !== 'hospital_admin') {
      throw new ForbiddenException('Only Hospital Admin or Super Admin can deactivate doctor profiles');
    }

    const doctor = await this.getDoctorById(currentUser, id);
    const archived = await this.prisma.doctor.update({
      where: { id: doctor.id },
      data: { status: 'Inactive', isAvailable: false },
    });

    this.logger.log(`[Audit-Prep] Doctor archived/deactivated: ${archived.id} by actor ${currentUser.id}`);

    return {
      success: true,
      message: 'Doctor profile successfully deactivated and archived',
      doctor: this.formatDoctor(archived),
    };
  }
}
