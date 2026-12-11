import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { recordModuleAuditLog } from '../common';
import {
  AdjustBloodUnitsDto,
  CreateBloodStockDto,
  UpdateBloodStockDto,
} from './dto';

const BLOOD_GROUP_TO_PRISMA: Record<string, string> = {
  'A+': 'A_POS',
  'A-': 'A_NEG',
  'B+': 'B_POS',
  'B-': 'B_NEG',
  'AB+': 'AB_POS',
  'AB-': 'AB_NEG',
  'O+': 'O_POS',
  'O-': 'O_NEG',
  'A_POS': 'A_POS',
  'A_NEG': 'A_NEG',
  'B_POS': 'B_POS',
  'B_NEG': 'B_NEG',
  'AB_POS': 'AB_POS',
  'AB_NEG': 'AB_NEG',
  'O_POS': 'O_POS',
  'O_NEG': 'O_NEG',
};

const PRISMA_TO_BLOOD_GROUP: Record<string, string> = {
  'A_POS': 'A+',
  'A_NEG': 'A-',
  'B_POS': 'B+',
  'B_NEG': 'B-',
  'AB_POS': 'AB+',
  'AB_NEG': 'AB-',
  'O_POS': 'O+',
  'O_NEG': 'O-',
};

@Injectable()
export class BloodBankService {
  private readonly logger = new Logger(BloodBankService.name);

  constructor(
    private readonly prisma: PrismaService,
  ) {}

  private async createAuditLog(user: any, action: string, details: string) {
    return recordModuleAuditLog({
      user,
      action,
      module: 'BloodBank',
      details,
      userAgent: 'HMS BloodBank Service',
      prisma: this.prisma,
      logger: this.logger,
    });
  }

  private formatRecord(r: any) {
    const rawGroup = r.bloodGroup?.toString() || '';
    const displayGroup = PRISMA_TO_BLOOD_GROUP[rawGroup] || rawGroup;
    return {
      id: r.id || r._id?.toString(),
      hospitalId: r.hospitalId,
      bloodGroup: displayGroup,
      unitsAvailable: r.unitsAvailable || 0,
      expiryDate: r.expiryDate || null,
      donorId: r.donorId || null,
      storageLocation: r.storageLocation || 'Central Blood Refrigerator 01',
      status: r.status || (r.unitsAvailable > 0 ? 'Available' : 'Out of Stock'),
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    };
  }

  /** Fails closed: outside Super Admin, both sides need a hospital and it must be the same one. */
  private assertSameHospital(user: any, recordHospitalId: string | null | undefined, message: string) {
    if (user?.role === 'super_admin') return;
    const userHosp = user?.hospitalId ? user.hospitalId.toString() : '';
    const recordHosp = recordHospitalId ? recordHospitalId.toString() : '';
    if (!userHosp || !recordHosp || userHosp !== recordHosp) {
      throw new ForbiddenException(message);
    }
  }

  /** Hospital filter for reads; null means "this user may see nothing". */
  private hospitalWhere(user: any): Record<string, any> | null {
    if (user?.role === 'super_admin') return {};
    if (!user?.hospitalId) return null;
    return { hospitalId: user.hospitalId.toString() };
  }

  private async findRecordOrThrow(user: any, id: string, message: string): Promise<any> {
    const record = await this.prisma.bloodBank.findUnique({ where: { id } });
    if (!record) {
      throw new NotFoundException(`Blood stock record ${id} not found`);
    }
    this.assertSameHospital(user, record.hospitalId, message);
    return record;
  }

  private toPrismaGroup(input: string): string {
    const group = BLOOD_GROUP_TO_PRISMA[input?.trim?.() ?? ''];
    if (!group) {
      throw new BadRequestException(`Invalid blood group '${input}'; use one of A+, A-, B+, B-, AB+, AB-, O+, O-`);
    }
    return group;
  }

  private isExpired(record: any): boolean {
    return Boolean(record.expiryDate) && record.expiryDate < new Date().toISOString().slice(0, 10);
  }

  /**
   * Read-only. Groups a hospital has never stocked are listed as zero-unit placeholders
   * (id: null) so every group is visible; nothing is created by reading.
   */
  async listStock(user: any) {
    const where = this.hospitalWhere(user);
    if (!where) return [];

    const records = await this.prisma.bloodBank.findMany({
      where,
      orderBy: { bloodGroup: 'asc' },
    });
    const formatted = records.map((r) => this.formatRecord(r));

    const hospitalId = user?.hospitalId ? user.hospitalId.toString() : null;
    if (user?.role !== 'super_admin' && hospitalId) {
      const present = new Set(records.map((r) => r.bloodGroup?.toString()));
      for (const group of Object.keys(PRISMA_TO_BLOOD_GROUP)) {
        if (!present.has(group)) {
          formatted.push({
            id: null,
            hospitalId,
            bloodGroup: PRISMA_TO_BLOOD_GROUP[group],
            unitsAvailable: 0,
            expiryDate: null,
            donorId: null,
            storageLocation: null,
            status: 'Out of Stock',
            createdAt: null,
            updatedAt: null,
          } as any);
        }
      }
    }
    return formatted;
  }

  async getStockById(user: any, id: string) {
    const record = await this.findRecordOrThrow(user, id, 'Access denied: cross-hospital blood stock access');
    return this.formatRecord(record);
  }

  async createStock(user: any, dto: CreateBloodStockDto) {
    let hospitalId: string | null;
    if (user?.role === 'super_admin') {
      hospitalId = dto.hospitalId || user?.hospitalId || null;
      if (!hospitalId) {
        throw new BadRequestException('hospitalId is required to register blood stock');
      }
    } else {
      if (!user?.hospitalId) {
        throw new ForbiddenException('Staff user does not have an assigned hospital ID');
      }
      hospitalId = user.hospitalId.toString();
      if (dto.hospitalId && dto.hospitalId !== hospitalId) {
        throw new ForbiddenException('Cannot register blood stock for another hospital');
      }
    }
    const prismaGroup = this.toPrismaGroup(dto.bloodGroup);

    const created = await this.prisma.bloodBank.create({
      data: {
        hospitalId,
        bloodGroup: prismaGroup as any,
        unitsAvailable: dto.unitsAvailable,
        expiryDate: dto.expiryDate || null,
        storageLocation: dto.storageLocation || 'Central Blood Refrigerator 01',
        donorId: dto.donorId || null,
        status: dto.status || (dto.unitsAvailable > 0 ? 'Available' : 'Out of Stock'),
      },
    });

    await this.createAuditLog(
      user,
      'BLOOD_STOCK_CREATED',
      `Registered ${dto.unitsAvailable} units of ${PRISMA_TO_BLOOD_GROUP[prismaGroup]} blood stock`,
    );

    return this.formatRecord(created);
  }

  async updateStock(user: any, id: string, dto: UpdateBloodStockDto) {
    const existing = await this.findRecordOrThrow(user, id, 'Access denied: cross-hospital blood stock modification');

    const updateData: any = {};
    if (dto.unitsAvailable !== undefined) {
      updateData.unitsAvailable = dto.unitsAvailable;
      updateData.status = dto.unitsAvailable > 0 ? 'Available' : 'Out of Stock';
    }
    if (dto.expiryDate !== undefined) updateData.expiryDate = dto.expiryDate;
    if (dto.storageLocation !== undefined) updateData.storageLocation = dto.storageLocation;
    if (dto.status !== undefined) updateData.status = dto.status;

    const updated = await this.prisma.bloodBank.update({
      where: { id: existing.id },
      data: updateData,
    });

    await this.createAuditLog(
      user,
      'BLOOD_STOCK_UPDATED',
      `Updated blood stock for ${PRISMA_TO_BLOOD_GROUP[existing.bloodGroup]} (Units: ${updated.unitsAvailable})`,
    );

    return this.formatRecord(updated);
  }

  /**
   * Receives (+) or issues (-) whole units. The change is applied atomically in the database
   * and only if enough units remain: it never clamps to zero, so concurrent issues cannot
   * hand out more blood than is in stock. Expired stock is neither issued nor topped up.
   */
  async adjustUnits(user: any, id: string, dto: AdjustBloodUnitsDto) {
    if (!Number.isInteger(dto.delta) || dto.delta === 0) {
      throw new BadRequestException('delta must be a non-zero whole number of units');
    }
    const existing = await this.findRecordOrThrow(user, id, 'Access denied: cross-hospital blood stock adjustment');
    const displayGroup = PRISMA_TO_BLOOD_GROUP[existing.bloodGroup] || existing.bloodGroup;

    if (this.isExpired(existing)) {
      throw new BadRequestException(
        dto.delta < 0
          ? `${displayGroup} stock record expired on ${existing.expiryDate} and cannot be issued`
          : `${displayGroup} stock record expired on ${existing.expiryDate}; register new units as a new stock record`,
      );
    }
    if (dto.delta < 0 && existing.status === 'Quarantined') {
      throw new BadRequestException(`${displayGroup} stock is quarantined and cannot be issued`);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const res = await tx.bloodBank.updateMany({
        where: {
          id: existing.id,
          ...(dto.delta < 0 ? { unitsAvailable: { gte: -dto.delta } } : {}),
        },
        data: { unitsAvailable: { increment: dto.delta } },
      });
      if (res.count !== 1) {
        const live = await tx.bloodBank.findUnique({ where: { id: existing.id } });
        throw new ConflictException(
          `Insufficient ${displayGroup} units: ${live?.unitsAvailable ?? 0} available, ${-dto.delta} requested`,
        );
      }
      // The row stays locked by the update above until commit, so this read is consistent.
      const after = await tx.bloodBank.findUnique({ where: { id: existing.id } });
      const units = after?.unitsAvailable ?? 0;
      const status =
        existing.status === 'Quarantined' ? 'Quarantined' : units > 0 ? 'Available' : 'Out of Stock';
      return tx.bloodBank.update({ where: { id: existing.id }, data: { status } });
    });

    await this.createAuditLog(
      user,
      'BLOOD_UNITS_ADJUSTED',
      `Adjusted blood units for ${displayGroup} by ${dto.delta > 0 ? '+' : ''}${dto.delta} (Now: ${updated.unitsAvailable} units). Reason: ${dto.reason || 'Routine inventory update'}`,
    );

    return this.formatRecord(updated);
  }

  async getStats(user: any) {
    const where = this.hospitalWhere(user);
    if (!where) return { totalUnits: 0, criticalGroups: 0, byGroup: {} };

    const stock = await this.prisma.bloodBank.findMany({ where });
    const today = new Date().toISOString().slice(0, 10);

    // A group can have several stock records (e.g. different expiry dates): sum them, and
    // count expired stock as unusable.
    let totalUnits = 0;
    const byGroup: Record<string, number> = {};
    for (const group of Object.values(PRISMA_TO_BLOOD_GROUP)) byGroup[group] = 0;
    for (const item of stock) {
      if (item.expiryDate && item.expiryDate < today) continue;
      const group = PRISMA_TO_BLOOD_GROUP[item.bloodGroup] || item.bloodGroup;
      totalUnits += item.unitsAvailable;
      byGroup[group] = (byGroup[group] || 0) + item.unitsAvailable;
    }
    const criticalGroups = Object.values(byGroup).filter((units) => units < 5).length;

    return {
      totalUnits,
      criticalGroups,
      byGroup,
    };
  }
}
