import { apiClient, apiRequest } from './apiClient';
import { OperationTheatre, OperationTheatreSlot } from '../types/hms';

export interface OTListResponse {
  otSchedule: OperationTheatre[];
  total: number;
}

export interface OTStatsResponse {
  total: number;
  scheduled: number;
  inPreparation: number;
  inProgress: number;
  completed: number;
  cancelled: number;
}

export const otApi = {
  async listSchedule(params?: { status?: string; search?: string; date?: string }): Promise<OperationTheatre[]> {
    const res = await apiRequest<OTListResponse>(() =>
      apiClient.get('/api/operation-theatre', { params })
    );
    return res.otSchedule || [];
  },

  async getStats(): Promise<OTStatsResponse> {
    return apiRequest<OTStatsResponse>(() => apiClient.get('/api/operation-theatre/stats'));
  },

  async getById(id: string): Promise<OperationTheatre> {
    return apiRequest<OperationTheatre>(() => apiClient.get(`/api/operation-theatre/${encodeURIComponent(id)}`));
  },

  async createSlot(payload: any): Promise<OperationTheatre> {
    return apiRequest<OperationTheatre>(() => apiClient.post('/api/operation-theatre', payload));
  },

  async updateSlot(id: string, payload: any): Promise<OperationTheatre> {
    return apiRequest<OperationTheatre>(() => apiClient.patch(`/api/operation-theatre/${encodeURIComponent(id)}`, payload));
  },

  async updateStatus(id: string, status: OperationTheatre['status'], surgicalNotes?: string): Promise<OperationTheatre> {
    return apiRequest<OperationTheatre>(() =>
      apiClient.patch(`/api/operation-theatre/${encodeURIComponent(id)}/status`, { status, surgicalNotes })
    );
  },

  async updateChecklist(id: string, checklist: { preOpChecklistComplete?: boolean; pacClearance?: boolean }): Promise<OperationTheatre> {
    return apiRequest<OperationTheatre>(() =>
      apiClient.patch(`/api/operation-theatre/${encodeURIComponent(id)}/checklist`, checklist)
    );
  },

  async deleteSlot(id: string): Promise<any> {
    return apiRequest<any>(() => apiClient.delete(`/api/operation-theatre/${encodeURIComponent(id)}`));
  },
};

