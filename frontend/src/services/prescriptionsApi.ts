/**
 * Real PostgreSQL-backed Prescription API Service.
 * Grounded in NestJS PrescriptionsController (/api/prescriptions)
 * and MedicationsController (/api/medications).
 */

import { apiRequest } from './apiClient';
import { Prescription, Medicine } from '../types/hms';

export interface PrescriptionQueryParams {
  status?: string;
  search?: string;
  patientId?: string;
  doctorId?: string;
  consultationId?: string;
  date?: string;
  page?: number;
  limit?: number;
}

export interface PrescriptionListResponse {
  data: Prescription[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface PrescriptionItemPayload {
  medicineId?: string;
  medicineName: string;
  dosage: string;
  frequency: string;
  duration: string;
  route?: string;
  instructions?: string;
  quantity?: number;
}

export interface CreatePrescriptionPayload {
  patientId: string;
  doctorId?: string;
  consultationId?: string;
  appointmentId?: string;
  hospitalId?: string;
  date: string;
  diagnosis: string;
  notes?: string;
  status?: 'Draft' | 'Issued' | 'Active';
  medicines: PrescriptionItemPayload[];
}

export interface UpdatePrescriptionPayload {
  diagnosis?: string;
  notes?: string;
  status?: 'Draft' | 'Issued' | 'Active';
  medicines?: PrescriptionItemPayload[];
}

export interface MedicationListResponse {
  data: Medicine[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export const prescriptionsApi = {
  /**
   * List prescriptions with server-side filters and role-based privacy isolation.
   */
  async listPrescriptions(params?: PrescriptionQueryParams): Promise<PrescriptionListResponse> {
    const q = new URLSearchParams();
    if (params?.status && params.status !== 'all') q.set('status', params.status);
    if (params?.search) q.set('search', params.search);
    if (params?.patientId) q.set('patientId', params.patientId);
    if (params?.doctorId) q.set('doctorId', params.doctorId);
    if (params?.consultationId) q.set('consultationId', params.consultationId);
    if (params?.date) q.set('date', params.date);
    if (params?.page) q.set('page', String(params.page));
    if (params?.limit) q.set('limit', String(params.limit));

    const qs = q.toString();
    return apiRequest<PrescriptionListResponse>(`/prescriptions${qs ? `?${qs}` : ''}`);
  },

  /**
   * Retrieve a single prescription by UUID or customId.
   */
  async getPrescription(id: string): Promise<Prescription> {
    return apiRequest<Prescription>(`/prescriptions/${encodeURIComponent(id)}`);
  },

  /**
   * Create a new prescription in PostgreSQL.
   */
  async createPrescription(payload: CreatePrescriptionPayload): Promise<Prescription> {
    return apiRequest<Prescription>('/prescriptions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  /**
   * Update draft prescription.
   */
  async updatePrescription(id: string, payload: UpdatePrescriptionPayload): Promise<Prescription> {
    return apiRequest<Prescription>(`/prescriptions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  /**
   * Transition draft prescription to Issued.
   */
  async issuePrescription(id: string): Promise<Prescription> {
    return apiRequest<Prescription>(`/prescriptions/${encodeURIComponent(id)}/issue`, {
      method: 'POST',
    });
  },

  /**
   * Cancel prescription with clinical reason.
   */
  async cancelPrescription(id: string, reason?: string): Promise<Prescription> {
    return apiRequest<Prescription>(`/prescriptions/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  /**
   * Search medication formulary from PostgreSQL.
   */
  async searchMedications(query?: { search?: string; category?: string }): Promise<MedicationListResponse> {
    const q = new URLSearchParams();
    if (query?.search) q.set('search', query.search);
    if (query?.category && query.category !== 'all') q.set('category', query.category);
    const qs = q.toString();
    return apiRequest<MedicationListResponse>(`/medications${qs ? `?${qs}` : ''}`);
  },
};

