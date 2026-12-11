/**
 * Real PostgreSQL-backed Pharmacy API Service.
 * Grounded in NestJS PharmacyController (/api/pharmacy)
 * and PrescriptionsController (/api/prescriptions).
 */

import { apiRequest } from './apiClient';
import { Medicine, Prescription } from '../types/hms';

export interface PharmacyQueryParams {
  search?: string;
  category?: string;
  lowStock?: boolean;
  isArchived?: boolean;
  page?: number;
  limit?: number;
  hospitalId?: string;
}

export interface PharmacyListResponse {
  data: Medicine[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface PharmacyDashboardMetrics {
  totalMedicines: number;
  lowStockCount: number;
  expiredCount: number;
  todayDispensed: number;
  totalStockValue: number;
}

export interface CreateMedicinePayload {
  name: string;
  genericName: string;
  category: string;
  categoryId?: string;
  manufacturer: string;
  batchNumber: string;
  expiryDate: string;
  purchasePrice: number;
  sellingPrice: number;
  unitPrice?: number;
  stockQuantity: number;
  minStockLevel?: number;
  unit?: string;
  hospitalId?: string;
}

export interface UpdateMedicinePayload {
  name?: string;
  genericName?: string;
  category?: string;
  categoryId?: string;
  manufacturer?: string;
  batchNumber?: string;
  expiryDate?: string;
  purchasePrice?: number;
  sellingPrice?: number;
  unitPrice?: number;
  stockQuantity?: number;
  minStockLevel?: number;
  unit?: string;
  isArchived?: boolean;
}

export interface CreateCategoryPayload {
  name: string;
  description?: string;
  hospitalId?: string;
}

export interface CreateSupplierPayload {
  name: string;
  contactPerson?: string;
  email?: string;
  phone?: string;
  address?: string;
  hospitalId?: string;
}

export interface CreateBatchPayload {
  medicineId: string;
  batchNumber: string;
  expiryDate: string;
  supplierId?: string;
  purchasePrice?: number;
  sellingPrice?: number;
  initialQuantity: number;
  hospitalId?: string;
}

export interface CreateStockMovementPayload {
  medicineId: string;
  batchId?: string;
  movementType: 'STOCK_IN' | 'DISPENSE' | 'ADJUSTMENT_ADD' | 'ADJUSTMENT_SUB' | 'RETURN';
  quantity: number;
  reference?: string;
  notes?: string;
  hospitalId?: string;
}

export interface DispensePayload {
  items?: Array<{ medicineId: string; quantity: number }>;
  allowPartial?: boolean;
  notes?: string;
}

export const pharmacyApi = {
  // Dashboard Metrics
  async getDashboard(): Promise<PharmacyDashboardMetrics> {
    return apiRequest<PharmacyDashboardMetrics>('/pharmacy/dashboard');
  },

  // Categories
  async listCategories(): Promise<any[]> {
    return apiRequest<any[]>('/pharmacy/categories');
  },

  async createCategory(payload: CreateCategoryPayload): Promise<any> {
    return apiRequest<any>('/pharmacy/categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateCategory(id: string, payload: Partial<CreateCategoryPayload>): Promise<any> {
    return apiRequest<any>(`/pharmacy/categories/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async deleteCategory(id: string): Promise<any> {
    return apiRequest<any>(`/pharmacy/categories/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  // Suppliers
  async listSuppliers(): Promise<any[]> {
    return apiRequest<any[]>('/pharmacy/suppliers');
  },

  async createSupplier(payload: CreateSupplierPayload): Promise<any> {
    return apiRequest<any>('/pharmacy/suppliers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Medicines
  async listMedicines(params?: PharmacyQueryParams): Promise<PharmacyListResponse> {
    const q = new URLSearchParams();
    if (params?.search) q.set('search', params.search);
    if (params?.category && params.category !== 'all') q.set('category', params.category);
    if (params?.lowStock !== undefined) q.set('lowStock', String(params.lowStock));
    if (params?.isArchived !== undefined) q.set('isArchived', String(params.isArchived));
    if (params?.page) q.set('page', String(params.page));
    if (params?.limit) q.set('limit', String(params.limit));
    if (params?.hospitalId) q.set('hospitalId', params.hospitalId);

    const qs = q.toString();
    const endpoint = `/pharmacy/medicines${qs ? `?${qs}` : ''}`;
    return apiRequest<PharmacyListResponse>(endpoint);
  },

  async getMedicine(id: string): Promise<Medicine> {
    return apiRequest<Medicine>(`/pharmacy/medicines/${encodeURIComponent(id)}`);
  },

  async createMedicine(payload: CreateMedicinePayload): Promise<Medicine> {
    return apiRequest<Medicine>('/pharmacy/medicines', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateMedicine(id: string, payload: UpdateMedicinePayload): Promise<Medicine> {
    return apiRequest<Medicine>(`/pharmacy/medicines/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async deleteMedicine(id: string): Promise<{ success: boolean; message: string; medicine: Medicine }> {
    return apiRequest<{ success: boolean; message: string; medicine: Medicine }>(
      `/pharmacy/medicines/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    );
  },

  // Batches
  async listBatches(medicineId?: string): Promise<any[]> {
    const endpoint = `/pharmacy/batches${medicineId ? `?medicineId=${encodeURIComponent(medicineId)}` : ''}`;
    return apiRequest<any[]>(endpoint);
  },

  async createBatch(payload: CreateBatchPayload): Promise<any> {
    return apiRequest<any>('/pharmacy/batches', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Stock
  async listStock(): Promise<any[]> {
    return apiRequest<any[]>('/pharmacy/stock');
  },

  async listStockMovements(): Promise<any[]> {
    return apiRequest<any[]>('/pharmacy/stock/movements');
  },

  async createStockMovement(payload: CreateStockMovementPayload): Promise<any> {
    return apiRequest<any>('/pharmacy/stock/movements', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Dispense
  async dispensePrescription(prescriptionId: string, payload: DispensePayload = {}): Promise<any> {
    return apiRequest<any>(`/pharmacy/dispense/${encodeURIComponent(prescriptionId)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Prescriptions
  async listPrescriptions(params?: { status?: string; search?: string; patientId?: string }): Promise<{ data: Prescription[]; pagination: any }> {
    const q = new URLSearchParams();
    if (params?.status && params.status !== 'all') q.set('status', params.status);
    if (params?.search) q.set('search', params.search);
    if (params?.patientId) q.set('patientId', params.patientId);
    const qs = q.toString();
    return apiRequest<{ data: Prescription[]; pagination: any }>(`/prescriptions${qs ? `?${qs}` : ''}`);
  },

  async getPrescription(id: string): Promise<Prescription> {
    return apiRequest<Prescription>(`/prescriptions/${encodeURIComponent(id)}`);
  },

  async createPrescription(payload: any): Promise<Prescription> {
    return apiRequest<Prescription>('/prescriptions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
