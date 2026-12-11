import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { OwnershipService } from '../rbac/services/ownership.service';
import { PrismaService } from '../database/prisma.service';
import {
  AppointmentQueryDto,
  CreateAppointmentDto,
  UpdateAppointmentDto,
  UpdateAppointmentStatusDto,
} from './dto';
import {
  APPOINTMENT_STATUSES,
  AppointmentStatus,
  AppointmentType,
} from '../database/constants/hms.constants';
import {
  AppointmentStatus as PrismaAppointmentStatus,
  AppointmentType as PrismaAppointmentType,
} from '@prisma/client';
import { assertSameHospital, codeLookupHospital, hospitalScope, idOrCodeWhere } from '../common/utils/tenant-scope.util';

/**
 * Normalizes string status to PostgreSQL Prisma enum.
 */
export function toPrismaStatus(status?: string): PrismaAppointmentStatus {
  if (!status) return PrismaAppointmentStatus.Scheduled;
  const s = status.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (s === 'scheduled') return PrismaAppointmentStatus.Scheduled;
  if (s === 'confirmed') return PrismaAppointmentStatus.Confirmed;
  if (s === 'checked_in' || s === 'checkedin' || s === 'waiting') return PrismaAppointmentStatus.Checked_in;
  if (s === 'in_consultation' || s === 'inconsultation' || s === 'in_progress' || s === 'inprogress')
    return PrismaAppointmentStatus.In_Consultation;
  if (s === 'completed') return PrismaAppointmentStatus.Completed;
  if (s === 'cancelled' || s === 'canceled') return PrismaAppointmentStatus.Cancelled;
  if (s === 'no_show' || s === 'noshow') return PrismaAppointmentStatus.No_show;
  return PrismaAppointmentStatus.Scheduled;
}

/**
 * Normalizes PostgreSQL Prisma enum to canonical display string.
 */
export function fromPrismaStatus(status: PrismaAppointmentStatus | string): string {
  if (status === PrismaAppointmentStatus.Checked_in || status === 'Checked_in') return 'Checked-in';
  if (status === PrismaAppointmentStatus.In_Consultation || status === 'In_Consultation')
    return 'In Consultation';
  if (status === PrismaAppointmentStatus.No_show || status === 'No_show') return 'No-show';
  return status;
}

/**
 * Normalizes string type to PostgreSQL Prisma enum.
 */
export function toPrismaType(type?: string): PrismaAppointmentType {
  if (!type) return PrismaAppointmentType.General;
  const t = type.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (t === 'follow_up' || t === 'followup') return PrismaAppointmentType.Follow_up;
  if (t === 'emergency') return PrismaAppointmentType.Emergency;
  if (t === 'routine_checkup' || t === 'routine' || t === 'routine_consultation')
    return PrismaAppointmentType.Routine_Checkup;
  if (t === 'telehealth' || t === 'telemedicine') return PrismaAppointmentType.Telehealth;
  return PrismaAppointmentType.General;
}

/**
 * Normalizes PostgreSQL Prisma enum to canonical display string.
 */
export function fromPrismaType(type: PrismaAppointmentType | string): string {
  if (type === PrismaAppointmentType.Follow_up || type === 'Follow_up') return 'Follow-up';
  if (type === PrismaAppointmentType.Routine_Checkup || type === 'Routine_Checkup')
    return 'Routine Checkup';
  return type;
}

/**
 * Formats a PostgreSQL appointment record for API responses.
 */
export function formatAppointment(appt: any): any {
  if (!appt) return null;
  const displayStatus = fromPrismaStatus(appt.status);
  const displayType = fromPrismaType(appt.type);
  return {
    id: appt.id,
    _id: appt.id,
    customId: appt.customId || appt.id,
    patientId: appt.patientId,
    patientCustomId: appt.patientCustomId || (appt.patient ? appt.patient.customId : ''),
    patientName:
      appt.patientName ||
      (appt.patient ? `${appt.patient.firstName} ${appt.patient.lastName}`.trim() : 'Patient'),
    doctorId: appt.doctorId,
    doctorCustomId: appt.doctorCustomId || (appt.doctor ? appt.doctor.customId : ''),
    doctorName: appt.doctorName || (appt.doctor ? appt.doctor.name : 'Doctor'),
    departmentId: appt.departmentId || '',
    department:
      appt.departmentName ||
      appt.department ||
      (appt.doctor ? appt.doctor.department : 'General OPD'),
    hospitalId: appt.hospitalId || '',
    date: appt.date,
    time: appt.time,
    startTime: appt.startTime || '',
    endTime: appt.endTime || '',
    type: displayType,
    status: displayStatus,
    reason: appt.reason || '',
    tokenNumber: appt.tokenNumber || 1,
    notes: appt.notes || '',
    consultationFee: appt.consultationFee ?? 0,
    isPaid: Boolean(appt.isPaid),
    cancelReason: appt.cancelReason || '',
    createdAt: appt.createdAt instanceof Date ? appt.createdAt.toISOString() : appt.createdAt,
    updatedAt: appt.updatedAt instanceof Date ? appt.updatedAt.toISOString() : appt.updatedAt,
    consultations: appt.consultations || [],
  };
}

@Injectable()
export class AppointmentsService {
  private readonly logger = new Logger(AppointmentsService.name);

  // Canonical valid state transition map
  private readonly VALID_TRANSITIONS: Record<string, string[]> = {
    Scheduled: ['Confirmed', 'Checked-in', 'In Consultation', 'Cancelled', 'No-show'],
    Confirmed: ['Checked-in', 'In Consultation', 'Cancelled', 'No-show'],
    'Checked-in': ['In Consultation', 'Cancelled', 'No-show'],
    'In Consultation': ['Completed', 'Cancelled'],
    Completed: [],
    Cancelled: [],
    'No-show': [],
  };

  constructor(
    private readonly prisma: PrismaService,
    private readonly ownershipService: OwnershipService,
  ) {}

  /**
   * Helper to write structured audit log events for governance in PostgreSQL.
   */
  private async recordAuditLog(
    currentUser: any,
    action: string,
    appointment: any,
    details?: string,
  ): Promise<void> {
    try {
      // 1. PostgreSQL audit log
      let validUserId: string | undefined;
      if (currentUser?.id) {
        const userExists = await this.prisma.user.findFirst({ where: { id: currentUser.id } });
        if (userExists) validUserId = currentUser.id;
      }

      await this.prisma.auditLog.create({
        data: {
          hospitalId: appointment?.hospitalId || currentUser?.hospitalId,
          userId: validUserId,
          userName: currentUser?.name || currentUser?.email || 'System User',
          userRole: currentUser?.role || 'system',
          action,
          module: 'appointments',
          details: details || `Appointment ${appointment?.customId || appointment?.id} ${action}`,
        },
      });
    } catch (err: any) {
      this.logger.warn(`Failed to record PostgreSQL audit log: ${err.message}`);
    }
  }

  /**
   * Converts time string (HH:mm) to minutes since midnight.
   */
  public timeStringToMinutes(timeStr: string): number {
    const raw = timeStr.trim();
    // Support "10:00 AM" or "02:30 PM"
    const matchAmpm = raw.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
    if (matchAmpm) {
      let hours = parseInt(matchAmpm[1], 10);
      const minutes = parseInt(matchAmpm[2], 10);
      const ampm = matchAmpm[3]?.toUpperCase();
      if (ampm === 'PM' && hours < 12) hours += 12;
      if (ampm === 'AM' && hours === 12) hours = 0;
      if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
        throw new BadRequestException(`Invalid time values: '${timeStr}'`);
      }
      return hours * 60 + minutes;
    }

    const parts = raw.split(':');
    if (parts.length < 2) {
      throw new BadRequestException(`Malformed time string: '${timeStr}'`);
    }
    const hours = parseInt(parts[0], 10);
    const minutes = parseInt(parts[1], 10);
    if (isNaN(hours) || isNaN(minutes) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
      throw new BadRequestException(`Invalid time values: '${timeStr}'`);
    }
    return hours * 60 + minutes;
  }

  /**
   * Formats minutes from midnight to HH:mm string.
   */
  public minutesToTimeString(minutes: number): string {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
  }

  /**
   * Parses and normalizes appointment start and end interval in minutes.
   */
  public parseAppointmentInterval(
    timeStr: string,
    startTime?: string,
    endTime?: string,
    defaultDurationMinutes = 30,
  ): { start: number; end: number; formatted: string } {
    let startMin: number;
    let endMin: number;

    if (startTime && endTime) {
      startMin = this.timeStringToMinutes(startTime);
      endMin = this.timeStringToMinutes(endTime);
    } else if (timeStr && timeStr.includes('-')) {
      const parts = timeStr.split('-');
      startMin = this.timeStringToMinutes(parts[0].trim());
      endMin = this.timeStringToMinutes(parts[1].trim());
    } else if (timeStr) {
      startMin = this.timeStringToMinutes(timeStr.trim());
      endMin = startMin + defaultDurationMinutes;
    } else {
      throw new BadRequestException('Appointment time must be provided');
    }

    if (endMin <= startMin) {
      throw new BadRequestException(
        `Invalid appointment time window: end time (${this.minutesToTimeString(
          endMin,
        )}) must be strictly greater than start time (${this.minutesToTimeString(
          startMin,
        )})`,
      );
    }

    return {
      start: startMin,
      end: endMin,
      formatted: `${this.minutesToTimeString(startMin)} - ${this.minutesToTimeString(endMin)}`,
    };
  }

  /**
   * Lock keys for a booking: the doctor's day and the patient's day. Whole days rather than
   * time buckets, because the checks made under the lock (overlap, daily patient limit, token
   * number) look at the whole day.
   */
  public bookingLockKeys(doctorId: string, patientId: string, date: string): string[] {
    return [`appointment:doctor:${doctorId}:${date}`, `appointment:patient:${patientId}:${date}`];
  }

  /**
   * Takes transaction-scoped Postgres advisory locks on the keys, released at commit or
   * rollback. Two bookings for the same doctor-day or patient-day therefore run their
   * availability checks and insert one after the other: the second sees the first's row.
   * Keys are locked in sorted order so two transactions cannot deadlock on them.
   */
  private async lockBookingSlots(tx: any, keys: string[]): Promise<void> {
    for (const key of [...new Set(keys)].sort()) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
    }
  }

  /**
   * Ensures doctor exists in PostgreSQL to satisfy relational constraints.
   */
  public async ensurePostgresDoctor(
    doctorIdOrCode: string,
    hospitalId?: string,
  ): Promise<any> {
    if (!doctorIdOrCode) return null;

    try {
      // 1. Check PostgreSQL Doctor table
      let doctor = await this.prisma.doctor.findFirst({
        // Doctor codes repeat across hospitals: a code (or email) matches in the given hospital.
        where: idOrCodeWhere(doctorIdOrCode, hospitalId, ['customId', 'email']),
      });

      if (doctor) return doctor;

      // 2. Check PostgreSQL User table with role = 'doctor'
      const userDoc = await this.prisma.user.findFirst({
        where: {
          OR: [
            { id: doctorIdOrCode, role: 'doctor' },
            { doctorId: doctorIdOrCode },
            { doctorCode: doctorIdOrCode, ...(hospitalId ? { hospitalId } : {}) },
            { email: doctorIdOrCode, role: 'doctor' },
          ],
        },
      });

      if (userDoc) {
        const hosp = userDoc.hospitalId
          ? await this.prisma.hospital.findFirst({ where: { id: userDoc.hospitalId } })
          : null;

        // A doctor must belong to a hospital: without one there is nothing to create.

        if (!hosp) return null;


        doctor = await this.prisma.doctor.upsert({
          where: { id: userDoc.doctorId || userDoc.id },
          update: {
            name: userDoc.name,
            email: userDoc.email,
            phone: userDoc.phone || '+1 555-010-0000',
            department: userDoc.department || 'General Medicine',
            hospitalId: hosp.id,
            status: 'Active',
          },
          create: {
            id: userDoc.doctorId || userDoc.id,
            customId: userDoc.doctorCode || `DOC-${Date.now().toString().slice(-4)}`,
            name: userDoc.name,
            email: userDoc.email,
            phone: userDoc.phone || '+1 555-010-0000',
            department: userDoc.department || 'General Medicine',
            specialization: 'General Practice',
            qualification: 'MD',
            hospitalId: hosp.id,
            isAvailable: true,
            status: 'Active',
          },
        });

        if (!userDoc.doctorId) {
          await this.prisma.user
            .update({
              where: { id: userDoc.id },
              data: { doctorId: doctor.id, doctorCode: doctor.customId },
            })
            .catch(() => {});
        }

        return doctor;
      }
    } catch (err: any) {
      this.logger.warn(`Prisma ensurePostgresDoctor warning: ${err.message}`);
    }

    return null;
  }

  /**
   * Ensures patient exists in PostgreSQL to satisfy relational constraints.
   */
  public async ensurePostgresPatient(
    patientIdOrCode: string,
    hospitalId?: string,
  ): Promise<any> {
    if (!patientIdOrCode) return null;

    try {
      // 1. Check PostgreSQL Patient table
      const patient = await this.prisma.patient.findFirst({
        where: {
          OR: [{ id: patientIdOrCode }, { customId: patientIdOrCode }],
        },
      });

      if (patient) return patient;
    } catch (err: any) {
      this.logger.warn(`Prisma ensurePostgresPatient lookup warning: ${err.message}`);
    }

    return null;
  }

  /**
   * Validates doctor schedule and prevents doctor double-booking overlaps.
   */
  private async validateDoctorAvailabilityAndOverlap(
    doctor: any,
    date: string,
    interval: { start: number; end: number; formatted: string },
    excludeAppointmentId?: string,
    db: any = this.prisma,
  ): Promise<void> {
    if (doctor.isBlocked || doctor.status === 'Inactive') {
      const reason = doctor.blockReason || 'Doctor is blocked from accepting appointments';
      throw new BadRequestException(`Doctor is currently unavailable: ${reason}`);
    }

    const dateObj = new Date(`${date}T00:00:00Z`);
    if (isNaN(dateObj.getTime())) {
      throw new BadRequestException(`Invalid appointment date format: '${date}'`);
    }

    const dayOfWeek = [
      'Sunday',
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
    ][dateObj.getUTCDay()];

    // Schedule check from DoctorAvailability or Doctor defaults. A failed lookup aborts the
    // booking: treating it as "no schedule" would skip the blocked, leave and limit checks.
    const availability: any = await db.doctorAvailability.findFirst({
      where: { doctorId: doctor.id, isActive: true },
    });

    // The same rules the slot picker applies (doctor-availability getAvailableSlots), so a
    // slot it hides cannot be booked through the API.
    if (availability && (availability.isAvailable === false || availability.isBlocked === true)) {
      throw new BadRequestException(
        `Doctor is currently unavailable: ${availability.blockReason || doctor.blockReason || 'Blocked from scheduling'}`,
      );
    }
    const leaves: Array<{ startDate?: string; endDate?: string; reason?: string }> = Array.isArray(
      availability?.leaveDates,
    )
      ? availability.leaveDates
      : [];
    const leave = leaves.find(
      (l) => l?.startDate && date >= String(l.startDate).slice(0, 10) && date <= String(l.endDate || l.startDate).slice(0, 10),
    );
    if (leave) {
      throw new BadRequestException(`Doctor is on scheduled leave on ${date}: ${leave.reason || 'Leave'}`);
    }
    const workingDays =
      availability && availability.workingDays?.length > 0
        ? availability.workingDays
        : doctor.scheduleDays && doctor.scheduleDays.length > 0
        ? doctor.scheduleDays
        : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

    if (!workingDays.includes(dayOfWeek)) {
      throw new BadRequestException(
        `Doctor is not scheduled to work on ${dayOfWeek} (scheduled days: ${workingDays.join(', ')})`,
      );
    }

    const workStartTime = availability?.startTime || '09:00';
    const workEndTime = availability?.endTime || '17:00';
    const workStart = this.timeStringToMinutes(workStartTime);
    const workEnd = this.timeStringToMinutes(workEndTime);

    if (interval.start < workStart || interval.end > workEnd) {
      throw new BadRequestException(
        `Requested appointment time (${interval.formatted}) is outside doctor working hours (${workStartTime} - ${workEndTime})`,
      );
    }

    if (availability?.breakStartTime && availability?.breakEndTime) {
      const breakStart = this.timeStringToMinutes(availability.breakStartTime);
      const breakEnd = this.timeStringToMinutes(availability.breakEndTime);
      if (interval.start < breakEnd && interval.end > breakStart) {
        throw new BadRequestException(
          `Requested appointment time overlaps with doctor break period (${availability.breakStartTime} - ${availability.breakEndTime})`,
        );
      }
    }

    // Overlap check. A query failure must abort the booking: skipping it would allow double-booking.
    const existingAppointments = await db.appointment.findMany({
      where: {
        doctorId: doctor.id,
        date,
        status: { notIn: [PrismaAppointmentStatus.Cancelled, PrismaAppointmentStatus.No_show] },
        ...(excludeAppointmentId ? { id: { not: excludeAppointmentId } } : {}),
      },
    });

    for (const existing of existingAppointments) {
      const parsed = this.parseAppointmentInterval(
        existing.time,
        existing.startTime ?? undefined,
        existing.endTime ?? undefined,
      );
      const overlaps = interval.start < parsed.end && interval.end > parsed.start;
      if (overlaps) {
        throw new ConflictException(
          `Doctor ${doctor.name} is already booked for another appointment during this time window (${existing.time})`,
        );
      }
    }

    // Daily patient limit (cancelled and no-show appointments do not count).
    const maxDaily = Number(availability?.maxDailyPatients);
    if (Number.isInteger(maxDaily) && maxDaily > 0 && existingAppointments.length >= maxDaily) {
      throw new ConflictException(
        `Doctor ${doctor.name} has reached the daily limit of ${maxDaily} appointments on ${date}`,
      );
    }
  }

  /**
   * Validates patient schedule and prevents inappropriate patient double-booking overlaps.
   */
  private async validatePatientOverlap(
    patientId: string,
    date: string,
    interval: { start: number; end: number; formatted: string },
    excludeAppointmentId?: string,
    db: any = this.prisma,
  ): Promise<void> {
    // A query failure must abort the booking: skipping it would allow patient double-booking.
    const existingAppointments = await db.appointment.findMany({
      where: {
        patientId,
        date,
        status: { notIn: [PrismaAppointmentStatus.Cancelled, PrismaAppointmentStatus.No_show] },
        ...(excludeAppointmentId ? { id: { not: excludeAppointmentId } } : {}),
      },
    });

    for (const existing of existingAppointments) {
      const parsed = this.parseAppointmentInterval(
        existing.time,
        existing.startTime ?? undefined,
        existing.endTime ?? undefined,
      );
      const overlaps = interval.start < parsed.end && interval.end > parsed.start;
      if (overlaps) {
        throw new ConflictException(
          `Patient already has an appointment scheduled during this time window (${existing.time})`,
        );
      }
    }
  }

  /**
   * Helper to retrieve an appointment by id or customId.
   */
  private async findAppointmentRecord(id: string): Promise<any> {
    if (!id) return null;

    try {
      const appointment = await this.prisma.appointment.findFirst({
        where: {
          OR: [{ id }, { customId: id }],
        },
        include: {
          patient: true,
          doctor: true,
          consultations: true,
        },
      });
      if (appointment) return appointment;
    } catch (err: any) {
      this.logger.warn(`Prisma findAppointmentRecord warning: ${err.message}`);
    }

    return null;
  }

  /**
   * Lists appointments with multi-tenant filtering, search, and pagination.
   */
  async listAppointments(
    currentUser: any,
    query: AppointmentQueryDto,
  ): Promise<{
    data: any[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  }> {
    const where: any = {};

    // 1. Patient OWN scope isolation
    if (currentUser.role === 'patient') {
      const authorizedCode = currentUser.patientCode || '';
      const authorizedId = currentUser.patientId ? currentUser.patientId.toString() : '';

      if (
        query.patientId &&
        query.patientId !== authorizedCode &&
        query.patientId !== authorizedId
      ) {
        throw new ForbiddenException(
          'Access denied: You do not have permission to view appointments of another patient',
        );
      }

      where.OR = [
        ...(authorizedId ? [{ patientId: authorizedId }] : []),
        ...(authorizedCode ? [{ patientCustomId: authorizedCode }] : []),
      ];
    } else if (currentUser.role === 'doctor') {
      // 2. Doctor ASSIGNED scope isolation
      const authorizedDocId = currentUser.doctorId ? currentUser.doctorId.toString() : '';
      const authorizedDocCode = currentUser.doctorCode || '';
      const userId = currentUser.id ? currentUser.id.toString() : '';

      if (
        query.doctorId &&
        query.doctorId !== authorizedDocId &&
        query.doctorId !== authorizedDocCode &&
        query.doctorId !== userId
      ) {
        throw new ForbiddenException(
          'Access denied: Doctors may only view appointments assigned to them',
        );
      }

      where.OR = [
        ...(authorizedDocId ? [{ doctorId: authorizedDocId }] : []),
        ...(authorizedDocCode
          ? [{ doctor: { customId: authorizedDocCode, hospitalId: codeLookupHospital(currentUser) ?? undefined } }]
          : []),
        ...(userId ? [{ doctorId: userId }] : []),
      ];
    } else {
      // 3. Facility staff hospital isolation (fails closed: no hospital, no appointments)
      const scope = hospitalScope(currentUser);
      if (scope === null) {
        where.id = { in: [] };
      } else if (scope) {
        where.hospitalId = scope.hospitalId;
      }

      if (query.patientId) {
        where.OR = [{ patientId: query.patientId }, { patientCustomId: query.patientId }];
      }

      if (query.doctorId) {
        where.doctorId = query.doctorId;
      }
    }

    // 4. Whitelisted query filters
    if (query.status) {
      where.status = toPrismaStatus(query.status);
    }
    if (query.date) {
      where.date = query.date.trim();
    }
    if (query.dateFrom || query.dateTo) {
      where.date = {};
      if (query.dateFrom) where.date.gte = query.dateFrom.trim();
      if (query.dateTo) where.date.lte = query.dateTo.trim();
    }
    if (query.departmentId) {
      where.departmentId = query.departmentId;
    }
    if (query.appointmentType) {
      where.type = toPrismaType(query.appointmentType);
    }

    // 5. Safe search
    if (query.search && query.search.trim().length > 0) {
      const s = query.search.trim();
      where.AND = [
        {
          OR: [
            { patientName: { contains: s, mode: 'insensitive' } },
            { doctorName: { contains: s, mode: 'insensitive' } },
            { departmentName: { contains: s, mode: 'insensitive' } },
            { reason: { contains: s, mode: 'insensitive' } },
            { customId: { contains: s, mode: 'insensitive' } },
          ],
        },
      ];
    }

    const page = Math.max(query.page || 1, 1);
    const limit = Math.min(Math.max(query.limit || 20, 1), 100);
    const skip = (page - 1) * limit;

    let total = 0;
    let appointments: any[] = [];

    try {
      [total, appointments] = await Promise.all([
        this.prisma.appointment.count({ where }),
        this.prisma.appointment.findMany({
          where,
          skip,
          take: limit,
          orderBy: [{ date: 'desc' }, { time: 'asc' }],
          // Only the relation fields formatAppointment() falls back to. Consultation records
          // (clinical notes, diagnosis) are not loaded for the list: no list consumer reads
          // them, and each extra relation is one more sequential database round trip.
          // GET /appointments/:id still returns the full record including consultations.
          include: {
            patient: { select: { customId: true, firstName: true, lastName: true } },
            doctor: { select: { customId: true, name: true, department: true } },
          },
        }),
      ]);

      return {
        data: appointments.map(formatAppointment),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit) || 1,
        },
      };
    } catch (err: any) {
      this.logger.error(`Prisma listAppointments query failed: ${err.message}`);
      throw err;
    }
  }

  /**
   * Retrieves an appointment by ID with role-based and hospital-level authorization.
   */
  async getAppointmentById(currentUser: any, id: string): Promise<any> {
    const appointment = await this.findAppointmentRecord(id);

    if (!appointment) {
      throw new NotFoundException('Appointment not found');
    }

    // 1. Patient OWN scope check
    if (currentUser.role === 'patient') {
      const authorizedCode = (currentUser.patientCode || '').toLowerCase();
      const authorizedId = currentUser.patientId ? currentUser.patientId.toString() : '';
      const userId = currentUser.id ? currentUser.id.toString() : '';
      const apptPatId = appointment.patientId.toString();
      const apptPatCode = (appointment.patientCustomId || '').toLowerCase();

      const isOwner =
        (authorizedCode !== '' && apptPatCode === authorizedCode) ||
        (authorizedId !== '' && apptPatId === authorizedId) ||
        (currentUser.patientId && appointment.patientId === currentUser.patientId);

      if (!isOwner) {
        throw new ForbiddenException(
          'Access denied: You do not have permission to view appointments of another patient',
        );
      }
    }

    // 2. Doctor ASSIGNED scope check
    if (currentUser.role === 'doctor') {
      const authorizedDocId = currentUser.doctorId ? currentUser.doctorId.toString() : '';
      const authorizedDocCode = (currentUser.doctorCode || '').toLowerCase();
      const userId = currentUser.id ? currentUser.id.toString() : '';
      const apptDocId = appointment.doctorId.toString();
      const apptDocCode = (appointment.doctor?.customId || '').toLowerCase();

      const isAssigned =
        (authorizedDocId !== '' && apptDocId === authorizedDocId) ||
        (authorizedDocCode !== '' && apptDocCode === authorizedDocCode) ||
        (userId !== '' && apptDocId === userId);

      if (!isAssigned) {
        throw new ForbiddenException(
          'Access denied: Doctors may only view appointments assigned to them',
        );
      }
    }

    // 3. Hospital isolation check
    // Fails closed: a caller or appointment without a hospital is refused too.
    assertSameHospital(
      currentUser,
      appointment.hospitalId,
      'Access denied: Cannot access appointment belonging to another hospital',
    );

    return formatAppointment(appointment);
  }

  /**
   * Books a new clinical appointment with availability validation, conflict checks,
   * and authoritative persistence in PostgreSQL.
   */
  async createAppointment(currentUser: any, dto: CreateAppointmentDto): Promise<any> {
    // 1. Role authorization check
    const allowedRoles = ['super_admin', 'hospital_admin', 'receptionist', 'patient'];
    if (!allowedRoles.includes(currentUser.role)) {
      throw new ForbiddenException(
        `Role '${currentUser.role}' is not authorized to schedule appointments`,
      );
    }

    // 2. Authoritative hospital tenancy derivation
    let targetHospitalId: string | undefined;
    if (currentUser.role === 'super_admin') {
      targetHospitalId = dto.hospitalId || currentUser.hospitalId;
    } else {
      if (!currentUser.hospitalId) {
        throw new ForbiddenException('Staff user does not have an assigned hospital ID');
      }
      if (
        dto.hospitalId &&
        dto.hospitalId.toString() !== currentUser.hospitalId.toString()
      ) {
        throw new ForbiddenException(
          'Cannot schedule appointments for another hospital tenant',
        );
      }
      targetHospitalId = currentUser.hospitalId.toString();
    }

    // 3. Patient resolution and validation
    let patient: any = null;
    if (currentUser.role === 'patient') {
      const authorizedCode = currentUser.patientCode || '';
      const authorizedId = currentUser.patientId ? currentUser.patientId.toString() : '';

      try {
        patient = await this.prisma.patient.findFirst({
          where: {
            OR: [
              ...(authorizedId ? [{ id: authorizedId }] : []),
              ...(authorizedCode ? [{ customId: authorizedCode }] : []),
              { user: { id: currentUser.id } },
            ],
          },
        });
      } catch {}

      if (!patient) {
        patient = await this.ensurePostgresPatient(
          authorizedId || authorizedCode,
          targetHospitalId,
        );
      }

      if (!patient) {
        throw new NotFoundException('Patient record linked to your user account was not found');
      }
    } else {
      const queryPatientId = dto.patientId || dto.patientCustomId;
      if (!queryPatientId) {
        throw new BadRequestException('patientId is required');
      }
      patient = await this.ensurePostgresPatient(queryPatientId, targetHospitalId);
      if (!patient) {
        throw new NotFoundException('Patient not found');
      }
    }

    // Patient hospital isolation
    if (targetHospitalId && patient.hospitalId) {
      if (patient.hospitalId !== targetHospitalId) {
        throw new ForbiddenException('Patient belongs to a different hospital facility');
      }
    }

    if (patient.isActive === false) {
      throw new BadRequestException(
        'Cannot schedule appointment for an inactive or archived patient',
      );
    }

    // 4. Doctor resolution and validation
    const queryDoctorId = dto.doctorId || dto.doctorCustomId;
    if (!queryDoctorId) {
      throw new BadRequestException('doctorId is required');
    }
    const doctor = await this.ensurePostgresDoctor(queryDoctorId, targetHospitalId);
    if (!doctor) {
      throw new NotFoundException('Doctor not found');
    }

    // Doctor hospital isolation
    if (targetHospitalId && doctor.hospitalId) {
      if (doctor.hospitalId !== targetHospitalId) {
        throw new ForbiddenException('Doctor belongs to a different hospital facility');
      }
    }

    if (doctor.status === 'Inactive' || doctor.isBlocked === true) {
      throw new BadRequestException(
        'Cannot schedule appointment with an inactive or blocked doctor',
      );
    }

    // 5. Time interval parsing
    const interval = this.parseAppointmentInterval(dto.time, dto.startTime, dto.endTime);

    const date = dto.date.trim();
    const departmentName =
      dto.department || dto.departmentName || doctor.department || 'General OPD';
    const prismaType = toPrismaType(dto.type);

    // 6-9 run in one transaction holding the doctor-day and patient-day locks, so two
    // concurrent bookings cannot both pass the checks and both insert (double-booking), and
    // two bookings cannot get the same token number.
    const saved: any = await this.prisma.withTenantContext(async (tx: any) => {
      await this.lockBookingSlots(tx, this.bookingLockKeys(doctor.id, patient.id, date));

      // 6. Doctor availability, leave, daily limit and double booking validation
      await this.validateDoctorAvailabilityAndOverlap(doctor, date, interval, undefined, tx);

      // 7. Patient double booking validation
      await this.validatePatientOverlap(patient.id, date, interval, undefined, tx);

      // 8. Token number and custom ID. A failed count aborts the booking rather than handing
      // out token 1 again.
      const existingCount = await tx.appointment.count({
        where: { doctorId: doctor.id, date },
      });
      const customId = `APT-${Date.now().toString().slice(-6)}-${existingCount + 1}`;

      // 9. Persist in PostgreSQL. A failure is returned to the caller.
      return tx.appointment.create({
        data: {
          customId,
          patientId: patient.id,
          patientCustomId: patient.customId,
          patientName: `${patient.firstName} ${patient.lastName}`.trim(),
          doctorId: doctor.id,
          doctorName: doctor.name,
          hospitalId: targetHospitalId || doctor.hospitalId,
          departmentName,
          departmentId: dto.departmentId || doctor.departmentId,
          date,
          time: interval.formatted,
          startTime: this.minutesToTimeString(interval.start),
          endTime: this.minutesToTimeString(interval.end),
          tokenNumber: existingCount + 1,
          type: prismaType,
          status: PrismaAppointmentStatus.Scheduled,
          reason: dto.reason ? dto.reason.trim() : 'Clinical consultation',
          notes: dto.notes ? dto.notes.trim() : '',
          consultationFee:
            dto.consultationFee !== undefined
              ? dto.consultationFee
              : doctor.consultationFee || 0,
        },
        include: {
          patient: true,
          doctor: true,
        },
      });
    });

    // 10. Structured Audit Log
    await this.recordAuditLog(
      currentUser,
      'CREATE',
      saved,
      `Appointment scheduled: ${saved.customId} for patient ${patient.customId} with doctor ${doctor.customId || doctor.name} on ${saved.date} at ${saved.time}`,
    );

    return formatAppointment(saved);
  }

  /**
   * Reschedules an appointment or updates metadata with full availability and overlap re-checking.
   */
  async updateAppointment(
    currentUser: any,
    id: string,
    dto: UpdateAppointmentDto,
  ): Promise<any> {
    const appointment = await this.findAppointmentRecord(id);

    if (!appointment) {
      throw new NotFoundException('Appointment not found');
    }

    // 1. Immutability
    if (dto.customId && dto.customId !== appointment.customId) {
      throw new BadRequestException('Appointment customId is immutable and cannot be changed');
    }
    if (
      dto.patientId &&
      dto.patientId !== appointment.patientId &&
      dto.patientId !== appointment.patientCustomId
    ) {
      throw new ForbiddenException('Appointment patient ownership cannot be transferred');
    }
    if (
      dto.hospitalId &&
      appointment.hospitalId &&
      dto.hospitalId !== appointment.hospitalId
    ) {
      throw new ForbiddenException('Cannot transfer appointment across hospital facilities');
    }

    // 2. Patient role check
    if (currentUser.role === 'patient') {
      const authorizedCode = (currentUser.patientCode || '').toLowerCase();
      const authorizedId = currentUser.patientId ? currentUser.patientId.toString() : '';
      const isOwner =
        (authorizedCode !== '' &&
          (appointment.patientCustomId || '').toLowerCase() === authorizedCode) ||
        (authorizedId !== '' && appointment.patientId === authorizedId);

      if (!isOwner) {
        throw new ForbiddenException(
          'Access denied: You do not have permission to update appointments of another patient',
        );
      }

      if (
        appointment.status === PrismaAppointmentStatus.Completed ||
        appointment.status === PrismaAppointmentStatus.Cancelled ||
        appointment.status === PrismaAppointmentStatus.No_show
      ) {
        throw new BadRequestException(
          `Cannot modify an appointment in terminal state (${fromPrismaStatus(appointment.status)})`,
        );
      }
    }

    // 3. Doctor role check
    if (currentUser.role === 'doctor') {
      const authorizedDocId = currentUser.doctorId ? currentUser.doctorId.toString() : '';
      const authorizedDocCode = (currentUser.doctorCode || '').toLowerCase();
      const isAssigned =
        (authorizedDocId !== '' && appointment.doctorId === authorizedDocId) ||
        (authorizedDocCode !== '' &&
          (appointment.doctor?.customId || '').toLowerCase() === authorizedDocCode);

      if (!isAssigned) {
        throw new ForbiddenException(
          'Access denied: Doctors may only update appointments assigned to them',
        );
      }

      if (dto.doctorId && dto.doctorId !== appointment.doctorId) {
        throw new ForbiddenException('Doctors cannot reassign appointment doctor');
      }
    }

    // 4. Hospital isolation check
    // Fails closed: a caller or appointment without a hospital is refused too.
    assertSameHospital(
      currentUser,
      appointment.hospitalId,
      'Access denied: Cannot modify appointment belonging to another hospital',
    );

    // 5. Rescheduling validation
    const isRescheduling =
      dto.date !== undefined ||
      dto.time !== undefined ||
      dto.startTime !== undefined ||
      dto.endTime !== undefined ||
      (dto.doctorId !== undefined && dto.doctorId !== appointment.doctorId);

    let updatedDate = appointment.date;
    let updatedTime = appointment.time;
    let updatedStartTime = appointment.startTime;
    let updatedEndTime = appointment.endTime;
    let targetDoctor = appointment.doctor;

    let targetInterval: { start: number; end: number; formatted: string } | null = null;

    if (isRescheduling) {
      updatedDate = dto.date ? dto.date.trim() : appointment.date;
      const targetTimeStr = dto.time || appointment.time;
      targetInterval = this.parseAppointmentInterval(
        targetTimeStr,
        dto.startTime,
        dto.endTime,
      );

      if (dto.doctorId && dto.doctorId !== appointment.doctorId) {
        targetDoctor = await this.ensurePostgresDoctor(
          dto.doctorId,
          appointment.hospitalId ?? undefined,
        );
        if (!targetDoctor) throw new NotFoundException('Doctor not found');
        if (
          appointment.hospitalId &&
          targetDoctor.hospitalId &&
          targetDoctor.hospitalId !== appointment.hospitalId
        ) {
          throw new ForbiddenException('Doctor belongs to a different hospital facility');
        }
      }

      updatedTime = targetInterval.formatted;
      updatedStartTime = this.minutesToTimeString(targetInterval.start);
      updatedEndTime = this.minutesToTimeString(targetInterval.end);
    }

    // A reschedule re-checks availability and writes under the same doctor-day and patient-day
    // locks as a new booking, so it cannot race a booking (or another reschedule) into the slot.
    const updated: any = await this.prisma.withTenantContext(async (tx: any) => {
      if (targetInterval) {
        await this.lockBookingSlots(
          tx,
          this.bookingLockKeys(targetDoctor.id, appointment.patientId, updatedDate),
        );

        // Re-validate doctor availability, leave, daily limit and double-booking
        await this.validateDoctorAvailabilityAndOverlap(
          targetDoctor,
          updatedDate,
          targetInterval,
          appointment.id,
          tx,
        );

        // Re-validate patient double-booking
        await this.validatePatientOverlap(
          appointment.patientId,
          updatedDate,
          targetInterval,
          appointment.id,
          tx,
        );
      }

      return tx.appointment.update({
        where: { id: appointment.id },
        data: {
          doctorId: targetDoctor.id,
          doctorName: targetDoctor.name,
          date: updatedDate,
          time: updatedTime,
          startTime: updatedStartTime,
          endTime: updatedEndTime,
          departmentName: dto.department || appointment.departmentName,
          departmentId: dto.departmentId || appointment.departmentId,
          type: dto.type ? toPrismaType(dto.type) : appointment.type,
          reason: dto.reason !== undefined ? dto.reason.trim() : appointment.reason,
          notes: dto.notes !== undefined ? dto.notes.trim() : appointment.notes,
          consultationFee:
            dto.consultationFee !== undefined
              ? dto.consultationFee
              : appointment.consultationFee,
        },
        include: { patient: true, doctor: true, consultations: true },
      });
    });

    await this.recordAuditLog(
      currentUser,
      'UPDATE',
      updated,
      `Appointment updated/rescheduled: ${updated.customId} on ${updated.date} at ${updated.time}`,
    );

    return formatAppointment(updated);
  }

  /**
   * Updates appointment lifecycle status with transition rules and visit/encounter creation.
   */
  async updateAppointmentStatus(
    currentUser: any,
    id: string,
    dto: UpdateAppointmentStatusDto,
  ): Promise<any> {
    const appointment = await this.findAppointmentRecord(id);

    if (!appointment) {
      throw new NotFoundException('Appointment not found');
    }

    const currentDisplayStatus = fromPrismaStatus(appointment.status);
    const targetDisplayStatus = fromPrismaStatus(toPrismaStatus(dto.status));
    const targetPrismaStatus = toPrismaStatus(dto.status);

    // 0. Idempotent check (prevents double-click errors or duplicate mutations)
    if (currentDisplayStatus === targetDisplayStatus) {
      return formatAppointment(appointment);
    }

    // 1. Patient role check
    if (currentUser.role === 'patient') {
      const authorizedCode = (currentUser.patientCode || '').toLowerCase();
      const authorizedId = currentUser.patientId ? currentUser.patientId.toString() : '';
      const isOwner =
        (authorizedCode !== '' &&
          (appointment.patientCustomId || '').toLowerCase() === authorizedCode) ||
        (authorizedId !== '' && appointment.patientId === authorizedId);

      if (!isOwner) {
        throw new ForbiddenException(
          'Access denied: You do not have permission to modify appointments of another patient',
        );
      }

      if (targetPrismaStatus !== PrismaAppointmentStatus.Cancelled) {
        throw new ForbiddenException('Patients may only cancel their own appointments');
      }
    }

    // 2. Doctor role check
    if (currentUser.role === 'doctor') {
      const authorizedDocId = currentUser.doctorId ? currentUser.doctorId.toString() : '';
      const authorizedDocCode = (currentUser.doctorCode || '').toLowerCase();
      const userId = currentUser.id ? currentUser.id.toString() : '';

      const isAssigned =
        (authorizedDocId !== '' && appointment.doctorId === authorizedDocId) ||
        (authorizedDocCode !== '' &&
          (appointment.doctor?.customId || '').toLowerCase() === authorizedDocCode) ||
        (userId !== '' && appointment.doctorId === userId);

      if (!isAssigned) {
        throw new ForbiddenException(
          'Access denied: Doctors may only modify status of appointments assigned to them',
        );
      }
    }

    // 3. Clinical restriction: patients or non-clinical staff cannot complete visit
    if (targetPrismaStatus === PrismaAppointmentStatus.Completed) {
      const allowedToComplete = ['doctor', 'hospital_admin', 'super_admin'];
      if (!allowedToComplete.includes(currentUser.role)) {
        throw new ForbiddenException('Only clinical staff or administrators can complete visits');
      }
    }

    // 4. Hospital isolation check
    // Fails closed: a caller or appointment without a hospital is refused too.
    assertSameHospital(
      currentUser,
      appointment.hospitalId,
      'Access denied: Cannot modify appointment belonging to another hospital',
    );

    // 5. Terminal states check
    if (
      appointment.status === PrismaAppointmentStatus.Completed ||
      appointment.status === PrismaAppointmentStatus.Cancelled ||
      appointment.status === PrismaAppointmentStatus.No_show
    ) {
      throw new BadRequestException(
        `Cannot change status of an appointment in terminal state '${currentDisplayStatus}'`,
      );
    }

    // 6. Transition validation
    const validTargets = this.VALID_TRANSITIONS[currentDisplayStatus] || [];
    if (!validTargets.includes(targetDisplayStatus)) {
      throw new BadRequestException(
        `Invalid status transition from '${currentDisplayStatus}' to '${targetDisplayStatus}'. Allowed transitions: ${
          validTargets.join(', ') || 'None'
        }`,
      );
    }

    // 7. Visit / Consultation management
    let consultationRecord: any = null;
    try {
      if (targetPrismaStatus === PrismaAppointmentStatus.In_Consultation) {
        consultationRecord = await this.prisma.consultation.findFirst({
          where: { appointmentId: appointment.id },
        });

        if (!consultationRecord) {
          consultationRecord = await this.prisma.consultation.create({
            data: {
              customId: `CNS-${Date.now().toString().slice(-6)}`,
              hospitalId: appointment.hospitalId,
              appointmentId: appointment.id,
              patientId: appointment.patientId,
              doctorId: appointment.doctorId,
              date: appointment.date,
              chiefComplaint:
                dto.chiefComplaint || appointment.reason || 'Clinical Consultation',
              clinicalNotes: dto.clinicalNotes || 'Consultation in progress',
              diagnosis: dto.diagnosis || 'Evaluation pending',
              // Consultation records use their own vocabulary, not the appointment enum.
              status: 'In Progress',
            },
          });
        }
      } else if (targetPrismaStatus === PrismaAppointmentStatus.Completed) {
        consultationRecord = await this.prisma.consultation.findFirst({
          where: { appointmentId: appointment.id },
        });

        if (consultationRecord) {
          await this.prisma.consultation.update({
            where: { id: consultationRecord.id },
            data: {
              status: 'Completed',
              clinicalNotes: dto.clinicalNotes || consultationRecord.clinicalNotes,
              diagnosis: dto.diagnosis || consultationRecord.diagnosis,
              icd10Code: dto.icd10Code || consultationRecord.icd10Code,
              followUpDate: dto.followUpDate || consultationRecord.followUpDate,
            },
          });
        } else {
          await this.prisma.consultation.create({
            data: {
              customId: `CNS-${Date.now().toString().slice(-6)}`,
              hospitalId: appointment.hospitalId,
              appointmentId: appointment.id,
              patientId: appointment.patientId,
              doctorId: appointment.doctorId,
              date: appointment.date,
              chiefComplaint:
                dto.chiefComplaint || appointment.reason || 'Clinical Consultation',
              clinicalNotes: dto.clinicalNotes || 'Visit completed',
              diagnosis: dto.diagnosis || 'Completed consultation',
              icd10Code: dto.icd10Code,
              followUpDate: dto.followUpDate,
              status: 'Completed',
            },
          });
        }
      }
    } catch (err: any) {
      this.logger.warn(`Prisma consultation management warning: ${err.message}`);
    }

    // 8. Update appointment status in PostgreSQL
    const nowTimeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const updateData: any = { status: targetPrismaStatus };

    if (targetPrismaStatus === PrismaAppointmentStatus.In_Consultation) {
      if (!appointment.startTime) {
        updateData.startTime = nowTimeStr;
      }
    } else if (targetPrismaStatus === PrismaAppointmentStatus.Completed) {
      updateData.endTime = nowTimeStr;
    }

    if (targetPrismaStatus === PrismaAppointmentStatus.Cancelled) {
      updateData.cancelReason = dto.cancelReason
        ? dto.cancelReason.trim()
        : 'Cancelled by user';
      if (dto.cancelReason) {
        updateData.notes = appointment.notes
          ? `${appointment.notes} | Cancellation Reason: ${dto.cancelReason.trim()}`
          : `Cancellation Reason: ${dto.cancelReason.trim()}`;
      }
    }

    const updated: any = await this.prisma.appointment.update({
      where: { id: appointment.id },
      data: updateData,
      include: { patient: true, doctor: true, consultations: true },
    });

    const actionType =
      targetPrismaStatus === PrismaAppointmentStatus.Checked_in
        ? 'CHECK_IN'
        : targetPrismaStatus === PrismaAppointmentStatus.In_Consultation
        ? 'START_VISIT'
        : targetPrismaStatus === PrismaAppointmentStatus.Completed
        ? 'COMPLETE_VISIT'
        : targetPrismaStatus === PrismaAppointmentStatus.Cancelled
        ? 'CANCEL'
        : 'STATUS_CHANGE';

    await this.recordAuditLog(
      currentUser,
      actionType,
      updated,
      `Appointment status changed: ${updated.customId} from '${currentDisplayStatus}' to '${targetDisplayStatus}'`,
    );

    return formatAppointment(updated);
  }

  /**
   * Safe cancellation and slot release without hard deletion.
   */
  async deleteAppointment(
    currentUser: any,
    id: string,
  ): Promise<{ success: boolean; message: string; appointment: any }> {
    const appointment = await this.findAppointmentRecord(id);

    if (!appointment) {
      throw new NotFoundException('Appointment not found');
    }

    // Fails closed: a caller or appointment without a hospital is refused too.
    assertSameHospital(
      currentUser,
      appointment.hospitalId,
      'Access denied: Cannot cancel appointment belonging to another hospital',
    );

    if (
      appointment.status === PrismaAppointmentStatus.Completed ||
      appointment.status === PrismaAppointmentStatus.Cancelled
    ) {
      throw new BadRequestException(
        `Cannot cancel an appointment already in '${fromPrismaStatus(
          appointment.status,
        )}' state`,
      );
    }

    const updated: any = await this.prisma.appointment.update({
      where: { id: appointment.id },
      data: {
        status: PrismaAppointmentStatus.Cancelled,
        cancelReason: 'Cancelled and archived via administration',
      },
      include: { patient: true, doctor: true, consultations: true },
    });

    await this.recordAuditLog(
      currentUser,
      'CANCEL_ARCHIVE',
      updated,
      `Appointment cancelled and archived: ${updated.customId}`,
    );

    return {
      success: true,
      message: 'Appointment safely cancelled, slot released, and record archived',
      appointment: formatAppointment(updated),
    };
  }
}
