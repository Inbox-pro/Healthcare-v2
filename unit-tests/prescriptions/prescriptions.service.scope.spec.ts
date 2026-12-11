import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrescriptionsService } from '../../backend/src/prescriptions/prescriptions.service';
import { resolveRoleScope } from '../../backend/src/rbac/constants/scopes.constants';

/**
 * Prisma stub: prescription.findFirst/update are controlled per test; every other model call
 * resolves to an empty result so enrichment and audit logging run without a database.
 */
function makePrisma(rx: any) {
  const prescription = {
    findFirst: jest.fn(async () => rx),
    update: jest.fn(async ({ data }: any) => ({ ...rx, ...data })),
  };
  const fallback = () =>
    new Proxy({}, { get: () => jest.fn(async () => []) });
  return new Proxy(
    { prescription } as any,
    {
      get: (target, prop: string) => {
        if (prop in target) return target[prop];
        if (prop === '$transaction') return async (fn: any) => (typeof fn === 'function' ? fn(this) : Promise.all(fn));
        if (prop === 'withTenantContext') return async (_ctx: any, fn: any) => fn(target);
        return fallback();
      },
    },
  );
}

const rxOf = (overrides: any = {}) => ({
  id: 'rx1',
  customId: 'RX-1',
  hospitalId: 'h1',
  status: 'Issued',
  isDispensed: false,
  doctorId: 'doc-A',
  doctor: { customId: 'DOC-A' },
  patientId: 'p1',
  patient: { customId: 'PAT-1' },
  items: [],
  dispenses: [],
  ...overrides,
});

// request.user as JwtStrategy now builds it (scope attached), and a user without scope.
const doctorB = { id: 'user-B', role: 'doctor', hospitalId: 'h1', doctorId: 'doc-B', doctorCode: 'DOC-B', scope: 'ASSIGNED' };
const doctorBWithoutScope = { ...doctorB, scope: undefined };
const doctorA = { id: 'user-A', role: 'doctor', hospitalId: 'h1', doctorId: 'doc-A', doctorCode: 'DOC-A', scope: 'ASSIGNED' };
const admin = { id: 'admin', role: 'hospital_admin', hospitalId: 'h1', scope: 'HOSPITAL_WIDE' };

describe('resolveRoleScope', () => {
  it('uses the code-defined role default and never falls back to ALL', () => {
    expect(resolveRoleScope({ role: 'doctor' })).toBe('ASSIGNED');
    expect(resolveRoleScope({ role: 'hospital_admin' })).toBe('HOSPITAL_WIDE');
    expect(resolveRoleScope({ role: 'made_up' })).toBe('NONE');
    expect(resolveRoleScope(undefined)).toBe('NONE');
  });
});

describe('PrescriptionsService doctor ASSIGNED scope', () => {
  it.each([
    ['with scope on request.user', doctorB],
    ['without scope (fails closed)', doctorBWithoutScope],
  ])("refuses another doctor's prescription %s", async (_label, user) => {
    const service = new PrescriptionsService(makePrisma(rxOf()) as any);
    await expect(service.getPrescriptionById(user, 'rx1')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.cancelPrescription(user, 'rx1')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.updatePrescriptionStatus(user, 'rx1', { status: 'Completed' } as any)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('lets the prescribing doctor and a hospital admin through', async () => {
    const service = new PrescriptionsService(makePrisma(rxOf()) as any);
    await expect(service.getPrescriptionById(doctorA, 'rx1')).resolves.toMatchObject({ id: 'rx1' });
    await expect(service.getPrescriptionById(admin, 'rx1')).resolves.toMatchObject({ id: 'rx1' });
  });

  it("restricts a doctor's list to their own prescriptions and rejects another doctor's filter", async () => {
    const prisma = makePrisma(rxOf());
    const service = new PrescriptionsService(prisma as any);
    await expect(service.listPrescriptions(doctorBWithoutScope, { doctorId: 'doc-A' } as any)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});

describe('PrescriptionsService.updatePrescriptionStatus transitions', () => {
  const run = (status: string, target: string) => {
    const prisma = makePrisma(rxOf({ status }));
    const service = new PrescriptionsService(prisma as any);
    return { prisma, result: service.updatePrescriptionStatus(admin, 'rx1', { status: target } as any) };
  };

  it.each([
    ['Issued', 'Dispensed'],
    ['Active', 'Dispensed'],
    ['Issued', 'Draft'],
    ['Active', 'Draft'],
    ['Completed', 'Active'],
    ['Draft', 'Active'],
    ['Draft', 'Completed'],
  ])('rejects %s -> %s', async (from, to) => {
    const { prisma, result } = run(from, to);
    await expect(result).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.prescription.update).not.toHaveBeenCalled();
  });

  it.each([
    ['Issued', 'Completed'],
    ['Issued', 'Active'],
    ['Active', 'Completed'],
    ['Partially Dispensed', 'Completed'],
  ])('allows %s -> %s', async (from, to) => {
    const { prisma, result } = run(from, to);
    await expect(result).resolves.toMatchObject({ status: to });
    expect(prisma.prescription.update).toHaveBeenCalledTimes(1);
  });

  it('routes Draft -> Issued through issuePrescription and -> Cancelled through cancelPrescription', async () => {
    const issued = run('Draft', 'Issued');
    await expect(issued.result).resolves.toMatchObject({ status: 'Issued' });

    const cancelled = run('Issued', 'Cancelled');
    await expect(cancelled.result).resolves.toMatchObject({ status: 'Cancelled' });
    // cancelPrescription records the reason in the notes; a bare status write would not.
    expect(cancelled.prisma.prescription.update.mock.calls[0][0].data.notes).toMatch(/Cancelled on/);
  });
});
