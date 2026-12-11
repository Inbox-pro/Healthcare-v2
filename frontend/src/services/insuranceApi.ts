import { apiClient, apiRequest } from './apiClient';
import { InsuranceClaim, ClaimStatus } from '../types/hms';

export interface ClaimsListResponse {
  claims: InsuranceClaim[];
  total: number;
}

export interface ClaimStatsResponse {
  totalClaims: number;
  totalClaimedAmount: number;
  totalApprovedAmount: number;
  submittedCount: number;
  underReviewCount: number;
  approvedCount: number;
  settledCount: number;
  rejectedCount: number;
}

export const insuranceApi = {
  async listClaims(params?: {
    status?: string;
    patientId?: string;
    search?: string;
    company?: string;
  }): Promise<InsuranceClaim[]> {
    const res = await apiRequest<ClaimsListResponse>(() =>
      apiClient.get('/api/insurance/claims', { params })
    );
    return res.claims || [];
  },

  async getStats(): Promise<ClaimStatsResponse> {
    return apiRequest<ClaimStatsResponse>(() =>
      apiClient.get('/api/insurance/claims/stats')
    );
  },

  async getById(id: string): Promise<InsuranceClaim> {
    return apiRequest<InsuranceClaim>(() =>
      apiClient.get(`/api/insurance/claims/${encodeURIComponent(id)}`)
    );
  },

  async create(payload: Partial<InsuranceClaim>): Promise<InsuranceClaim> {
    return apiRequest<InsuranceClaim>(() =>
      apiClient.post('/api/insurance/claims', payload)
    );
  },

  async updateStatus(
    id: string,
    status: ClaimStatus,
    approvedAmount?: number,
    tpaRemarks?: string
  ): Promise<InsuranceClaim> {
    return apiRequest<InsuranceClaim>(() =>
      apiClient.patch(`/api/insurance/claims/${encodeURIComponent(id)}/status`, {
        status,
        approvedAmount,
        tpaRemarks,
      })
    );
  },

  async update(id: string, payload: Partial<InsuranceClaim>): Promise<InsuranceClaim> {
    return apiRequest<InsuranceClaim>(() =>
      apiClient.patch(`/api/insurance/claims/${encodeURIComponent(id)}`, payload)
    );
  },

  async delete(id: string): Promise<any> {
    return apiRequest<any>(() => apiClient.delete(`/api/insurance/claims/${encodeURIComponent(id)}`));
  },
};

