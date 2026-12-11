/**
 * Real Department API Service for Inbox Health HMS.
 * Grounded strictly in NestJS DepartmentsController (/api/departments).
 * Communicates with the backend REST endpoints (PostgreSQL).
 */

import { apiClient, apiRequest, ApiError, getStoredAuthToken } from './apiClient';
import { Department } from '../types/hms';

export interface DepartmentQueryParams {
  search?: string;
  isActive?: boolean;
}

export interface CreateDepartmentPayload {
  name: string;
  code?: string;
  hospitalId?: string;
  headOfDepartment?: string;
  headDoctorId?: string;
  location?: string;
  phone?: string;
  totalBeds?: number;
  description?: string;
  isActive?: boolean;
}

export type UpdateDepartmentPayload = Partial<CreateDepartmentPayload>;

export function normalizeDepartment(raw: any): Department {
  if (!raw) return raw;
  const id = raw._id || raw.id || raw.code;
  return {
    ...raw,
    id: String(id),
    _id: String(raw._id || id),
    name: raw.name || '',
    code: raw.code || '',
    headOfDepartment: raw.headOfDepartment || '',
    location: raw.location || '',
    phone: raw.phone || '',
    totalBeds: raw.totalBeds ?? 0,
    occupiedBeds: raw.occupiedBeds ?? 0,
    doctorsCount: raw.doctorsCount ?? 0,
    activePatientsCount: raw.activePatientsCount ?? 0,
    description: raw.description || '',
    isActive: raw.isActive !== false,
  };
}

export const departmentsApi = {
  /**
   * Fetches departments for the authenticated user's hospital.
   * GET /api/departments
   */
  async listDepartments(params: DepartmentQueryParams = {}): Promise<Department[]> {
    const token = getStoredAuthToken();
    if (!token) {
      return [];
    }

    const searchParams = new URLSearchParams();
    if (params.search && params.search.trim()) {
      searchParams.append('search', params.search.trim());
    }
    if (params.isActive !== undefined) {
      searchParams.append('isActive', String(params.isActive));
    }

    const qs = searchParams.toString();
    const endpoint = `/departments${qs ? `?${qs}` : ''}`;
    const res = await apiClient.get<any>(endpoint);
    const rawList = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
    return rawList.map(normalizeDepartment);
  },

  /**
   * Retrieves single department by ID.
   * GET /api/departments/:id
   */
  async getDepartmentById(id: string): Promise<Department> {
    if (!id) throw new ApiError('Department ID is required', 400);
    const res = await apiClient.get<any>(`/departments/${encodeURIComponent(id)}`);
    return normalizeDepartment(res?.data || res);
  },

  /**
   * Creates a new department within caller's hospital.
   * POST /api/departments
   */
  async createDepartment(payload: CreateDepartmentPayload): Promise<Department> {
    const res = await apiClient.post<any>('/departments', payload);
    return normalizeDepartment(res?.data || res);
  },

  /**
   * Updates an existing department.
   * PATCH /api/departments/:id
   */
  async updateDepartment(id: string, payload: UpdateDepartmentPayload): Promise<Department> {
    if (!id) throw new ApiError('Department ID is required', 400);
    const res = await apiClient.patch<any>(`/departments/${encodeURIComponent(id)}`, payload);
    return normalizeDepartment(res?.data || res);
  },

  /**
   * Safely deactivates / archives a department.
   * DELETE /api/departments/:id
   */
  async deleteDepartment(id: string): Promise<{ success: boolean; message: string; department?: Department }> {
    if (!id) throw new ApiError('Department ID is required', 400);
    const res = await apiClient.delete<any>(`/departments/${encodeURIComponent(id)}`);
    return {
      success: res?.success ?? true,
      message: res?.message ?? 'Department deactivated and archived',
      department: res?.department ? normalizeDepartment(res.department) : undefined,
    };
  },
};
