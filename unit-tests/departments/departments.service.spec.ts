import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { DepartmentsService } from '../../backend/src/departments/departments.service';
import { PrismaService } from '../../backend/src/database/prisma.service';
import { createMockPrismaService } from '../test-mocks';

describe('DepartmentsService (Unit)', () => {
  let service: DepartmentsService;
  let mockPrisma: any;

  const validHospitalId = 'hosp-1';
  const mockUser = { id: 'usr-1', hospitalId: validHospitalId, role: 'hospital_admin' };
  const cardiology = {
    id: 'dept-1',
    name: 'Cardiology',
    code: 'CARD',
    hospitalId: validHospitalId,
    isActive: true,
    status: 'Active',
  };

  beforeEach(async () => {
    mockPrisma = createMockPrismaService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [DepartmentsService, { provide: PrismaService, useValue: mockPrisma }],
    }).compile();

    service = module.get<DepartmentsService>(DepartmentsService);
  });

  describe('listDepartments', () => {
    it('should list departments from PostgreSQL scoped to the caller hospital', async () => {
      mockPrisma.department.findMany.mockResolvedValueOnce([cardiology]);

      const result = await service.listDepartments(mockUser, { search: 'Cardio' });

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({ id: 'dept-1', _id: 'dept-1', name: 'Cardiology' });
      const where = mockPrisma.department.findMany.mock.calls[0][0].where;
      expect(where.hospitalId).toBe(validHospitalId);
      expect(where.OR).toHaveLength(2);
    });

    it('should ignore a hospitalId filter from non-super-admins', async () => {
      mockPrisma.department.findMany.mockResolvedValueOnce([]);
      await service.listDepartments(mockUser, { hospitalId: 'other-hosp' });
      expect(mockPrisma.department.findMany.mock.calls[0][0].where.hospitalId).toBe(validHospitalId);
    });
  });

  describe('getDepartmentById', () => {
    it('should return department found by id, code or name', async () => {
      mockPrisma.department.findFirst.mockResolvedValueOnce(cardiology);
      const result = await service.getDepartmentById(mockUser, 'CARD');
      expect(result).toHaveProperty('name', 'Cardiology');
    });

    it('should throw NotFoundException when department does not exist', async () => {
      mockPrisma.department.findFirst.mockResolvedValueOnce(null);
      await expect(service.getDepartmentById(mockUser, 'non-existent')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should forbid access to another hospital department', async () => {
      mockPrisma.department.findFirst.mockResolvedValueOnce({ ...cardiology, hospitalId: 'other-hosp' });
      await expect(service.getDepartmentById(mockUser, 'dept-1')).rejects.toThrow(ForbiddenException);
    });
  });

  describe('createDepartment', () => {
    it('should create new department when code is unique', async () => {
      mockPrisma.department.findFirst.mockResolvedValueOnce(null);
      mockPrisma.department.create.mockImplementationOnce(({ data }: any) =>
        Promise.resolve({ id: 'new-dept-id', ...data }),
      );

      const result = await service.createDepartment(mockUser, { name: 'Dermatology', code: 'DERM' });

      expect(result).toHaveProperty('name', 'Dermatology');
      expect(result).toHaveProperty('code', 'DERM');
      expect(mockPrisma.department.create.mock.calls[0][0].data.hospitalId).toBe(validHospitalId);
    });

    it('should reject a duplicate code in the same hospital', async () => {
      mockPrisma.department.findFirst.mockResolvedValueOnce(cardiology);
      await expect(
        service.createDepartment(mockUser, { name: 'Cardiology', code: 'CARD' }),
      ).rejects.toThrow(ConflictException);
    });

    it('should forbid a hospital admin creating in another hospital', async () => {
      await expect(
        service.createDepartment(mockUser, { name: 'X', hospitalId: 'other-hosp' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should require a hospital for super admins without one', async () => {
      await expect(
        service.createDepartment({ id: 'sa', role: 'super_admin' }, { name: 'X' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject a head doctor from another hospital', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValueOnce({ id: 'doc-9', hospitalId: 'other-hosp' });
      await expect(
        service.createDepartment(mockUser, { name: 'X', headDoctorId: 'doc-9' }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('deleteDepartment', () => {
    it('should soft-delete (archive) department', async () => {
      mockPrisma.department.findFirst.mockResolvedValueOnce(cardiology);
      mockPrisma.department.update.mockResolvedValueOnce({
        ...cardiology,
        isActive: false,
        status: 'Inactive',
      });

      const result = await service.deleteDepartment(mockUser, 'CARD');

      expect(result).toHaveProperty('success', true);
      expect(result.department.isActive).toBe(false);
      expect(mockPrisma.department.update).toHaveBeenCalledWith({
        where: { id: 'dept-1' },
        data: { isActive: false, status: 'Inactive' },
      });
    });
  });
});
