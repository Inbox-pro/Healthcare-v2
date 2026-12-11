import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  InternalServerErrorException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PatientsService } from '../../backend/src/patients/patients.service';
import { OwnershipService } from '../../backend/src/rbac/services/ownership.service';
import { CreatePortalAccountDto, PatientQueryDto } from '../../backend/src/patients/dto';
import { createMockPrismaService } from '../test-mocks';

const p2002 = (target: any) =>
  Object.assign(new Error('Unique constraint failed'), { code: 'P2002', meta: { target } });

describe('PatientsService hardening', () => {
  let service: PatientsService;
  let mockPrisma: any;

  const staff = { id: 'rec-1', role: 'receptionist', hospitalId: 'hosp-1' };
  const unassigned = { id: 'rec-2', role: 'receptionist', hospitalId: null };
  const orphanPatient = { id: 'pat-x', customId: 'P-X', firstName: 'O', lastName: 'P', hospitalId: null };
  const patientH1 = { id: 'pat-1', customId: 'P-1', firstName: 'A', lastName: 'B', hospitalId: 'hosp-1' };

  const baseCreate = {
    firstName: 'Alice',
    lastName: 'Smith',
    dateOfBirth: '1995-01-01',
    gender: 'Female',
    bloodGroup: 'O+',
    phone: '555-0100',
    address: '1 Main St',
    emergencyContact: { name: 'Bob', phone: '555-0101' },
  };

  beforeEach(() => {
    mockPrisma = createMockPrismaService();
    service = new PatientsService(new OwnershipService(), mockPrisma);
  });

  describe('fail-closed tenant isolation', () => {
    it('listPatients returns nothing for an unassigned staff user instead of all hospitals', async () => {
      const result = await service.listPatients(unassigned, { page: 1, limit: 20 } as any);
      expect(result.data).toEqual([]);
      expect(mockPrisma.patient.findMany).not.toHaveBeenCalled();
    });

    it('listPatients scopes an unassigned doctor to nothing as well', async () => {
      const result = await service.listPatients(
        { id: 'doc-1', role: 'doctor', hospitalId: null, doctorId: 'd1' },
        { page: 1, limit: 20 } as any,
      );
      expect(result.data).toEqual([]);
      expect(mockPrisma.patient.findMany).not.toHaveBeenCalled();
    });

    it('getPatientById denies an unassigned staff user', async () => {
      mockPrisma.patient.findFirst.mockResolvedValue(patientH1);
      await expect(service.getPatientById(unassigned, 'pat-1')).rejects.toThrow(ForbiddenException);
    });

    it('getPatientById denies a patient record that has no hospital', async () => {
      mockPrisma.patient.findFirst.mockResolvedValue(orphanPatient);
      await expect(service.getPatientById(staff, 'pat-x')).rejects.toThrow(ForbiddenException);
    });

    it('updatePatient, updatePatientStatus and deletePatient deny an unassigned user', async () => {
      mockPrisma.patient.findFirst.mockResolvedValue(patientH1);
      await expect(service.updatePatient(unassigned, 'pat-1', { phone: '1' } as any)).rejects.toThrow(ForbiddenException);
      await expect(service.updatePatientStatus(unassigned, 'pat-1', { status: 'Active' } as any)).rejects.toThrow(ForbiddenException);
      await expect(service.deletePatient(unassigned, 'pat-1')).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.patient.update).not.toHaveBeenCalled();
    });

    it('createPatientPortalAccount denies a patient with no hospital', async () => {
      mockPrisma.patient.findFirst.mockResolvedValue({ ...orphanPatient, email: 'o@x.org' });
      await expect(service.createPatientPortalAccount(staff, 'pat-x', {})).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.user.create).not.toHaveBeenCalled();
    });

    it('updatePatient rejects a hospitalId on a record that has none', async () => {
      mockPrisma.patient.findFirst.mockResolvedValue(orphanPatient);
      await expect(
        service.updatePatient({ id: 'sa', role: 'super_admin' }, 'pat-x', { hospitalId: 'hosp-9' } as any),
      ).rejects.toThrow(/Cannot move patient/);
    });
  });

  describe('department filter', () => {
    it('resolves a department name to ids within the user hospital', async () => {
      mockPrisma.department.findMany.mockResolvedValue([{ id: 'dep-1' }]);
      await service.listPatients(staff, { page: 1, limit: 20, department: 'Cardiology' } as any);

      expect(mockPrisma.department.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ hospitalId: 'hosp-1' }) }),
      );
      expect(mockPrisma.patient.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ departmentId: { in: ['Cardiology', 'dep-1'] } }),
        }),
      );
    });
  });

  describe('createPatient atomicity and customId allocation', () => {
    it('validates the portal request before writing the patient', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ id: 'existing' });
      await expect(
        service.createPatient(staff, { ...baseCreate, email: 'a@x.org', createPortalAccount: true } as any),
      ).rejects.toThrow(ConflictException);
      expect(mockPrisma.patient.create).not.toHaveBeenCalled();
    });

    it('creates the patient and portal user in the same transaction', async () => {
      await service.createPatient(staff, { ...baseCreate, email: 'a@x.org', createPortalAccount: true } as any);
      expect(mockPrisma.withTenantContext).toHaveBeenCalledTimes(1);
      expect(mockPrisma.patient.create).toHaveBeenCalledTimes(1);
      expect(mockPrisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ role: 'patient', email: 'a@x.org' }) }),
      );
    });

    it('a portal user failure propagates (transaction rolls back) instead of leaving an orphan', async () => {
      mockPrisma.user.create.mockRejectedValueOnce(p2002(['email']));
      await expect(
        service.createPatient(staff, { ...baseCreate, email: 'a@x.org', createPortalAccount: true } as any),
      ).rejects.toThrow(ConflictException);
    });

    it('retries with a new ID when an auto-generated customId collides', async () => {
      mockPrisma.patient.create
        .mockRejectedValueOnce(p2002(['customId']))
        .mockImplementation(({ data }: any) => Promise.resolve({ id: 'pat-new', ...data }));
      // First allocation: P10001 is free; after the collision it is seen as taken.
      mockPrisma.patient.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: 'other' })
        .mockResolvedValue(null);

      const result = await service.createPatient(staff, baseCreate as any);

      expect(mockPrisma.patient.create).toHaveBeenCalledTimes(2);
      expect(mockPrisma.patient.create.mock.calls[0][0].data.customId).toBe('P10001');
      expect(result.customId).toBe('P10002');
    });

    it('does not retry a requested customId that collides', async () => {
      mockPrisma.patient.create.mockRejectedValue(p2002(['customId']));
      await expect(
        service.createPatient(staff, { ...baseCreate, customId: 'MINE-1' } as any),
      ).rejects.toThrow(/MINE-1/);
      expect(mockPrisma.patient.create).toHaveBeenCalledTimes(1);
    });
  });

  describe('status and delete transactions', () => {
    it('updatePatientStatus updates patient and portal user inside one transaction', async () => {
      mockPrisma.patient.findFirst.mockResolvedValue(patientH1);
      await service.updatePatientStatus(staff, 'pat-1', { status: 'Discharged' } as any);
      expect(mockPrisma.withTenantContext).toHaveBeenCalledTimes(1);
      expect(mockPrisma.user.updateMany).toHaveBeenCalledWith({
        where: { patientId: 'pat-1' },
        data: { isActive: false, status: 'Inactive' },
      });
    });

    it('deletePatient fails as a whole if deactivating the user fails', async () => {
      mockPrisma.patient.findFirst.mockResolvedValue(patientH1);
      mockPrisma.user.updateMany.mockRejectedValueOnce(new Error('write failed'));
      await expect(service.deletePatient(staff, 'pat-1')).rejects.toThrow('write failed');
      expect(mockPrisma.withTenantContext).toHaveBeenCalledTimes(1);
    });
  });

  describe('previously dropped DTO fields', () => {
    it('createPatient persists address, department, middle name and nested insurance', async () => {
      mockPrisma.department.findFirst.mockResolvedValue({ id: 'dep-1' });
      await service.createPatient(staff, {
        ...baseCreate,
        middleName: 'Jane',
        state: 'NY',
        country: 'USA',
        postalCode: '10001',
        departmentId: 'dep-1',
        insurance: { provider: 'Acme', policyNumber: 'POL-1', coverageAmount: 5000, validUntil: '2030-01-01' },
      } as any);

      expect(mockPrisma.patient.create.mock.calls[0][0].data).toEqual(
        expect.objectContaining({
          middleName: 'Jane',
          state: 'NY',
          country: 'USA',
          postalCode: '10001',
          departmentId: 'dep-1',
          insuranceProvider: 'Acme',
          insurancePolicyNumber: 'POL-1',
          insuranceCoverageAmount: 5000,
          insuranceValidUntil: '2030-01-01',
        }),
      );
    });

    it('createPatient rejects a department from another hospital', async () => {
      mockPrisma.department.findFirst.mockResolvedValue(null);
      await expect(
        service.createPatient(staff, { ...baseCreate, departmentId: 'dep-other' } as any),
      ).rejects.toThrow(BadRequestException);
      expect(mockPrisma.patient.create).not.toHaveBeenCalled();
    });

    it('updatePatient (staff) persists the same fields', async () => {
      mockPrisma.patient.findFirst.mockResolvedValue(patientH1);
      mockPrisma.department.findFirst.mockResolvedValue({ id: 'dep-1' });
      await service.updatePatient(staff, 'pat-1', {
        middleName: 'Jane',
        state: 'CA',
        country: 'USA',
        postalCode: '90001',
        departmentId: 'dep-1',
        insurance: { coverageAmount: 100, validTill: '2031-01-01' },
      } as any);

      expect(mockPrisma.patient.update.mock.calls[0][0].data).toEqual({
        middleName: 'Jane',
        state: 'CA',
        country: 'USA',
        postalCode: '90001',
        departmentId: 'dep-1',
        insuranceCoverageAmount: 100,
        insuranceValidUntil: '2031-01-01',
      });
    });

    it('updatePatient (patient self-service) may update address fields but not middleName', async () => {
      const self = { id: 'u-p', role: 'patient', patientId: 'pat-1', patientCode: 'P-1', hospitalId: 'hosp-1' };
      mockPrisma.patient.findFirst.mockResolvedValue(patientH1);

      await service.updatePatient(self, 'pat-1', { postalCode: '12345', state: 'TX' } as any);
      expect(mockPrisma.patient.update.mock.calls[0][0].data).toEqual({ postalCode: '12345', state: 'TX' });

      await expect(
        service.updatePatient(self, 'pat-1', { middleName: 'X' } as any),
      ).rejects.toThrow(/middleName/);
    });
  });
});

describe('PatientsService second review fixes', () => {
  let service: PatientsService;
  let mockPrisma: any;

  const staff = { id: 'rec-1', role: 'receptionist', hospitalId: 'hosp-1' };
  const admin = { id: 'ha-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
  const self = { id: 'u-p', role: 'patient', patientId: 'pat-1', patientCode: 'P100', hospitalId: 'hosp-1' };
  const ownRecord = { id: 'pat-1', customId: 'P100', firstName: 'A', lastName: 'B', hospitalId: 'hosp-1', isActive: true };
  const caseTwin = { id: 'pat-2', customId: 'p100', firstName: 'C', lastName: 'D', hospitalId: 'hosp-1', isActive: true };

  const baseCreate = {
    firstName: 'Alice',
    lastName: 'Smith',
    dateOfBirth: '1995-01-01',
    gender: 'Female',
    bloodGroup: 'O+',
    phone: '555-0100',
    address: '1 Main St',
    emergencyContact: { name: 'Bob', phone: '555-0101' },
  };

  beforeEach(() => {
    mockPrisma = createMockPrismaService();
    service = new PatientsService(new OwnershipService(), mockPrisma);
  });

  describe('case-variant customId cannot expose another patient', () => {
    it('getPatientById denies a patient the record of a case-variant twin', async () => {
      mockPrisma.patient.findFirst.mockResolvedValue(caseTwin);
      await expect(service.getPatientById(self, 'p100')).rejects.toThrow(ForbiddenException);
    });

    it('getPatientById uses an exact customId match for patients', async () => {
      mockPrisma.patient.findFirst.mockResolvedValue(ownRecord);
      await service.getPatientById(self, 'P100');
      expect(mockPrisma.patient.findFirst.mock.calls[0][0].where.OR[1]).toEqual({ customId: 'P100' });
    });

    it('listPatients scopes a patient with exact matches only', async () => {
      await service.listPatients(self, { page: 1, limit: 20 } as any);
      expect(mockPrisma.patient.findMany.mock.calls[0][0].where.OR).toEqual([
        { id: 'pat-1' },
        { customId: 'P100' },
      ]);
    });

    it('listPatients accepts the patient own code in any case as a filter', async () => {
      await expect(service.listPatients(self, { page: 1, limit: 20, customId: 'p100' } as any)).resolves.toBeDefined();
    });

    it('updatePatient checks ownership against the loaded record', async () => {
      mockPrisma.patient.findFirst.mockResolvedValue(caseTwin);
      await expect(service.updatePatient(self, 'p100', { phone: '1' } as any)).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.patient.update).not.toHaveBeenCalled();
    });

    it('createPatient rejects a requested customId that differs from an existing one only by case', async () => {
      mockPrisma.patient.findFirst.mockResolvedValueOnce({ id: 'pat-1' });
      await expect(service.createPatient(staff, { ...baseCreate, customId: 'p100' } as any)).rejects.toThrow(
        ConflictException,
      );
      expect(mockPrisma.patient.create).not.toHaveBeenCalled();
    });
  });

  describe('database errors are not reported as "not found"', () => {
    it.each([
      ['getPatientById', (s: PatientsService) => s.getPatientById(staff, 'pat-1')],
      ['updatePatient', (s: PatientsService) => s.updatePatient(staff, 'pat-1', { phone: '1' } as any)],
      ['updatePatientStatus', (s: PatientsService) => s.updatePatientStatus(staff, 'pat-1', { status: 'Active' } as any)],
      ['deletePatient', (s: PatientsService) => s.deletePatient(admin, 'pat-1')],
      ['createPatientPortalAccount', (s: PatientsService) => s.createPatientPortalAccount(staff, 'pat-1', {})],
    ])('%s returns 500 on a lookup failure', async (_name, call) => {
      mockPrisma.patient.findFirst.mockRejectedValue(new Error('connection reset'));
      await expect(call(service)).rejects.toThrow(InternalServerErrorException);
    });
  });

  describe('status, archive and PATCH side effects', () => {
    it('PATCH rejects status and isActive (they bypassed portal sync and archive permissions)', async () => {
      mockPrisma.patient.findFirst.mockResolvedValue(ownRecord);
      await expect(service.updatePatient(staff, 'pat-1', { isActive: false } as any)).rejects.toThrow(
        /DELETE \/patients/,
      );
      await expect(service.updatePatient(staff, 'pat-1', { status: 'Discharged' } as any)).rejects.toThrow(
        /\/status/,
      );
      expect(mockPrisma.patient.update).not.toHaveBeenCalled();
    });

    it('a non-admin cannot change the status of an archived record', async () => {
      mockPrisma.patient.findFirst.mockResolvedValue({ ...ownRecord, isActive: false });
      await expect(service.updatePatientStatus(staff, 'pat-1', { status: 'Active' } as any)).rejects.toThrow(
        /archived/,
      );
    });

    it('an admin restoring an archived record reactivates it', async () => {
      mockPrisma.patient.findFirst.mockResolvedValue({ ...ownRecord, isActive: false });
      await service.updatePatientStatus(admin, 'pat-1', { status: 'Active' } as any);
      expect(mockPrisma.patient.update.mock.calls[0][0].data).toEqual({ status: 'Active', isActive: true });
    });

    it('reactivation only restores logins deactivated on discharge, not locked or suspended ones', async () => {
      mockPrisma.patient.findFirst.mockResolvedValue(ownRecord);
      await service.updatePatientStatus(staff, 'pat-1', { status: 'Active' } as any);
      expect(mockPrisma.user.updateMany).toHaveBeenCalledWith({
        where: { patientId: 'pat-1', status: 'Inactive' },
        data: { isActive: true, status: 'Active' },
      });
    });

    it('no portal account for an archived patient', async () => {
      mockPrisma.patient.findFirst.mockResolvedValue({ ...ownRecord, isActive: false, email: 'a@x.org' });
      await expect(service.createPatientPortalAccount(staff, 'pat-1', {})).rejects.toThrow(/archived/);
      expect(mockPrisma.user.create).not.toHaveBeenCalled();
    });
  });

  describe('createPatient validation', () => {
    it('doctors cannot register patients (VIEW only in the permission matrix)', async () => {
      await expect(
        service.createPatient({ id: 'd', role: 'doctor', hospitalId: 'hosp-1' }, baseCreate as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it('super admin: unknown or inactive hospitalId is a 400, not a foreign-key 500', async () => {
      mockPrisma.hospital.findUnique.mockResolvedValue({ id: 'hosp-9', isActive: false });
      await expect(
        service.createPatient({ id: 'sa', role: 'super_admin' }, { ...baseCreate, hospitalId: 'hosp-9' } as any),
      ).rejects.toThrow(BadRequestException);
    });

    it('super admin: no hospital at all is refused instead of creating an unreachable patient', async () => {
      mockPrisma.hospital.findFirst.mockResolvedValue(null);
      await expect(service.createPatient({ id: 'sa', role: 'super_admin' }, baseCreate as any)).rejects.toThrow(
        /hospital facility is required/,
      );
      expect(mockPrisma.patient.create).not.toHaveBeenCalled();
    });

    it('assignedDoctorId must be a doctor of the same hospital and is stored canonically', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValueOnce(null);
      await expect(
        service.createPatient(staff, { ...baseCreate, assignedDoctorId: 'doc-elsewhere' } as any),
      ).rejects.toThrow(/assignedDoctorId/);

      mockPrisma.doctor.findFirst.mockResolvedValueOnce({ id: 'doc-uuid' });
      await service.createPatient(staff, { ...baseCreate, assignedDoctorId: 'DOC-7' } as any);
      expect(mockPrisma.doctor.findFirst).toHaveBeenLastCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ hospitalId: 'hosp-1' }) }),
      );
      expect(mockPrisma.patient.create.mock.calls[0][0].data.assignedDoctorId).toBe('doc-uuid');
    });

    it('age is derived from the date of birth, accounting for the birthday', async () => {
      const now = new Date();
      // Born 30 years ago, birthday tomorrow -> still 29.
      const tomorrow = new Date(Date.UTC(now.getUTCFullYear() - 30, now.getUTCMonth(), now.getUTCDate() + 1));
      await service.createPatient(staff, {
        ...baseCreate,
        dateOfBirth: tomorrow.toISOString().slice(0, 10),
        age: 99,
      } as any);
      expect(mockPrisma.patient.create.mock.calls[0][0].data.age).toBe(29);
    });

    it('updatePatient validates a changed date of birth and recomputes age', async () => {
      mockPrisma.patient.findFirst.mockResolvedValue(ownRecord);
      const future = new Date(Date.now() + 86400000 * 30).toISOString().slice(0, 10);
      await expect(service.updatePatient(staff, 'pat-1', { dateOfBirth: future } as any)).rejects.toThrow(
        /future/,
      );
      await expect(service.updatePatient(staff, 'pat-1', { dateOfBirth: 'not-a-date' } as any)).rejects.toThrow(
        /Invalid dateOfBirth/,
      );
    });
  });

  describe('portal passwords', () => {
    it('generated passwords are long, random and returned once; supplied ones are never echoed', async () => {
      const generated = await service.createPatient(staff, {
        ...baseCreate,
        email: 'g@x.org',
        createPortalAccount: true,
      } as any);
      expect(generated.temporaryPassword).toMatch(/^[A-Za-z0-9_-]{16}Aa1!$/);

      const supplied = await service.createPatient(staff, {
        ...baseCreate,
        email: 's@x.org',
        password: 'MyChosenPass1!',
      } as any);
      expect(supplied.temporaryPassword).toBeUndefined();
      expect(supplied.portalAccountCreated).toBe(true);
    });
  });

  describe('insurance staff search', () => {
    it('cannot search by phone or email (fields hidden from them)', async () => {
      await service.listPatients(
        { id: 'ins', role: 'insurance_staff', hospitalId: 'hosp-1' },
        { page: 1, limit: 20, search: '555' } as any,
      );
      const fields = mockPrisma.patient.findMany.mock.calls[0][0].where.AND[0].OR.map((c: any) => Object.keys(c)[0]);
      expect(fields).toEqual(['firstName', 'lastName', 'customId']);
    });
  });
});

describe('PatientQueryDto', () => {
  const parse = async (input: Record<string, any>) => {
    const dto = plainToInstance(PatientQueryDto, input);
    return { dto, errors: await validate(dto) };
  };

  it("accepts 'all' for status, gender, bloodGroup and department as no filter", async () => {
    const { dto, errors } = await parse({ status: 'all', gender: 'all', bloodGroup: 'all', department: 'all' });
    expect(errors).toHaveLength(0);
    expect(dto.status).toBeUndefined();
    expect(dto.gender).toBeUndefined();
    expect(dto.bloodGroup).toBeUndefined();
    expect(dto.department).toBeUndefined();
  });

  it('still rejects unknown enum values', async () => {
    const { errors } = await parse({ status: 'Bogus' });
    expect(errors).not.toHaveLength(0);
  });

  it('caps the search term length', async () => {
    const { errors } = await parse({ search: 'x'.repeat(101) });
    expect(errors).not.toHaveLength(0);
  });
});

describe('CreatePortalAccountDto', () => {
  const errorsFor = async (body: any) => validate(plainToInstance(CreatePortalAccountDto, body));

  it('rejects a non-string password (previously a 500 from bcrypt)', async () => {
    expect(await errorsFor({ password: 12345678 })).not.toHaveLength(0);
    expect(await errorsFor({ password: { $gt: '' } })).not.toHaveLength(0);
  });

  it('rejects a short password and accepts an omitted one', async () => {
    expect(await errorsFor({ password: 'short' })).not.toHaveLength(0);
    expect(await errorsFor({})).toHaveLength(0);
  });
});
