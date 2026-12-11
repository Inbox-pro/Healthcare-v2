import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PrismaService } from '../database/prisma.service';
import { recordModuleAuditLog } from '../common';
import { codeLookupHospital, idOrCodeWhere } from '../common/utils/tenant-scope.util';
import { AMBULANCE_STATUSES } from '../database/constants/hms.constants';
import {
  CreateAmbulanceDto,
  DispatchAmbulanceDto,
  UpdateAmbulanceDto,
} from './dto';

const DEFAULT_FLEET = [
  {
    customId: 'AMB-01',
    vehicleNumber: 'MED-EMG-101',
    driverName: 'Gary Kasparov',
    driverPhone: '+1 (555) 301-1101',
    paramedicName: 'Sarah Connor, EMT-P',
    status: 'Available',
    currentLocation: 'Hospital Trauma Bay Bay #1',
    equipmentLevel: 'Advanced Cardiac Life Support (ACLS)',
  },
  {
    customId: 'AMB-02',
    vehicleNumber: 'MED-EMG-102',
    driverName: 'Bill Paxton',
    driverPhone: '+1 (555) 301-1102',
    paramedicName: 'John Watson, EMT-B',
    status: 'Emergency Dispatched',
    currentLocation: 'En Route to West Oak Highway Mile 14',
    equipmentLevel: 'Advanced Cardiac Life Support (ACLS)',
  },
  {
    customId: 'AMB-03',
    vehicleNumber: 'MED-EMG-103',
    driverName: 'Terry Crews',
    driverPhone: '+1 (555) 301-1103',
    paramedicName: 'Diana Prince, EMT-B',
    status: 'On Trip',
    currentLocation: 'Inter-hospital Transfer: St. Jude General',
    equipmentLevel: 'Basic Life Support (BLS)',
  },
  {
    customId: 'AMB-04',
    vehicleNumber: 'MED-EMG-104',
    driverName: 'Dominic Toretto',
    driverPhone: '+1 (555) 301-1104',
    paramedicName: 'Mia Toretto, RN',
    status: 'Available',
    currentLocation: 'North Bay Standby Station',
    equipmentLevel: 'Neonatal Transport',
  },
];

const DISPATCHED = 'Emergency Dispatched';

@Injectable()
export class AmbulanceService {
  private readonly logger = new Logger(AmbulanceService.name);

  constructor(
    @Optional() private readonly prisma: PrismaService,
  ) {}

  private resolveHospitalId(user: any): string | null {
    return user?.hospitalId || null;
  }

  private async createAuditLog(user: any, action: string, details: string) {
    return recordModuleAuditLog({
      user,
      action,
      module: 'Ambulance',
      details,
      userAgent: 'HMS Ambulance Service',
      prisma: this.prisma,
      logger: this.logger,
    });
  }

  private formatAmbulance(a: any) {
    const id = a.id || a._id?.toString();
    const paramedicName =
      a.paramedicName ||
      (a.model && a.model.startsWith('PARAMEDIC:')
        ? a.model.replace('PARAMEDIC:', '')
        : a.model) ||
      'EMT Paramedic';
    const equipmentLevel =
      a.equipmentLevel || a.type || 'Basic Life Support (BLS)';

    return {
      id,
      customId: a.customId || null,
      vehicleNumber: a.vehicleNumber,
      driverName: a.driverName,
      driverPhone: a.driverPhone,
      paramedicName,
      model: a.model || paramedicName,
      type: equipmentLevel,
      equipmentLevel,
      status: a.status || 'Available',
      currentLocation: a.currentLocation || 'Hospital Bay',
      isActive: a.isActive !== false,
      currentDispatch: a.dispatchedAt
        ? {
            destination: a.dispatchDestination || null,
            patientName: a.dispatchPatientName || null,
            emergencyId: a.dispatchEmergencyId || null,
            notes: a.dispatchNotes || null,
            dispatchedAt: a.dispatchedAt,
            dispatchedBy: a.dispatchedBy || null,
          }
        : null,
      hospitalId: a.hospitalId ? a.hospitalId.toString() : null,
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
    };
  }

  private async ensureDefaultFleet(hospitalId: string | null) {
    if (process.env.SEED_DEMO_DATA !== 'true') return;
    if (!this.prisma) return;
    // Every ambulance belongs to a hospital, so there is no fleet to seed without one.
    if (!hospitalId) return;
    try {
      const count = await this.prisma.ambulance.count({ where: { hospitalId } });
      if (count === 0) {
        for (const item of DEFAULT_FLEET) {
          // Vehicle numbers are unique per hospital: the demo numbers only clash within it.
          let uniqueNum = item.vehicleNumber;
          const exists = await this.prisma.ambulance.findUnique({
            where: { hospitalId_vehicleNumber: { hospitalId, vehicleNumber: uniqueNum } },
          });
          if (exists) {
            uniqueNum = `${item.vehicleNumber}-${randomBytes(3).toString('hex').slice(0, 4)}`;
          }
          await this.prisma.ambulance.create({
            data: {
              customId: `${item.customId}-${Date.now().toString().slice(-4)}-${randomBytes(3).toString('hex').slice(0, 4)}`,
              hospitalId,
              vehicleNumber: uniqueNum,
              driverName: item.driverName,
              driverPhone: item.driverPhone,
              model: `PARAMEDIC:${item.paramedicName}`,
              type: item.equipmentLevel,
              currentLocation: item.currentLocation,
              status: item.status,
              isActive: true,
            },
          });
        }
      }
    } catch (err: any) {
      this.logger.warn(`Could not seed default fleet: ${err.message}`);
    }
  }

  /** Fails closed: outside Super Admin, both sides need a hospital and it must be the same one. */
  private assertSameHospital(user: any, recordHospitalId: string | null | undefined) {
    if (user?.role === 'super_admin') return;
    const userHosp = user?.hospitalId ? user.hospitalId.toString() : '';
    const recordHosp = recordHospitalId ? recordHospitalId.toString() : '';
    if (!userHosp || !recordHosp || userHosp !== recordHosp) {
      throw new ForbiddenException('Access denied to ambulance outside your hospital tenant');
    }
  }

  private isUniqueViolation(err: any): boolean {
    return err?.code === 'P2002';
  }

  /**
   * Loads an ambulance the caller may see. Deactivated units are treated as not found unless
   * includeInactive is set (only used to restore one).
   */
  private async findAmbulanceOrThrow(user: any, id: string, includeInactive = false): Promise<any> {
    const a = await this.prisma.ambulance.findFirst({
      where: {
        // Codes and vehicle numbers repeat across hospitals: match them in the caller's.
        ...idOrCodeWhere(id, codeLookupHospital(user), ['customId', 'vehicleNumber']),
        ...(includeInactive ? {} : { isActive: true }),
      },
    });

    if (!a) {
      throw new NotFoundException(`Ambulance '${id}' not found`);
    }

    this.assertSameHospital(user, a.hospitalId);
    return a;
  }

  private async resolveDefaultHospitalId(): Promise<string | null> {
    const hospital = await this.prisma.hospital.findFirst({
      where: { isActive: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true },
    });
    return hospital?.id || null;
  }

  async listAmbulances(user: any, query?: { status?: string; search?: string }) {
    const hospitalId = this.resolveHospitalId(user);

    const where: any = { isActive: true };
    if (user?.role !== 'super_admin') {
      // Fail closed: no hospital, no fleet (not every hospital's).
      if (!hospitalId) return { ambulances: [], total: 0 };
      where.hospitalId = hospitalId;
    }

    await this.ensureDefaultFleet(hospitalId);

    if (query?.status) {
      where.status = query.status;
    }
    if (query?.search) {
      where.OR = [
        { vehicleNumber: { contains: query.search, mode: 'insensitive' } },
        { driverName: { contains: query.search, mode: 'insensitive' } },
        { currentLocation: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const list = await this.prisma.ambulance.findMany({
      where,
      orderBy: { vehicleNumber: 'asc' },
    });

    return {
      ambulances: list.map((a) => this.formatAmbulance(a)),
      total: list.length,
    };
  }

  async getAmbulanceById(user: any, id: string) {
    return this.formatAmbulance(await this.findAmbulanceOrThrow(user, id));
  }

  async createAmbulance(user: any, dto: CreateAmbulanceDto) {
    let hospitalId = this.resolveHospitalId(user);
    if (user?.role === 'super_admin') {
      hospitalId = dto.hospitalId || hospitalId || (await this.resolveDefaultHospitalId());
      if (!hospitalId) {
        throw new BadRequestException('hospitalId is required: no active hospital exists');
      }
    } else {
      if (!hospitalId) {
        throw new ForbiddenException('Staff user does not have an assigned hospital ID');
      }
      if (dto.hospitalId && dto.hospitalId !== hospitalId) {
        throw new ForbiddenException('Cannot create ambulance for another hospital tenant');
      }
    }

    const vehicleNumber = dto.vehicleNumber.trim();
    // Vehicle numbers are unique within a hospital.
    const existing = await this.prisma.ambulance.findUnique({
      where: { hospitalId_vehicleNumber: { hospitalId, vehicleNumber } },
    });

    if (existing) {
      throw new ConflictException(
        `Ambulance with vehicle number '${vehicleNumber}' already exists`,
      );
    }

    const paramedicName = dto.paramedicName || 'EMT Paramedic';
    const equipmentLevel =
      dto.equipmentLevel || dto.type || 'Basic Life Support (BLS)';

    let created: any;
    try {
      created = await this.prisma.withTenantContext(
        { role: user?.role, hospitalId },
        async (tx) => {
          return tx.ambulance.create({
            data: {
              hospitalId,
              vehicleNumber,
              driverName: dto.driverName,
              driverPhone: dto.driverPhone,
              model: `PARAMEDIC:${paramedicName}`,
              type: equipmentLevel,
              currentLocation: dto.currentLocation || 'Hospital Bay',
              status: dto.status || 'Available',
              isActive: true,
            },
          });
        },
      );
    } catch (err: any) {
      // Two creates with the same plate racing past the pre-check.
      if (this.isUniqueViolation(err)) {
        throw new ConflictException(`Ambulance with vehicle number '${vehicleNumber}' already exists`);
      }
      throw err;
    }

    await this.createAuditLog(
      user,
      'AMBULANCE_CREATED',
      `Created ambulance unit ${created.vehicleNumber} (${equipmentLevel})`,
    );

    return this.formatAmbulance(created);
  }

  async updateAmbulance(user: any, id: string, dto: UpdateAmbulanceDto) {
    // A deactivated unit can only be restored (isActive: true); everything else treats it as gone.
    const existing = await this.findAmbulanceOrThrow(user, id, dto.isActive === true);
    const restoring = existing.isActive === false;

    const data: any = {};
    if (dto.vehicleNumber && dto.vehicleNumber.trim() !== existing.vehicleNumber) {
      const vehicleNumber = dto.vehicleNumber.trim();
      const clash = await this.prisma.ambulance.findUnique({
        where: { hospitalId_vehicleNumber: { hospitalId: existing.hospitalId, vehicleNumber } },
      });
      if (clash && clash.id !== existing.id) {
        throw new ConflictException(`Ambulance with vehicle number '${vehicleNumber}' already exists`);
      }
      data.vehicleNumber = vehicleNumber;
    }
    if (dto.driverName) data.driverName = dto.driverName;
    if (dto.driverPhone) data.driverPhone = dto.driverPhone;
    if (dto.paramedicName) data.model = `PARAMEDIC:${dto.paramedicName}`;
    if (dto.model && !dto.paramedicName) data.model = dto.model;
    if (dto.equipmentLevel || dto.type)
      data.type = dto.equipmentLevel || dto.type;
    if (dto.currentLocation) data.currentLocation = dto.currentLocation;

    if (dto.status && dto.status !== existing.status) {
      if (dto.status === DISPATCHED) {
        throw new BadRequestException('Use the dispatch endpoint (or status endpoint) to dispatch an ambulance');
      }
      Object.assign(data, this.statusData(dto.status));
    }

    if (dto.isActive === false) {
      this.assertCanDeactivate(existing);
      data.isActive = false;
    } else if (restoring) {
      // A restored unit comes back idle, never mid-trip.
      data.isActive = true;
      Object.assign(data, this.statusData(dto.status && dto.status !== DISPATCHED ? dto.status : 'Available'));
    }

    let updated: any;
    try {
      // Conditional on the status it was read with, so a concurrent dispatch is not overwritten.
      updated = await this.prisma.withTenantContext(
        { role: user?.role, hospitalId: existing.hospitalId },
        async (tx: any) => {
          const res = await tx.ambulance.updateMany({
            where: { id: existing.id, status: existing.status, isActive: existing.isActive },
            data,
          });
          if (res.count !== 1) {
            throw new ConflictException('Ambulance was changed by another user; reload and try again');
          }
          return tx.ambulance.findFirst({ where: { id: existing.id } });
        },
      );
    } catch (err: any) {
      if (this.isUniqueViolation(err)) {
        throw new ConflictException(`Ambulance with vehicle number '${data.vehicleNumber}' already exists`);
      }
      throw err;
    }

    await this.createAuditLog(
      user,
      restoring ? 'AMBULANCE_REACTIVATED' : dto.isActive === false ? 'AMBULANCE_DEACTIVATED' : 'AMBULANCE_UPDATED',
      `Updated ambulance ${updated.vehicleNumber}: status=${updated.status}, location=${updated.currentLocation}`,
    );

    return this.formatAmbulance(updated);
  }

  /** Status change data; returning to Available ends the current dispatch. */
  private statusData(status: string) {
    const data: any = { status };
    if (status === 'Available') {
      Object.assign(data, {
        dispatchDestination: null,
        dispatchPatientName: null,
        dispatchEmergencyId: null,
        dispatchNotes: null,
        dispatchedAt: null,
        dispatchedBy: null,
      });
    }
    return data;
  }

  private assertCanDeactivate(a: any) {
    if (a.status === DISPATCHED || a.status === 'On Trip') {
      throw new BadRequestException(
        `Ambulance ${a.vehicleNumber} is ${a.status}; it can be deactivated once it is back`,
      );
    }
  }

  async updateStatus(
    user: any,
    id: string,
    status: string,
    location?: string,
  ) {
    if (!(AMBULANCE_STATUSES as readonly string[]).includes(status)) {
      throw new BadRequestException(`status must be one of: ${AMBULANCE_STATUSES.join(', ')}`);
    }
    // The UI dispatches through this endpoint: same availability rules as /dispatch.
    if (status === DISPATCHED) {
      const res = await this.dispatchAmbulance(user, id, { destination: location || 'Unspecified' });
      return res.ambulance;
    }

    const existing = await this.findAmbulanceOrThrow(user, id);
    if (existing.status === status && !location) {
      return this.formatAmbulance(existing);
    }

    const data = { ...this.statusData(status), ...(location ? { currentLocation: location } : {}) };
    const updated = await this.prisma.withTenantContext(
      { role: user?.role, hospitalId: existing.hospitalId },
      async (tx: any) => {
        const res = await tx.ambulance.updateMany({
          where: { id: existing.id, isActive: true, status: existing.status },
          data,
        });
        if (res.count !== 1) {
          throw new ConflictException('Ambulance was changed by another user; reload and try again');
        }
        return tx.ambulance.findFirst({ where: { id: existing.id } });
      },
    );

    await this.createAuditLog(
      user,
      'AMBULANCE_STATUS_CHANGED',
      `Ambulance ${updated.vehicleNumber} status changed from ${existing.status} to ${status}${
        location ? ` at ${location}` : ''
      }`,
    );

    return this.formatAmbulance(updated);
  }

  async dispatchAmbulance(user: any, id: string, dto: DispatchAmbulanceDto) {
    const existing = await this.findAmbulanceOrThrow(user, id);

    if (existing.status !== 'Available') {
      throw new BadRequestException(
        existing.status === 'Maintenance'
          ? `Ambulance ${existing.vehicleNumber} is currently in Maintenance and cannot be dispatched`
          : `Ambulance ${existing.vehicleNumber} is not available (status: ${existing.status})`,
      );
    }

    // The linked emergency case must be one of this hospital's.
    let emergencyId: string | null = null;
    if (dto.emergencyId) {
      const er = await this.prisma.emergency.findFirst({
        where: { OR: [{ id: dto.emergencyId }, { customId: dto.emergencyId }] },
      });
      if (!er) {
        throw new NotFoundException(`Emergency case '${dto.emergencyId}' not found`);
      }
      if (!existing.hospitalId || er.hospitalId !== existing.hospitalId) {
        throw new ForbiddenException('Emergency case belongs to a different hospital facility');
      }
      emergencyId = er.id;
    }

    const dispatchedAt = new Date();
    const dispatchedBy = user?.name || user?.email || user?.id || 'Authorized Staff';

    const updated = await this.prisma.withTenantContext(
      { role: user?.role, hospitalId: existing.hospitalId },
      async (tx: any) => {
        // Claim the unit only while it is still active and Available: two dispatchers racing
        // for the same ambulance cannot both win.
        const res = await tx.ambulance.updateMany({
          where: { id: existing.id, isActive: true, status: 'Available' },
          data: {
            status: DISPATCHED,
            currentLocation: dto.destination,
            dispatchDestination: dto.destination,
            dispatchPatientName: dto.patientName || null,
            dispatchEmergencyId: emergencyId,
            dispatchNotes: dto.notes || null,
            dispatchedAt,
            dispatchedBy,
          },
        });
        if (res.count !== 1) {
          throw new ConflictException(`Ambulance ${existing.vehicleNumber} was just dispatched or changed by another user`);
        }
        return tx.ambulance.findFirst({ where: { id: existing.id } });
      },
    );

    await this.createAuditLog(
      user,
      'AMBULANCE_DISPATCHED',
      `Dispatched ambulance ${existing.vehicleNumber} to ${dto.destination} (Patient: ${
        dto.patientName || 'N/A'
      }, Emergency: ${dto.emergencyId || 'N/A'})`,
    );

    return {
      ambulance: this.formatAmbulance(updated),
      dispatchDetails: {
        destination: dto.destination,
        patientName: dto.patientName || null,
        emergencyId,
        notes: dto.notes || null,
        dispatchedAt: dispatchedAt.toISOString(),
        dispatchedBy,
      },
    };
  }

  async deleteAmbulance(user: any, id: string) {
    const existing = await this.findAmbulanceOrThrow(user, id);
    this.assertCanDeactivate(existing);

    const res = await this.prisma.ambulance.updateMany({
      where: { id: existing.id, isActive: true, status: existing.status },
      data: { isActive: false },
    });
    if (res.count !== 1) {
      throw new ConflictException('Ambulance was changed by another user; reload and try again');
    }

    await this.createAuditLog(
      user,
      'AMBULANCE_DEACTIVATED',
      `Deactivated ambulance unit ${existing.vehicleNumber}`,
    );

    return {
      success: true,
      message: `Ambulance ${existing.vehicleNumber} deactivated successfully`,
    };
  }

  async getStats(user: any) {
    const listRes = await this.listAmbulances(user);
    const ambulances = listRes.ambulances;

    let available = 0;
    let onTrip = 0;
    let emergencyDispatched = 0;
    let maintenance = 0;

    for (const a of ambulances) {
      switch (a.status) {
        case 'Available':
          available++;
          break;
        case 'On Trip':
          onTrip++;
          break;
        case 'Emergency Dispatched':
          emergencyDispatched++;
          break;
        case 'Maintenance':
          maintenance++;
          break;
        default:
          break;
      }
    }

    return {
      total: ambulances.length,
      available,
      onTrip,
      emergencyDispatched,
      maintenance,
    };
  }
}

