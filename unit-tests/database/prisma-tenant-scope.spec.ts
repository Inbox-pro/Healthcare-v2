import { PrismaClient } from '@prisma/client';
import { PrismaService, SKIP_AMBIENT_SCOPE } from '../../backend/src/database/prisma.service';
import { TenantContextService } from '../../backend/src/database/tenant-context.service';

/**
 * Tenant scoping of transactions:
 *  - the SET LOCAL ROLE app_user switch fails closed and is never disabled by a transient error;
 *  - interactive transactions opened directly with prisma.$transaction get the request's tenant
 *    scope (they used to run with no RLS settings at all).
 */
describe('PrismaService tenant scoping', () => {
  const doctorCtx = { role: 'doctor', hospitalId: 'hosp-1', userId: 'u-1', patientId: null, isUnauthenticated: false };
  const ORIGINAL_NODE_ENV = process.env.NODE_ENV;
  let ctx: any;
  let service: any;
  let baseTransaction: jest.SpyInstance;
  let roleRow: any;
  let tx: any;

  const isRoleQuery = (sql: string) => sql.includes('pg_roles');
  const setConfigCalls = () => tx.$queryRawUnsafe.mock.calls.filter(([sql]: any) => sql.includes('set_config'));
  const roleSwitches = () => tx.$executeRawUnsafe.mock.calls.filter(([sql]: any) => sql.includes('SET LOCAL ROLE'));

  beforeEach(() => {
    ctx = doctorCtx;
    roleRow = { is_superuser: true, has_app_user: true };
    tx = {
      $queryRawUnsafe: jest.fn((sql: string) => Promise.resolve(isRoleQuery(sql) ? [roleRow] : [])),
      $executeRawUnsafe: jest.fn().mockResolvedValue(0),
    };
    baseTransaction = jest
      .spyOn(PrismaClient.prototype as any, '$transaction')
      .mockImplementation((arg: any) => (typeof arg === 'function' ? arg(tx) : Promise.resolve(['batch'])));
    service = new PrismaService({ getContext: () => ctx } as any);
  });

  afterEach(() => {
    baseTransaction.mockRestore();
    process.env.NODE_ENV = ORIGINAL_NODE_ENV;
  });

  describe('SET LOCAL ROLE app_user', () => {
    it('switches a superuser connection to app_user for a tenant transaction', async () => {
      await service.$transaction(async () => 'ok');
      expect(roleSwitches()).toHaveLength(1);
    });

    it('a transient error reading the role fails that transaction but is not remembered', async () => {
      tx.$queryRawUnsafe.mockImplementationOnce(() => Promise.reject(new Error('connection reset')));
      await expect(service.$transaction(async () => 'ok')).rejects.toThrow('connection reset');

      // Before: the switch was disabled for good and later queries ran as superuser (RLS bypassed).
      await expect(service.$transaction(async () => 'ok')).resolves.toBe('ok');
      expect(roleSwitches()).toHaveLength(1);
    });

    it('a failing SET LOCAL ROLE aborts the transaction instead of continuing as superuser', async () => {
      tx.$executeRawUnsafe.mockRejectedValueOnce(new Error('permission denied to set role'));
      const work = jest.fn();
      await expect(service.$transaction(work)).rejects.toThrow('permission denied to set role');
      expect(work).not.toHaveBeenCalled();

      await service.$transaction(async () => 'ok');
      expect(roleSwitches()).toHaveLength(2); // tried again, not disabled
    });

    it('caches the role facts after a successful read', async () => {
      await service.$transaction(async () => 1);
      await service.$transaction(async () => 2);
      expect(tx.$queryRawUnsafe.mock.calls.filter(([sql]: any) => isRoleQuery(sql))).toHaveLength(1);
    });

    it('does not switch for a non-superuser connection or a super_admin context', async () => {
      roleRow = { is_superuser: false, has_app_user: true };
      await service.$transaction(async () => 'ok');
      expect(roleSwitches()).toHaveLength(0);

      service = new PrismaService({ getContext: () => ({ ...doctorCtx, role: 'super_admin' }) } as any);
      await service.$transaction(async () => 'ok');
      expect(roleSwitches()).toHaveLength(0);
    });

    it('refuses tenant queries in production on a superuser connection without app_user', async () => {
      process.env.NODE_ENV = 'production';
      roleRow = { is_superuser: true, has_app_user: false };
      const work = jest.fn();
      await expect(service.$transaction(work)).rejects.toThrow(/app_user role does not exist/);
      expect(work).not.toHaveBeenCalled();
    });

    it('outside production it warns once and continues without the switch', async () => {
      process.env.NODE_ENV = 'development';
      roleRow = { is_superuser: true, has_app_user: false };
      const warn = jest.spyOn((service as any).logger, 'warn').mockImplementation(() => undefined);
      await service.$transaction(async () => 1);
      await service.$transaction(async () => 2);
      expect(roleSwitches()).toHaveLength(0);
      expect(warn).toHaveBeenCalledTimes(1);
    });

    it('an unreadable role row is an error, not "not a superuser"', async () => {
      tx.$queryRawUnsafe.mockImplementationOnce(() => Promise.resolve([]));
      await expect(service.$transaction(async () => 'ok')).rejects.toThrow(/Could not determine/);
    });
  });

  describe('runSystemContext', () => {
    it('reaches the database as super_admin: no app_user switch, and the role RLS exempts', async () => {
      const contexts = new TenantContextService();
      service = new PrismaService(contexts as any);
      await contexts.runSystemContext(() => service.$transaction(async () => 'ok'));

      expect(roleSwitches()).toHaveLength(0);
      const [, , role, userId] = setConfigCalls()[0];
      expect(role).toBe('super_admin');
      expect(userId).toBe('system');
    });

    it('stays marked as a system operation', async () => {
      const contexts = new TenantContextService();
      const seen: any = await contexts.runSystemContext(() => contexts.getContext());
      expect(seen).toMatchObject({ isSystemOperation: true, isSuperAdmin: true, role: 'super_admin' });
    });

    it("any other context with role 'system' still fails closed (switches to app_user)", async () => {
      ctx = { ...doctorCtx, role: 'system', hospitalId: null };
      await service.$transaction(async () => 'ok');
      expect(roleSwitches()).toHaveLength(1);
    });
  });

  describe('direct prisma.$transaction(async tx => ...)', () => {
    it('applies the request tenant scope before the callback runs', async () => {
      const order: string[] = [];
      tx.$queryRawUnsafe.mockImplementation((sql: string, ...params: any[]) => {
        if (sql.includes('set_config')) order.push(`scope:${params.join('|')}`);
        return Promise.resolve(isRoleQuery(sql) ? [roleRow] : []);
      });
      await service.$transaction(async () => {
        order.push('callback');
      });
      expect(order).toEqual(['scope:hosp-1|doctor|u-1|', 'callback']);
    });

    it.each([
      ['no request context', () => undefined],
      ['an unauthenticated context', () => ({ isUnauthenticated: true })],
    ])('is left unscoped with %s', async (_label, getCtx) => {
      ctx = getCtx();
      await service.$transaction(async () => 'ok');
      expect(tx.$queryRawUnsafe).not.toHaveBeenCalled();
    });

    it('is left unscoped when RLS provably cannot apply', async () => {
      service._rlsCannotApply = true;
      await service.$transaction(async () => 'ok');
      expect(tx.$queryRawUnsafe).not.toHaveBeenCalled();
    });

    it('withTenantContext scopes once, with its explicit context', async () => {
      await service.withTenantContext({ hospitalId: 'hosp-9', role: 'nurse', userId: 'u-9' }, async () => 'ok');
      const calls = setConfigCalls();
      expect(calls).toHaveLength(1);
      expect(calls[0].slice(1)).toEqual(['hosp-9', 'nurse', 'u-9', '']);
    });

    it('strips the internal flag before calling Prisma', async () => {
      await service.$transaction(async () => 'ok', { timeout: 5000, [SKIP_AMBIENT_SCOPE]: true });
      expect(baseTransaction.mock.calls[0][1]).toEqual({ timeout: 5000 });
      expect(tx.$queryRawUnsafe).not.toHaveBeenCalled();
    });

    it('passes batch (array) transactions through unchanged', async () => {
      const queries = [Promise.resolve(1)];
      await expect(service.$transaction(queries)).resolves.toEqual(['batch']);
      expect(baseTransaction.mock.calls[0][0]).toBe(queries);
    });
  });
});
