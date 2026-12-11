/**
 * Real PostgreSQL-backed Laboratory API Service.
 * Grounded in NestJS LaboratoryController (/api/laboratory).
 */

import { apiRequest } from './apiClient';
import { LabOrder, LabOrderStatus, LabResultItem } from '../types/hms';

export interface LabCategory {
  id: string;
  name: string;
  description?: string;
  hospitalId: string;
  createdAt: string;
  updatedAt: string;
}

export interface LabTestParameter {
  id?: string;
  name: string;
  unit?: string;
  referenceRange?: string;
  minValue?: number;
  maxValue?: number;
  criticalLow?: number;
  criticalHigh?: number;
}

export interface LabTestItem {
  id: string;
  customId?: string;
  code: string;
  name: string;
  category: string;
  categoryId?: string;
  description?: string;
  price: number;
  sampleType: string;
  turnaroundTime?: string;
  isActive: boolean;
  isArchived: boolean;
  parameters?: LabTestParameter[];
  hospitalId: string;
  createdAt: string;
  updatedAt: string;
}

export interface LaboratoryQueryParams {
  search?: string;
  category?: string;
  status?: string;
  priority?: string;
  patientId?: string;
  doctorId?: string;
  testId?: string;
  dateFrom?: string;
  dateTo?: string;
  hospitalId?: string;
  page?: number;
  limit?: number;
}

export interface LaboratoryDashboardMetrics {
  totalOrders: number;
  pendingSamples: number;
  samplesCollected: number;
  inAnalysis: number;
  completedOrders: number;
  verifiedOrders: number;
  abnormalResults: number;
  totalCatalogTests: number;
}

export interface CreateLabTestPayload {
  code: string;
  name: string;
  category: string;
  categoryId?: string;
  description?: string;
  price: number;
  sampleType: string;
  turnaroundTime?: string;
  hospitalId?: string;
  parameters?: LabTestParameter[];
}

export interface UpdateLabTestPayload {
  name?: string;
  code?: string;
  category?: string;
  categoryId?: string;
  description?: string;
  price?: number;
  sampleType?: string;
  turnaroundTime?: string;
  isActive?: boolean;
  isArchived?: boolean;
  parameters?: LabTestParameter[];
}

export interface CreateLabCategoryPayload {
  name: string;
  description?: string;
  hospitalId?: string;
}

export interface CreateLabOrderPayload {
  patientId: string;
  doctorId: string;
  testId?: string;
  testIds?: string[];
  /** Order title and category; the backend uses them when no catalogue test is given. */
  testName?: string;
  testCategory?: string;
  priority?: string;
  clinicalNotes?: string;
  notes?: string;
  hospitalId?: string;
}

export interface UpdateLabOrderPayload {
  priority?: string;
  notes?: string;
  clinicalNotes?: string;
  status?: string;
}

export interface CollectSamplePayload {
  sampleType: string;
  collectorName?: string;
  notes?: string;
  collectionTime?: string;
}

export interface CreateLabResultPayload {
  orderId: string;
  findings?: string;
  technicianNotes?: string;
  pathologistComments?: string;
  isAbnormal?: boolean;
  hospitalId?: string;
  items: Array<{
    parameterName: string;
    value: string;
    unit?: string;
    referenceRange?: string;
    isAbnormal?: boolean;
    flag?: string;
  }>;
}

export interface UpdateLabResultPayload {
  findings?: string;
  technicianNotes?: string;
  pathologistComments?: string;
  isAbnormal?: boolean;
  items?: Array<{
    parameterName: string;
    value: string;
    unit?: string;
    referenceRange?: string;
    isAbnormal?: boolean;
    flag?: string;
  }>;
}

export const laboratoryApi = {
  // 1. Dashboard Metrics
  getDashboardMetrics: async (): Promise<LaboratoryDashboardMetrics> => {
    return apiRequest<LaboratoryDashboardMetrics>('/laboratory/dashboard');
  },

  // 2. Categories
  getCategories: async (): Promise<{ data: LabCategory[] }> => {
    return apiRequest<{ data: LabCategory[] }>('/laboratory/categories');
  },

  createCategory: async (payload: CreateLabCategoryPayload): Promise<LabCategory> => {
    return apiRequest<LabCategory>('/laboratory/categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateCategory: async (id: string, payload: Partial<CreateLabCategoryPayload>): Promise<LabCategory> => {
    return apiRequest<LabCategory>(`/laboratory/categories/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteCategory: async (id: string): Promise<{ message: string }> => {
    return apiRequest<{ message: string }>(`/laboratory/categories/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  // 3. Test Catalog
  getTests: async (params?: LaboratoryQueryParams): Promise<{ data: LabTestItem[]; pagination: any }> => {
    const query = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, val]) => {
        if (val !== undefined && val !== null && val !== '') {
          query.set(key, String(val));
        }
      });
    }
    const queryString = query.toString();
    const endpoint = `/laboratory/tests${queryString ? `?${queryString}` : ''}`;
    return apiRequest<{ data: LabTestItem[]; pagination: any }>(endpoint);
  },

  getTestById: async (id: string): Promise<LabTestItem> => {
    return apiRequest<LabTestItem>(`/laboratory/tests/${encodeURIComponent(id)}`);
  },

  createTest: async (payload: CreateLabTestPayload): Promise<LabTestItem> => {
    return apiRequest<LabTestItem>('/laboratory/tests', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateTest: async (id: string, payload: UpdateLabTestPayload): Promise<LabTestItem> => {
    return apiRequest<LabTestItem>(`/laboratory/tests/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteTest: async (id: string): Promise<{ message: string }> => {
    return apiRequest<{ message: string }>(`/laboratory/tests/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  // 4. Lab Orders
  getOrders: async (params?: LaboratoryQueryParams): Promise<{ data: any[]; pagination: any }> => {
    const query = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, val]) => {
        if (val !== undefined && val !== null && val !== '') {
          query.set(key, String(val));
        }
      });
    }
    const queryString = query.toString();
    const endpoint = `/laboratory/orders${queryString ? `?${queryString}` : ''}`;
    return apiRequest<{ data: any[]; pagination: any }>(endpoint);
  },

  getOrderById: async (id: string): Promise<any> => {
    return apiRequest<any>(`/laboratory/orders/${encodeURIComponent(id)}`);
  },

  createOrder: async (payload: CreateLabOrderPayload): Promise<any> => {
    return apiRequest<any>('/laboratory/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateOrder: async (id: string, payload: UpdateLabOrderPayload): Promise<any> => {
    return apiRequest<any>(`/laboratory/orders/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  updateOrderStatus: async (id: string, status: string, notes?: string): Promise<any> => {
    return apiRequest<any>(`/laboratory/orders/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, notes }),
    });
  },

  collectSample: async (orderId: string, payload: CollectSamplePayload): Promise<any> => {
    return apiRequest<any>(`/laboratory/orders/${encodeURIComponent(orderId)}/sample`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // 5. Samples
  getSamples: async (params?: LaboratoryQueryParams): Promise<{ data: any[]; pagination: any }> => {
    const query = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, val]) => {
        if (val !== undefined && val !== null && val !== '') {
          query.set(key, String(val));
        }
      });
    }
    const queryString = query.toString();
    const endpoint = `/laboratory/samples${queryString ? `?${queryString}` : ''}`;
    return apiRequest<{ data: any[]; pagination: any }>(endpoint);
  },

  getSampleById: async (id: string): Promise<any> => {
    return apiRequest<any>(`/laboratory/samples/${encodeURIComponent(id)}`);
  },

  // 6. Results
  getResults: async (params?: LaboratoryQueryParams): Promise<{ data: any[]; pagination: any }> => {
    const query = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, val]) => {
        if (val !== undefined && val !== null && val !== '') {
          query.set(key, String(val));
        }
      });
    }
    const queryString = query.toString();
    const endpoint = `/laboratory/results${queryString ? `?${queryString}` : ''}`;
    return apiRequest<{ data: any[]; pagination: any }>(endpoint);
  },

  getResultById: async (id: string): Promise<any> => {
    return apiRequest<any>(`/laboratory/results/${encodeURIComponent(id)}`);
  },

  createResult: async (payload: CreateLabResultPayload): Promise<any> => {
    return apiRequest<any>('/laboratory/results', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateResult: async (id: string, payload: UpdateLabResultPayload): Promise<any> => {
    return apiRequest<any>(`/laboratory/results/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  updateResultStatus: async (id: string, status: string, notes?: string): Promise<any> => {
    return apiRequest<any>(`/laboratory/results/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, notes }),
    });
  },
};
