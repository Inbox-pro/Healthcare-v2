import { apiClient, apiRequest } from './apiClient';
import { AuditLogItem } from '../types/hms';

export interface AuditQueryParams {
  module?: string;
  action?: string;
  userId?: string;
  userRole?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
  limit?: number;
  skip?: number;
}

export const auditApi = {
  async getLogs(params?: AuditQueryParams): Promise<{ logs: AuditLogItem[]; total: number }> {
    const query = new URLSearchParams();
    if (params?.module) query.append('module', params.module);
    if (params?.action) query.append('action', params.action);
    if (params?.userId) query.append('userId', params.userId);
    if (params?.userRole) query.append('userRole', params.userRole);
    if (params?.search) query.append('search', params.search);
    if (params?.startDate) query.append('startDate', params.startDate);
    if (params?.endDate) query.append('endDate', params.endDate);
    if (params?.limit) query.append('limit', String(params.limit));
    if (params?.skip) query.append('skip', String(params.skip));

    const qs = query.toString();
    const endpoint = `/api/audit-logs${qs ? `?${qs}` : ''}`;
    return apiRequest<{ logs: AuditLogItem[]; total: number }>(() => apiClient.get(endpoint));
  },

  async getStats(): Promise<{ total: number; byModule: Record<string, number> }> {
    return apiRequest<any>(() => apiClient.get('/api/audit-logs/stats'));
  },
};

