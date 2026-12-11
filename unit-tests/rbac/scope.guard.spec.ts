import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ScopeGuard, scopeSatisfies } from '../../backend/src/rbac/guards/scope.guard';
import {
  EnforceHospitalIsolation,
  EnforceNurseWardAssignment,
  ISOLATION_OPTIONS_KEY,
} from '../../backend/src/rbac/decorators/scope.decorator';
import { OwnershipService } from '../../backend/src/rbac/services/ownership.service';
import { createMockPrismaService } from '../test-mocks';

describe('ScopeGuard (Unit)', () => {
  let guard: ScopeGuard;
  let mockReflector: Partial<Reflector>;
  let mockOwnershipService: Partial<OwnershipService>;
  let mockPrisma: any;

  beforeEach(() => {
    mockReflector = {
      getAllAndOverride: jest.fn(),
      getAllAndMerge: jest.fn().mockReturnValue({}),
    };
    mockOwnershipService = {
      verifyPatientOwnership: jest.fn().mockReturnValue(true),
      enforcePatientIsolation: jest.fn(),
      verifyHospitalIsolation: jest.fn().mockReturnValue(true),
      enforceHospitalIsolation: jest.fn(),
    };
    mockPrisma = createMockPrismaService();

    guard = new ScopeGuard(
      mockReflector as Reflector,
      mockOwnershipService as OwnershipService,
      mockPrisma,
    );
  });

  const createMockContext = (requestData: any): ExecutionContext => {
    return {
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: () => ({
        getRequest: () => requestData,
      }),
    } as unknown as ExecutionContext;
  };

  it('should throw UnauthorizedException if request has no user', async () => {
    const context = createMockContext({});
    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException);
  });

  it('should throw UnauthorizedException if live user not found in database', async () => {
    const context = createMockContext({ user: { id: 'usr-999', role: 'doctor' } });
    mockPrisma.user.findFirst.mockResolvedValue(null);

    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException);
  });

  it('should throw ForbiddenException if insurance staff tries to create a patient', async () => {
    const request = {
      user: { id: 'ins-1', role: 'insurance_staff' },
      method: 'POST',
      path: '/api/patients',
      url: '/api/patients',
      body: { firstName: 'John' },
    };
    const context = createMockContext(request);

    mockPrisma.user.findFirst.mockResolvedValue({
      id: 'ins-1',
      role: 'insurance_staff',
      isActive: true,
      status: 'Active',
    });

    await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
  });

  it('should throw ForbiddenException if user attempts cross-hospital manipulation', async () => {
    const request = {
      user: { id: 'nurse-1', role: 'nurse', hospitalId: 'hosp-A' },
      method: 'POST',
      body: { hospitalId: 'hosp-B' },
      query: {},
      params: {},
    };
    const context = createMockContext(request);

    mockPrisma.user.findFirst.mockResolvedValue({
      id: 'nurse-1',
      role: 'nurse',
      hospitalId: 'hosp-A',
      isActive: true,
      status: 'Active',
    });

    (mockOwnershipService.enforceHospitalIsolation as jest.Mock).mockImplementation(() => {
      throw new ForbiddenException('Cross-hospital record access is strictly prohibited.');
    });

    await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
  });

  it('should allow Super Admin full cross-hospital access', async () => {
    const request = {
      user: { id: 'admin-1', role: 'super_admin' },
      method: 'POST',
      body: { hospitalId: 'hosp-ANY' },
      query: {},
      params: {},
    };
    const context = createMockContext(request);

    mockPrisma.user.findFirst.mockResolvedValue({
      id: 'admin-1',
      role: 'super_admin',
      hospitalId: null,
      isActive: true,
      status: 'Active',
    });

    const result = await guard.canActivate(context);
    expect(result).toBe(true);
  });

  describe('with the real OwnershipService', () => {
    let realGuard: ScopeGuard;

    beforeEach(() => {
      realGuard = new ScopeGuard(mockReflector as Reflector, new OwnershipService(), mockPrisma);
    });

    const activeUser = (overrides: any) => ({ isActive: true, status: 'Active', ...overrides });

    it('denies a facility user with no hospital assignment who targets a hospital (fail closed)', async () => {
      mockPrisma.user.findFirst.mockResolvedValue(activeUser({ id: 'rec-1', role: 'receptionist', hospitalId: null }));
      const context = createMockContext({
        user: { id: 'rec-1', role: 'receptionist', hospitalId: 'hosp-A' },
        body: { hospitalId: 'hosp-A' },
        query: {},
        params: {},
      });

      await expect(realGuard.canActivate(context)).rejects.toThrow(ForbiddenException);
    });

    it('does not fall back to the token hospitalId when the live user has none', async () => {
      mockPrisma.user.findFirst.mockResolvedValue(activeUser({ id: 'rec-1', role: 'receptionist', hospitalId: null }));
      const request: any = {
        user: { id: 'rec-1', role: 'receptionist', hospitalId: 'hosp-A' },
        body: {},
        query: {},
        params: {},
      };

      await realGuard.canActivate(createMockContext(request));
      expect(request.user.hospitalId).toBeUndefined();
    });

    it('does not keep doctor/patient links from the token once the live record has cleared them', async () => {
      mockPrisma.user.findFirst.mockResolvedValue(
        activeUser({ id: 'u-1', role: 'doctor', hospitalId: 'hosp-A', doctorId: null, doctorCode: null, patientId: null, patientCode: null }),
      );
      const request: any = {
        user: { id: 'u-1', role: 'doctor', hospitalId: 'hosp-A', doctorId: 'doc-old', doctorCode: 'DOC-OLD', patientId: 'pat-old', patientCode: 'PAT-OLD' },
        body: {},
        query: {},
        params: {},
      };

      await realGuard.canActivate(createMockContext(request));
      expect(request.user).toMatchObject({ doctorId: undefined, doctorCode: undefined, patientId: undefined, patientCode: undefined });
      expect(request.user.scope).toBe('ASSIGNED');
    });

    it('allows same-hospital access for an assigned facility user', async () => {
      mockPrisma.user.findFirst.mockResolvedValue(activeUser({ id: 'rec-1', role: 'receptionist', hospitalId: 'hosp-A' }));
      const context = createMockContext({
        user: { id: 'rec-1', role: 'receptionist', hospitalId: 'hosp-A' },
        query: { hospitalId: 'hosp-A' },
        body: {},
        params: {},
      });

      await expect(realGuard.canActivate(context)).resolves.toBe(true);
    });

    it('enforces @RequireScope against the role scope', async () => {
      (mockReflector.getAllAndOverride as jest.Mock).mockReturnValue('HOSPITAL_WIDE');

      mockPrisma.user.findFirst.mockResolvedValue(activeUser({ id: 'doc-1', role: 'doctor', hospitalId: 'hosp-A' }));
      await expect(
        realGuard.canActivate(createMockContext({ user: { id: 'doc-1', role: 'doctor' }, body: {}, query: {}, params: {} })),
      ).rejects.toThrow(/requires HOSPITAL_WIDE scope/);

      mockPrisma.user.findFirst.mockResolvedValue(activeUser({ id: 'adm-1', role: 'hospital_admin', hospitalId: 'hosp-A' }));
      await expect(
        realGuard.canActivate(createMockContext({ user: { id: 'adm-1', role: 'hospital_admin' }, body: {}, query: {}, params: {} })),
      ).resolves.toBe(true);
    });

    describe('nurse ward assignment', () => {
      beforeEach(() => {
        (mockReflector.getAllAndMerge as jest.Mock).mockReturnValue({ checkNurseWardAssignment: true });
        mockPrisma.user.findFirst.mockResolvedValue(activeUser({ id: 'nur-1', role: 'nurse', hospitalId: 'hosp-A' }));
      });

      const nurseRequest = (query: any) =>
        createMockContext({ user: { id: 'nur-1', role: 'nurse' }, query, body: {}, params: {} });

      it('allows the nurse assigned ward (case-insensitive)', async () => {
        mockPrisma.nurse.findFirst.mockResolvedValue({ assignedWard: 'ICU' });
        await expect(realGuard.canActivate(nurseRequest({ wardType: 'icu' }))).resolves.toBe(true);
      });

      it('denies a different ward', async () => {
        mockPrisma.nurse.findFirst.mockResolvedValue({ assignedWard: 'ICU' });
        await expect(realGuard.canActivate(nurseRequest({ wardType: 'General Ward' }))).rejects.toThrow(
          /not assigned to this inpatient care ward/,
        );
      });

      it('denies a nurse with no assigned ward who targets a ward (fail closed)', async () => {
        mockPrisma.nurse.findFirst.mockResolvedValue({ assignedWard: null });
        await expect(realGuard.canActivate(nurseRequest({ ward: 'ICU' }))).rejects.toThrow(ForbiddenException);
      });

      it('skips the nurse lookup when no ward is targeted', async () => {
        await expect(realGuard.canActivate(nurseRequest({}))).resolves.toBe(true);
        expect(mockPrisma.nurse.findFirst).not.toHaveBeenCalled();
      });

      it('is not applied on routes that do not opt in', async () => {
        (mockReflector.getAllAndMerge as jest.Mock).mockReturnValue({});
        await expect(realGuard.canActivate(nurseRequest({ wardType: 'General Ward' }))).resolves.toBe(true);
      });
    });
  });
});

describe('scopeSatisfies', () => {
  it('ranks scopes by breadth and treats MINIMUM_CLAIM as a separate restricted view', () => {
    expect(scopeSatisfies('ALL', 'OWN')).toBe(true);
    expect(scopeSatisfies('HOSPITAL_WIDE', 'ASSIGNED')).toBe(true);
    expect(scopeSatisfies('ASSIGNED', 'HOSPITAL_WIDE')).toBe(false);
    expect(scopeSatisfies('OWN', 'ASSIGNED')).toBe(false);
    expect(scopeSatisfies('MINIMUM_CLAIM', 'OWN')).toBe(false);
    expect(scopeSatisfies('HOSPITAL_WIDE', 'MINIMUM_CLAIM')).toBe(true);
    expect(scopeSatisfies('ASSIGNED', 'MINIMUM_CLAIM')).toBe(false);
    expect(scopeSatisfies('NONE', 'NONE')).toBe(true);
  });
});

describe('isolation decorators', () => {
  it('merge when stacked instead of overwriting each other', () => {
    @EnforceHospitalIsolation()
    @EnforceNurseWardAssignment()
    class Stacked {}

    expect(Reflect.getMetadata(ISOLATION_OPTIONS_KEY, Stacked)).toEqual({
      checkHospitalIsolation: true,
      checkNurseWardAssignment: true,
    });
  });
});

