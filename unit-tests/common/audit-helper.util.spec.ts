import { recordModuleAuditLog, resolveUserTenant } from '../../backend/src/common/utils/audit-helper.util';
import { createMockPrismaService } from '../test-mocks';

describe('AuditHelperUtil (Unit)', () => {
  describe('resolveUserTenant', () => {
    it('should resolve user tenant details properly', () => {
      const user = { id: 'usr-1', name: 'Dr. Jane', role: 'doctor', hospitalId: 'hosp-1' };
      const resolved = resolveUserTenant(user);

      expect(resolved).toEqual({
        userId: 'usr-1',
        userName: 'Dr. Jane',
        userRole: 'doctor',
        hospitalId: 'hosp-1',
      });
    });

    it('should default missing user properties to System', () => {
      const resolved = resolveUserTenant(null);
      expect(resolved).toEqual({
        userId: null,
        userName: 'System',
        userRole: 'system',
        hospitalId: null,
      });
    });
  });

  describe('recordModuleAuditLog', () => {
    it('should record audit log in Prisma when provided', async () => {
      const mockPrisma = createMockPrismaService();
      const user = { id: 'usr-1', name: 'Admin', role: 'hospital_admin', hospitalId: 'hosp-1' };

      await recordModuleAuditLog({
        user,
        action: 'UPDATE',
        module: 'patients',
        details: 'Patient phone updated',
        prisma: mockPrisma,
      });

      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: 'usr-1',
          userName: 'Admin',
          userRole: 'hospital_admin',
          action: 'UPDATE',
          module: 'patients',
          details: 'Patient phone updated',
        }),
      });
    });

    it('should never throw when the audit insert fails', async () => {
      const mockPrisma = createMockPrismaService();
      mockPrisma.auditLog.create.mockRejectedValueOnce(new Error('db down'));
      const logger = { warn: jest.fn() } as any;

      await expect(
        recordModuleAuditLog({
          user: { id: 'usr-1' },
          action: 'DELETE',
          module: 'appointments',
          details: 'Appointment cancelled',
          prisma: mockPrisma,
          logger,
        }),
      ).resolves.toBeUndefined();
      expect(logger.warn).toHaveBeenCalled();
    });
  });
});

