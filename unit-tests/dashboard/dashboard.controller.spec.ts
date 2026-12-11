import { DashboardController } from '../../backend/src/dashboard/dashboard.controller';
import { DashboardService } from '../../backend/src/dashboard/dashboard.service';

describe('DashboardController (Unit)', () => {
  let controller: DashboardController;
  let mockService: Record<string, jest.Mock>;
  const mockUser = { id: 'user-1', hospitalId: 'hosp-1', role: 'hospital_admin' };
  const mockReq = { user: mockUser };

  beforeEach(() => {
    mockService = {
      getStats: jest.fn().mockResolvedValue({ totalPatients: 100, activeAppointments: 10 }),
      getWeeklyTrend: jest.fn().mockResolvedValue([{ day: 'Monday', count: 15 }]),
      getMonthlyFinancials: jest.fn().mockResolvedValue({ revenue: 50000, expenses: 20000 }),
      getDepartmentStats: jest.fn().mockResolvedValue([{ department: 'Cardiology', doctors: 5 }]),
    };

    controller = new DashboardController(mockService as unknown as DashboardService);
  });

  describe('GET /dashboard/stats (getStats)', () => {
    it('should retrieve high-level dashboard metrics', async () => {
      const result = await controller.getStats(mockReq, '2026-11-01', 'UTC');
      expect(mockService.getStats).toHaveBeenCalledWith(mockUser, { date: '2026-11-01', tz: 'UTC' });
      expect(result).toHaveProperty('totalPatients', 100);
    });

    it('should propagate service errors', async () => {
      mockService.getStats.mockRejectedValueOnce(new Error('Stats query failed'));
      await expect(controller.getStats(mockReq)).rejects.toThrow('Stats query failed');
    });
  });

  describe('GET /dashboard/weekly-trend (getWeeklyTrend)', () => {
    it('should parse days parameter and retrieve weekly trend', async () => {
      const result = await controller.getWeeklyTrend(mockReq, '14', 'Asia/Kolkata');
      expect(mockService.getWeeklyTrend).toHaveBeenCalledWith(mockUser, 14, 'Asia/Kolkata');
      expect(result).toHaveLength(1);
    });

    it('should default to 7 days if omitted', async () => {
      await controller.getWeeklyTrend(mockReq);
      expect(mockService.getWeeklyTrend).toHaveBeenCalledWith(mockUser, 7, undefined);
    });
  });

  describe('GET /dashboard/traffic-trend (getTrafficTrend)', () => {
    it('should retrieve traffic trend using weekly trend provider', async () => {
      const result = await controller.getTrafficTrend(mockReq, '7', 'UTC');
      expect(mockService.getWeeklyTrend).toHaveBeenCalledWith(mockUser, 7, 'UTC');
      expect(result).toHaveLength(1);
    });
  });

  describe('GET /dashboard/monthly-financials (getMonthlyFinancials)', () => {
    it('should parse months parameter and return financial summary', async () => {
      const result = await controller.getMonthlyFinancials(mockReq, '12');
      expect(mockService.getMonthlyFinancials).toHaveBeenCalledWith(mockUser, 12);
      expect(result).toHaveProperty('revenue', 50000);
    });

    it('should default to 6 months if omitted', async () => {
      await controller.getMonthlyFinancials(mockReq);
      expect(mockService.getMonthlyFinancials).toHaveBeenCalledWith(mockUser, 6);
    });
  });

  describe('GET /dashboard/department-stats (getDepartmentStats)', () => {
    it('should retrieve department breakdown metrics', async () => {
      const result = await controller.getDepartmentStats(mockReq);
      expect(mockService.getDepartmentStats).toHaveBeenCalledWith(mockUser);
      expect(result).toHaveLength(1);
    });
  });
});

