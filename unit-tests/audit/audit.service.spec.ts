import { BadRequestException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AuditService, parseAuditDateBound } from '../../backend/src/audit/audit.service';
import { AuditQueryDto } from '../../backend/src/audit/dto/audit-query.dto';
import { createMockPrismaService } from '../test-mocks';

describe('AuditService', () => {
  let svc: AuditService;
  let prisma: any;
  const admin = { id: 'u-a', role: 'hospital_admin', hospitalId: 'hosp-1' };

  beforeEach(() => {
    prisma = createMockPrismaService();
    prisma.auditLog.findMany.mockResolvedValue([]);
    prisma.auditLog.count.mockResolvedValue(0);
    prisma.auditLog.groupBy = jest.fn().mockResolvedValue([]);
    svc = new AuditService(prisma);
  });

  describe('tenant isolation fails closed', () => {
    it('a non-super-admin without a hospital sees no logs or stats (before: every hospital)', async () => {
      const noHosp = { id: 'u-n', role: 'hospital_admin' };
      await expect(svc.listLogs(noHosp, {} as any)).resolves.toMatchObject({ logs: [], total: 0 });
      await expect(svc.getStats(noHosp)).resolves.toEqual({ total: 0, byModule: {} });
      expect(prisma.auditLog.findMany).not.toHaveBeenCalled();
      expect(prisma.auditLog.count).not.toHaveBeenCalled();
      expect(prisma.auditLog.groupBy).not.toHaveBeenCalled();
    });

    it('scopes a hospital admin to their hospital; super admin is unscoped', async () => {
      await svc.listLogs(admin, {} as any);
      expect(prisma.auditLog.findMany.mock.calls[0][0].where).toEqual({ hospitalId: 'hosp-1' });
      await svc.getStats(admin);
      expect(prisma.auditLog.count.mock.calls.at(-1)[0].where).toEqual({ hospitalId: 'hosp-1' });
      await svc.listLogs({ id: 's', role: 'super_admin' }, {} as any);
      expect(prisma.auditLog.findMany.mock.calls[1][0].where).toEqual({});
    });
  });

  describe('pagination and dates', () => {
    it('never passes NaN to Prisma', async () => {
      await svc.listLogs(admin, { limit: 'abc', skip: 'xyz' } as any);
      const args = prisma.auditLog.findMany.mock.calls[0][0];
      expect(args.take).toBe(100);
      expect(args.skip).toBe(0);
    });

    it('clamps the page size', async () => {
      await svc.listLogs(admin, { limit: 10000, skip: -5 } as any);
      const args = prisma.auditLog.findMany.mock.calls[0][0];
      expect(args.take).toBe(500);
      expect(args.skip).toBe(0);
    });

    it.each(['not-a-date', '2026-02-30', '2026-13-01', '12/09/2026'])('refuses startDate %p with 400', async (startDate) => {
      await expect(svc.listLogs(admin, { startDate } as any)).rejects.toThrow(BadRequestException);
      expect(prisma.auditLog.findMany).not.toHaveBeenCalled();
    });

    it('a date-only endDate includes that whole day', async () => {
      await svc.listLogs(admin, { startDate: '2026-12-01', endDate: '2026-12-09' } as any);
      expect(prisma.auditLog.findMany.mock.calls[0][0].where.createdAt).toEqual({
        gte: new Date('2026-12-01T00:00:00.000Z'),
        lte: new Date('2026-12-09T23:59:59.999Z'),
      });
    });

    it('accepts ISO date-times as given', () => {
      expect(parseAuditDateBound('2026-12-09T10:30:00Z', 'endDate', true)).toEqual(new Date('2026-12-09T10:30:00Z'));
    });

    it('refuses a start after the end', async () => {
      await expect(svc.listLogs(admin, { startDate: '2026-12-10', endDate: '2026-12-01' } as any)).rejects.toThrow(
        /on or before endDate/,
      );
    });
  });
});

describe('AuditQueryDto', () => {
  const props = async (b: any) => (await validate(plainToInstance(AuditQueryDto, b))).map((e) => e.property);

  it('validates paging and dates', async () => {
    expect(await props({ limit: '50', skip: '0', startDate: '2026-12-01', endDate: '2026-12-09T23:00:00Z' })).toEqual([]);
    expect(await props({ limit: 'abc' })).toContain('limit');
    expect(await props({ limit: '0' })).toContain('limit');
    expect(await props({ skip: '-1' })).toContain('skip');
    expect(await props({ startDate: 'yesterday' })).toContain('startDate');
    expect(await props({ endDate: '2026-02-30' })).toContain('endDate');
  });
});
