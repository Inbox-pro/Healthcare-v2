/**
 * Real Patient API Service for Inbox Health HMS.
 * Grounded strictly in NestJS PatientsController (/api/patients).
 * Communicates with the backend REST endpoints (PostgreSQL).
 */

import { apiClient, apiRequest, ApiError } from './apiClient';
import { Patient, PatientStatus } from '../types/hms';

export interface PatientQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  gender?: string;
  bloodGroup?: string;
  department?: string;
  customId?: string;
  patientId?: string;
}

export interface PaginationMetadata {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedPatientsResult {
  data: Patient[];
  pagination: PaginationMetadata;
}

export interface CreatePatientPayload {
  customId?: string;
  hospitalId?: string;
  userId?: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone: string;
  dateOfBirth: string;
  age?: number;
  gender: 'Male' | 'Female' | 'Other';
  bloodGroup: 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';
  address: string;
  city?: string;
  emergencyContact: {
    name: string;
    relationship?: string;
    relation?: string;
    phone: string;
  };
  allergies?: string[];
  chronicConditions?: string[];
  insurance?: {
    provider?: string;
    policyNumber?: string;
    validUntil?: string;
    validTill?: string;
    coverageAmount?: number;
  };
  insuranceProvider?: string;
  insurancePolicyNumber?: string;
  departmentId?: string;
  assignedDoctorId?: string;
  assignedDoctorName?: string;
  status?: PatientStatus;
  isActive?: boolean;
  createPortalAccount?: boolean;
  password?: string;
  portalPassword?: string;
}

export type UpdatePatientPayload = Partial<CreatePatientPayload>;

/**
 * Normalizes backend patient document to ensure both `id` and `customId` are accessible.
 */
/** YYYY-MM-DD for a date value, or '' when it is missing or not a valid date (never throws). */
function toIsoDay(value: unknown): string {
  if (value === null || value === undefined || value === '') return '';
  const d = value instanceof Date ? value : new Date(value as string | number);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
}

export function normalizePatient(raw: any): Patient {
  if (!raw) return raw;
  const id = raw.customId || raw._id || raw.id;
  return {
    ...raw,
    id,
    customId: raw.customId || id,
    _id: raw._id || id,
    firstName: raw.firstName || '',
    lastName: raw.lastName || '',
    age: raw.age ?? 0,
    gender: raw.gender || 'Male',
    dateOfBirth: raw.dateOfBirth || '',
    bloodGroup: raw.bloodGroup || 'O+',
    phone: raw.phone || '',
    email: raw.email || '',
    address: raw.address || '',
    city: raw.city || 'New York',
    emergencyContact: raw.emergencyContact || {
      name: 'Emergency Contact',
      relationship: 'Family',
      relation: 'Family',
      phone: raw.phone || '',
    },
    allergies: Array.isArray(raw.allergies) ? raw.allergies : ['None'],
    chronicConditions: Array.isArray(raw.chronicConditions) ? raw.chronicConditions : [],
    insurance: raw.insurance || {},
    insuranceProvider: raw.insuranceProvider || raw.insurance?.provider || '',
    insurancePolicyNumber: raw.insurancePolicyNumber || raw.insurance?.policyNumber || '',
    registeredDate: toIsoDay(raw.registeredDate) || toIsoDay(raw.createdAt) || new Date().toISOString().slice(0, 10),
    status: raw.status || 'Active',
    totalVisits: raw.totalVisits || 0,
    outstandingBalance: raw.outstandingBalance || 0,
    isActive: raw.isActive !== false,
  };
}

export const patientsApi = {
  /**
   * Fetches paginated list of patients with optional query filters and search.
   * GET /api/patients
   */
  async listPatients(params: PatientQueryParams = {}): Promise<PaginatedPatientsResult> {
    const query = new URLSearchParams();
    if (params.page !== undefined) query.set('page', String(params.page));
    if (params.limit !== undefined) query.set('limit', String(params.limit));
    if (params.search && params.search.trim()) query.set('search', params.search.trim());
    if (params.status && params.status !== 'all') query.set('status', params.status);
    if (params.gender && params.gender !== 'all') query.set('gender', params.gender);
    if (params.bloodGroup && params.bloodGroup !== 'all') query.set('bloodGroup', params.bloodGroup);
    if (params.department) query.set('department', params.department);
    if (params.customId) query.set('customId', params.customId);
    if (params.patientId) query.set('patientId', params.patientId);

    const queryString = query.toString();
    const endpoint = queryString ? `/api/patients?${queryString}` : '/api/patients';

    const response = await apiRequest<{
      data: any[];
      pagination: PaginationMetadata;
    }>(endpoint, {
      method: 'GET',
    });

    return {
      data: (response.data || []).map(normalizePatient),
      pagination: response.pagination || {
        page: params.page || 1,
        limit: params.limit || 20,
        total: (response.data || []).length,
        totalPages: 1,
      },
    };
  },

  /**
   * Retrieves single patient by ObjectId or customId.
   * GET /api/patients/:id
   */
  async getPatientById(id: string): Promise<Patient> {
    if (!id) {
      throw new ApiError('Patient identifier is required', 400);
    }
    const raw = await apiRequest<any>(`/api/patients/${encodeURIComponent(id)}`, {
      method: 'GET',
    });
    return normalizePatient(raw);
  },

  /**
   * Registers a new patient.
   * POST /api/patients
   */
  async createPatient(payload: CreatePatientPayload): Promise<Patient> {
    const raw = await apiRequest<any>('/api/patients', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return normalizePatient(raw);
  },

  /**
   * Updates an existing patient demographic / contact fields.
   * PATCH /api/patients/:id
   */
  async updatePatient(id: string, updates: UpdatePatientPayload): Promise<Patient> {
    if (!id) {
      throw new ApiError('Patient identifier is required for update', 400);
    }
    // Prevent modifying customId or _id to preserve backend immutability invariant
    const { customId: _customId, _id: _mongoId, ...safePayload } = updates as any;

    const raw = await apiRequest<any>(`/api/patients/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(safePayload),
    });
    return normalizePatient(raw);
  },

  /**
   * Transitions patient clinical status (Active, Inpatient, Discharged, Critical).
   * PATCH /api/patients/:id/status
   */
  async updatePatientStatus(id: string, status: PatientStatus): Promise<Patient> {
    if (!id) {
      throw new ApiError('Patient identifier is required', 400);
    }
    const raw = await apiRequest<any>(`/api/patients/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    return normalizePatient(raw);
  },

  /**
   * Safely deactivates and archives a patient without hard deletion.
   * DELETE /api/patients/:id
   */
  async deletePatient(id: string): Promise<{ success: boolean; message: string; patient: Patient }> {
    if (!id) {
      throw new ApiError('Patient identifier is required', 400);
    }
    const response = await apiRequest<{ success: boolean; message: string; patient: any }>(
      `/api/patients/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
      },
    );
    return {
      success: response.success,
      message: response.message,
      patient: normalizePatient(response.patient),
    };
  },

  /**
   * Provisions a real patient portal login account with secure credentials.
   * POST /api/patients/:id/portal-account
   */
  async createPortalAccount(
    id: string,
    password?: string,
  ): Promise<{
    success: boolean;
    message: string;
    patientId: string;
    email: string;
    temporaryPassword?: string;
  }> {
    if (!id) {
      throw new ApiError('Patient identifier is required', 400);
    }
    return apiRequest<{
      success: boolean;
      message: string;
      patientId: string;
      email: string;
      temporaryPassword?: string;
    }>(`/api/patients/${encodeURIComponent(id)}/portal-account`, {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
  },
};
