import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { assertSameHospital, hospitalScope } from '../../backend/src/common/utils/tenant-scope.util';
import { PrescriptionsService } from '../../backend/src/prescriptions/prescriptions.service';
import { AppointmentsService } from '../../backend/src/appointments/appointments.service';
import { DepartmentsService } from '../../backend/src/departments/departments.service';
import { RadiologyService } from '../../backend/src/radiology/radiology.service';
import { PharmacyService } from '../../backend/src/pharmacy/pharmacy.service';

/**
 * Prisma stub: every model method is a jest.fn. findFirst/findUnique return `record`, list
 * calls return [] and counts 0, so each test can see which where-clause a service built.
 */
function makePrisma(record: any = null) {
  const models: Record<string, any> = {};
  const model = (name: string) =>
    (models[name] ??= {
      findFirst: jest.fn(async () => record),
      findUnique: jest.fn(async () => record),
      findMany: jest.fn(async () => []),
      count: jest.fn(async () => 0),
      update: jest.fn(async ({ data }: any) => ({ ...record, ...data })),
      create: jest.fn(async ({ data }: any) => data),
    });
  const proxy: any = new Proxy(models, {
    get: (_t, prop: string) => {
      if (prop === 'then') return undefined; // not a thenable
      if (prop === '$transaction') return async (fn: any) => (typeof fn === 'function' ? fn(proxy) : Promise.all(fn));
      if (prop === 'withTenantContext') return async (_ctx: any, fn: any) => fn(proxy);
      return model(prop);
    },
  });
  return proxy;
}
const prismaFor = (record: any = null): any => makePrisma(record);

// Non-super-admin staff whose account has no hospital (the case that used to see everything).
const unassignedAdmin = { id: 'u0', role: 'hospital_admin' };
const unassignedPharmacist = { id: 'u1', role: 'pharmacist' };
const adminH1 = { id: 'u2', role: 'hospital_admin', hospitalId: 'h1' };
const superAdmin = { id: 'root', role: 'super_admin' };

describe('tenant-scope helpers', () => {
  it('assertSameHospital refuses a caller or record without a hospital, and other hospitals', () => {
    expect(() => assertSameHospital(unassignedAdmin, 'h1')).toThrow(ForbiddenException);
    expect(() => assertSameHospital(adminH1, null)).toThrow(ForbiddenException);
    expect(() => assertSameHospital(adminH1, 'h2')).toThrow(ForbiddenException);
    expect(() => assertSameHospital(adminH1, 'h1')).not.toThrow();
    expect(() => assertSameHospital(superAdmin, null)).not.toThrow();
  });

  it('hospitalScope: none for super admin, own hospital, or null (= nothing) when unassigned', () => {
    expect(hospitalScope(superAdmin)).toBeUndefined();
    expect(hospitalScope(adminH1)).toEqual({ hospitalId: 'h1' });
    expect(hospitalScope(unassignedAdmin)).toBeNull();
  });
});

describe('services fail closed for staff without a hospital', () => {
  const rx = { id: 'rx1', customId: 'RX-1', hospitalId: 'h1', status: 'Issued', doctorId: 'd1', items: [], dispenses: [] };

  it('prescriptions.getPrescriptionById', async () => {
    const service = new PrescriptionsService(prismaFor(rx));
    await expect(service.getPrescriptionById(unassignedAdmin, 'rx1')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('appointments.getAppointmentById and listAppointments', async () => {
    const appt = { id: 'a1', hospitalId: 'h1', patientId: 'p1', doctorId: 'd1', status: 'Scheduled' };
    const prisma = prismaFor(appt);
    const service = new AppointmentsService(prisma, {} as any);
    await expect(service.getAppointmentById(unassignedAdmin, 'a1')).rejects.toBeInstanceOf(ForbiddenException);

    await service.listAppointments(unassignedAdmin, {} as any).catch(() => undefined);
    const where = prisma.appointment.findMany.mock.calls[0]?.[0]?.where;
    expect(where).toMatchObject({ id: { in: [] } });
  });

  it('departments.listDepartments and getDepartmentById', async () => {
    const prisma = prismaFor({ id: 'dep1', hospitalId: 'h1', name: 'Cardiology', code: 'CARD' });
    const service = new DepartmentsService(prisma);
    await expect(service.listDepartments(unassignedAdmin)).resolves.toEqual([]);
    expect(prisma.department.findMany).not.toHaveBeenCalled();
    await expect(service.getDepartmentById(unassignedAdmin, 'CARD')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('departments.getDepartmentById looks codes up only in the caller hospital', async () => {
    const prisma = prismaFor({ id: 'dep1', hospitalId: 'h1', name: 'Cardiology', code: 'CARD' });
    await new DepartmentsService(prisma).getDepartmentById(adminH1, 'CARD');
    expect(prisma.department.findFirst.mock.calls[0][0].where).toMatchObject({ hospitalId: 'h1' });
  });

  it('radiology: listTests, listOrders, createOrder and getOrder', async () => {
    const service = new RadiologyService({} as any, prismaFor({ id: 'o1', hospitalId: 'h1' }));
    await expect(service.listTests(unassignedAdmin, {} as any)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.listOrders(unassignedAdmin, {} as any)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.createOrder(unassignedAdmin, {} as any)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('radiology: an order without a hospital is refused, a shared-catalogue test stays readable', async () => {
    const orphanOrder = new RadiologyService({} as any, prismaFor({ id: 'o1', hospitalId: null, patient: {} }));
    await expect(orphanOrder.getOrderById(adminH1, 'o1')).rejects.toBeInstanceOf(ForbiddenException);

    const sharedTest = new RadiologyService({} as any, prismaFor({ id: 't1', hospitalId: null, code: 'XR', name: 'X-Ray' }));
    await expect(sharedTest.getTestById(adminH1, 't1')).resolves.toBeTruthy();
  });

  it('pharmacy.dispensePrescription: refuses unassigned callers and hospital-less prescriptions', async () => {
    const service = new PharmacyService(prismaFor(rx));
    await expect(service.dispensePrescription(unassignedPharmacist, 'rx1', {} as any)).rejects.toBeInstanceOf(
      ForbiddenException,
    );

    const orphan = new PharmacyService(prismaFor({ ...rx, hospitalId: null }));
    await expect(
      orphan.dispensePrescription({ ...unassignedPharmacist, hospitalId: 'h1' }, 'rx1', {} as any),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
