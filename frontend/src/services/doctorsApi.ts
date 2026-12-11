/**
 * Real Doctor & Doctor Availability API Service for Inbox Health HMS.
 * Grounded strictly in NestJS DoctorsController (/api/doctors)
 * and DoctorAvailabilityController (/api/doctors/:doctorId/availability).
 * Communicates with the backend REST endpoints (PostgreSQL).
 */

import { apiClient, apiRequest, ApiError } from './apiClient';
import { Doctor } from '../types/hms';

export interface DoctorQueryParams {
  department?: string;
  isAvailable?: boolean;
  isBlocked?: boolean;
  search?: string;
  limit?: number;
  skip?: number;
}

export interface DoctorListResponse {
  doctors: Doctor[];
  total: number;
}

export interface CreateDoctorPayload {
  customId: string;
  name: string;
  title?: string;
  specialization: string;
  specialty?: string;
  qualification: string;
  qualifications?: string;
  department: string;
  departmentId?: string;
  hospitalId?: string;
  userId?: string;
  experienceYears?: number;
  consultationFee?: number;
  email: string;
  phone: string;
  isAvailable?: boolean;
  avatar?: string;
  roomNumber?: string;
  scheduleDays?: string[];
  workingHours?: string;
  opdTimings?: string;
  opdDays?: string[];
  licenseNumber?: string;
  status?: string;
  rating?: number;
  totalConsultations?: number;
  isBlocked?: boolean;
  blockReason?: string;
}

export type UpdateDoctorPayload = Partial<
  Omit<CreateDoctorPayload, 'customId' | 'hospitalId' | 'userId'>
>;

export interface DoctorSlot {
  startTime: string;
  endTime: string;
  time: string;
  isBooked: boolean;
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
  configured?: boolean;
  message?: string;
}

/**
 * Normalizes backend doctor document to ensure compatibility with frontend components.
 */
export function normalizeDoctor(raw: any): Doctor {
  if (!raw) return raw;
  const canonicalId = raw.customId || raw._id || raw.id || '';

  return {
    ...raw,
    id: canonicalId,
    _id: raw._id || canonicalId,
    customId: raw.customId || canonicalId,
    name: raw.name || '',
    title: raw.title || 'Consultant Specialist',
    specialization: raw.specialization || raw.specialty || '',
    specialty: raw.specialty || raw.specialization || '',
    qualification: raw.qualification || raw.qualifications || 'MD, MBBS',
    qualifications: raw.qualifications || raw.qualification || 'MD, MBBS',
    department: raw.department || 'General Medicine',
    departmentId: raw.departmentId ? String(raw.departmentId) : undefined,
    hospitalId: raw.hospitalId ? String(raw.hospitalId) : undefined,
    userId: raw.userId ? String(raw.userId) : undefined,
    experienceYears: raw.experienceYears !== undefined ? Number(raw.experienceYears) : 0,
    consultationFee: raw.consultationFee !== undefined ? Number(raw.consultationFee) : 0,
    email: raw.email || '',
    phone: raw.phone || '',
    isAvailable: raw.isAvailable !== false,
    avatar: raw.avatar || '',
    roomNumber: raw.roomNumber || '',
    rating: raw.rating !== undefined ? Number(raw.rating) : 5.0,
    totalConsultations: raw.totalConsultations !== undefined ? Number(raw.totalConsultations) : 0,
    scheduleDays: Array.isArray(raw.scheduleDays)
      ? raw.scheduleDays
      : typeof raw.scheduleDays === 'string'
      ? raw.scheduleDays.split(',').map((s: string) => s.trim()).filter(Boolean)
      : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    workingHours: raw.workingHours || '09:00 AM - 05:00 PM',
    opdTimings: raw.opdTimings || '10:00 AM - 01:00 PM',
    opdDays: Array.isArray(raw.opdDays)
      ? raw.opdDays
      : typeof raw.opdDays === 'string'
      ? raw.opdDays.split(',').map((s: string) => s.trim()).filter(Boolean)
      : ['Monday', 'Wednesday', 'Friday'],
    isBlocked: Boolean(raw.isBlocked),
    blockReason: raw.blockReason || '',
    licenseNumber: raw.licenseNumber || '',
    status: raw.status || 'Active',
    isActive: raw.isActive !== false,
    createdAt: raw.createdAt ? new Date(raw.createdAt).toISOString() : undefined,
    updatedAt: raw.updatedAt ? new Date(raw.updatedAt).toISOString() : undefined,
  };
}

export const doctorsApi = {
  /**
   * Fetches doctors list with optional filters.
   */
  async listDoctors(params: DoctorQueryParams = {}): Promise<DoctorListResponse> {
    const searchParams = new URLSearchParams();
    if (params.department && params.department !== 'all') {
      searchParams.append('department', params.department);
    }
    if (params.isAvailable !== undefined) {
      searchParams.append('isAvailable', String(params.isAvailable));
    }
    if (params.isBlocked !== undefined) {
      searchParams.append('isBlocked', String(params.isBlocked));
    }
    if (params.search && params.search.trim()) {
      searchParams.append('search', params.search.trim());
    }
    if (params.limit !== undefined) {
      searchParams.append('limit', String(params.limit));
    }
    if (params.skip !== undefined) {
      searchParams.append('skip', String(params.skip));
    }

    const qs = searchParams.toString();
    const endpoint = `/doctors${qs ? `?${qs}` : ''}`;

    const res = await apiClient.get<any>(endpoint);
    const rawList = Array.isArray(res?.doctors)
      ? res.doctors
      : Array.isArray(res?.data)
      ? res.data
      : Array.isArray(res)
      ? res
      : [];

    const normalizedDoctors = rawList.map(normalizeDoctor);
    const total = typeof res?.total === 'number' ? res.total : normalizedDoctors.length;

    return {
      doctors: normalizedDoctors,
      total,
    };
  },

  /**
   * Retrieves single doctor by ID (ObjectId or customId).
   */
  async getDoctor(id: string): Promise<Doctor> {
    const res = await apiClient.get<any>(`/doctors/${encodeURIComponent(id)}`);
    return normalizeDoctor(res);
  },

  /**
   * Submits a new doctor profile validated by the backend.
   */
  async createDoctor(payload: CreateDoctorPayload): Promise<Doctor> {
    const res = await apiClient.post<any>('/doctors', payload);
    return normalizeDoctor(res);
  },

  /**
   * Updates an existing doctor profile.
   */
  async updateDoctor(id: string, payload: UpdateDoctorPayload): Promise<Doctor> {
    const res = await apiClient.patch<any>(`/doctors/${encodeURIComponent(id)}`, payload);
    return normalizeDoctor(res);
  },

  /**
   * Blocks or unblocks a doctor's booking ability.
   */
  async blockDoctor(id: string, isBlocked: boolean, blockReason?: string): Promise<Doctor> {
    const res = await apiClient.patch<any>(`/doctors/${encodeURIComponent(id)}/block`, {
      isBlocked,
      blockReason: blockReason || '',
    });
    return normalizeDoctor(res);
  },

  /**
   * Safely deactivates / archives a doctor profile.
   */
  async deleteDoctor(
    id: string,
  ): Promise<{ success: boolean; message: string; doctor?: Doctor }> {
    const res = await apiClient.delete<any>(`/doctors/${encodeURIComponent(id)}`);
    return {
      success: res?.success ?? true,
      message: res?.message ?? 'Doctor profile deactivated and archived',
      doctor: res?.doctor ? normalizeDoctor(res.doctor) : undefined,
    };
  },

  /**
   * Retrieves full doctor availability schedule configuration.
   */
  async getDoctorAvailability(doctorIdOrCode: string): Promise<DoctorAvailabilityConfig> {
    const endpoint = `/doctors/${encodeURIComponent(doctorIdOrCode)}/availability`;
    return apiClient.get<DoctorAvailabilityConfig>(endpoint);
  },

  /**
   * Fetches real doctor availability slots for a specific date (YYYY-MM-DD).
   */
  async getDoctorAvailableSlots(
    doctorIdOrCode: string,
    date: string,
  ): Promise<DoctorAvailabilitySlotsResponse> {
    const endpoint = `/doctors/${encodeURIComponent(doctorIdOrCode)}/availability/slots?date=${encodeURIComponent(date)}${browserTimeZoneParam()}`;
    return apiClient.get<DoctorAvailabilitySlotsResponse>(endpoint);
  },

  /**
   * Sets or creates doctor availability schedule (Super Admin, Hospital Admin, or Doctor).
   */
  async setDoctorAvailability(
    doctorIdOrCode: string,
    payload: Partial<DoctorAvailabilityConfig>,
  ): Promise<DoctorAvailabilityConfig> {
    const endpoint = `/doctors/${encodeURIComponent(doctorIdOrCode)}/availability`;
    return apiClient.post<DoctorAvailabilityConfig>(endpoint, payload);
  },

  /**
   * Updates doctor availability schedule (Super Admin, Hospital Admin, or Doctor).
   */
  async updateDoctorAvailability(
    doctorIdOrCode: string,
    payload: Partial<DoctorAvailabilityConfig>,
  ): Promise<DoctorAvailabilityConfig> {
    const endpoint = `/doctors/${encodeURIComponent(doctorIdOrCode)}/availability`;
    return apiClient.patch<DoctorAvailabilityConfig>(endpoint, payload);
  },

  /**
   * Deactivates doctor availability schedule.
   */
  async deactivateDoctorAvailability(
    doctorIdOrCode: string,
  ): Promise<DoctorAvailabilityConfig> {
    const endpoint = `/doctors/${encodeURIComponent(doctorIdOrCode)}/availability/deactivate`;
    return apiClient.patch<DoctorAvailabilityConfig>(endpoint, {});
  },

  /**
   * Deletes doctor availability schedule (Super Admin, Hospital Admin only).
   */
  async deleteDoctorAvailability(
    doctorIdOrCode: string,
  ): Promise<{ success: boolean; message: string }> {
    const endpoint = `/doctors/${encodeURIComponent(doctorIdOrCode)}/availability`;
    return apiClient.delete<{ success: boolean; message: string }>(endpoint);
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
