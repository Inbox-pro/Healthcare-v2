/**
 * Real Appointment & Doctor Availability API Service for Inbox Health HMS.
 * Grounded strictly in NestJS AppointmentsController (/api/appointments)
 * and DoctorAvailabilityController (/api/doctors/:doctorId/availability).
 * Communicates with the backend REST endpoints (PostgreSQL).
 */

import { apiClient, apiRequest, ApiError } from './apiClient';
import { Appointment, AppointmentStatus, AppointmentType } from '../types/hms';
import { PaginationMetadata } from './patientsApi';

export interface AppointmentQueryParams {
  page?: number;
  limit?: number;
  status?: AppointmentStatus | string;
  date?: string;
  dateFrom?: string;
  dateTo?: string;
  doctorId?: string;
  patientId?: string;
  departmentId?: string;
  appointmentType?: AppointmentType | string;
  search?: string;
}

export interface PaginatedAppointmentsResult {
  data: Appointment[];
  pagination: PaginationMetadata;
}

export interface CreateAppointmentPayload {
  patientId: string;
  patientCustomId?: string;
  patientCode?: string;
  doctorId: string;
  departmentId?: string;
  department?: string;
  date: string;
  time: string;
  startTime?: string;
  endTime?: string;
  type?: AppointmentType;
  reason?: string;
  notes?: string;
  consultationFee?: number;
}

export interface UpdateAppointmentPayload {
  patientId?: string;
  patientCustomId?: string;
  patientCode?: string;
  doctorId?: string;
  departmentId?: string;
  department?: string;
  date?: string;
  time?: string;
  startTime?: string;
  endTime?: string;
  type?: AppointmentType;
  reason?: string;
  notes?: string;
  consultationFee?: number;
}

export interface UpdateAppointmentStatusPayload {
  status: AppointmentStatus;
  cancelReason?: string;
  patientId?: string;
  patientCustomId?: string;
  patientCode?: string;
}

export interface DoctorSlot {
  startTime: string;
  endTime: string;
  time: string;
  isBooked: boolean;
  isPast?: boolean;
}

export interface DoctorAvailabilitySlotsResponse {
  doctorId: string;
  doctorCustomId: string;
  doctorName: string;
  date: string;
  dayOfWeek: string;
  slotDurationMinutes: number;
  slots: DoctorSlot[];
  configured?: boolean;
  message?: string;
  onLeave?: boolean;
  leaveReason?: string;
}

export interface DoctorLeaveItem {
  startDate: string;
  endDate: string;
  reason: string;
  type?: string;
}

export interface DoctorAvailabilityConfig {
  _id?: string;
  doctorId: string;
  doctorCustomId: string;
  hospitalId?: string;
  departmentId?: string;
  isActive: boolean;
  isAvailable: boolean;
  isBlocked: boolean;
  blockReason?: string;
  workingDays: string[];
  startTime: string;
  endTime: string;
  breakStartTime?: string;
  breakEndTime?: string;
  slotDurationMinutes: number;
  appointmentCapacity: number;
  emergencyAvailability: boolean;
  leaves?: DoctorLeaveItem[];
  notes?: string;
  effectiveStartDate?: string;
  effectiveEndDate?: string;
  updatedAt?: string;
}

/**
 * Normalizes backend appointment document to ensure compatibility with frontend components.
 */
export function normalizeAppointment(raw: any): Appointment {
  if (!raw) return raw;
  const canonicalId = raw.customId || raw._id || raw.id || '';
  const timeStr = raw.time || (raw.startTime && raw.endTime ? `${raw.startTime} - ${raw.endTime}` : raw.startTime || '09:00');

  return {
    ...raw,
    id: canonicalId,
    _id: raw._id || canonicalId,
    customId: raw.customId || canonicalId,
    patientId: raw.patientCustomId || (raw.patientId?._id ? raw.patientId._id : raw.patientId) || '',
    patientCustomId: raw.patientCustomId || '',
    patientName: raw.patientName || 'Unknown Patient',
    doctorId: raw.doctorCustomId || (raw.doctorId?._id ? raw.doctorId._id : raw.doctorId) || '',
    doctorCustomId: raw.doctorCustomId || '',
    doctorName: raw.doctorName || 'Doctor',
    department: raw.department || 'General Medicine',
    departmentId: raw.departmentId || '',
    hospitalId: raw.hospitalId || '',
    date: raw.date || '',
    time: timeStr,
    startTime: raw.startTime || '',
    endTime: raw.endTime || '',
    startMinutes: raw.startMinutes,
    endMinutes: raw.endMinutes,
    type: (raw.type as AppointmentType) || 'General',
    status: (raw.status as AppointmentStatus) || 'Scheduled',
    reason: raw.reason || '',
    tokenNumber: raw.tokenNumber ?? 1,
    vitalSignsRecorded: Boolean(raw.vitalSignsRecorded),
    notes: raw.notes || '',
    consultationFee: raw.consultationFee ?? 0,
    cancelReason: raw.cancelReason || '',
    cancelledAt: raw.cancelledAt ? new Date(raw.cancelledAt).toISOString() : undefined,
    cancelledBy: raw.cancelledBy ? String(raw.cancelledBy) : undefined,
    createdBy: raw.createdBy ? String(raw.createdBy) : undefined,
    updatedBy: raw.updatedBy ? String(raw.updatedBy) : undefined,
    createdAt: raw.createdAt ? new Date(raw.createdAt).toISOString() : undefined,
    updatedAt: raw.updatedAt ? new Date(raw.updatedAt).toISOString() : undefined,
  };
}

export const appointmentsApi = {
  /**
   * Fetches paginated, filtered appointments via NestJS.
   */
  async listAppointments(params: AppointmentQueryParams = {}): Promise<PaginatedAppointmentsResult> {
    const searchParams = new URLSearchParams();
    if (params.page !== undefined) searchParams.append('page', String(params.page));
    if (params.limit !== undefined) searchParams.append('limit', String(params.limit));
    if (params.status && params.status !== 'all') searchParams.append('status', params.status);
    if (params.date && params.date !== 'all') searchParams.append('date', params.date);
    if (params.dateFrom) searchParams.append('dateFrom', params.dateFrom);
    if (params.dateTo) searchParams.append('dateTo', params.dateTo);
    if (params.doctorId && params.doctorId !== 'all') searchParams.append('doctorId', params.doctorId);
    if (params.patientId) searchParams.append('patientId', params.patientId);
    if (params.departmentId && params.departmentId !== 'all') searchParams.append('departmentId', params.departmentId);
    if (params.appointmentType && params.appointmentType !== 'all') searchParams.append('appointmentType', params.appointmentType);
    if (params.search && params.search.trim()) searchParams.append('search', params.search.trim());

    const qs = searchParams.toString();
    const endpoint = `/appointments${qs ? `?${qs}` : ''}`;

    const res = await apiClient.get<any>(endpoint);
    const rawList = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
    const normalizedData = rawList.map(normalizeAppointment);

    return {
      data: normalizedData,
      pagination: {
        page: res?.pagination?.page ?? params.page ?? 1,
        limit: res?.pagination?.limit ?? params.limit ?? 20,
        total: res?.pagination?.total ?? normalizedData.length,
        totalPages: res?.pagination?.totalPages ?? 1,
      },
    };
  },

  /**
   * Retrieves single appointment by ID (ObjectId or customId).
   */
  async getAppointment(id: string): Promise<Appointment> {
    const res = await apiClient.get<any>(`/appointments/${encodeURIComponent(id)}`);
    return normalizeAppointment(res);
  },

  /**
   * Submits new appointment booking validated against doctor availability.
   */
  async createAppointment(payload: CreateAppointmentPayload): Promise<Appointment> {
    const res = await apiClient.post<any>('/appointments', payload);
    return normalizeAppointment(res);
  },

  /**
   * Updates or reschedules an existing appointment.
   */
  async updateAppointment(id: string, payload: UpdateAppointmentPayload): Promise<Appointment> {
    const res = await apiClient.patch<any>(`/appointments/${encodeURIComponent(id)}`, payload);
    return normalizeAppointment(res);
  },

  /**
   * Updates appointment lifecycle status with validation and audit logging.
   */
  async updateAppointmentStatus(id: string, payload: UpdateAppointmentStatusPayload): Promise<Appointment> {
    const res = await apiClient.patch<any>(`/appointments/${encodeURIComponent(id)}/status`, payload);
    return normalizeAppointment(res);
  },

  /**
   * Cancels an appointment with optional cancellation reason.
   */
  async cancelAppointment(id: string, cancelReason?: string): Promise<Appointment> {
    return this.updateAppointmentStatus(id, {
      status: 'Cancelled',
      cancelReason: cancelReason || 'Cancelled by user',
    });
  },

  /**
   * Deactivates / deletes an appointment (requires DELETE permission).
   */
  async deleteAppointment(id: string): Promise<{ success: boolean; message: string; appointment?: Appointment }> {
    const res = await apiClient.delete<any>(`/appointments/${encodeURIComponent(id)}`);
    return {
      success: res?.success ?? true,
      message: res?.message ?? 'Appointment cancelled and removed',
      appointment: res?.appointment ? normalizeAppointment(res.appointment) : undefined,
    };
  },

  /**
   * Fetches real doctor availability slots for a specific date (YYYY-MM-DD).
   * Backed by the DoctorAvailability table.
   */
  async getDoctorAvailableSlots(doctorIdOrCode: string, date: string): Promise<DoctorAvailabilitySlotsResponse> {
    const endpoint = `/doctors/${encodeURIComponent(doctorIdOrCode)}/availability/slots?date=${encodeURIComponent(date)}${browserTimeZoneParam()}`;
    return apiClient.get<DoctorAvailabilitySlotsResponse>(endpoint);
  },

  /**
   * Fetches doctor's full availability schedule configuration.
   */
  async getDoctorAvailability(doctorIdOrCode: string): Promise<DoctorAvailabilityConfig> {
    const endpoint = `/doctors/${encodeURIComponent(doctorIdOrCode)}/availability`;
    return apiClient.get<DoctorAvailabilityConfig>(endpoint);
  },

  /**
   * Sets or creates doctor availability schedule (doctor, hospital_admin, super_admin).
   */
  async setDoctorAvailability(
    doctorIdOrCode: string,
    payload: Partial<DoctorAvailabilityConfig>,
  ): Promise<DoctorAvailabilityConfig> {
    const endpoint = `/doctors/${encodeURIComponent(doctorIdOrCode)}/availability`;
    return apiClient.post<DoctorAvailabilityConfig>(endpoint, payload);
  },

  /**
   * Updates doctor availability schedule (doctor, hospital_admin, super_admin).
   */
  async updateDoctorAvailability(
    doctorIdOrCode: string,
    payload: Partial<DoctorAvailabilityConfig>,
  ): Promise<DoctorAvailabilityConfig> {
    const endpoint = `/doctors/${encodeURIComponent(doctorIdOrCode)}/availability`;
    return apiClient.patch<DoctorAvailabilityConfig>(endpoint, payload);
  },

  /**
   * Deactivates doctor availability.
   */
  async deactivateDoctorAvailability(doctorIdOrCode: string): Promise<DoctorAvailabilityConfig> {
    const endpoint = `/doctors/${encodeURIComponent(doctorIdOrCode)}/availability/deactivate`;
    return apiClient.patch<DoctorAvailabilityConfig>(endpoint, {});
  },
};

/**
 * The browser's IANA time zone as a query suffix, so the server decides which of today's
 * slots have already passed in the user's local time rather than the server's.
 */
function browserTimeZoneParam(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz ? `&tz=${encodeURIComponent(tz)}` : '';
  } catch {
    return '';
  }
}
