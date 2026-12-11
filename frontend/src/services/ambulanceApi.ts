import { apiClient, apiRequest } from './apiClient';
import { Ambulance } from '../types/hms';

export interface AmbulanceListResponse {
  ambulances: Ambulance[];
  total: number;
}

export interface AmbulanceStats {
  total: number;
  available: number;
  onTrip: number;
  emergencyDispatched: number;
  maintenance: number;
}

export interface DispatchAmbulancePayload {
  destination: string;
  patientName?: string;
  emergencyId?: string;
  notes?: string;
}

export const ambulanceApi = {
  async listAmbulances(params?: { status?: string; search?: string }): Promise<Ambulance[]> {
    const res = await apiRequest<AmbulanceListResponse>(() =>
      apiClient.get('/api/ambulances', { params })
    );
    return res.ambulances || [];
  },

  async getStats(): Promise<AmbulanceStats> {
    return apiRequest<AmbulanceStats>(() => apiClient.get('/api/ambulances/stats'));
  },

  async getById(id: string): Promise<Ambulance> {
    return apiRequest<Ambulance>(() => apiClient.get(`/api/ambulances/${encodeURIComponent(id)}`));
  },

  async create(payload: Partial<Ambulance>): Promise<Ambulance> {
    return apiRequest<Ambulance>(() => apiClient.post('/api/ambulances', payload));
  },

  async update(id: string, payload: Partial<Ambulance>): Promise<Ambulance> {
    return apiRequest<Ambulance>(() => apiClient.patch(`/api/ambulances/${encodeURIComponent(id)}`, payload));
  },

  async updateStatus(id: string, status: Ambulance['status'], location?: string): Promise<Ambulance> {
    return apiRequest<Ambulance>(() =>
      apiClient.patch(`/api/ambulances/${encodeURIComponent(id)}/status`, { status, location })
    );
  },

  async dispatch(id: string, payload: DispatchAmbulancePayload): Promise<any> {
    return apiRequest<any>(() => apiClient.post(`/api/ambulances/${encodeURIComponent(id)}/dispatch`, payload));
  },

  async delete(id: string): Promise<any> {
    return apiRequest<any>(() => apiClient.delete(`/api/ambulances/${encodeURIComponent(id)}`));
  },
};

