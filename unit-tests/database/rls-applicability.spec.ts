import { PrismaService } from '../../backend/src/database/prisma.service';
import { findLiveUser } from '../../backend/src/auth/live-user-lookup';

/**
 * The per-query tenant transaction (BEGIN, set_config, query, COMMIT) exists only to feed
 * PostgreSQL Row-Level Security policies. It may be skipped ONLY when PostgreSQL guarantees
 * that RLS cannot apply to the connection: role has BYPASSRLS and is not a superuser.
 * Every other case, including detection failure, must keep the transaction.
 */
describe('PrismaService RLS applicability detection', () => {
  const ORIGINAL_ENV = process.env.DB_ALWAYS_SCOPE_TENANT_TX;
  let service: any;

  beforeEach(() => {
    delete process.env.DB_ALWAYS_SCOPE_TENANT_TX;
    service = new PrismaService();
  });
  afterEach(() => {
    if (ORIGINAL_ENV === undefined) delete process.env.DB_ALWAYS_SCOPE_TENANT_TX;
    else process.env.DB_ALWAYS_SCOPE_TENANT_TX = ORIGINAL_ENV;
  });

  const withRole = (rows: any) => { service.$queryRawUnsafe = jest.fn().mockResolvedValue(rows); };

  it('is off by default (tenant transaction kept)', () => {
    expect(service.rlsCannotApply).toBe(false);
  });

  it('turns on only for a BYPASSRLS, non-superuser role', async () => {
    withRole([{ rolsuper: false, rolbypassrls: true }]);
    await service.detectRlsApplicability();
    expect(service.rlsCannotApply).toBe(true);
  });

  it.each([
    ['role does not bypass RLS (production app role)', [{ rolsuper: false, rolbypassrls: false }]],
    ['superuser (code switches to app_user, RLS applies)', [{ rolsuper: true, rolbypassrls: true }]],
    ['role not found', []],
    ['unexpected answer', [{}]],
  ])('stays off when %s', async (_label, rows) => {
    withRole(rows);
    await service.detectRlsApplicability();
    expect(service.rlsCannotApply).toBe(false);
  });

  it('stays off when the role cannot be read', async () => {
    service.$queryRawUnsafe = jest.fn().mockRejectedValue(new Error('permission denied'));
    await service.detectRlsApplicability();
    expect(service.rlsCannotApply).toBe(false);
  });

  it('can be forced off with DB_ALWAYS_SCOPE_TENANT_TX=true', async () => {
    process.env.DB_ALWAYS_SCOPE_TENANT_TX = 'true';
    const query = jest.fn().mockResolvedValue([{ rolsuper: false, rolbypassrls: true }]);
    service.$queryRawUnsafe = query;
    await service.detectRlsApplicability();
    expect(service.rlsCannotApply).toBe(false);
    expect(query).not.toHaveBeenCalled();
  });

  it('withTenantContext keeps its transaction and sets the RLS context when RLS can apply', async () => {
    const tx = {};
    const transaction = jest.fn(async (fn: any) => fn(tx));
    const apply = jest.fn().mockResolvedValue(undefined);
    service.$transaction = transaction;
    service.applyTenantContext = apply;
    const fn = jest.fn().mockResolvedValue('ok');

    await expect(service.withTenantContext({ hospitalId: 'h-1', role: 'doctor', userId: 'u-1' }, fn)).resolves.toBe('ok');
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(apply).toHaveBeenCalledWith(tx, { hospitalId: 'h-1', role: 'doctor', userId: 'u-1' });
  });

  it('withTenantContext still uses a transaction but skips the no-op settings when RLS cannot apply', async () => {
    withRole([{ rolsuper: false, rolbypassrls: true }]);
    await service.detectRlsApplicability();
    const transaction = jest.fn(async (fn: any) => fn({}));
    const apply = jest.fn().mockResolvedValue(undefined);
    service.$transaction = transaction;
    service.applyTenantContext = apply;

    await service.withTenantContext({ hospitalId: 'h-1' }, async () => 'ok');
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(apply).not.toHaveBeenCalled();
  });
});

describe('findLiveUser query path', () => {
  const user = { id: 'u-1', isActive: true, status: 'Active' };

  it('uses a single plain query when RLS cannot apply', async () => {
    const prisma: any = { isAvailable: true, rlsCannotApply: true, user: { findFirst: jest.fn().mockResolvedValue(user) }, withTenantContext: jest.fn() };
    await expect(findLiveUser(prisma, {}, { id: 'u-1' }, { userId: 'u-1' })).resolves.toEqual(user);
    expect(prisma.user.findFirst).toHaveBeenCalledWith({ where: { id: 'u-1' } });
    expect(prisma.withTenantContext).not.toHaveBeenCalled();
  });

  it('uses the tenant transaction when RLS can apply', async () => {
    const findFirst = jest.fn().mockResolvedValue(user);
    const prisma: any = { isAvailable: true, rlsCannotApply: false, user: { findFirst: jest.fn() }, withTenantContext: jest.fn(async (_c: any, fn: any) => fn({ user: { findFirst } })) };
    await findLiveUser(prisma, {}, { id: 'u-1' }, { userId: 'u-1', hospitalId: 'h-1', role: 'doctor' });
    expect(prisma.withTenantContext).toHaveBeenCalledWith({ userId: 'u-1', hospitalId: 'h-1', role: 'doctor' }, expect.any(Function));
    expect(prisma.user.findFirst).not.toHaveBeenCalled();
  });
});
