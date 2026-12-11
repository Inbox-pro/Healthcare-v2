import { apiClient, apiRequest } from './apiClient';
import { Admission, Bed, BedStatus, DischargeSummary, Room, WardType } from '../types/hms';

export interface IpdListResponse<T> {
  data: T[];
  total: number;
  page?: number;
  limit?: number;
}

export interface CreateBedPayload {
  bedNumber: string;
  roomNumber?: string;
  roomId?: string;
  wardType: WardType;
  floor: number;
  type?: string;
  dailyRate: number;
  status?: BedStatus;
  hasOxygen?: boolean;
  hasVentilator?: boolean;
  hospitalId?: string;
}

export type UpdateBedPayload = Partial<CreateBedPayload>;

export interface CreateRoomPayload {
  roomNumber: string;
  roomType: WardType;
  floor: number;
  capacity?: number;
  totalBeds?: number;
  status?: Room['status'];
  departmentId?: string;
  hospitalId?: string;
}

export type UpdateRoomPayload = Partial<CreateRoomPayload>;

export interface CreateAdmissionPayload {
  patientId: string;
  doctorId?: string;
  departmentId?: string;
  department?: string;
  admissionDate?: string;
  admissionTime?: string;
  admissionType?: 'Emergency' | 'Planned' | 'Referral' | 'Transfer';
  reasonForAdmission: string;
  admissionDiagnosis?: string;
  roomId?: string;
  bedId?: string;
  ward?: string;
  attendantName?: string;
  attendantPhone?: string;
  insuranceCovered?: boolean;
  initialDeposit?: number;
}

export interface CreateDischargeSummaryPayload {
  dischargeDate: string;
  dischargeType?: 'Normal' | 'Against Medical Advice' | 'Referred' | 'Absconded' | 'Deceased';
  finalDiagnosis: string;
  admissionDiagnosis?: string;
  treatmentSummary?: string;
  proceduresPerformed?: string;
  investigationSummary?: string;
  medicationSummary?: string;
  conditionAtDischarge?: string;
  dischargeInstructions?: string;
  followUpInstructions?: string;
  followUpDate?: string;
  notes?: string;
  status?: 'Draft' | 'Approved' | 'Signed';
}

export const ipdApi = {
  async listAdmissions(params?: {
    status?: string;
    search?: string;
    patientId?: string;
    doctorId?: string;
    page?: number;
    limit?: number;
  }): Promise<Admission[]> {
    const res = await apiRequest<any>(() =>
      apiClient.get('/api/ipd/admissions', { params })
    );
    if (Array.isArray(res)) return res;
    return res?.data || res?.admissions || [];
  },

  async getAdmissionById(id: string): Promise<Admission> {
    return apiRequest<Admission>(() => apiClient.get(`/api/ipd/admissions/${encodeURIComponent(id)}`));
  },

  async createAdmission(payload: CreateAdmissionPayload): Promise<Admission> {
    return apiRequest<Admission>(() => apiClient.post('/api/ipd/admissions', payload));
  },

  async updateAdmission(id: string, payload: Partial<CreateAdmissionPayload>): Promise<Admission> {
    return apiRequest<Admission>(() => apiClient.patch(`/api/ipd/admissions/${encodeURIComponent(id)}`, payload));
  },

  async updateAdmissionStatus(id: string, status: string): Promise<Admission> {
    return apiRequest<Admission>(() =>
      apiClient.patch(`/api/ipd/admissions/${encodeURIComponent(id)}/status`, { status })
    );
  },

  async listBeds(params?: { status?: string; ward?: string; wardType?: string; search?: string }): Promise<Bed[]> {
    const res = await apiRequest<any>(() => apiClient.get('/api/ipd/beds', { params }));
    if (Array.isArray(res)) return res;
    return res?.data || res?.beds || [];
  },

  async getBed(id: string): Promise<Bed> {
    return apiRequest<Bed>(() => apiClient.get(`/api/ipd/beds/${encodeURIComponent(id)}`));
  },

  async createBed(payload: CreateBedPayload): Promise<Bed> {
    return apiRequest<Bed>(() => apiClient.post('/api/ipd/beds', payload));
  },

  async updateBed(id: string, payload: UpdateBedPayload): Promise<Bed> {
    return apiRequest<Bed>(() => apiClient.patch(`/api/ipd/beds/${encodeURIComponent(id)}`, payload));
  },

  async updateBedStatus(id: string, status: BedStatus): Promise<Bed> {
    return apiRequest<Bed>(() => apiClient.patch(`/api/ipd/beds/${encodeURIComponent(id)}/status`, { status }));
  },

  async deleteBed(id: string): Promise<{ success: boolean; message?: string }> {
    return apiRequest<{ success: boolean; message?: string }>(() =>
      apiClient.delete(`/api/ipd/beds/${encodeURIComponent(id)}`)
    );
  },

  async assignBed(admissionId: string, payload: { bedId: string; roomId?: string }): Promise<any> {
    return apiRequest<any>(() =>
      apiClient.post(`/api/ipd/admissions/${encodeURIComponent(admissionId)}/bed`, payload)
    );
  },

  async transferPatient(
    admissionId: string,
    payload: { newBedId: string; newRoomId?: string; reason: string }
  ): Promise<any> {
    return apiRequest<any>(() =>
      apiClient.post(`/api/ipd/admissions/${encodeURIComponent(admissionId)}/transfer`, payload)
    );
  },

  async listRooms(params?: { type?: string; floor?: number; search?: string }): Promise<Room[]> {
    const res = await apiRequest<any>(() => apiClient.get('/api/ipd/rooms', { params }));
    if (Array.isArray(res)) return res;
    return res?.data || res?.rooms || [];
  },

  async getRoom(id: string): Promise<Room> {
    return apiRequest<Room>(() => apiClient.get(`/api/ipd/rooms/${encodeURIComponent(id)}`));
  },

  async createRoom(payload: CreateRoomPayload): Promise<Room> {
    return apiRequest<Room>(() => apiClient.post('/api/ipd/rooms', payload));
  },

  async updateRoom(id: string, payload: UpdateRoomPayload): Promise<Room> {
    return apiRequest<Room>(() => apiClient.patch(`/api/ipd/rooms/${encodeURIComponent(id)}`, payload));
  },

  async deleteRoom(id: string): Promise<{ success: boolean; message?: string }> {
    return apiRequest<{ success: boolean; message?: string }>(() =>
      apiClient.delete(`/api/ipd/rooms/${encodeURIComponent(id)}`)
    );
  },

  async listVitals(admissionId: string): Promise<any[]> {
    const res = await apiRequest<any>(() =>
      apiClient.get(`/api/ipd/admissions/${encodeURIComponent(admissionId)}/vitals`)
    );
    if (Array.isArray(res)) return res;
    return res?.data || [];
  },

  async recordVitals(admissionId: string, payload: any): Promise<any> {
    return apiRequest<any>(() =>
      apiClient.post(`/api/ipd/admissions/${encodeURIComponent(admissionId)}/vitals`, payload)
    );
  },

  async getDischargeSummary(admissionId: string): Promise<DischargeSummary | null> {
    return apiRequest<DischargeSummary | null>(() =>
      apiClient.get(`/api/ipd/admissions/${encodeURIComponent(admissionId)}/discharge`)
    );
  },

  async createDischargeSummary(
    admissionId: string,
    payload: CreateDischargeSummaryPayload
  ): Promise<DischargeSummary> {
    return apiRequest<DischargeSummary>(() =>
      apiClient.post(`/api/ipd/admissions/${encodeURIComponent(admissionId)}/discharge`, payload)
    );
  },

  async updateDischargeSummary(
    id: string,
    payload: Partial<CreateDischargeSummaryPayload>
  ): Promise<DischargeSummary> {
    return apiRequest<DischargeSummary>(() =>
      apiClient.patch(`/api/ipd/discharge/${encodeURIComponent(id)}`, payload)
    );
  },

  async updateDischargeStatus(id: string, status: string): Promise<any> {
    return apiRequest<any>(() =>
      apiClient.patch(`/api/ipd/discharge/${encodeURIComponent(id)}/status`, { status })
    );
  },
};

export const bedsApi = {
  listBeds: ipdApi.listBeds,
  getBed: ipdApi.getBed,
  createBed: ipdApi.createBed,
  updateBed: ipdApi.updateBed,
  updateBedStatus: ipdApi.updateBedStatus,
  deleteBed: ipdApi.deleteBed,
  listRooms: ipdApi.listRooms,
  getRoom: ipdApi.getRoom,
  createRoom: ipdApi.createRoom,
  updateRoom: ipdApi.updateRoom,
  deleteRoom: ipdApi.deleteRoom,
};

