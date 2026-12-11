import { apiClient, apiRequest } from './apiClient';
import { HospitalDocument } from '../types/hms';

export interface DocumentListResponse {
  documents: HospitalDocument[];
  total: number;
}

export const documentsApi = {
  async listDocuments(params?: { patientId?: string; category?: string; search?: string }): Promise<HospitalDocument[]> {
    const res = await apiRequest<DocumentListResponse>(() =>
      apiClient.get('/api/documents', { params })
    );
    return res.documents || [];
  },

  async getById(id: string): Promise<HospitalDocument> {
    return apiRequest<HospitalDocument>(() => apiClient.get(`/api/documents/${encodeURIComponent(id)}`));
  },

  async upload(payload: Partial<HospitalDocument>): Promise<HospitalDocument> {
    // Send only the fields the API accepts: client-side ids and timestamps are rejected.
    const { title, category, patientId, patientName, fileSize, fileType } = payload as any;
    const body = Object.fromEntries(
      Object.entries({ title, category, patientId, patientName, fileSize, fileType }).filter(([, v]) => v !== undefined),
    );
    return apiRequest<HospitalDocument>(() => apiClient.post('/api/documents', body));
  },

  async delete(id: string): Promise<any> {
    return apiRequest<any>(() => apiClient.delete(`/api/documents/${encodeURIComponent(id)}`));
  },
};

