import { apiClient, apiRequest } from './apiClient';
import { HospitalSettings } from '../types/hms';

export interface HospitalDto {
  id: string;
  name: string;
  code: string;
  tagline: string;
  logoUrl: string;
  address: string;
  cityStateZip: string;
  phone: string;
  email: string;
  emergencyContact: string;
  currencySymbol: string;
  taxRatePercent: number;
  enableAutoAppointmentConfirm: boolean;
  theme: 'light' | 'dark';
  status: string;
  isActive: boolean;
}

export const hospitalsApi = {
  async listHospitals(): Promise<{ data: HospitalDto[]; pagination: any }> {
    return apiRequest<any>(() => apiClient.get('/api/hospitals'));
  },

  async getHospitalById(id: string): Promise<HospitalDto> {
    return apiRequest<HospitalDto>(() => apiClient.get(`/api/hospitals/${encodeURIComponent(id)}`));
  },

  async getCurrentSettings(): Promise<HospitalSettings> {
    const res = await apiRequest<any>(() => apiClient.get('/api/hospitals/current/settings'));
    return {
      hospitalName: res.name || res.hospitalName || 'Metropolitan Health General Hospital',
      tagline: res.tagline || 'Excellence in Healthcare & Medical Services',
      logoUrl: res.logoUrl || '',
      address: res.address || '',
      cityStateZip: res.cityStateZip || '',
      phone: res.phone || '',
      email: res.email || '',
      emergencyContact: res.emergencyContact || '',
      currencySymbol: res.currencySymbol || '$',
      taxRatePercent: res.taxRatePercent !== undefined ? res.taxRatePercent : 8.5,
      enableAutoAppointmentConfirm: Boolean(res.enableAutoAppointmentConfirm),
      theme: (res.theme as 'light' | 'dark') || 'light',
    };
  },

  async updateCurrentSettings(updates: Partial<HospitalSettings>): Promise<HospitalSettings> {
    const payload: any = {
      ...(updates.hospitalName !== undefined ? { name: updates.hospitalName } : {}),
      ...(updates.tagline !== undefined ? { tagline: updates.tagline } : {}),
      ...(updates.logoUrl !== undefined ? { logoUrl: updates.logoUrl } : {}),
      ...(updates.address !== undefined ? { address: updates.address } : {}),
      ...(updates.cityStateZip !== undefined ? { cityStateZip: updates.cityStateZip } : {}),
      ...(updates.phone !== undefined ? { phone: updates.phone } : {}),
      ...(updates.email !== undefined ? { email: updates.email } : {}),
      ...(updates.emergencyContact !== undefined ? { emergencyContact: updates.emergencyContact } : {}),
      ...(updates.currencySymbol !== undefined ? { currencySymbol: updates.currencySymbol } : {}),
      ...(updates.taxRatePercent !== undefined ? { taxRatePercent: updates.taxRatePercent } : {}),
      ...(updates.enableAutoAppointmentConfirm !== undefined
        ? { enableAutoAppointmentConfirm: updates.enableAutoAppointmentConfirm }
        : {}),
      ...(updates.theme !== undefined ? { theme: updates.theme } : {}),
    };

    const res = await apiRequest<any>(() =>
      apiClient.patch('/api/hospitals/current/settings', payload)
    );

    return {
      hospitalName: res.name || res.hospitalName,
      tagline: res.tagline,
      logoUrl: res.logoUrl,
      address: res.address,
      cityStateZip: res.cityStateZip,
      phone: res.phone,
      email: res.email,
      emergencyContact: res.emergencyContact,
      currencySymbol: res.currencySymbol,
      taxRatePercent: res.taxRatePercent,
      enableAutoAppointmentConfirm: res.enableAutoAppointmentConfirm,
      theme: res.theme || 'light',
    };
  },
};
