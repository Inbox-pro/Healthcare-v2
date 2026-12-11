import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { CreateDepartmentDto, UpdateDepartmentDto } from './dto';
import { assertSameHospital, hospitalScope, idOrCodeWhere } from '../common/utils/tenant-scope.util';

@Injectable()
export class DepartmentsService {
  private readonly logger = new Logger(DepartmentsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Shapes a PostgreSQL department row into the response the frontend expects.
   * `_id` is kept as an alias of `id` for older clients. `totalBeds`, `occupiedBeds`,
   * `doctorsCount` and `activePatientsCount` are not stored on the department row.
   */
  private formatDepartment(d: any) {
    return {
      id: d.id,
      _id: d.id,
      code: d.code,
      name: d.name,
      hospitalId: d.hospitalId || undefined,
      description: d.description || '',
      location: d.location || '',
      phone: d.phone || '',
      headOfDepartment: d.headDoctorName || '',
      headDoctorId: d.headDoctorId || undefined,
      totalBeds: 0,
      occupiedBeds: 0,
      doctorsCount: 0,
      activePatientsCount: 0,
      isActive: d.isActive !== false,
      status: d.status,
    };
  }

  /**
   * Validates that a head doctor exists and belongs to the department's hospital.
   */
  private async resolveHeadDoctor(headDoctorId: string, hospitalId?: string | null) {
    const headDoctor = await this.prisma.doctor.findFirst({
      // Doctor codes repeat across hospitals: match a code in the department's hospital.
      where: idOrCodeWhere(headDoctorId, hospitalId),
    });
    if (!headDoctor) {
      throw new NotFoundException('Head doctor not found');
    }
    if (hospitalId && headDoctor.hospitalId && headDoctor.hospitalId !== hospitalId) {
      throw new ForbiddenException('Head doctor must belong to the same hospital as the department');
    }
    return headDoctor;
  }

  /**
   * Lists departments respecting hospital tenancy.
   */
  async listDepartments(
    currentUser: any,
    options?: { search?: string; isActive?: boolean; hospitalId?: string },
  ): Promise<any[]> {
    const where: any = {};

    // Tenancy isolation: non-super_admins are strictly scoped to their hospital
    if (currentUser.role !== 'super_admin') {
      // Fails closed: a user without a hospital sees no departments, not every hospital's.
      const scope = hospitalScope(currentUser);
      if (!scope) return [];
      where.hospitalId = scope.hospitalId;
    } else if (options?.hospitalId) {
      where.hospitalId = options.hospitalId.toString();
    }

    if (options?.isActive !== undefined) {
      where.isActive = options.isActive;
    }

    if (options?.search && options.search.trim()) {
      where.OR = [
        { name: { contains: options.search.trim(), mode: 'insensitive' } },
        { code: { contains: options.search.trim(), mode: 'insensitive' } },
      ];
    }

    const departments = await this.prisma.department.findMany({
      where,
      orderBy: { name: 'asc' },
    });

    return departments.map((d) => this.formatDepartment(d));
  }

  /**
   * Retrieves a department by ID, code or name with hospital isolation.
   */
  async getDepartmentById(currentUser: any, id: string): Promise<any> {
    // Codes and names repeat across hospitals, so the lookup is limited to the caller's
    // hospital; otherwise it could find another hospital's department with the same code.
    const scope = hospitalScope(currentUser);
    if (scope === null) {
      throw new ForbiddenException('Access denied: Your account is not assigned to a hospital');
    }
    const dept = await this.prisma.department.findFirst({
      where: { OR: [{ id }, { code: id }, { name: id }], ...(scope ?? {}) },
    });

    if (!dept) {
      throw new NotFoundException('Department not found');
    }

    assertSameHospital(
      currentUser,
      dept.hospitalId,
      'Access denied: Cannot access department belonging to another hospital',
    );

    return this.formatDepartment(dept);
  }

  /**
   * Creates a new department within the caller's hospital scope.
   */
  async createDepartment(currentUser: any, dto: CreateDepartmentDto): Promise<any> {
    if (currentUser.role !== 'super_admin' && currentUser.role !== 'hospital_admin') {
      throw new ForbiddenException('Only Hospital Admin or Super Admin can create departments');
    }

    let targetHospitalId: string | undefined;

    if (currentUser.role === 'hospital_admin') {
      if (!currentUser.hospitalId) {
        throw new ForbiddenException('Hospital Admin does not have an assigned hospital ID');
      }
      targetHospitalId = currentUser.hospitalId.toString();

      if (dto.hospitalId && dto.hospitalId !== targetHospitalId) {
        throw new ForbiddenException('Cannot create department in another hospital');
      }
    } else {
      targetHospitalId = dto.hospitalId || currentUser.hospitalId?.toString() || undefined;
    }

    // Every department belongs to a hospital in PostgreSQL (departments.hospitalId is NOT NULL).
    if (!targetHospitalId) {
      throw new BadRequestException('hospitalId is required to create a department');
    }

    let headDoctor: any = null;
    if (dto.headDoctorId) {
      headDoctor = await this.resolveHeadDoctor(dto.headDoctorId, targetHospitalId);
    }

    const code =
      dto.code ||
      `DEP-${dto.name.replace(/[^A-Za-z0-9]/g, '').substring(0, 4).toUpperCase()}`;

    // Verify code uniqueness within hospital
    const existing = await this.prisma.department.findFirst({
      where: { hospitalId: targetHospitalId, code },
    });
    if (existing) {
      throw new ConflictException(`Department code '${code}' is already in use in this hospital`);
    }

    const isActive = dto.isActive !== false;
    const saved = await this.prisma.withTenantContext(
      { role: currentUser.role, hospitalId: targetHospitalId },
      (tx) =>
        tx.department.create({
          data: {
            name: dto.name.trim(),
            code,
            hospitalId: targetHospitalId as string,
            headDoctorId: headDoctor ? headDoctor.id : undefined,
            headDoctorName: dto.headOfDepartment
              ? dto.headOfDepartment.trim()
              : headDoctor
                ? headDoctor.name
                : undefined,
            location: dto.location ? dto.location.trim() : '',
            phone: dto.phone ? dto.phone.trim() : '',
            description: dto.description ? dto.description.trim() : '',
            isActive,
            status: isActive ? 'Active' : 'Inactive',
          },
        }),
    );

    this.logger.log(`[Audit-Prep] Department created: ${saved.id} by actor ${currentUser.id}`);
    return this.formatDepartment(saved);
  }

  /**
   * Updates an existing department record.
   */
  async updateDepartment(currentUser: any, id: string, dto: UpdateDepartmentDto): Promise<any> {
    if (currentUser.role !== 'super_admin' && currentUser.role !== 'hospital_admin') {
      throw new ForbiddenException('Only Hospital Admin or Super Admin can update departments');
    }

    const dept = await this.getDepartmentById(currentUser, id);
    const data: any = {};

    if (dto.headDoctorId) {
      const headDoctor = await this.resolveHeadDoctor(dto.headDoctorId, dept.hospitalId);
      data.headDoctorId = headDoctor.id;
      if (dto.headOfDepartment === undefined) data.headDoctorName = headDoctor.name;
    }

    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.headOfDepartment !== undefined) data.headDoctorName = dto.headOfDepartment.trim();
    if (dto.location !== undefined) data.location = dto.location.trim();
    if (dto.phone !== undefined) data.phone = dto.phone.trim();
    if (dto.description !== undefined) data.description = dto.description.trim();
    if (dto.isActive !== undefined) {
      data.isActive = dto.isActive;
      data.status = dto.isActive ? 'Active' : 'Inactive';
    }

    const updated = await this.prisma.department.update({
      where: { id: dept.id },
      data,
    });
    this.logger.log(`[Audit-Prep] Department updated: ${updated.id} by actor ${currentUser.id}`);

    return this.formatDepartment(updated);
  }

  /**
   * Safely deactivates / archives a department.
   */
  async deleteDepartment(
    currentUser: any,
    id: string,
  ): Promise<{ success: boolean; message: string; department: any }> {
    if (currentUser.role !== 'super_admin' && currentUser.role !== 'hospital_admin') {
      throw new ForbiddenException('Only Hospital Admin or Super Admin can deactivate departments');
    }

    const dept = await this.getDepartmentById(currentUser, id);
    const archived = await this.prisma.department.update({
      where: { id: dept.id },
      data: { isActive: false, status: 'Inactive' },
    });
    this.logger.log(
      `[Audit-Prep] Department archived/deactivated: ${archived.id} by actor ${currentUser.id}`,
    );

    return {
      success: true,
      message: 'Department successfully deactivated and archived',
      department: this.formatDepartment(archived),
    };
  }
}
