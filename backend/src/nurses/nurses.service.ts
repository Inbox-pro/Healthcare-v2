import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { CreateNurseDto, UpdateNurseDto } from './dto';
import { codeLookupHospital, idOrCodeWhere } from '../common/utils/tenant-scope.util';

@Injectable()
export class NursesService {
  private readonly logger = new Logger(NursesService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Shapes a PostgreSQL nurse row into the response the frontend expects (`_id` alias). */
  private formatNurse(n: any) {
    if (!n) return n;
    return { ...n, _id: n.id };
  }

  /**
   * Fails closed: both sides must have a hospital and it must be the same one.
   */
  private assertSameHospital(entityHospitalId: string | null | undefined, hospitalId: string | null | undefined, message: string) {
    const entity = entityHospitalId ? entityHospitalId.toString() : '';
    const scope = hospitalId ? hospitalId.toString() : '';
    if (!entity || !scope || entity !== scope) {
      throw new ForbiddenException(message);
    }
  }

  /**
   * Resolves a department by id or code WITHIN the nurse's hospital. Department codes are
   * only unique per hospital, so an unscoped lookup could pick another hospital's department
   * with the same code and wrongly reject a valid request with 403.
   */
  private async resolveDepartment(departmentId: string, hospitalId: string) {
    const dept = await this.prisma.department.findFirst({
      where: { hospitalId, OR: [{ id: departmentId }, { code: departmentId }] },
    });
    if (dept) return dept;

    // Not in this hospital. Only an exact id match elsewhere is reported as a cross-tenant
    // reference; a code is not globally unique, so it is simply "not found" here.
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
   * Lists nurses, scoped to caller's hospital facility.
   */
  async listNurses(
    currentUser: any,
    options?: {
      department?: string;
      assignedWard?: string;
      shift?: string;
      search?: string;
      limit?: number;
      skip?: number;
    },
  ): Promise<{ nurses: any[]; total: number }> {
    const where: any = { isActive: true };

    if (currentUser.role !== 'super_admin') {
      // Fail closed: a user without a hospital sees no nurses, not every hospital's.
      if (!currentUser.hospitalId) {
        return { nurses: [], total: 0 };
      }
      where.hospitalId = currentUser.hospitalId.toString();
    }
    if (options?.department) where.department = options.department;
    if (options?.assignedWard) where.assignedWard = options.assignedWard;
    if (options?.shift) where.shift = options.shift;
    if (options?.search && options.search.trim()) {
      const contains = { contains: options.search.trim(), mode: 'insensitive' };
      where.OR = [{ name: contains }, { customId: contains }, { email: contains }];
    }

    const limit = Math.min(Math.max(options?.limit || 50, 1), 100);
    const skip = Math.max(options?.skip || 0, 0);

    const [total, nurses] = await Promise.all([
      this.prisma.nurse.count({ where }),
      this.prisma.nurse.findMany({ where, orderBy: { name: 'asc' }, skip, take: limit }),
    ]);

    return { nurses: nurses.map((n) => this.formatNurse(n)), total };
  }

  /**
   * Retrieves a nurse by ID or customId.
   */
  async getNurseById(currentUser: any, id: string): Promise<any> {
    const nurse = await this.prisma.nurse.findFirst({
      where: idOrCodeWhere(id, codeLookupHospital(currentUser)),
    });
    if (!nurse) {
      throw new NotFoundException('Nurse not found');
    }

    // Fails closed when either the caller or the nurse has no hospital.
    if (currentUser.role !== 'super_admin') {
      this.assertSameHospital(
        nurse.hospitalId,
        currentUser.hospitalId,
        'Access denied: Cannot access nurse belonging to another hospital',
      );
    }

    return this.formatNurse(nurse);
  }

  /**
   * Creates a new Nurse profile.
   */
  async createNurse(currentUser: any, dto: CreateNurseDto): Promise<any> {
    if (currentUser.role !== 'super_admin' && currentUser.role !== 'hospital_admin') {
      throw new ForbiddenException('Only Hospital Admin or Super Admin can create nurse profiles');
    }

    // 1. Hospital tenancy derivation
    let targetHospitalId: string | undefined;
    if (currentUser.role === 'hospital_admin') {
      if (!currentUser.hospitalId) {
        throw new ForbiddenException('Hospital Admin does not have an assigned hospital ID');
      }
      targetHospitalId = currentUser.hospitalId.toString();
      if (dto.hospitalId && dto.hospitalId !== targetHospitalId) {
        throw new ForbiddenException('Cannot create nurse in another hospital');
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

    // A nurse with no hospital could never be reached by facility users (isolation fails
    // closed), and an unknown id would fail on the foreign key with a 500.
    if (!targetHospitalId) {
      throw new BadRequestException('hospitalId is required to create a nurse profile');
    }
    const hospital = await this.prisma.hospital.findUnique({ where: { id: targetHospitalId } });
    if (!hospital) {
      throw new BadRequestException('Hospital not found for the supplied hospitalId');
    }

    // 2. CustomId uniqueness check (codes are unique within a hospital)
    const customId = dto.customId.trim();
    const existing = await this.prisma.nurse.findUnique({
      where: { hospitalId_customId: { hospitalId: targetHospitalId, customId } },
    });
    if (existing) {
      throw new ConflictException(`Nurse custom ID '${dto.customId}' is already assigned`);
    }

    // 3. Department validation if provided
    let departmentId: string | undefined;
    if (dto.departmentId) {
      departmentId = (await this.resolveDepartment(dto.departmentId, targetHospitalId)).id;
    }

    // 4. Linked User identity check if provided
    let linkedUserId: string | undefined;
    if (dto.userId) {
      const user = await this.prisma.user.findFirst({
        where: { OR: [{ id: dto.userId }, { customId: dto.userId }] },
      });
      if (!user) {
        throw new NotFoundException('Linked User identity not found');
      }
      if (user.role !== 'nurse') {
        throw new BadRequestException(
          `User role must be 'nurse' to link a Nurse profile (found: ${user.role})`,
        );
      }
      this.assertSameHospital(
        user.hospitalId,
        targetHospitalId,
        'User identity belongs to a different hospital facility',
      );
      const alreadyLinked = await this.prisma.nurse.findUnique({ where: { userId: user.id } });
      if (alreadyLinked) {
        throw new ConflictException('User identity is already linked to another nurse profile');
      }
      linkedUserId = user.id;
    }

    // The unique constraints are authoritative for the duplicate checks above, which can race.
    const saved = await this.prisma.nurse.create({
      data: {
        customId,
        name: dto.name.trim(),
        qualification: dto.qualification ? dto.qualification.trim() : 'Registered Nurse (RN)',
        department: dto.department.trim(),
        departmentId,
        assignedWard: dto.assignedWard || 'General Ward',
        shift: dto.shift || 'Morning (08:00 - 16:00)',
        phone: dto.phone.trim(),
        email: dto.email.toLowerCase().trim(),
        hospitalId: targetHospitalId,
        userId: linkedUserId,
        isAvailable: dto.isAvailable !== false,
        isActive: dto.isActive !== false,
      },
    }).catch((err: any) => {
      if (err?.code === 'P2002') {
        const target = String(
          Array.isArray(err?.meta?.target) ? err.meta.target.join(',') : err?.meta?.target ?? '',
        ).toLowerCase();
        if (target.includes('customid')) {
          throw new ConflictException(`Nurse custom ID '${customId}' is already assigned`);
        }
        if (target.includes('userid')) {
          throw new ConflictException('User identity is already linked to another nurse profile');
        }
      }
      throw err;
    });
    this.logger.log(`[Audit-Prep] Nurse created: ${saved.id} (${saved.customId}) by actor ${currentUser.id}`);

    return this.formatNurse(saved);
  }

  /**
   * Updates an existing Nurse profile.
   */
  async updateNurse(currentUser: any, id: string, dto: UpdateNurseDto): Promise<any> {
    if (currentUser.role !== 'super_admin' && currentUser.role !== 'hospital_admin') {
      throw new ForbiddenException('Only Hospital Admin or Super Admin can update nurse profiles');
    }

    const nurse = await this.getNurseById(currentUser, id);

    // Cross-hospital nurse reassignment check: hospitalId is never changed here, so any value
    // that differs from the record's (including a record with no hospital) is rejected.
    if (dto.hospitalId && dto.hospitalId !== (nurse.hospitalId || '')) {
      throw new ForbiddenException('Cross-hospital nurse reassignment is not permitted');
    }

    const data: any = {};
    if (dto.departmentId) {
      if (!nurse.hospitalId) {
        // Only reachable by Super Admin for legacy rows: a department is per hospital.
        throw new BadRequestException('Nurse has no hospital assigned; cannot resolve a department');
      }
      data.departmentId = (await this.resolveDepartment(dto.departmentId, nurse.hospitalId)).id;
    }
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.qualification !== undefined) data.qualification = dto.qualification.trim();
    if (dto.department !== undefined) data.department = dto.department.trim();
    if (dto.assignedWard !== undefined) data.assignedWard = dto.assignedWard;
    if (dto.shift !== undefined) data.shift = dto.shift;
    if (dto.phone !== undefined) data.phone = dto.phone.trim();
    if (dto.email !== undefined) data.email = dto.email.toLowerCase().trim();
    if (dto.isAvailable !== undefined) data.isAvailable = dto.isAvailable;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;

    const updated = await this.prisma.nurse.update({ where: { id: nurse.id }, data });
    this.logger.log(`[Audit-Prep] Nurse updated: ${updated.id} by actor ${currentUser.id}`);

    return this.formatNurse(updated);
  }

  /**
   * Safely deactivates / archives a nurse profile.
   */
  async deleteNurse(
    currentUser: any,
    id: string,
  ): Promise<{ success: boolean; message: string; nurse: any }> {
    if (currentUser.role !== 'super_admin' && currentUser.role !== 'hospital_admin') {
      throw new ForbiddenException('Only Hospital Admin or Super Admin can deactivate nurse profiles');
    }

    const nurse = await this.getNurseById(currentUser, id);
    const archived = await this.prisma.nurse.update({
      where: { id: nurse.id },
      data: { isActive: false, isAvailable: false },
    });

    this.logger.log(`[Audit-Prep] Nurse archived/deactivated: ${archived.id} by actor ${currentUser.id}`);

    return {
      success: true,
      message: 'Nurse profile successfully deactivated and archived',
      nurse: this.formatNurse(archived),
    };
  }
}
