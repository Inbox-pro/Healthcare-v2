import { apiClient, apiRequest } from './apiClient';
import { EmergencyCase } from '../types/hms';

export interface EmergencyQueryParams {
  status?: string;
  triagePriority?: string;
  patientId?: string;
  limit?: number;
  skip?: number;
  search?: string;
}

export interface CreateEmergencyPayload {
  patientName: string;
  patientId?: string;
  age: number;
  gender?: 'Male' | 'Female' | 'Other';
  triagePriority?: 'Critical' | 'High' | 'Medium' | 'Low';
  chiefComplaint: string;
  vitals?: {
    bp?: string;
    pulse?: number;
    spo2?: number;
    temp?: number;
    hr?: number;
    rr?: number;
  };
  assignedDoctorId?: string;
  assignedDoctorName?: string;
  arrivalMode?: string;
  status?: string;
}

export interface TransferEmergencyPayload {
  destination: string;
  wardType?: string;
  bedId?: string;
  notes?: string;
}

export const emergencyApi = {
  async listCases(params?: EmergencyQueryParams): Promise<{ cases: EmergencyCase[]; total: number }> {
    const query = new URLSearchParams();
    if (params?.status) query.append('status', params.status);
    if (params?.triagePriority) query.append('triagePriority', params.triagePriority);
    if (params?.patientId) query.append('patientId', params.patientId);
    if (params?.limit) query.append('limit', String(params.limit));
    if (params?.skip) query.append('skip', String(params.skip));
    if (params?.search) query.append('search', params.search);

    const qs = query.toString();
    const endpoint = `/api/emergency/cases${qs ? `?${qs}` : ''}`;
    return apiRequest<{ cases: EmergencyCase[]; total: number }>(() => apiClient.get(endpoint));
  },

  async getCaseById(id: string): Promise<EmergencyCase> {
    return apiRequest<EmergencyCase>(() => apiClient.get(`/api/emergency/cases/${encodeURIComponent(id)}`));
  },

  async createCase(payload: CreateEmergencyPayload): Promise<EmergencyCase> {
    return apiRequest<EmergencyCase>(() => apiClient.post('/api/emergency/cases', payload));
  },

  async updateStatus(id: string, status: string): Promise<EmergencyCase> {
    return apiRequest<EmergencyCase>(() => apiClient.patch(`/api/emergency/cases/${encodeURIComponent(id)}/status`, { status }));
  },

  async updateTriage(
    id: string,
    payload: { triagePriority?: string; vitals?: any; status?: string }
  ): Promise<EmergencyCase> {
    return apiRequest<EmergencyCase>(() => apiClient.patch(`/api/emergency/cases/${encodeURIComponent(id)}/triage`, payload));
  },

  async transferCase(id: string, payload: TransferEmergencyPayload): Promise<EmergencyCase> {
    return apiRequest<EmergencyCase>(() => apiClient.post(`/api/emergency/cases/${encodeURIComponent(id)}/transfer`, payload));
  },

  async getStats(): Promise<{
    total: number;
    triage: number;
    critical: number;
    admitted: number;
    transferred: number;
  }> {
    return apiRequest<any>(() => apiClient.get('/api/emergency/stats'));
  },
};

