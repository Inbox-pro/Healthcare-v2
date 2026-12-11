import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { InsuranceService } from '../../backend/src/insurance/insurance.service';
import { CreateClaimDto, UpdateClaimDto, UpdateClaimStatusDto } from '../../backend/src/insurance/dto';
import { createMockPrismaService } from '../test-mocks';

describe('InsuranceService', () => {
  let svc: InsuranceService;
  let prisma: any;
  const admin = { id: 'u-a', role: 'hospital_admin', hospitalId: 'hosp-1', name: 'Admin' };
  const patient = { id: 'pat-1', hospitalId: 'hosp-1', firstName: 'Jo', lastName: 'Doe' };
  const claim = (over: any = {}) => ({
    id: 'clm-1', claimNumber: 'CLM-1', hospitalId: 'hosp-1', patientId: 'pat-1',
    insuranceProvider: 'Acme', policyNumber: 'P-1', claimAmount: 1000, approvedAmount: 0,
    status: 'Submitted', notes: '[Treatment: OPD] ok', ...over,
  });
  const createBody = { patientId: 'pat-1', insuranceCompany: 'Acme', policyNumber: 'P-1', claimAmount: 500 };

  beforeEach(() => {
    prisma = createMockPrismaService();
    svc = new InsuranceService(prisma);
    jest.spyOn(svc as any, 'createAuditLog').mockResolvedValue(undefined);
    prisma.patient.findFirst.mockResolvedValue(patient);
    prisma.insuranceClaim.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'clm-new', ...data }));
  });

  /** findFirst returns `before`; the post-write reload returns before + written data. */
  const stage = (before: any) => {
    prisma.insuranceClaim.findFirst.mockResolvedValue(before);
    prisma.insuranceClaim.findUnique.mockImplementation(() =>
      Promise.resolve({ ...before, ...(prisma.insuranceClaim.updateMany.mock.calls.at(-1)?.[0].data ?? {}) }),
    );
  };

  describe('createClaim', () => {
    it('rejects a non-positive claim amount, a pre-set approval, and a decided status', async () => {
      await expect(svc.createClaim(admin, { ...createBody, claimAmount: 0 } as any)).rejects.toThrow(/greater than zero/);
      await expect(svc.createClaim(admin, { ...createBody, claimAmount: -5 } as any)).rejects.toThrow(/greater than zero/);
      await expect(svc.createClaim(admin, { ...createBody, approvedAmount: 400 } as any)).rejects.toThrow(/approvedAmount/);
      await expect(svc.createClaim(admin, { ...createBody, status: 'Settled' } as any)).rejects.toThrow(/Draft or Submitted/);
      expect(prisma.insuranceClaim.create).not.toHaveBeenCalled();
    });

    it('creates with a random claim number and retries a collision', async () => {
      prisma.insuranceClaim.create
        .mockRejectedValueOnce(Object.assign(new Error('dup'), { code: 'P2002' }))
        .mockImplementation(({ data }: any) => Promise.resolve({ id: 'clm-new', ...data }));
      const res = await svc.createClaim(admin, createBody as any);
      const [a, b] = prisma.insuranceClaim.create.mock.calls.map((c: any) => c[0].data.claimNumber);
      expect(b).toMatch(/^CLM-TPA-\d{8}-[0-9A-Z]{8}$/);
      expect(a).not.toBe(b);
      expect(res).toMatchObject({ status: 'Submitted', approvedAmount: 0, claimAmount: 500, hospitalId: 'hosp-1' });
    });

    it('scopes the patient lookup to the caller hospital and refuses a patient without one', async () => {
      await svc.createClaim(admin, createBody as any);
      expect(prisma.patient.findFirst.mock.calls[0][0].where.hospitalId).toBe('hosp-1');
      prisma.patient.findFirst.mockResolvedValue({ ...patient, hospitalId: null });
      const sa = { id: 's', role: 'super_admin' };
      await expect(svc.createClaim(sa, createBody as any)).rejects.toThrow(ForbiddenException);
    });

    it('a linked invoice must be this patient and the claim cannot exceed it', async () => {
      await expect(svc.createClaim(admin, { ...createBody, invoiceId: 'inv-x' } as any)).rejects.toThrow(/invoiceId/);
      prisma.invoice.findFirst.mockResolvedValue({ id: 'inv-1', netAmount: 300 });
      await expect(svc.createClaim(admin, { ...createBody, invoiceId: 'inv-1' } as any)).rejects.toThrow(/cannot exceed the invoice total/);
    });

    it('staff without a hospital cannot create', async () => {
      await expect(svc.createClaim({ id: 'n', role: 'insurance_staff' }, createBody as any)).rejects.toThrow(ForbiddenException);
    });
  });

  describe('status transitions and amounts', () => {
    it('refuses moves the lifecycle does not allow', async () => {
      stage(claim({ status: 'Settled', approvedAmount: 900 }));
      await expect(svc.updateClaimStatus(admin, 'clm-1', { status: 'Submitted' } as any)).rejects.toThrow(/final/);
      stage(claim({ status: 'Submitted' }));
      await expect(svc.updateClaimStatus(admin, 'clm-1', { status: 'Settled', approvedAmount: 900 } as any)).rejects.toThrow(
        /cannot move from 'Submitted' to 'Settled'/,
      );
      expect(prisma.insuranceClaim.updateMany).not.toHaveBeenCalled();
    });

    it('approval needs 0 < approved <= claimed', async () => {
      stage(claim());
      await expect(svc.updateClaimStatus(admin, 'clm-1', { status: 'Approved' } as any)).rejects.toThrow(/greater than zero is required/);
      await expect(svc.updateClaimStatus(admin, 'clm-1', { status: 'Approved', approvedAmount: 1500 } as any)).rejects.toThrow(
        /cannot exceed the claimed amount/,
      );
      const res = await svc.updateClaimStatus(admin, 'clm-1', { status: 'Approved', approvedAmount: 800 } as any);
      expect(prisma.insuranceClaim.updateMany).toHaveBeenCalledWith({
        where: { id: 'clm-1', status: 'Submitted' },
        data: { status: 'Approved', approvedAmount: 800 },
      });
      expect(res).toMatchObject({ status: 'Approved', approvedAmount: 800 });
    });

    it('rejection needs a reason and zeroes the approved amount', async () => {
      stage(claim({ status: 'Approved', approvedAmount: 800 }));
      await expect(svc.updateClaimStatus(admin, 'clm-1', { status: 'Rejected' } as any)).rejects.toThrow(/reason/);
      await svc.updateClaimStatus(admin, 'clm-1', { status: 'Rejected', denialReason: 'Not covered' } as any);
      expect(prisma.insuranceClaim.updateMany.mock.calls[0][0].data).toMatchObject({
        status: 'Rejected', approvedAmount: 0, denialReason: 'Not covered',
      });
    });

    it('settling stamps the settlement date', async () => {
      stage(claim({ status: 'Approved', approvedAmount: 800 }));
      await svc.updateClaimStatus(admin, 'clm-1', { status: 'Settled' } as any);
      expect(prisma.insuranceClaim.updateMany.mock.calls[0][0].data).toMatchObject({
        status: 'Settled', settlementDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      });
    });

    it('a concurrent change is reported as a conflict', async () => {
      stage(claim());
      prisma.insuranceClaim.updateMany.mockResolvedValue({ count: 0 });
      await expect(svc.updateClaimStatus(admin, 'clm-1', { status: 'Under Review' } as any)).rejects.toThrow(ConflictException);
    });

    it('updateClaim applies the same rules: no status bypass, no amount changes after a decision', async () => {
      stage(claim({ status: 'Submitted' }));
      await expect(svc.updateClaim(admin, 'clm-1', { status: 'Settled' } as any)).rejects.toThrow(/cannot move/);
      await expect(svc.updateClaim(admin, 'clm-1', { approvedAmount: 500 } as any)).resolves.toMatchObject({ approvedAmount: 0 });
      stage(claim({ status: 'Approved', approvedAmount: 800 }));
      await expect(svc.updateClaim(admin, 'clm-1', { claimAmount: 5000 } as any)).rejects.toThrow(/cannot be changed once a claim is Approved/);
      stage(claim({ status: 'Settled', approvedAmount: 800 }));
      await expect(svc.updateClaim(admin, 'clm-1', { approvedAmount: 900 } as any)).rejects.toThrow(/settled claim is final/);
    });
  });

  describe('deleteClaim', () => {
    it.each(['Approved', 'Settled', 'Under Review'])('refuses to delete a %s claim', async (status) => {
      stage(claim({ status, approvedAmount: status === 'Under Review' ? 0 : 800 }));
      await expect(svc.deleteClaim(admin, 'clm-1')).rejects.toThrow(BadRequestException);
      expect(prisma.insuranceClaim.deleteMany).not.toHaveBeenCalled();
    });

    it('deletes a submitted claim conditionally', async () => {
      stage(claim());
      await svc.deleteClaim(admin, 'clm-1');
      expect(prisma.insuranceClaim.deleteMany).toHaveBeenCalledWith({
        where: { id: 'clm-1', status: { in: ['Draft', 'Submitted', 'Rejected'] } },
      });
      prisma.insuranceClaim.deleteMany.mockResolvedValue({ count: 0 });
      await expect(svc.deleteClaim(admin, 'clm-1')).rejects.toThrow(ConflictException);
    });
  });

  describe('isolation fails closed', () => {
    it('staff without a hospital see nothing and cannot open claims', async () => {
      const n = { id: 'n', role: 'accountant' };
      await expect(svc.listClaims(n)).resolves.toEqual({ claims: [], total: 0 });
      expect(prisma.insuranceClaim.findMany).not.toHaveBeenCalled();
      stage(claim());
      await expect(svc.getClaimById(n, 'clm-1')).rejects.toThrow(ForbiddenException);
    });

    it('a claim without a hospital is refused', async () => {
      stage(claim({ hospitalId: null }));
      await expect(svc.getClaimById(admin, 'clm-1')).rejects.toThrow(ForbiddenException);
    });

    it('a patient login only matches its linked patient record, never by user id', async () => {
      const p = { id: 'pat-1', role: 'patient', hospitalId: 'hosp-1' }; // user id equals a patient id, no link
      await expect(svc.listClaims(p)).resolves.toEqual({ claims: [], total: 0 });
      stage(claim());
      await expect(svc.getClaimById(p, 'clm-1')).rejects.toThrow(ForbiddenException);
      expect(prisma.patient.findFirst).not.toHaveBeenCalled();
    });
  });
});

describe('Insurance DTOs', () => {
  const props = async (cls: any, body: any) => (await validate(plainToInstance(cls, body))).map((e) => e.property);

  it('validates amounts and statuses', async () => {
    const base = { patientId: 'p', insuranceCompany: 'A', policyNumber: 'P', claimAmount: 10 };
    expect(await props(CreateClaimDto, base)).toEqual([]);
    expect(await props(CreateClaimDto, { ...base, claimAmount: -1 })).toContain('claimAmount');
    expect(await props(CreateClaimDto, { ...base, claimAmount: 10.001 })).toContain('claimAmount');
    expect(await props(CreateClaimDto, { ...base, approvedAmount: 5 })).toContain('approvedAmount');
    expect(await props(CreateClaimDto, { ...base, status: 'Approved' })).toContain('status');
    expect(await props(UpdateClaimStatusDto, { status: 'Paid' })).toContain('status');
    expect(await props(UpdateClaimStatusDto, { status: 'Approved', approvedAmount: -3 })).toContain('approvedAmount');
    expect(await props(UpdateClaimDto, { status: 'Whatever' })).toContain('status');
  });
});
