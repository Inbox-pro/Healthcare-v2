import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { recordModuleAuditLog } from '../common';
import {
  CreateOtDto,
  UpdateOtChecklistDto,
  UpdateOtDto,
} from './dto';
import {
  OT_RELEASED_STATUSES,
  OT_STATUSES,
  OT_TRANSITIONS,
  OtSlot,
  resolveOtSlot,
  splitOtRange,
  theatreKey,
} from './ot-schedule';

const DEFAULT_SCHEDULE = [
  {
    customId: 'OT-01',
    theatreNumber: 'OT Suite 1 (Cardiothoracic)',
    procedureName: 'Coronary Artery Bypass Graft (CABG x 3)',
    leadSurgeon: 'Dr. Victoria Sterling',
    anesthetist: 'Dr. Leonard McCoy',
    startTime: '08:30 AM',
    endTime: '12:30 PM',
    durationMinutes: 240,
    status: 'In Progress',
    preOpChecklistComplete: true,
    pacClearance: true,
  },
  {
    customId: 'OT-02',
    theatreNumber: 'OT Suite 2 (Orthopedics)',
    procedureName: 'Total Left Knee Arthroplasty',
    leadSurgeon: 'Dr. Maya Lin',
    anesthetist: 'Dr. Leonard McCoy',
    startTime: '01:00 PM',
    endTime: '03:00 PM',
    durationMinutes: 120,
    status: 'Scheduled',
    preOpChecklistComplete: true,
    pacClearance: true,
  },
  {
    customId: 'OT-03',
    theatreNumber: 'OT Suite 3 (General / Lap)',
    procedureName: 'Laparoscopic Cholecystectomy',
    leadSurgeon: 'Dr. Jessica Alba-Cruz',
    anesthetist: 'Dr. Samuel Green',
    startTime: '03:30 PM',
    endTime: '05:00 PM',
    durationMinutes: 90,
    status: 'Scheduled',
    preOpChecklistComplete: false,
    pacClearance: true,
  },
];

/** Legacy duration tag, kept in notes before durationMinutes became a column. */
const LEGACY_DURATION_TAG = /\[Duration:\s*(\d+)\s*mins\]/;

@Injectable()
export class OperationTheatreService {
  private readonly logger = new Logger(OperationTheatreService.name);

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
      module: 'Operation Theatre',
      details,
      userAgent: 'HMS Operation Theatre Service',
      prisma: this.prisma,
      logger: this.logger,
    });
  }

  private actorName(user: any): string {
    return user?.name || user?.email || user?.id || 'system';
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

  private formatRecord(r: any, patientNameFallback?: string) {
    const id = r.id || r._id?.toString();
    const patientName =
      (r.patient
        ? `${r.patient.firstName || ''} ${r.patient.lastName || ''}`.trim()
        : null) ||
      patientNameFallback ||
      r.patientName ||
      'Patient Record';

    const durationMinutes = this.recordDuration(r);

    return {
      id,
      customId: r.customId || null,
      theatreNumber: r.theatreNumber,
      theaterRoom: r.theatreNumber,
      procedureName: r.procedureName,
      surgeryName: r.procedureName,
      patientId: r.patientId ? r.patientId.toString() : null,
      patientName,
      leadSurgeon: r.leadSurgeon || r.leadSurgeonId || 'Attending Surgeon',
      leadSurgeonId: r.leadSurgeonId || null,
      anesthetist: r.anesthetist || r.anesthetistId || 'Attending Anesthetist',
      anesthetistId: r.anesthetistId || null,
      scheduledDate: r.scheduledDate || new Date().toISOString().slice(0, 10),
      scheduledTime: r.startTime || r.scheduledTime || '09:00 AM',
      startTime: r.startTime || '09:00 AM',
      endTime: r.endTime || '11:00 AM',
      durationMinutes,
      status: r.status || 'Scheduled',
      // Persisted columns (previously never read back, so always false).
      preOpChecklistComplete: r.preOpChecklistComplete === true,
      pacClearance: r.pacClearance === true,
      preOpDiagnosis: r.preOpDiagnosis || null,
      postOpDiagnosis: r.postOpDiagnosis || null,
      surgicalNotes: r.surgicalNotes || null,
      hospitalId: r.hospitalId ? r.hospitalId.toString() : null,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    };
  }

  /** Planned length: the column, else the stored times, else a legacy notes tag, else 120. */
  private recordDuration(r: any): number {
    if (typeof r.durationMinutes === 'number' && r.durationMinutes > 0) return r.durationMinutes;
    const slot = this.recordSlot(r);
    if (slot) return slot.durationMinutes;
    const tag = typeof r.surgicalNotes === 'string' ? r.surgicalNotes.match(LEGACY_DURATION_TAG) : null;
    return tag ? parseInt(tag[1], 10) : 120;
  }

  /** The time slot a stored record occupies, or null if its times cannot be read. */
  private recordSlot(r: any): OtSlot | null {
    const slot = resolveOtSlot({
      startTime: r.startTime,
      endTime: r.endTime || undefined,
      durationMinutes: r.durationMinutes,
    });
    return typeof slot === 'string' ? null : slot;
  }

  /**
   * Refuses a booking that overlaps another active booking of the same theatre on the same day.
   * Runs inside the transaction, after taking a lock on (hospital, theatre, day), so two
   * concurrent bookings of the same slot cannot both pass the check.
   */
  private async assertTheatreFree(
    tx: any,
    hospitalId: string,
    theatreNumber: string,
    scheduledDate: string,
    slot: OtSlot,
    excludeId?: string,
  ) {
    const key = `ot:${hospitalId}:${theatreKey(theatreNumber)}:${scheduledDate}`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;

    const sameDay = await tx.oTRecord.findMany({
      where: {
        hospitalId,
        scheduledDate,
        status: { notIn: [...OT_RELEASED_STATUSES] },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: {
        id: true,
        customId: true,
        theatreNumber: true,
        procedureName: true,
        startTime: true,
        endTime: true,
        durationMinutes: true,
      },
    });

    const wanted = theatreKey(theatreNumber);
    for (const other of sameDay) {
      if (theatreKey(other.theatreNumber) !== wanted) continue;
      const otherSlot = this.recordSlot(other);
      if (!otherSlot) {
        this.logger.warn(`OT record ${other.id} has unreadable times; skipped in the conflict check`);
        continue;
      }
      if (slot.startMin < otherSlot.endMin && otherSlot.startMin < slot.endMin) {
        throw new ConflictException(
          `${theatreNumber} is already booked on ${scheduledDate} from ${otherSlot.startTime} to ` +
            `${otherSlot.endTime} (${other.procedureName}${other.customId ? `, ${other.customId}` : ''})`,
        );
      }
    }
  }

  private slotOrThrow(input: { startTime?: string; endTime?: string; durationMinutes?: number | null }): OtSlot {
    const slot = resolveOtSlot(input);
    if (typeof slot === 'string') throw new BadRequestException(slot);
    return slot;
  }

  private assertTransition(from: string, to: string) {
    if (!(OT_STATUSES as readonly string[]).includes(to)) {
      throw new BadRequestException(`status must be one of: ${OT_STATUSES.join(', ')}`);
    }
    const allowed = OT_TRANSITIONS[from];
    // Unknown legacy statuses may move anywhere valid.
    if (allowed && !allowed.includes(to)) {
      throw new BadRequestException(
        allowed.length
          ? `Cannot change an OT booking from ${from} to ${to}; allowed: ${allowed.join(', ')}`
          : `OT booking is ${from} and can no longer change status`,
      );
    }
  }

  private tenantContext(user: any, hospitalId: string | null) {
    return { hospitalId: hospitalId || user?.hospitalId, role: user?.role, userId: user?.userId || user?.id };
  }

  private async ensureDefaultSchedule(hospitalId: string | null) {
    if (process.env.SEED_DEMO_DATA !== 'true') return;
    // These records belong to a hospital, so there is nothing to seed without one.
    if (!hospitalId) return;
    if (!this.prisma) return;
    try {
      const count = await this.prisma.oTRecord.count({
        where: hospitalId ? { hospitalId } : {},
      });
      if (count === 0) {
        // Find or create a patient in the hospital to attach the default records
        let patient = await this.prisma.patient.findFirst({
          where: hospitalId ? { hospitalId } : {},
        });
        if (!patient) {
          patient = await this.prisma.patient.create({
            data: {
              customId: `PAT-OT-${Date.now().toString().slice(-4)}`,
              hospitalId,
              firstName: 'Arthur',
              lastName: 'Dent',
              email: `arthur.dent.${Date.now()}@example.com`,
              phone: '+1-555-0199',
              dateOfBirth: '1982-05-15',
              age: 44,
              address: '42 Galaxy Way',
              emergencyContactName: 'Ford Prefect',
              emergencyContactPhone: '+1-555-0100',
            },
          });
        }

        const today = new Date().toISOString().slice(0, 10);
        for (const item of DEFAULT_SCHEDULE) {
          await this.prisma.oTRecord.create({
            data: {
              customId: `${item.customId}-${Date.now().toString().slice(-4)}`,
              hospitalId,
              patientId: patient.id,
              theatreNumber: item.theatreNumber,
              procedureName: item.procedureName,
              leadSurgeonId: item.leadSurgeon,
              anesthetistId: item.anesthetist,
              scheduledDate: today,
              startTime: item.startTime,
              endTime: item.endTime,
              durationMinutes: item.durationMinutes,
              status: item.status,
              preOpChecklistComplete: item.preOpChecklistComplete,
              pacClearance: item.pacClearance,
              preOpDiagnosis: 'Elective Procedure Clearance',
            },
          });
        }
      }
    } catch (err: any) {
      this.logger.warn(`Could not seed default OT schedule: ${err.message}`);
    }
  }

  async listOT(
    user: any,
    query?: { status?: string; search?: string; date?: string },
  ) {
    const hospitalId = this.resolveHospitalId(user);

    const where: any = {};
    if (user?.role !== 'super_admin') {
      // Fail closed: no hospital, no records (not every hospital's).
      if (!hospitalId) return { otSchedule: [], total: 0 };
      where.hospitalId = hospitalId;
    }

    await this.ensureDefaultSchedule(hospitalId);

    if (query?.status) {
      where.status = query.status;
    }
    if (query?.date) {
      where.scheduledDate = query.date;
    }
    if (query?.search) {
      where.OR = [
        { procedureName: { contains: query.search, mode: 'insensitive' } },
        { theatreNumber: { contains: query.search, mode: 'insensitive' } },
        { patient: { firstName: { contains: query.search, mode: 'insensitive' } } },
        { patient: { lastName: { contains: query.search, mode: 'insensitive' } } },
      ];
    }

    const list = await this.prisma.oTRecord.findMany({
      where,
      include: { patient: true },
      orderBy: { createdAt: 'desc' },
    });

    return {
      otSchedule: list.map((r) => this.formatRecord(r)),
      total: list.length,
    };
  }

  private async findRecordOrThrow(user: any, id: string): Promise<any> {
    const r = await this.prisma.oTRecord.findFirst({
      where: {
        OR: [{ id }, { customId: id }],
      },
      include: { patient: true },
    });

    if (!r) {
      throw new NotFoundException(`Operation Theatre record '${id}' not found`);
    }

    this.assertSameHospital(user, r.hospitalId, 'Access denied to surgical record outside your hospital tenant');
    return r;
  }

  async getOTById(user: any, id: string) {
    return this.formatRecord(await this.findRecordOrThrow(user, id));
  }

  async createOT(user: any, dto: CreateOtDto) {
    // 1. Hospital: always the caller's own, except for Super Admin.
    let hospitalId: string | null;
    if (user?.role === 'super_admin') {
      hospitalId = dto.hospitalId || this.resolveHospitalId(user);
    } else {
      hospitalId = this.resolveHospitalId(user);
      if (!hospitalId) {
        throw new ForbiddenException('Staff user does not have an assigned hospital ID');
      }
      if (dto.hospitalId && dto.hospitalId !== hospitalId) {
        throw new ForbiddenException('Cannot schedule surgery in another hospital');
      }
    }

    // 2. Patient: must exist and belong to that hospital.
    const patient = await this.prisma.patient.findFirst({
      where: {
        OR: [{ id: dto.patientId }, { customId: dto.patientId }],
      },
    });

    if (!patient) {
      throw new NotFoundException(`Patient '${dto.patientId}' not found`);
    }
    if (!hospitalId) hospitalId = patient.hospitalId || null; // Super Admin without a hospital
    if (!hospitalId || patient.hospitalId !== hospitalId) {
      throw new ForbiddenException('Cannot schedule surgery for a patient from another hospital');
    }
    if (patient.isActive === false) {
      throw new BadRequestException('Cannot schedule surgery for an inactive patient');
    }

    // 3. Slot: date, start, end (or duration). The booking form sends a range as the start.
    const today = new Date().toISOString().slice(0, 10);
    const scheduledDate = dto.scheduledDate || today;
    const range = splitOtRange(dto.startTime || dto.scheduledTime || '09:00 AM');
    const slot = this.slotOrThrow({
      startTime: range.start,
      endTime: dto.endTime ?? range.end,
      durationMinutes: dto.durationMinutes,
    });
    const status = dto.status || 'Scheduled';
    const targetHospitalId = hospitalId;

    const created = await this.prisma.withTenantContext(
      this.tenantContext(user, targetHospitalId),
      async (tx: any) => {
        await this.assertTheatreFree(tx, targetHospitalId, dto.theatreNumber, scheduledDate, slot);
        return tx.oTRecord.create({
          data: {
            hospitalId: targetHospitalId,
            patientId: patient.id,
            theatreNumber: dto.theatreNumber.trim(),
            procedureName: dto.procedureName || dto.surgeryName || 'General Surgery',
            leadSurgeonId: dto.leadSurgeon || dto.leadSurgeonId || 'Attending Surgeon',
            anesthetistId: dto.anesthetist || dto.anesthetistId || 'Attending Anesthetist',
            scheduledDate,
            startTime: slot.startTime,
            endTime: slot.endTime,
            durationMinutes: slot.durationMinutes,
            preOpChecklistComplete: dto.preOpChecklistComplete === true,
            pacClearance: dto.pacClearance === true,
            preOpDiagnosis: dto.preOpDiagnosis || null,
            postOpDiagnosis: dto.postOpDiagnosis || null,
            surgicalNotes: dto.surgicalNotes || null,
            status,
          },
          include: { patient: true },
        });
      },
    );

    const patientFullName =
      `${patient.firstName || ''} ${patient.lastName || ''}`.trim() ||
      'Patient';

    await this.createAuditLog(
      user,
      'SURGERY_SCHEDULED',
      `Scheduled ${created.procedureName} in ${created.theatreNumber} on ${scheduledDate} ` +
        `${slot.startTime}-${slot.endTime} for patient ${patientFullName}`,
    );

    return this.formatRecord(created);
  }

  async updateOT(user: any, id: string, dto: UpdateOtDto) {
    const existing = await this.findRecordOrThrow(user, id);

    const data: any = {};
    if (dto.procedureName || dto.surgeryName)
      data.procedureName = dto.procedureName || dto.surgeryName;
    if (dto.leadSurgeon || dto.leadSurgeonId)
      data.leadSurgeonId = dto.leadSurgeon || dto.leadSurgeonId;
    if (dto.anesthetist || dto.anesthetistId)
      data.anesthetistId = dto.anesthetist || dto.anesthetistId;
    if (dto.preOpDiagnosis) data.preOpDiagnosis = dto.preOpDiagnosis;
    if (dto.postOpDiagnosis) data.postOpDiagnosis = dto.postOpDiagnosis;
    if (dto.surgicalNotes !== undefined) data.surgicalNotes = dto.surgicalNotes || null;
    if (dto.preOpChecklistComplete !== undefined) data.preOpChecklistComplete = dto.preOpChecklistComplete;
    if (dto.pacClearance !== undefined) data.pacClearance = dto.pacClearance;

    const status = existing.status || 'Scheduled';
    if (dto.status && dto.status !== status) {
      this.assertTransition(status, dto.status);
      data.status = dto.status;
    }
    const nextStatus = data.status || status;

    // Scheduling fields: theatre, date, times, duration.
    const newStart = dto.startTime ?? dto.scheduledTime;
    const scheduleChanged =
      (dto.theatreNumber !== undefined && dto.theatreNumber.trim() !== existing.theatreNumber) ||
      (dto.scheduledDate !== undefined && dto.scheduledDate !== existing.scheduledDate) ||
      newStart !== undefined ||
      dto.endTime !== undefined ||
      dto.durationMinutes !== undefined;
    const reactivated = OT_RELEASED_STATUSES.includes(status) && !OT_RELEASED_STATUSES.includes(nextStatus);

    let slot: OtSlot | null = null;
    if (scheduleChanged) {
      if (status === 'Completed') {
        throw new BadRequestException('A completed surgery cannot be rescheduled');
      }
      const range = splitOtRange(newStart ?? existing.startTime);
      let endTime = dto.endTime ?? range.end;
      let durationMinutes = dto.durationMinutes;
      if (endTime === undefined && durationMinutes === undefined) {
        if (newStart !== undefined) {
          // Moving the start keeps the planned length.
          durationMinutes = this.recordDuration(existing);
        } else {
          endTime = existing.endTime;
        }
      }
      slot = this.slotOrThrow({ startTime: range.start, endTime, durationMinutes });
      data.theatreNumber = dto.theatreNumber?.trim() || existing.theatreNumber;
      data.scheduledDate = dto.scheduledDate || existing.scheduledDate;
      data.startTime = slot.startTime;
      data.endTime = slot.endTime;
      data.durationMinutes = slot.durationMinutes;
    } else if (reactivated) {
      slot = this.recordSlot(existing);
    }

    const mustCheckTheatre = !OT_RELEASED_STATUSES.includes(nextStatus) && (scheduleChanged || reactivated);
    if (mustCheckTheatre && !existing.hospitalId) {
      throw new BadRequestException('OT record has no hospital; it cannot be rescheduled');
    }

    const updated = await this.prisma.withTenantContext(
      this.tenantContext(user, existing.hospitalId),
      async (tx: any) => {
        if (mustCheckTheatre && slot) {
          await this.assertTheatreFree(
            tx,
            existing.hospitalId,
            data.theatreNumber || existing.theatreNumber,
            data.scheduledDate || existing.scheduledDate,
            slot,
            existing.id,
          );
        }
        return tx.oTRecord.update({
          where: { id: existing.id },
          data,
          include: { patient: true },
        });
      },
    );

    await this.createAuditLog(
      user,
      'SURGERY_UPDATED',
      `Updated OT record ${updated.theatreNumber} (${updated.procedureName}): status=${updated.status}`,
    );

    return this.formatRecord(updated);
  }

  async updateStatus(
    user: any,
    id: string,
    status: string,
    surgicalNotes?: string,
  ) {
    const existing = await this.findRecordOrThrow(user, id);
    const from = existing.status || 'Scheduled';
    const note = surgicalNotes?.trim();

    if (status === from && !note) {
      return this.formatRecord(existing);
    }
    if (status !== from) {
      this.assertTransition(from, status);
    }

    // Notes sent with a status change are appended, never replacing the operative record.
    const data: any = { status };
    if (note) {
      const entry = `[${status} - ${this.actorName(user)}, ${new Date().toISOString()}] ${note}`;
      data.surgicalNotes = existing.surgicalNotes ? `${existing.surgicalNotes}\n${entry}` : entry;
    }

    const reactivated = OT_RELEASED_STATUSES.includes(from) && !OT_RELEASED_STATUSES.includes(status);

    const updated = await this.prisma.withTenantContext(
      this.tenantContext(user, existing.hospitalId),
      async (tx: any) => {
        if (reactivated) {
          const slot = this.recordSlot(existing);
          if (!slot || !existing.hospitalId) {
            throw new BadRequestException('Cannot re-book this surgery: its theatre time is unreadable; edit it instead');
          }
          await this.assertTheatreFree(tx, existing.hospitalId, existing.theatreNumber, existing.scheduledDate, slot, existing.id);
        }
        // Conditional on the status it was read with, so concurrent changes cannot both apply.
        const res = await tx.oTRecord.updateMany({ where: { id: existing.id, status: existing.status }, data });
        if (res.count !== 1) {
          throw new ConflictException('OT booking was changed by another user; reload and try again');
        }
        return tx.oTRecord.findFirst({ where: { id: existing.id }, include: { patient: true } });
      },
    );

    await this.createAuditLog(
      user,
      'SURGERY_STATUS_CHANGED',
      `OT surgery ${existing.procedureName} status changed from ${from} to ${status}`,
    );

    return this.formatRecord(updated);
  }

  async updateChecklist(user: any, id: string, dto: UpdateOtChecklistDto) {
    const existing = await this.findRecordOrThrow(user, id);

    if (existing.status === 'Completed' || existing.status === 'Cancelled') {
      throw new BadRequestException(`The pre-op checklist of a ${existing.status.toLowerCase()} surgery cannot be changed`);
    }

    const data: any = {};
    if (dto.preOpChecklistComplete !== undefined) data.preOpChecklistComplete = dto.preOpChecklistComplete;
    if (dto.pacClearance !== undefined) data.pacClearance = dto.pacClearance;
    if (Object.keys(data).length === 0) {
      throw new BadRequestException('Provide preOpChecklistComplete and/or pacClearance');
    }

    const updated = await this.prisma.oTRecord.update({
      where: { id: existing.id },
      data,
      include: { patient: true },
    });

    await this.createAuditLog(
      user,
      'SURGERY_CHECKLIST_UPDATED',
      `Pre-op checklist updated for ${updated.procedureName}: ` +
        `checklist=${updated.preOpChecklistComplete ? 'complete' : 'incomplete'}, ` +
        `PAC=${updated.pacClearance ? 'cleared' : 'pending'}`,
    );

    return this.formatRecord(updated);
  }

  async deleteOT(user: any, id: string) {
    const existing = await this.getOTById(user, id);

    await this.prisma.oTRecord.delete({
      where: { id: existing.id },
    });

    await this.createAuditLog(
      user,
      'SURGERY_CANCELLED',
      `Cancelled and deleted OT slot ${existing.theatreNumber} (${existing.procedureName})`,
    );

    return {
      success: true,
      message: `OT slot ${existing.theatreNumber} deleted successfully`,
    };
  }

  async getStats(user: any) {
    const listRes = await this.listOT(user);
    const schedule = listRes.otSchedule;

    let scheduled = 0;
    let inPreparation = 0;
    let inProgress = 0;
    let completed = 0;
    let cancelled = 0;

    for (const item of schedule) {
      switch (item.status) {
        case 'Scheduled':
          scheduled++;
          break;
        case 'In Preparation':
          inPreparation++;
          break;
        case 'In Progress':
          inProgress++;
          break;
        case 'Completed':
          completed++;
          break;
        case 'Cancelled':
          cancelled++;
          break;
        default:
          break;
      }
    }

    return {
      total: schedule.length,
      scheduled,
      inPreparation,
      inProgress,
      completed,
      cancelled,
    };
  }
}
