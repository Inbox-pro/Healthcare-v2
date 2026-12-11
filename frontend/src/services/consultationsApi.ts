/**
 * PostgreSQL-backed Consultations API Service.
 * Grounded in NestJS ConsultationsController (/api/consultations).
 */

import { apiRequest } from './apiClient';
import { ConsultationNote } from '../types/hms';

export interface ConsultationQueryParams {
  search?: string;
  patientId?: string;
  doctorId?: string;
  department?: string;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  limit?: number;
}

export interface ConsultationListResponse {
  data: ConsultationNote[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface ConsultationMedicineItem {
  medicineId?: string;
  medicineName: string;
  dosage: string;
  frequency: string;
  duration: string;
  route?: string;
  instructions?: string;
  quantity?: number;
}

export interface ConsultationLabInvestigation {
  testId?: string;
  testName: string;
  category?: string;
  priority?: string;
  clinicalNotes?: string;
}

export interface ConsultationRadiologyInvestigation {
  testId?: string;
  testName: string;
  modality?: string;
  bodyPart?: string;
  priority?: string;
  clinicalIndication?: string;
}

export interface CreateConsultationPayload {
  patientId: string;
  doctorId?: string;
  appointmentId?: string;
  hospitalId?: string;
  department?: string;
  date: string;
  chiefComplaint: string;
  historyOfPresentIllness?: string;
  clinicalNotes?: string;
  assessment?: string;
  diagnosis: string;
  icd10Code?: string;
  treatmentPlan?: string;
  followUpDate?: string;
  followUpDays?: number;
  status?: string;
  medicines?: ConsultationMedicineItem[];
  labInvestigations?: ConsultationLabInvestigation[];
  radiologyInvestigations?: ConsultationRadiologyInvestigation[];
}

export interface UpdateConsultationPayload {
  chiefComplaint?: string;
  historyOfPresentIllness?: string;
  assessment?: string;
  diagnosis?: string;
  icd10Code?: string;
  treatmentPlan?: string;
  followUpDays?: number;
  status?: string;
}

export const consultationsApi = {
  async listConsultations(params?: ConsultationQueryParams): Promise<ConsultationListResponse> {
    const q = new URLSearchParams();
    if (params?.search) q.set('search', params.search);
    if (params?.patientId) q.set('patientId', params.patientId);
    if (params?.doctorId) q.set('doctorId', params.doctorId);
    if (params?.department) q.set('department', params.department);
    if (params?.status) q.set('status', params.status);
    if (params?.dateFrom) q.set('dateFrom', params.dateFrom);
    if (params?.dateTo) q.set('dateTo', params.dateTo);
    if (params?.page) q.set('page', String(params.page));
    if (params?.limit) q.set('limit', String(params.limit));

    const qs = q.toString();
    const endpoint = `/consultations${qs ? `?${qs}` : ''}`;
    return apiRequest<ConsultationListResponse>(endpoint);
  },

  async getConsultationById(id: string): Promise<ConsultationNote> {
    return apiRequest<ConsultationNote>(`/consultations/${encodeURIComponent(id)}`);
  },

  async createConsultation(payload: CreateConsultationPayload): Promise<any> {
    return apiRequest<any>('/consultations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async finalizeConsultation(payload: CreateConsultationPayload): Promise<any> {
    return apiRequest<any>('/consultations/finalize', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateConsultation(id: string, payload: UpdateConsultationPayload): Promise<any> {
    return apiRequest<any>(`/consultations/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async updateConsultationStatus(id: string, status: string, notes?: string): Promise<any> {
    return apiRequest<any>(`/consultations/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, notes }),
    });
  },

  async deleteConsultation(id: string): Promise<any> {
    return apiRequest<any>(`/consultations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
};
