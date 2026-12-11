import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import {
  CreateHospitalDto,
  HospitalQueryDto,
  UpdateHospitalDto,
} from './dto';

@Injectable()
export class HospitalsService {
  private readonly logger = new Logger(HospitalsService.name);

  constructor(
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Helper to format hospital object into clean client contract.
   */
  private formatHospital(h: any): any {
    if (!h) return null;
    return {
      id: h.id || h._id?.toString(),
      name: h.name,
      code: h.code,
      tagline: h.tagline || 'Excellence in Healthcare & Medical Services',
      logoUrl: h.logoUrl || '',
      address: h.address || '',
      cityStateZip: h.cityStateZip || '',
      phone: h.phone || '',
      email: h.email || '',
      emergencyContact: h.emergencyContact || '',
      currencySymbol: h.currencySymbol || '$',
      taxRatePercent: h.taxRatePercent !== undefined ? h.taxRatePercent : 8.5,
      enableAutoAppointmentConfirm: Boolean(h.enableAutoAppointmentConfirm),
      theme: h.theme || 'light',
      status: h.status || 'Active',
      isActive: h.isActive !== false,
      createdAt: h.createdAt,
      updatedAt: h.updatedAt,
    };
  }

  /**
   * Lists hospitals respecting caller scope and multi-tenant isolation.
   */
  async listHospitals(
    currentUser: any,
    query?: HospitalQueryDto,
  ): Promise<{
    data: any[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  }> {
    const page = Math.max(query?.page || 1, 1);
    const limit = Math.min(Math.max(query?.limit || 20, 1), 100);
    const skip = (page - 1) * limit;

    const where: any = {};

    if (currentUser.role !== 'super_admin') {
      if (!currentUser.hospitalId) {
        return { data: [], pagination: { page: 1, limit, total: 0, totalPages: 0 } };
      }
      where.id = currentUser.hospitalId;
    }

    if (query?.status) {
      where.status = query.status;
    }
    if (query?.isActive !== undefined) {
      where.isActive = query.isActive;
    }
    if (query?.search && query.search.trim().length > 0) {
      where.OR = [
        { name: { contains: query.search.trim(), mode: 'insensitive' } },
        { code: { contains: query.search.trim(), mode: 'insensitive' } },
        { cityStateZip: { contains: query.search.trim(), mode: 'insensitive' } },
      ];
    }

    const [total, rawHospitals] = await Promise.all([
      this.prisma.hospital.count({ where }),
      this.prisma.hospital.findMany({
        where,
        orderBy: { name: 'asc' },
        skip,
        take: limit,
      }),
    ]);

    return {
      data: rawHospitals.map((h) => this.formatHospital(h)),
      pagination: {
        page,
        limit,
        total,
        // 0 pages when there are no results, matching the early-return path above.
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Retrieves single hospital by ID or code with tenant isolation.
   */
  async getHospitalById(currentUser: any, id: string): Promise<any> {
    const hospital = await this.prisma.hospital.findFirst({
      where: {
        OR: [{ id }, { code: id.trim().toUpperCase() }],
      },
    });

    if (!hospital) {
      throw new NotFoundException('Hospital facility not found');
    }

    // Fail closed: a non-super-admin may only read their own hospital. A user with no
    // hospital assignment has no hospital to read, rather than access to all of them.
    if (currentUser.role !== 'super_admin') {
      if (!currentUser.hospitalId || hospital.id !== currentUser.hospitalId) {
        throw new ForbiddenException(
          'Access denied: Cannot access hospital facility belonging to another organization',
        );
      }
    }

    return this.formatHospital(hospital);
  }

  /**
   * Retrieves current user's hospital settings.
   */
  async getCurrentSettings(currentUser: any): Promise<any> {
    let targetHospital: any = null;

    if (currentUser.hospitalId) {
      targetHospital = await this.prisma.hospital.findUnique({
        where: { id: currentUser.hospitalId },
      });
    } else if (currentUser.role === 'super_admin') {
      // Super Admin has no home hospital: fall back to a deterministic one
      // (oldest active facility, id breaking ties) instead of an arbitrary row.
      targetHospital = await this.prisma.hospital.findFirst({
        where: { isActive: true },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });
    } else {
      // Fail closed: an unassigned facility user must not be handed some other hospital.
      throw new ForbiddenException(
        'Access denied: Your account is not assigned to a hospital facility',
      );
    }

    if (!targetHospital) {
      throw new NotFoundException('No active hospital facility configured');
    }

    return this.formatHospital(targetHospital);
  }

  /**
   * Updates current user's hospital settings.
   */
  async updateCurrentSettings(currentUser: any, dto: UpdateHospitalDto): Promise<any> {
    const hosp = await this.getCurrentSettings(currentUser);
    return this.updateHospital(currentUser, hosp.id, dto);
  }

  /**
   * Creates a new hospital facility (Super Admin only).
   */
  async createHospital(currentUser: any, dto: CreateHospitalDto): Promise<any> {
    if (currentUser.role !== 'super_admin') {
      throw new ForbiddenException(
        'Access denied: Only Super Admin is authorized to register new hospital facilities',
      );
    }

    const code = dto.code.trim().toUpperCase();

    const existing = await this.prisma.hospital.findUnique({ where: { code } });
    if (existing) {
      throw new ConflictException(`Hospital code '${code}' is already registered`);
    }

    const created = await this.prisma.hospital.create({
      data: {
        name: dto.name.trim(),
        code,
        tagline: dto.tagline ? dto.tagline.trim() : 'Excellence in Healthcare & Medical Services',
        logoUrl: dto.logoUrl ? dto.logoUrl.trim() : '',
        address: dto.address ? dto.address.trim() : '',
        cityStateZip: dto.cityStateZip ? dto.cityStateZip.trim() : '',
        phone: dto.phone ? dto.phone.trim() : '',
        email: dto.email ? dto.email.toLowerCase().trim() : '',
        emergencyContact: dto.emergencyContact ? dto.emergencyContact.trim() : '',
        currencySymbol: dto.currencySymbol ? dto.currencySymbol.trim() : '$',
        taxRatePercent: dto.taxRatePercent !== undefined ? dto.taxRatePercent : 8.5,
        enableAutoAppointmentConfirm: dto.enableAutoAppointmentConfirm === true,
        theme: dto.theme || 'light',
        status: dto.status || 'Active',
        isActive: dto.isActive !== false,
      },
    });

    this.logger.log(`Hospital created in PostgreSQL: ${created.id} (${created.code})`);
    return this.formatHospital(created);
  }

  /**
   * Updates an existing hospital facility.
   */
  async updateHospital(
    currentUser: any,
    id: string,
    dto: UpdateHospitalDto,
  ): Promise<any> {
    const hospital = await this.prisma.hospital.findFirst({
      where: {
        OR: [{ id }, { code: id.trim().toUpperCase() }],
      },
    });

    if (!hospital) {
      throw new NotFoundException('Hospital facility not found');
    }

    // Role check: Only super_admin or own hospital_admin can modify hospital
    if (currentUser.role !== 'super_admin') {
      if (currentUser.role !== 'hospital_admin') {
        throw new ForbiddenException(
          'Access denied: Only Hospital Admin or Super Admin may update facility settings',
        );
      }

      if (hospital.id !== currentUser.hospitalId) {
        throw new ForbiddenException(
          'Access denied: Cannot update hospital facility belonging to another organization',
        );
      }
    }

    const updateData: any = {};
    if (dto.name !== undefined) updateData.name = dto.name.trim();
    if (dto.tagline !== undefined) updateData.tagline = dto.tagline.trim();
    if (dto.logoUrl !== undefined) updateData.logoUrl = dto.logoUrl.trim();
    if (dto.address !== undefined) updateData.address = dto.address.trim();
    if (dto.cityStateZip !== undefined) updateData.cityStateZip = dto.cityStateZip.trim();
    if (dto.phone !== undefined) updateData.phone = dto.phone.trim();
    if (dto.email !== undefined) updateData.email = dto.email.toLowerCase().trim();
    if (dto.emergencyContact !== undefined) updateData.emergencyContact = dto.emergencyContact.trim();
    if (dto.currencySymbol !== undefined) updateData.currencySymbol = dto.currencySymbol.trim();
    if (dto.taxRatePercent !== undefined) updateData.taxRatePercent = dto.taxRatePercent;
    if (dto.enableAutoAppointmentConfirm !== undefined)
      updateData.enableAutoAppointmentConfirm = dto.enableAutoAppointmentConfirm;
    if (dto.theme !== undefined) updateData.theme = dto.theme;

    if (dto.status !== undefined) {
      if (currentUser.role !== 'super_admin') {
        throw new ForbiddenException('Only Super Admin is authorized to change hospital status');
      }
      updateData.status = dto.status;
    }
    if (dto.isActive !== undefined) {
      if (currentUser.role !== 'super_admin') {
        throw new ForbiddenException('Only Super Admin is authorized to toggle hospital active status');
      }
      updateData.isActive = dto.isActive;
    }

    const updated = await this.prisma.hospital.update({
      where: { id: hospital.id },
      data: updateData,
    });

    return this.formatHospital(updated);
  }

  /**
   * Deactivates a hospital facility (Super Admin only).
   */
  async deleteHospital(
    currentUser: any,
    id: string,
  ): Promise<{ success: boolean; message: string; hospital: any }> {
    if (currentUser.role !== 'super_admin') {
      throw new ForbiddenException('Access denied: Only Super Admin is authorized to archive hospital facilities');
    }

    const hospital = await this.prisma.hospital.findFirst({
      where: { OR: [{ id }, { code: id.trim().toUpperCase() }] },
    });
    if (!hospital) {
      throw new NotFoundException('Hospital facility not found');
    }

    const updated = await this.prisma.hospital.update({
      where: { id: hospital.id },
      data: { isActive: false, status: 'Inactive' },
    });

    return {
      success: true,
      message: 'Hospital facility successfully deactivated and archived',
      hospital: this.formatHospital(updated),
    };
  }
}
