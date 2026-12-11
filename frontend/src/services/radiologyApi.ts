import { apiClient, apiRequest } from './apiClient';
import { RadiologyOrder } from '../types/hms';

export interface RadiologyQueryParams {
  search?: string;
  patientId?: string;
  doctorId?: string;
  status?: string;
  modality?: string;
  limit?: number;
  skip?: number;
}

export interface CreateImagingOrderPayload {
  patientId: string;
  doctorId?: string;
  appointmentId?: string;
  consultationId?: string;
  modality?: string;
  bodyPart?: string;
  priority?: 'Routine' | 'Urgent' | 'STAT';
  clinicalIndication?: string;
  clinicalNotes?: string;
  tests?: Array<{
    testId?: string;
    testName: string;
    testCode?: string;
    modality?: string;
    bodyPart?: string;
    price?: number;
  }>;
}

export interface CreateImagingReportPayload {
  imagingOrderId: string;
  findings: string;
  impression: string;
  recommendations?: string;
  criticalFinding?: boolean;
  status?: 'Draft' | 'Reported' | 'Reviewed' | 'Completed';
}

/** Query filters accepted by GET /api/radiology/reports (backend RadiologyQueryDto). */
export interface RadiologyReportQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  category?: string;
  modality?: string;
  bodyPart?: string;
  isActive?: boolean;
  isArchived?: boolean;
  patientId?: string;
  doctorId?: string;
  status?: string;
  priority?: string;
  criticalFinding?: boolean;
  dateFrom?: string;
  dateTo?: string;
}

export const radiologyApi = {
  async listOrders(params?: RadiologyQueryParams): Promise<{ data: RadiologyOrder[]; total: number }> {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.patientId) query.set('patientId', params.patientId);
    if (params?.doctorId) query.set('doctorId', params.doctorId);
    if (params?.status) query.set('status', params.status);
    if (params?.modality) query.set('modality', params.modality);
    if (params?.limit) query.set('limit', params.limit.toString());
    if (params?.skip) query.set('skip', params.skip.toString());

    const qs = query.toString();
    const endpoint = `/api/radiology/orders${qs ? `?${qs}` : ''}`;
    return apiRequest<{ data: RadiologyOrder[]; total: number }>(() => apiClient.get(endpoint));
  },

  async getOrderById(id: string): Promise<RadiologyOrder> {
    return apiRequest<RadiologyOrder>(() => apiClient.get(`/api/radiology/orders/${encodeURIComponent(id)}`));
  },

  async createOrder(payload: CreateImagingOrderPayload): Promise<any> {
    return apiRequest<any>(() => apiClient.post('/api/radiology/orders', payload));
  },

  async updateOrderStatus(id: string, status: string): Promise<any> {
    return apiRequest<any>(() => apiClient.patch(`/api/radiology/orders/${encodeURIComponent(id)}/status`, { status }));
  },

  async listReports(params?: RadiologyReportQueryParams): Promise<any> {
    return apiRequest<any>(() => apiClient.get('/api/radiology/reports', { params }));
  },

  async createReport(payload: CreateImagingReportPayload): Promise<any> {
    return apiRequest<any>(() => apiClient.post('/api/radiology/reports', payload));
  },
};

