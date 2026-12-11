import { AuditController } from '../../backend/src/audit/audit.controller';
import { AuditService } from '../../backend/src/audit/audit.service';

describe('AuditController (Unit)', () => {
  let controller: AuditController;
  let mockService: Record<string, jest.Mock>;
  const mockUser = { id: 'user-1', hospitalId: 'hosp-1', role: 'super_admin' };
  const mockReq = { user: mockUser };

  beforeEach(() => {
    mockService = {
      listLogs: jest.fn().mockResolvedValue({ logs: [{ id: 'log-1', action: 'CREATE', module: 'patients' }], total: 1 }),
      getStats: jest.fn().mockResolvedValue({ totalLogs: 100, actionsByModule: { patients: 50, appointments: 50 } }),
    };

    controller = new AuditController(mockService as unknown as AuditService);
  });

  describe('GET /audit-logs (listLogs)', () => {
    it('should list audit logs with filter query', async () => {
      const query: any = { module: 'patients', page: 1, limit: 20 };
      const result = await controller.listLogs(mockReq, query);
      expect(mockService.listLogs).toHaveBeenCalledWith(mockUser, query);
      expect(result).toHaveProperty('total', 1);
    });

    it('should propagate service errors', async () => {
      mockService.listLogs.mockRejectedValueOnce(new Error('Audit query failed'));
      await expect(controller.listLogs(mockReq, {} as any)).rejects.toThrow('Audit query failed');
    });
  });

  describe('GET /audit-logs/stats (getStats)', () => {
    it('should return aggregated audit stats', async () => {
      const result = await controller.getStats(mockReq);
      expect(mockService.getStats).toHaveBeenCalledWith(mockUser);
      expect(result).toHaveProperty('totalLogs', 100);
    });
  });
});

