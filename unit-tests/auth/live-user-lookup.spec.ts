import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtStrategy } from '../../backend/src/auth/strategies/jwt.strategy';
import { findLiveUser } from '../../backend/src/auth/live-user-lookup';
import { PermissionsGuard } from '../../backend/src/rbac/guards/permissions.guard';
import { ScopeGuard } from '../../backend/src/rbac/guards/scope.guard';
import { SCOPE_KEY } from '../../backend/src/rbac/decorators/scope.decorator';
import { RbacService } from '../../backend/src/rbac/rbac.service';
import { OwnershipService } from '../../backend/src/rbac/services/ownership.service';

/**
 * Regression tests for the per-request user lookup shared by JwtStrategy, PermissionsGuard
 * and ScopeGuard. Performance: one database lookup per request instead of three.
 * Security: every guard still rejects missing / inactive / locked / suspended users, and
 * a lookup is only reused for an identical query in the same request.
 */

// Dummy user only (no real data)
const activeUser = () => ({
  id: 'u-1', email: 'staff@example.test', role: 'hospital_admin', hospitalId: 'h-1',
  isActive: true, isLocked: false, status: 'Active', name: 'Test Staff',
});
const payloadFor = (u: any) => ({ sub: u.id, email: u.email, role: u.role, hospitalId: u.hospitalId });

function makePrisma(users: () => any) {
  const findFirst = jest.fn(async () => users());
  const prisma: any = {
    isAvailable: true,
    withTenantContext: jest.fn(async (_ctx: any, fn: any) => fn({ user: { findFirst } })),
  };
  return { prisma, findFirst };
}

function makeChain(prisma: any) {
  const config: any = { get: () => 'unit-test-secret' };
  const strategy = new JwtStrategy(config, prisma);
  const reflector = {
    // Permission metadata for PermissionsGuard; no scope metadata for ScopeGuard.
    getAllAndOverride: jest.fn((key: string) =>
      key === SCOPE_KEY ? undefined : [{ module: 'patients', action: 'VIEW' }],
    ),
    getAllAndMerge: jest.fn().mockReturnValue({}),
  } as unknown as Reflector;
  const rbac = { hasPermission: jest.fn().mockReturnValue(true) } as unknown as RbacService;
  const ownership = { enforcePatientIsolation: jest.fn(), enforceHospitalIsolation: jest.fn(), enforceDoctorAssignment: jest.fn() } as unknown as OwnershipService;
  const permissions = new PermissionsGuard(reflector, rbac, prisma);
  const scope = new ScopeGuard(reflector, ownership, prisma);
  const ctx = (req: any) => ({ getHandler: jest.fn(), getClass: jest.fn(), switchToHttp: () => ({ getRequest: () => req }) }) as unknown as ExecutionContext;

  /** Runs the guards in the same order as Nest: JwtAuthGuard (strategy) -> Permissions -> Scope */
  const run = async (req: any, payload: any) => {
    req.user = await strategy.validate(req, payload);
    await permissions.canActivate(ctx(req));
    await scope.canActivate(ctx(req));
    return req;
  };
  return { strategy, permissions, scope, ctx, run };
}

describe('Per-request live user lookup', () => {
  it('loads the user once for the whole guard chain of one request', async () => {
    const { prisma, findFirst } = makePrisma(activeUser);
    const { run } = makeChain(prisma);
    const req: any = { method: 'GET', params: {}, query: {}, body: {} };

    await run(req, payloadFor(activeUser()));

    expect(findFirst).toHaveBeenCalledTimes(1);
    expect(prisma.withTenantContext).toHaveBeenCalledTimes(1);
    expect(req.user).toMatchObject({ id: 'u-1', role: 'hospital_admin', hospitalId: 'h-1' });
  });

  it('never shares a lookup between two requests', async () => {
    const { prisma, findFirst } = makePrisma(activeUser);
    const { run } = makeChain(prisma);

    await run({ params: {}, query: {}, body: {} }, payloadFor(activeUser()));
    await run({ params: {}, query: {}, body: {} }, payloadFor(activeUser()));

    expect(findFirst).toHaveBeenCalledTimes(2);
  });

  it('looks the user up again when the token role differs from the live role', async () => {
    // Token says doctor, database says hospital_admin: Permissions/Scope query with the live
    // role, which is a different tenant context, so they must not reuse the first lookup.
    const { prisma, findFirst } = makePrisma(activeUser);
    const { run } = makeChain(prisma);

    await run({ params: {}, query: {}, body: {} }, { ...payloadFor(activeUser()), role: 'doctor' });

    expect(findFirst).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['missing', () => null, UnauthorizedException, UnauthorizedException],
    ['inactive', () => ({ ...activeUser(), isActive: false }), UnauthorizedException, ForbiddenException],
    ['locked', () => ({ ...activeUser(), isLocked: true }), UnauthorizedException, ForbiddenException],
    ['suspended', () => ({ ...activeUser(), status: 'Suspended' }), UnauthorizedException, ForbiddenException],
  ])('still rejects a %s user in every guard', async (_label, user, jwtErr, guardErr) => {
    const { prisma } = makePrisma(user);
    const { strategy, permissions, scope, ctx } = makeChain(prisma);
    const req: any = { params: {}, query: {}, body: {}, user: { id: 'u-1', email: 'staff@example.test', role: 'hospital_admin', hospitalId: 'h-1' } };

    await expect(strategy.validate(req, payloadFor(activeUser()))).rejects.toThrow(jwtErr);
    // The later guards see the same (reused) record and must reject it on their own too.
    await expect(permissions.canActivate(ctx(req))).rejects.toThrow(guardErr);
    await expect(scope.canActivate(ctx(req))).rejects.toThrow(guardErr);
  });

  it('treats a failed lookup as "user not found"', async () => {
    const prisma: any = { isAvailable: true, withTenantContext: jest.fn().mockRejectedValue(new Error('db down')) };
    const { strategy } = makeChain(prisma);
    await expect(strategy.validate({}, payloadFor(activeUser()))).rejects.toThrow(UnauthorizedException);
  });

  it('gives every caller its own copy of the user record', async () => {
    const { prisma } = makePrisma(activeUser);
    const req = {};
    const a = await findLiveUser(prisma, req, { id: 'u-1' }, { userId: 'u-1' });
    a.role = 'super_admin';
    const b = await findLiveUser(prisma, req, { id: 'u-1' }, { userId: 'u-1' });
    expect(b.role).toBe('hospital_admin');
  });

  it('keeps undefined and null hospital contexts apart', async () => {
    const { prisma, findFirst } = makePrisma(activeUser);
    const req = {};
    await findLiveUser(prisma, req, { id: 'u-1' }, { userId: 'u-1', hospitalId: undefined });
    await findLiveUser(prisma, req, { id: 'u-1' }, { userId: 'u-1', hospitalId: null });
    expect(findFirst).toHaveBeenCalledTimes(2);
  });

  it('does not add enumerable properties to the request', async () => {
    const { prisma } = makePrisma(activeUser);
    const req: any = { a: 1 };
    await findLiveUser(prisma, req, { id: 'u-1' }, { userId: 'u-1' });
    expect(Object.keys(req)).toEqual(['a']);
    expect(JSON.stringify(req)).toBe('{"a":1}');
  });

  it('returns null without touching the database when Prisma is unavailable', async () => {
    const { prisma, findFirst } = makePrisma(activeUser);
    prisma.isAvailable = false;
    expect(await findLiveUser(prisma, {}, { id: 'u-1' }, {})).toBeNull();
    expect(findFirst).not.toHaveBeenCalled();
  });
});
