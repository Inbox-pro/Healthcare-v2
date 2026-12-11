/**
 * Real Dashboard API Service for Inbox Health HMS.
 * Grounded strictly in NestJS DashboardController (/api/dashboard).
 * Communicates with the backend (PostgreSQL) via REST endpoints.
 */

import { apiClient } from './apiClient';

export interface DashboardStats {
  totalPatients: number;
  newPatientsToday: number;
  totalDoctors: number;
  availableDoctors: number;
  totalAppointments: number;
  todayAppointments: number;
  todayCompleted: number;
  todayScheduled?: number;
  todayCancelled?: number;
  totalPrescriptions?: number;
  todayPrescriptions?: number;
  statusBreakdown: Record<string, number>;
  todayStatusBreakdown?: Record<string, number>;
  bedOccupancyRate: number;
  occupiedBeds: number;
  totalBeds: number;
  availableBeds?: number;
  cleaningBeds?: number;
  maintenanceBeds?: number;
  activeAdmissions: number;
  criticalER: number;
  totalActiveER?: number;
  pendingLabs: number;
  totalLabOrders?: number;
  lowStockMedicines?: number;
  totalMedicines?: number;
  totalRevenue: number;
  totalOutstanding: number;
  pendingInvoicesCount?: number;
  availableAmbulances?: number;
  bloodStockUnits?: number;
  hospitalDate?: string;
}

export interface WeeklyTrendDay {
  day: string;
  date: string;
  registrations: number;
  appointments: number;
  emergency?: number;
}

export interface MonthlyFinancialItem {
  month: string;
  monthKey: string;
  invoiced: number;
  collections: number;
  balance: number;
}

export interface DepartmentStatItem {
  id: string;
  name: string;
  code: string;
  activePatientsCount: number;
  doctorsCount: number;
  value?: number;
}

export const dashboardApi = {
  /**
   * Fetches high-level operational KPI metrics aggregated from live database records.
   * GET /api/dashboard/stats
   */
  async getStats(params?: { date?: string; tz?: string }): Promise<DashboardStats> {
    return apiClient.get<DashboardStats>('/dashboard/stats', { params });
  },

  /**
   * Retrieves real daily trend data for the last N days (7 or 30 days).
   * GET /api/dashboard/weekly-trend
   */
  async getWeeklyTrend(params?: { days?: number; tz?: string }): Promise<WeeklyTrendDay[]> {
    return apiClient.get<WeeklyTrendDay[]>('/dashboard/weekly-trend', { params });
  },

  /**
   * Retrieves monthly financial collections and invoiced billing from database records.
   * GET /api/dashboard/monthly-financials
   */
  async getMonthlyFinancials(params?: { months?: number }): Promise<MonthlyFinancialItem[]> {
    return apiClient.get<MonthlyFinancialItem[]>('/dashboard/monthly-financials', { params });
  },

  /**
   * Retrieves department patient share and staff distribution from live records.
   * GET /api/dashboard/department-stats
   */
  async getDepartmentStats(): Promise<DepartmentStatItem[]> {
    return apiClient.get<DepartmentStatItem[]>('/dashboard/department-stats');
  },
};
