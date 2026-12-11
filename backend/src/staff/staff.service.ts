import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { isValidRole } from '../rbac/constants/roles.constants';
import { STAFF_RECORD_ROLES } from '../database/constants/hms.constants';
import { PrismaService } from '../database/prisma.service';
import { CreateStaffDto, UpdateStaffDto } from './dto';
import { codeLookupHospital, idOrCodeWhere } from '../common/utils/tenant-scope.util';

@Injectable()
export class StaffService {
  private readonly logger = new Logger(StaffService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Shapes a PostgreSQL staff row into the response the frontend expects (`_id`, `joinedDate`). */
  private formatStaff(s: any) {
    if (!s) return s;
    return { ...s, _id: s.id, joinedDate: s.joiningDate };
  }

  /** Fails closed: both sides must have a hospital and it must be the same one. */
  private assertSameHospital(entityHospitalId: string | null | undefined, hospitalId: string | null | undefined, message: string) {
    const entity = entityHospitalId ? entityHospitalId.toString() : '';
    const scope = hospitalId ? hospitalId.toString() : '';
    if (!entity || !scope || entity !== scope) {
      throw new ForbiddenException(message);
    }
  }

  /**
   * A Staff record may only carry a facility employee role (never super_admin or patient).
   * The DTOs enforce this too; the service checks again for non-HTTP callers.
   */
  private assertStaffRole(role: string): void {
    if (!(STAFF_RECORD_ROLES as readonly string[]).includes(role)) {
      throw new BadRequestException(
        `Invalid staff role: ${role}. Must be one of: ${STAFF_RECORD_ROLES.join(', ')}`,
      );
    }
  }

  /**
   * Resolves a department by id or code WITHIN the staff member's hospital. Codes are only
   * unique per hospital, so an unscoped lookup could pick another hospital's department with
   * the same code and wrongly reject a valid request with 403.
   */
  private async resolveDepartment(departmentId: string, hospitalId: string) {
    const dept = await this.prisma.department.findFirst({
      where: { hospitalId, OR: [{ id: departmentId }, { code: departmentId }] },
    });
    if (dept) return dept;

    // Only an exact id match elsewhere is a cross-tenant reference; codes are not global.
    const elsewhere = await this.prisma.department.findFirst({
      where: { id: departmentId },
      select: { id: true },
    });
    if (elsewhere) {
      throw new ForbiddenException('Department belongs to a different hospital facility');
    }
    throw new NotFoundException('Department not found');
  }

  /**
   * Lists staff records scoped to the caller's hospital facility.
   */
  async listStaff(
    currentUser: any,
    options?: {
      role?: string;
      department?: string;
      status?: string;
      search?: string;
      limit?: number;
      skip?: number;
    },
  ): Promise<{ staff: any[]; total: number }> {
    const where: any = { isActive: true };

    if (currentUser.role !== 'super_admin') {
      // Fail closed: a user without a hospital sees no staff, not every hospital's.
      if (!currentUser.hospitalId) {
        return { staff: [], total: 0 };
      }
      where.hospitalId = currentUser.hospitalId.toString();
    }
    if (options?.role && isValidRole(options.role)) where.role = options.role;
    if (options?.department) where.department = options.department;
    if (options?.status) where.status = options.status;
    if (options?.search && options.search.trim()) {
      const contains = { contains: options.search.trim(), mode: 'insensitive' };
      where.OR = [{ name: contains }, { customId: contains }, { email: contains }, { designation: contains }];
    }

    const limit = Math.min(Math.max(options?.limit || 50, 1), 100);
    const skip = Math.max(options?.skip || 0, 0);

    const [total, staff] = await Promise.all([
      this.prisma.staff.count({ where }),
      this.prisma.staff.findMany({ where, orderBy: { name: 'asc' }, skip, take: limit }),
    ]);

    return { staff: staff.map((s) => this.formatStaff(s)), total };
  }

  /**
   * Retrieves staff by ID or customId.
   */
  async getStaffById(currentUser: any, id: string): Promise<any> {
    const staffMember = await this.prisma.staff.findFirst({
      where: idOrCodeWhere(id, codeLookupHospital(currentUser)),
    });
    if (!staffMember) {
      throw new NotFoundException('Staff member not found');
    }

    // Fails closed when either the caller or the staff record has no hospital.
    if (currentUser.role !== 'super_admin') {
      this.assertSameHospital(
        staffMember.hospitalId,
        currentUser.hospitalId,
        'Access denied: Cannot access staff member belonging to another hospital',
      );
    }

    return this.formatStaff(staffMember);
  }

  /**
   * Creates a new Staff profile.
   */
  async createStaff(currentUser: any, dto: CreateStaffDto): Promise<any> {
    if (currentUser.role !== 'super_admin' && currentUser.role !== 'hospital_admin') {
      throw new ForbiddenException('Only Hospital Admin or Super Admin can create staff profiles');
    }

    // 1. Role validation: staff roles only (never super_admin or patient)
    this.assertStaffRole(dto.role);

    // 2. Hospital tenancy derivation
    let targetHospitalId: string | undefined;
    if (currentUser.role === 'hospital_admin') {
      if (!currentUser.hospitalId) {
        throw new ForbiddenException('Hospital Admin does not have an assigned hospital ID');
      }
      targetHospitalId = currentUser.hospitalId.toString();
      if (dto.hospitalId && dto.hospitalId !== targetHospitalId) {
        throw new ForbiddenException('Cannot create staff in another hospital');
      }
    } else if (dto.hospitalId) {
      targetHospitalId = dto.hospitalId;
    } else {
      // Super Admin without an explicit hospital: the deterministic default used elsewhere.
      const defaultHosp = await this.prisma.hospital.findFirst({
        where: { isActive: true },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: { id: true },
      });
      targetHospitalId = defaultHosp?.id;
    }

    // A staff record with no hospital could never be reached by facility users (isolation
    // fails closed), and an unknown id would fail on the foreign key with a 500.
    if (!targetHospitalId) {
      throw new BadRequestException('hospitalId is required to create a staff profile');
    }
    const hospital = await this.prisma.hospital.findUnique({ where: { id: targetHospitalId } });
    if (!hospital) {
      throw new BadRequestException('Hospital not found for the supplied hospitalId');
    }

    // 3. CustomId uniqueness check (codes are unique within a hospital)
    const customId = dto.customId.trim();
    const existing = await this.prisma.staff.findUnique({
      where: { hospitalId_customId: { hospitalId: targetHospitalId, customId } },
    });
    if (existing) {
      throw new ConflictException(`Staff custom ID '${dto.customId}' is already assigned`);
    }

    // 4. Department validation if provided
    let departmentId: string | undefined;
    if (dto.departmentId) {
      departmentId = (await this.resolveDepartment(dto.departmentId, targetHospitalId)).id;
    }

    // 5. User link check if provided
    let linkedUserId: string | undefined;
    if (dto.userId) {
      const user = await this.prisma.user.findFirst({
        where: { OR: [{ id: dto.userId }, { customId: dto.userId }] },
      });
      if (!user) {
        throw new NotFoundException('Linked User identity not found');
      }
      // The linked login must be a staff account whose role matches this record: never a
      // patient or the platform super admin, and no mismatched roles.
      if (user.role !== dto.role) {
        throw new BadRequestException(
          `Linked user role must match the staff role '${dto.role}' (found: ${user.role})`,
        );
      }
      this.assertSameHospital(
        user.hospitalId,
        targetHospitalId,
        'User identity belongs to a different hospital facility',
      );
      // staff.userId is unique: report a clear conflict instead of a database error.
      const alreadyLinked = await this.prisma.staff.findUnique({ where: { userId: user.id } });
      if (alreadyLinked) {
        throw new ConflictException('User identity is already linked to another staff profile');
      }
      linkedUserId = user.id;
    }

    // The unique constraints are authoritative for the duplicate checks above, which can race.
    const saved = await this.prisma.staff.create({
      data: {
        customId,
        name: dto.name.trim(),
        role: dto.role,
        designation: dto.designation.trim(),
        department: dto.department.trim(),
        departmentId,
        hospitalId: targetHospitalId,
        userId: linkedUserId,
        email: dto.email.toLowerCase().trim(),
        phone: dto.phone.trim(),
        joiningDate: dto.joinedDate.trim(),
        shift: dto.shift || 'General (09:00 - 17:00)',
        status: dto.status || 'Active',
        salary: dto.salary || 0,
        isActive: dto.isActive !== false,
      },
    }).catch((err: any) => {
      if (err?.code === 'P2002') {
        const target = String(
          Array.isArray(err?.meta?.target) ? err.meta.target.join(',') : err?.meta?.target ?? '',
        ).toLowerCase();
        if (target.includes('customid')) {
          throw new ConflictException(`Staff custom ID '${customId}' is already assigned`);
        }
        if (target.includes('userid')) {
          throw new ConflictException('User identity is already linked to another staff profile');
        }
      }
      throw err;
    });
    this.logger.log(`[Audit-Prep] Staff created: ${saved.id} (${saved.customId}) by actor ${currentUser.id}`);

    return this.formatStaff(saved);
  }

  /**
   * Updates an existing Staff profile.
   */
  async updateStaff(currentUser: any, id: string, dto: UpdateStaffDto): Promise<any> {
    if (currentUser.role !== 'super_admin' && currentUser.role !== 'hospital_admin') {
      throw new ForbiddenException('Only Hospital Admin or Super Admin can update staff profiles');
    }

    const staffMember = await this.getStaffById(currentUser, id);

    // Cross-hospital staff reassignment check: hospitalId is never changed here, so any value
    // that differs from the record's (including a record with no hospital) is rejected.
    if (dto.hospitalId && dto.hospitalId !== (staffMember.hospitalId || '')) {
      throw new ForbiddenException('Cross-hospital staff reassignment is not permitted');
    }

    const data: any = {};
    if (dto.role) {
      this.assertStaffRole(dto.role);
      // A linked record's role mirrors its login account; changing only one side would leave
      // the HR record and the account's actual permissions disagreeing.
      if (staffMember.userId && dto.role !== staffMember.role) {
        const linkedUser = await this.prisma.user.findUnique({
          where: { id: staffMember.userId },
          select: { role: true },
        });
        if (linkedUser && linkedUser.role !== dto.role) {
          throw new BadRequestException(
            `This staff record is linked to a '${linkedUser.role}' user account. Change the account role first.`,
          );
        }
      }
      data.role = dto.role;
    }
    if (dto.departmentId) {
      if (!staffMember.hospitalId) {
        // Only reachable by Super Admin for legacy rows: a department is per hospital.
        throw new BadRequestException('Staff record has no hospital assigned; cannot resolve a department');
      }
      data.departmentId = (await this.resolveDepartment(dto.departmentId, staffMember.hospitalId)).id;
    }
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.designation !== undefined) data.designation = dto.designation.trim();
    if (dto.department !== undefined) data.department = dto.department.trim();
    if (dto.email !== undefined) data.email = dto.email.toLowerCase().trim();
    if (dto.phone !== undefined) data.phone = dto.phone.trim();
    if (dto.shift !== undefined) data.shift = dto.shift;
    if (dto.status !== undefined) data.status = dto.status;
    if (dto.salary !== undefined) data.salary = dto.salary;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;

    const updated = await this.prisma.staff.update({ where: { id: staffMember.id }, data });
    this.logger.log(`[Audit-Prep] Staff updated: ${updated.id} by actor ${currentUser.id}`);

    return this.formatStaff(updated);
  }

  /**
   * Safely deactivates / archives a staff profile.
   */
  async deleteStaff(
    currentUser: any,
    id: string,
  ): Promise<{ success: boolean; message: string; staff: any }> {
    if (currentUser.role !== 'super_admin' && currentUser.role !== 'hospital_admin') {
      throw new ForbiddenException('Only Hospital Admin or Super Admin can deactivate staff profiles');
    }

    const staffMember = await this.getStaffById(currentUser, id);
    const archived = await this.prisma.staff.update({
      where: { id: staffMember.id },
      data: { status: 'Terminated', isActive: false },
    });

    this.logger.log(`[Audit-Prep] Staff archived/deactivated: ${archived.id} by actor ${currentUser.id}`);

    return {
      success: true,
      message: 'Staff profile successfully deactivated and archived',
      staff: this.formatStaff(archived),
    };
  }
}
