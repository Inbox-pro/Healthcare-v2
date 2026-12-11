import { ForbiddenException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { HospitalsService } from '../../backend/src/hospitals/hospitals.service';
import { HospitalQueryDto } from '../../backend/src/hospitals/dto/hospital-query.dto';
import { createMockPrismaService } from '../test-mocks';

describe('HospitalsService (Unit)', () => {
  let service: HospitalsService;
  let mockPrisma: any;

  const hospA = { id: 'hosp-A', code: 'HA', name: 'Alpha', isActive: true, status: 'Active' };

  beforeEach(() => {
    mockPrisma = createMockPrismaService();
    service = new HospitalsService(mockPrisma);
  });

  describe('getHospitalById tenant isolation', () => {
    it('denies an unassigned non-super-admin (fail closed)', async () => {
      mockPrisma.hospital.findFirst.mockResolvedValue(hospA);
      await expect(
        service.getHospitalById({ id: 'u1', role: 'receptionist', hospitalId: null }, 'hosp-A'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('denies another hospital', async () => {
      mockPrisma.hospital.findFirst.mockResolvedValue(hospA);
      await expect(
        service.getHospitalById({ id: 'u1', role: 'receptionist', hospitalId: 'hosp-B' }, 'hosp-A'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('allows the user own hospital and super admin any hospital', async () => {
      mockPrisma.hospital.findFirst.mockResolvedValue(hospA);
      await expect(
        service.getHospitalById({ id: 'u1', role: 'receptionist', hospitalId: 'hosp-A' }, 'hosp-A'),
      ).resolves.toHaveProperty('id', 'hosp-A');
      await expect(
        service.getHospitalById({ id: 'sa', role: 'super_admin', hospitalId: null }, 'hosp-A'),
      ).resolves.toHaveProperty('id', 'hosp-A');
    });
  });

  describe('getCurrentSettings', () => {
    it('denies an unassigned non-super-admin instead of returning an arbitrary hospital', async () => {
      mockPrisma.hospital.findFirst.mockResolvedValue(hospA);
      await expect(
        service.getCurrentSettings({ id: 'u1', role: 'hospital_admin', hospitalId: null }),
      ).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.hospital.findFirst).not.toHaveBeenCalled();
    });

    it('gives a super admin a deterministic fallback', async () => {
      mockPrisma.hospital.findFirst.mockResolvedValue(hospA);
      await service.getCurrentSettings({ id: 'sa', role: 'super_admin', hospitalId: null });
      expect(mockPrisma.hospital.findFirst).toHaveBeenCalledWith({
        where: { isActive: true },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });
    });
  });

  describe('listHospitals pagination', () => {
    it('reports 0 total pages for an empty result', async () => {
      mockPrisma.hospital.count.mockResolvedValue(0);
      mockPrisma.hospital.findMany.mockResolvedValue([]);
      const result = await service.listHospitals({ id: 'sa', role: 'super_admin' }, {});
      expect(result.pagination).toEqual(expect.objectContaining({ total: 0, totalPages: 0 }));
    });

    it('rounds partial pages up', async () => {
      mockPrisma.hospital.count.mockResolvedValue(21);
      mockPrisma.hospital.findMany.mockResolvedValue([]);
      const result = await service.listHospitals({ id: 'sa', role: 'super_admin' }, { limit: 20 });
      expect(result.pagination.totalPages).toBe(2);
    });
  });
});

describe('HospitalQueryDto isActive', () => {
  const parse = async (isActive: any) => {
    const dto = plainToInstance(HospitalQueryDto, { isActive });
    const errors = await validate(dto);
    return { value: dto.isActive, errors };
  };

  it("parses 'false' as false", async () => {
    expect(await parse('false')).toEqual({ value: false, errors: [] });
  });

  it("parses 'true' as true", async () => {
    expect(await parse('true')).toEqual({ value: true, errors: [] });
  });

  it('treats an empty value as absent', async () => {
    expect((await parse('')).value).toBeUndefined();
  });

  it('rejects other strings', async () => {
    expect((await parse('yes')).errors).not.toHaveLength(0);
  });
});
