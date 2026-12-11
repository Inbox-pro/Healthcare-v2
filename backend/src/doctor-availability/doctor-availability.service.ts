import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { AppointmentStatus } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { codeLookupHospital } from '../common/utils/tenant-scope.util';
import { CreateDoctorAvailabilityDto, UpdateDoctorAvailabilityDto } from './dto';

/**
 * Parses `HH:mm` (24h) or `h:mm AM/PM` into minutes after midnight. Returns null for anything
 * else, so a malformed schedule is reported instead of being read as midnight.
 */
export function parseClockMinutes(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const clean = value.trim();
  const m12 = clean.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (m12) {
    let h = parseInt(m12[1], 10);
    const m = parseInt(m12[2], 10);
    if (h < 1 || h > 12 || m > 59) return null;
    const ampm = m12[3].toUpperCase();
    if (ampm === 'PM' && h < 12) h += 12;
    if (ampm === 'AM' && h === 12) h = 0;
    return h * 60 + m;
  }
  const m24 = clean.match(/^(\d{1,2}):(\d{2})$/);
  if (m24) {
    const h = parseInt(m24[1], 10);
    const m = parseInt(m24[2], 10);
    if (h > 23 || m > 59) return null;
    return h * 60 + m;
  }
  return null;
}

/** Throws 400 unless `tz` is an IANA time zone this runtime knows. */
function assertTimeZone(tz: string): void {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
  } catch {
    throw new BadRequestException(`Unknown time zone: '${tz}' (use an IANA name such as Asia/Kolkata)`);
  }
}

/** The current calendar date (`YYYY-MM-DD`) and minutes after midnight in `tz`. */
export function nowInTimeZone(tz: string, now: Date = new Date()): { date: string; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    minutes: parseInt(get('hour'), 10) * 60 + parseInt(get('minute'), 10),
  };
}

@Injectable()
export class DoctorAvailabilityService {
  private readonly logger = new Logger(DoctorAvailabilityService.name);

  constructor(
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Shapes a PostgreSQL availability row into the response the frontend expects:
   * `leaves` (stored as leaveDates JSON), `appointmentCapacity` (stored as maxDailyPatients) and `_id`.
   */
  private formatAvailability(record: any, extra: Record<string, any> = {}) {
    if (!record) return record;
    return {
      ...record,
      _id: record.id,
      leaves: Array.isArray(record.leaveDates) ? record.leaveDates : [],
      appointmentCapacity: record.maxDailyPatients,
      ...extra,
    };
  }

  /**
   * Maps DTO fields onto PostgreSQL columns. Only fields present in the DTO are written.
   */
  private toAvailabilityData(dto: UpdateDoctorAvailabilityDto): Record<string, any> {
    const data: Record<string, any> = {};
    if (dto.isAvailable !== undefined) data.isAvailable = dto.isAvailable;
    if (dto.isBlocked !== undefined) data.isBlocked = dto.isBlocked;
    if (dto.blockReason !== undefined) data.blockReason = dto.blockReason.trim();
    if (dto.workingDays !== undefined) data.workingDays = dto.workingDays;
    if (dto.startTime !== undefined) data.startTime = dto.startTime.trim();
    if (dto.endTime !== undefined) data.endTime = dto.endTime.trim();
    if (dto.breakStartTime !== undefined) data.breakStartTime = dto.breakStartTime.trim();
    if (dto.breakEndTime !== undefined) data.breakEndTime = dto.breakEndTime.trim();
    if (dto.slotDurationMinutes !== undefined) data.slotDurationMinutes = dto.slotDurationMinutes;
    if (dto.appointmentCapacity !== undefined) data.maxDailyPatients = dto.appointmentCapacity;
    if (dto.emergencyAvailability !== undefined) data.emergencyAvailability = dto.emergencyAvailability;
    if (dto.leaves !== undefined) data.leaveDates = dto.leaves as any;
    return data;
  }

  /** Caller's zone if given (400 if unknown), else APP_TIMEZONE, else the server's zone. */
  private resolveTimeZone(requested?: string): string {
    const explicit = (requested || '').trim();
    if (explicit) {
      assertTimeZone(explicit);
      return explicit;
    }
    const configured = (process.env.APP_TIMEZONE || '').trim();
    if (configured) {
      try {
        assertTimeZone(configured);
        return configured;
      } catch {
        this.logger.warn(`APP_TIMEZONE '${configured}' is not a valid time zone; using the server zone`);
      }
    }
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  }

  /**
   * Describes what is wrong with a schedule's hours, or returns null when they are usable.
   * Empty working hours mean "not configured" and are not a problem here.
   */
  private scheduleProblem(s: {
    startTime?: string | null;
    endTime?: string | null;
    breakStartTime?: string | null;
    breakEndTime?: string | null;
    slotDurationMinutes?: number | null;
  }): string | null {
    if (!s.startTime && !s.endTime) return null;
    if (!s.startTime || !s.endTime) return 'startTime and endTime must be set together';
    const start = parseClockMinutes(s.startTime);
    const end = parseClockMinutes(s.endTime);
    if (start === null) return `startTime '${s.startTime}' is not a valid time`;
    if (end === null) return `endTime '${s.endTime}' is not a valid time`;
    if (start >= end) return `endTime (${s.endTime}) must be after startTime (${s.startTime})`;

    const slot = s.slotDurationMinutes && s.slotDurationMinutes >= 5 ? s.slotDurationMinutes : 30;
    if (slot > end - start) return `a ${slot}-minute slot does not fit in the working hours`;

    if (!s.breakStartTime && !s.breakEndTime) return null;
    if (!s.breakStartTime || !s.breakEndTime) {
      return 'breakStartTime and breakEndTime must be set together (or both left empty)';
    }
    const bStart = parseClockMinutes(s.breakStartTime);
    const bEnd = parseClockMinutes(s.breakEndTime);
    if (bStart === null) return `breakStartTime '${s.breakStartTime}' is not a valid time`;
    if (bEnd === null) return `breakEndTime '${s.breakEndTime}' is not a valid time`;
    if (bStart >= bEnd) return `breakEndTime (${s.breakEndTime}) must be after breakStartTime (${s.breakStartTime})`;
    if (bStart < start || bEnd > end) return 'the break must fall within the working hours';
    return null;
  }

  /** Rejects a write whose resulting schedule (stored values merged with the change) is unusable. */
  private assertScheduleConsistent(existing: any, data: Record<string, any>): void {
    const problem = this.scheduleProblem({ ...(existing || {}), ...data });
    if (problem) {
      throw new BadRequestException(`Invalid availability schedule: ${problem}`);
    }
  }

  /**
   * Helper to write structured audit log events for governance.
   */
  private async recordAuditLog(
    currentUser: any,
    action: string,
    details: string,
    resourceId?: string,
    hospitalId?: string | null,
  ): Promise<void> {
    try {
      let userId: string | undefined;
      if (currentUser?.id) {
        const exists = await this.prisma.user.findFirst({ where: { id: currentUser.id }, select: { id: true } });
        if (exists) userId = currentUser.id;
      }
      await this.prisma.auditLog.create({
        data: {
          hospitalId: hospitalId || currentUser?.hospitalId || undefined,
          userId,
          userName: currentUser?.name || currentUser?.email || 'System User',
          userRole: currentUser?.role || 'system',
          action,
          module: 'doctor_availability',
          details: resourceId ? `${details} [${resourceId}]` : details,
        },
      });
    } catch (err: any) {
      this.logger.warn(`Failed to record audit log: ${err.message}`);
    }
  }

  /**
   * Resolves the doctor and verifies tenant and role authorization boundaries.
   */
  private async resolveDoctorAndVerifyAccess(
    currentUser: any,
    doctorIdOrCode: string,
    operation: 'VIEW' | 'EDIT' | 'DELETE',
  ): Promise<any> {
    const trimmed = (doctorIdOrCode || '').trim();
    if (!trimmed) {
      throw new BadRequestException('Doctor identifier is required');
    }

    const doctor = await this.prisma.doctor.findFirst({
      // Doctor codes repeat across hospitals: match a code in the caller's hospital.
      where: {
        OR: [
          { id: trimmed },
          {
            customId: { equals: trimmed, mode: 'insensitive' },
            ...(codeLookupHospital(currentUser) ? { hospitalId: codeLookupHospital(currentUser)! } : {}),
          },
        ],
      },
    });
    if (!doctor) {
      throw new NotFoundException(`Doctor '${trimmed}' not found`);
    }

    // 1. Hospital isolation for every role except Super Admin. Fails closed: the caller and the
    // doctor must both have a hospital, and it must be the same one.
    if (currentUser?.role !== 'super_admin') {
      const docHosp = doctor.hospitalId ? doctor.hospitalId.toString() : '';
      const userHosp = currentUser?.hospitalId ? currentUser.hospitalId.toString() : '';
      if (!docHosp || !userHosp || docHosp !== userHosp) {
        throw new ForbiddenException(
          'Access denied: Cannot access availability for a doctor in another hospital',
        );
      }
    }

    // 2. Doctor Self-Scope Check
    if (currentUser?.role === 'doctor') {
      const isSelf =
        (currentUser.doctorId && currentUser.doctorId.toString() === doctor.id) ||
        (currentUser.doctorCode &&
          doctor.customId &&
          currentUser.doctorCode.toLowerCase() === doctor.customId.toLowerCase());

      if (!isSelf) {
        throw new ForbiddenException(
          'Access denied: Doctors may only view and manage their own availability schedule',
        );
      }

      if (operation === 'DELETE') {
        throw new ForbiddenException(
          'Doctors are not authorized to delete availability records',
        );
      }
    }

    // 3. Receptionist / Patient / Nurse view check (cannot edit or delete)
    if (
      (currentUser?.role === 'patient' ||
        currentUser?.role === 'receptionist' ||
        currentUser?.role === 'nurse') &&
      operation !== 'VIEW'
    ) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to ${operation.toLowerCase()} doctor availability schedules`,
      );
    }

    return doctor;
  }

  /**
   * Retrieves availability schedule and leave roster for a doctor.
   * If unconfigured, returns unconfigured state with no hardcoded fallback.
   */
  async getAvailability(
    currentUser: any,
    doctorIdOrCode: string,
  ): Promise<any> {
    const doctor = await this.resolveDoctorAndVerifyAccess(
      currentUser,
      doctorIdOrCode,
      'VIEW',
    );

    const record = await this.prisma.doctorAvailability.findFirst({
      where: { doctorId: doctor.id, isActive: true },
    });

    if (record) {
      return this.formatAvailability(record, { doctorName: doctor.name, configured: true });
    }

    // Strict: No hardcoded fallback. Unconfigured state returned.
    return {
      doctorId: doctor.id,
      doctorCustomId: doctor.customId,
      doctorName: doctor.name,
      hospitalId: doctor.hospitalId,
      departmentId: doctor.departmentId,
      isAvailable: false,
      isBlocked: doctor.isBlocked || false,
      blockReason: doctor.blockReason || '',
      workingDays: [],
      startTime: '',
      endTime: '',
      breakStartTime: '',
      breakEndTime: '',
      slotDurationMinutes: 30,
      appointmentCapacity: 0,
      emergencyAvailability: false,
      leaves: [],
      configured: false,
      message: 'No availability schedule configured for this doctor',
    };
  }

  /**
   * Calculates real available appointment slots for a doctor on a specific date.
   * Strict: slots are derived ONLY from the doctor's configured availability.
   */
  async getAvailableSlots(
    currentUser: any,
    doctorIdOrCode: string,
    dateStr: string,
    timeZone?: string,
  ): Promise<{
    doctorId: string;
    doctorCustomId: string;
    doctorName: string;
    date: string;
    dayOfWeek: string;
    slotDurationMinutes: number;
    slots: Array<{
      startTime: string;
      endTime: string;
      time: string;
      isBooked: boolean;
      isPast?: boolean;
    }>;
    configured?: boolean;
    message?: string;
    onLeave?: boolean;
    leaveReason?: string;
  }> {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) {
      throw new BadRequestException('A valid date string (YYYY-MM-DD) is required');
    }
    const cleanDate = dateStr.trim();
    const dateObj = new Date(`${cleanDate}T00:00:00Z`);
    if (isNaN(dateObj.getTime()) || dateObj.toISOString().slice(0, 10) !== cleanDate) {
      throw new BadRequestException(`Invalid calendar date: '${cleanDate}'`);
    }

    // "Today" and "now" are evaluated in the caller's time zone (sent by the client, as the
    // dashboard does), else APP_TIMEZONE, else the server's own zone. The requested date is a
    // plain calendar date, so its weekday is computed in UTC, which involves no conversion.
    const tz = this.resolveTimeZone(timeZone);

    const doctor = await this.resolveDoctorAndVerifyAccess(currentUser, doctorIdOrCode, 'VIEW');

    const dayOfWeek = [
      'Sunday',
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
    ][dateObj.getUTCDay()];

    const record = await this.prisma.doctorAvailability.findFirst({
      where: { doctorId: doctor.id, isActive: true },
    });

    // STRICT: If no availability configured, return empty slots.
    if (!record || !record.workingDays || record.workingDays.length === 0 || !record.startTime || !record.endTime) {
      return {
        doctorId: doctor.id,
        doctorCustomId: doctor.customId,
        doctorName: doctor.name,
        date: cleanDate,
        dayOfWeek,
        slotDurationMinutes: 30,
        slots: [],
        configured: false,
        message: 'No availability schedule configured for this doctor',
      };
    }

    // Availability / blocked checks
    const isAvailable = record.isAvailable;
    const isBlocked = record.isBlocked || doctor.isBlocked;
    const blockReason = record.blockReason || doctor.blockReason;
    if (isAvailable === false || isBlocked === true) {
      return {
        doctorId: doctor.id,
        doctorCustomId: doctor.customId,
        doctorName: doctor.name,
        date: cleanDate,
        dayOfWeek,
        slotDurationMinutes: record.slotDurationMinutes || 30,
        slots: [],
        configured: true,
        message: `Doctor is currently unavailable: ${blockReason || 'Blocked from scheduling'}`,
      };
    }

    // Leave roster check
    const leaves: Array<{ startDate: string; endDate: string; reason: string }> = Array.isArray(record.leaveDates)
      ? (record.leaveDates as any)
      : [];
    for (const leave of leaves) {
      if (cleanDate >= leave.startDate && cleanDate <= leave.endDate) {
        return {
          doctorId: doctor.id,
          doctorCustomId: doctor.customId,
          doctorName: doctor.name,
          date: cleanDate,
          dayOfWeek,
          slotDurationMinutes: record.slotDurationMinutes || 30,
          slots: [],
          configured: true,
          onLeave: true,
          leaveReason: leave.reason,
          message: `Doctor is on scheduled leave: ${leave.reason}`,
        };
      }
    }

    // Working day check
    if (!record.workingDays.includes(dayOfWeek)) {
      return {
        doctorId: doctor.id,
        doctorCustomId: doctor.customId,
        doctorName: doctor.name,
        date: cleanDate,
        dayOfWeek,
        slotDurationMinutes: record.slotDurationMinutes || 30,
        slots: [],
        configured: true,
        message: `Doctor is not scheduled to work on ${dayOfWeek} (scheduled days: ${record.workingDays.join(', ')})`,
      };
    }

    // Current date and time in the resolved time zone, for past-slot detection
    const { date: todayLocal, minutes: currentMinutes } = nowInTimeZone(tz);

    // If requested date is entirely in the past
    if (cleanDate < todayLocal) {
      return {
        doctorId: doctor.id,
        doctorCustomId: doctor.customId,
        doctorName: doctor.name,
        date: cleanDate,
        dayOfWeek,
        slotDurationMinutes: record.slotDurationMinutes || 30,
        slots: [],
        configured: true,
        message: 'Cannot view or book appointment slots for past dates',
      };
    }

    const slotDuration = record.slotDurationMinutes && record.slotDurationMinutes >= 5 ? record.slotDurationMinutes : 30;

    const formatMin = (m: number) => {
      const h = Math.floor(m / 60);
      const min = m % 60;
      return `${h.toString().padStart(2, '0')}:${min.toString().padStart(2, '0')}`;
    };

    // A stored schedule that cannot be read is reported, never replaced by invented hours:
    // offering 09:00-17:00 slots the doctor never set would let patients book them.
    const problem = this.scheduleProblem(record);
    if (problem) {
      this.logger.warn(`Doctor ${doctor.customId} has an invalid availability schedule: ${problem}`);
      return {
        doctorId: doctor.id,
        doctorCustomId: doctor.customId,
        doctorName: doctor.name,
        date: cleanDate,
        dayOfWeek,
        slotDurationMinutes: slotDuration,
        slots: [],
        configured: true,
        message: `Availability schedule is invalid (${problem}). Please update the doctor's schedule.`,
      };
    }
    const workStart = parseClockMinutes(record.startTime) as number;
    const workEnd = parseClockMinutes(record.endTime) as number;
    const hasBreak = Boolean(record.breakStartTime && record.breakEndTime);
    const breakStart = hasBreak ? (parseClockMinutes(record.breakStartTime) as number) : -1;
    const breakEnd = hasBreak ? (parseClockMinutes(record.breakEndTime) as number) : -1;

    // Booked appointments for this doctor and date. Cancelled and no-show appointments free
    // their slot, matching AppointmentsService's overlap check. A query failure is not
    // swallowed: showing every slot as free would invite double-booking.
    const bookedIntervals: Array<{ start: number; end: number }> = [];
    const pgAppts = await this.prisma.appointment.findMany({
      where: {
        doctorId: doctor.id,
        date: cleanDate,
        status: { notIn: [AppointmentStatus.Cancelled, AppointmentStatus.No_show] },
      },
    });
    for (const appt of pgAppts) {
      let start: number | null = null;
      let end: number | null = null;
      if (appt.startTime && appt.endTime) {
        start = parseClockMinutes(appt.startTime);
        end = parseClockMinutes(appt.endTime);
      } else if (appt.time && appt.time.includes('-')) {
        const parts = appt.time.split('-');
        start = parseClockMinutes(parts[0]);
        end = parseClockMinutes(parts[1]);
      } else if (appt.time) {
        start = parseClockMinutes(appt.time);
        end = start === null ? null : start + slotDuration;
      }
      if (start === null || end === null || end <= start) {
        this.logger.warn(`Appointment ${appt.id} has an unreadable time; not shown as booked`);
        continue;
      }
      bookedIntervals.push({ start, end });
    }

    const slots: Array<{
      startTime: string;
      endTime: string;
      time: string;
      isBooked: boolean;
      isPast?: boolean;
    }> = [];

    for (let cur = workStart; cur + slotDuration <= workEnd; cur += slotDuration) {
      const curEnd = cur + slotDuration;
      // Skip slots overlapping the break interval
      if (breakStart >= 0 && breakEnd >= 0 && cur < breakEnd && curEnd > breakStart) {
        continue;
      }

      // Check if slot has already passed today
      const isPast = cleanDate === todayLocal && cur < currentMinutes;

      // Check if slot overlaps any booked appointment
      const isDoubleBooked = bookedIntervals.some(
        (b) => cur < b.end && curEnd > b.start,
      );

      const isBooked = isPast || isDoubleBooked;

      slots.push({
        startTime: formatMin(cur),
        endTime: formatMin(curEnd),
        time: `${formatMin(cur)} - ${formatMin(curEnd)}`,
        isBooked,
        isPast: Boolean(isPast),
      });
    }

    return {
      doctorId: doctor.id,
      doctorCustomId: doctor.customId,
      doctorName: doctor.name,
      date: cleanDate,
      dayOfWeek,
      slotDurationMinutes: slotDuration,
      slots,
      configured: true,
    };
  }

  /**
   * Lists doctor availabilities for hospital staff / admin.
   */
  async listAvailabilities(
    currentUser: any,
    query: any = {},
  ): Promise<{
    data: any[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const page = Math.max(parseInt(query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
    const skip = (page - 1) * limit;
    const empty = { data: [], pagination: { page, limit, total: 0, totalPages: 1 } };

    // Scope filters and the caller's filters are combined with AND, so a query parameter can
    // only narrow the scope, never replace it.
    const and: Record<string, any>[] = [];

    if (currentUser.role !== 'super_admin') {
      // Fail closed: a user without a hospital sees nothing, not every hospital's schedules.
      if (!currentUser.hospitalId) return empty;
      and.push({ hospitalId: currentUser.hospitalId.toString() });
    }

    if (currentUser.role === 'doctor') {
      // A doctor only ever sees their own schedule; ?doctorId= can't widen it.
      const docId = currentUser.doctorId ? currentUser.doctorId.toString() : '';
      if (docId) {
        and.push({ doctorId: docId });
      } else if (currentUser.doctorCode) {
        and.push({ doctorCustomId: { equals: String(currentUser.doctorCode), mode: 'insensitive' } });
      } else {
        return empty;
      }
    }

    if (typeof query.doctorId === 'string' && query.doctorId.trim()) {
      const ref = query.doctorId.trim();
      and.push({ OR: [{ doctorId: ref }, { doctorCustomId: { equals: ref, mode: 'insensitive' } }] });
    }
    if (typeof query.departmentId === 'string' && query.departmentId.trim()) {
      and.push({ departmentId: query.departmentId.trim() });
    }
    if (query.isActive !== undefined) {
      and.push({ isActive: query.isActive === 'true' || query.isActive === true });
    }

    const where: Record<string, any> = and.length ? { AND: and } : {};

    const [total, records] = await Promise.all([
      this.prisma.doctorAvailability.count({ where }),
      this.prisma.doctorAvailability.findMany({ where, skip, take: limit }),
    ]);

    return {
      data: records.map((r) => this.formatAvailability(r)),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  /**
   * Sets or creates availability and leave configuration for a doctor.
   */
  async setAvailability(
    currentUser: any,
    doctorIdOrCode: string,
    dto: CreateDoctorAvailabilityDto,
  ): Promise<any> {
    const doctor = await this.resolveDoctorAndVerifyAccess(currentUser, doctorIdOrCode, 'EDIT');
    const data: Record<string, any> = { ...this.toAvailabilityData(dto), isActive: true };
    const existing = await this.prisma.doctorAvailability.findUnique({ where: { doctorId: doctor.id } });
    this.assertScheduleConsistent(existing, data);

    const saved = await this.prisma.doctorAvailability.upsert({
      where: { doctorId: doctor.id },
      update: data,
      create: {
        ...data,
        doctorId: doctor.id,
        doctorCustomId: doctor.customId,
        hospitalId: doctor.hospitalId,
        departmentId: doctor.departmentId,
        workingDays: (data.workingDays as string[]) || [],
      },
    });
    await this.recordAuditLog(
      currentUser,
      'SET_AVAILABILITY',
      `Configured availability for doctor ${doctor.customId} (${doctor.name})`,
      saved.id,
      doctor.hospitalId,
    );

    return this.formatAvailability(saved);
  }

  /**
   * Updates existing availability configuration or adds leaves.
   */
  async updateAvailability(
    currentUser: any,
    doctorIdOrCode: string,
    dto: UpdateDoctorAvailabilityDto,
  ): Promise<any> {
    const doctor = await this.resolveDoctorAndVerifyAccess(currentUser, doctorIdOrCode, 'EDIT');
    const data = this.toAvailabilityData(dto);
    const existing = await this.prisma.doctorAvailability.findUnique({ where: { doctorId: doctor.id } });
    this.assertScheduleConsistent(existing, data);

    const saved = await this.prisma.doctorAvailability.upsert({
      where: { doctorId: doctor.id },
      update: data,
      create: {
        ...data,
        doctorId: doctor.id,
        doctorCustomId: doctor.customId,
        hospitalId: doctor.hospitalId,
        departmentId: doctor.departmentId,
        workingDays: (data.workingDays as string[]) || [],
      },
    });
    await this.recordAuditLog(
      currentUser,
      'UPDATE_AVAILABILITY',
      `Updated availability for doctor ${doctor.customId} (${doctor.name})`,
      saved.id,
      doctor.hospitalId,
    );

    return this.formatAvailability(saved);
  }

  /**
   * Deactivates doctor availability (marks inactive and unavailable).
   */
  async deactivateAvailability(
    currentUser: any,
    doctorIdOrCode: string,
  ): Promise<any> {
    const doctor = await this.resolveDoctorAndVerifyAccess(currentUser, doctorIdOrCode, 'EDIT');

    const record = await this.prisma.doctorAvailability.findUnique({ where: { doctorId: doctor.id } });
    if (!record) {
      throw new NotFoundException(`No availability record found for doctor '${doctorIdOrCode}'`);
    }

    const saved = await this.prisma.doctorAvailability.update({
      where: { id: record.id },
      data: { isActive: false, isAvailable: false },
    });
    await this.recordAuditLog(
      currentUser,
      'DEACTIVATE_AVAILABILITY',
      `Deactivated availability schedule for doctor ${doctor.customId} (${doctor.name})`,
      saved.id,
      doctor.hospitalId,
    );

    return this.formatAvailability(saved);
  }

  /**
   * Deletes availability record (Super Admin & Hospital Admin only).
   */
  async deleteAvailability(
    currentUser: any,
    doctorIdOrCode: string,
  ): Promise<{ success: boolean; message: string }> {
    const doctor = await this.resolveDoctorAndVerifyAccess(
      currentUser,
      doctorIdOrCode,
      'DELETE',
    );

    await this.prisma.doctorAvailability.deleteMany({ where: { doctorId: doctor.id } });

    await this.recordAuditLog(
      currentUser,
      'DELETE_AVAILABILITY',
      `Deleted availability record for doctor ${doctor.customId} (${doctor.name})`,
      doctor.id,
      doctor.hospitalId,
    );

    return {
      success: true,
      message: 'Doctor availability record deleted successfully',
    };
  }
}
