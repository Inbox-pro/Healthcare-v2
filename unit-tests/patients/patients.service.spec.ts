import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PatientsService } from '../../backend/src/patients/patients.service';
import { OwnershipService } from '../../backend/src/rbac/services/ownership.service';
import { PrismaService } from '../../backend/src/database/prisma.service';
import { createMockPrismaService } from '../test-mocks';

describe('PatientsService (Unit)', () => {
  let service: PatientsService;
  let mockPrisma: any;
  let mockOwnershipService: any;

  beforeEach(async () => {
    mockPrisma = createMockPrismaService();
    mockOwnershipService = {
      isDoctorAssignedToPatient: jest.fn().mockResolvedValue(true),
      isPatientOwner: jest.fn().mockResolvedValue(true),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PatientsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: OwnershipService, useValue: mockOwnershipService },
      ],
    }).compile();

    service = module.get<PatientsService>(PatientsService);
  });

  describe('listPatients', () => {
    it('should list patients with pagination and hospital scoping', async () => {
      const mockPatients = [
        {
          id: 'pat-1',
          customId: 'P-101',
          firstName: 'John',
          lastName: 'Doe',
          hospitalId: 'hosp-1',
          isActive: true,
          status: 'Active',
        },
      ];
      mockPrisma.patient.findMany.mockResolvedValue(mockPatients);
      mockPrisma.patient.count.mockResolvedValue(1);

      const currentUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      const result = await service.listPatients(currentUser, { page: 1, limit: 10 } as any);

      expect(result).toBeDefined();
      expect(result.data.length).toBe(1);
      expect(result.data[0].firstName).toBe('John');
      expect(result.pagination.total).toBe(1);
    });

    it('should restrict patient role to only view their own patient profile', async () => {
      mockPrisma.patient.findMany.mockResolvedValue([
        {
          id: 'pat-1',
          customId: 'P-101',
          firstName: 'John',
          lastName: 'Doe',
          hospitalId: 'hosp-1',
        },
      ]);
      mockPrisma.patient.count.mockResolvedValue(1);

      const currentUser = { id: 'usr-pat', role: 'patient', patientId: 'pat-1', hospitalId: 'hosp-1' };
      const result = await service.listPatients(currentUser, { page: 1, limit: 10 } as any);

      expect(result.data.length).toBe(1);
      expect(mockPrisma.patient.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: expect.arrayContaining([{ id: 'pat-1' }]),
          }),
        }),
      );
    });
  });

  describe('getPatientById', () => {
    it('should return patient when found and authorized', async () => {
      const patientData = {
        id: 'pat-1',
        customId: 'P-101',
        firstName: 'Jane',
        lastName: 'Doe',
        hospitalId: 'hosp-1',
      };
      mockPrisma.patient.findFirst.mockResolvedValue(patientData);

      const currentUser = { id: 'admin-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      const result = await service.getPatientById(currentUser, 'pat-1');

      expect(result).toBeDefined();
      expect(result.firstName).toBe('Jane');
    });

    it('should throw NotFoundException if patient does not exist', async () => {
      mockPrisma.patient.findFirst.mockResolvedValue(null);

      const currentUser = { id: 'admin-1', role: 'super_admin' };
      await expect(service.getPatientById(currentUser, 'pat-999')).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException on cross-hospital patient access', async () => {
      const patientData = {
        id: 'pat-1',
        customId: 'P-101',
        firstName: 'Jane',
        lastName: 'Doe',
        hospitalId: 'hosp-OTHER',
      };
      mockPrisma.patient.findFirst.mockResolvedValue(patientData);

      const currentUser = { id: 'nurse-1', role: 'nurse', hospitalId: 'hosp-MINE' };
      await expect(service.getPatientById(currentUser, 'pat-1')).rejects.toThrow(ForbiddenException);
    });
  });

  describe('createPatient', () => {
    it('should throw ForbiddenException if user role is not permitted to create patients', async () => {
      const currentUser = { id: 'pat-1', role: 'patient' };
      await expect(
        service.createPatient(currentUser, {
          firstName: 'Alice',
          lastName: 'Smith',
        } as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw BadRequestException if dateOfBirth is in the future', async () => {
      const currentUser = { id: 'staff-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      const futureDate = new Date(Date.now() + 86400000 * 365).toISOString().split('T')[0];

      await expect(
        service.createPatient(currentUser, {
          firstName: 'Future',
          lastName: 'Baby',
          dateOfBirth: futureDate,
        } as any),
      ).rejects.toThrow(BadRequestException);
    });

    it('should successfully create patient with valid data and compute age', async () => {
      const currentUser = { id: 'staff-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      const createdRecord = {
        id: 'pat-new',
        customId: 'P-9999',
        firstName: 'Alice',
        lastName: 'Smith',
        hospitalId: 'hosp-1',
        age: 30,
        status: 'Active',
      };
      mockPrisma.patient.create.mockResolvedValue(createdRecord);

      const result = await service.createPatient(currentUser, {
        firstName: 'Alice',
        lastName: 'Smith',
        dateOfBirth: '1995-01-01',
        gender: 'female',
        bloodGroup: 'O+',
        phone: '+1 555-0100',
        address: '123 Main St',
        emergencyContact: {
          name: 'Bob Smith',
          phone: '+1 555-0101',
          relation: 'Spouse',
        },
      } as any);

      expect(result).toBeDefined();
      expect(result.firstName).toBe('Alice');
      expect(mockPrisma.patient.create).toHaveBeenCalled();
    });
  });

  describe('updatePatient', () => {
    it('should throw NotFoundException if patient does not exist', async () => {
      mockPrisma.patient.findFirst.mockResolvedValue(null);

      const currentUser = { id: 'staff-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      await expect(
        service.updatePatient(currentUser, 'non-existent', { phone: '1234567890' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should successfully update patient details', async () => {
      const existingPatient = {
        id: 'pat-1',
        customId: 'P-101',
        firstName: 'Alice',
        lastName: 'Smith',
        phone: '1111111111',
        hospitalId: 'hosp-1',
      };
      mockPrisma.patient.findFirst.mockResolvedValue(existingPatient);
      mockPrisma.patient.update.mockResolvedValue({
        ...existingPatient,
        phone: '9999999999',
      });

      const currentUser = { id: 'staff-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      const result = await service.updatePatient(currentUser, 'pat-1', { phone: '9999999999' });

      expect(result).toBeDefined();
      expect(result.phone).toBe('9999999999');
    });
  });

  describe('deletePatient', () => {
    it('should archive / soft delete patient record', async () => {
      const existingPatient = {
        id: 'pat-1',
        customId: 'P-101',
        firstName: 'Alice',
        lastName: 'Smith',
        hospitalId: 'hosp-1',
      };
      mockPrisma.patient.findFirst.mockResolvedValue(existingPatient);
      mockPrisma.patient.update.mockResolvedValue({
        ...existingPatient,
        isActive: false,
        status: 'Discharged',
      });

      const currentUser = { id: 'admin-1', role: 'super_admin' };
      const result = await service.deletePatient(currentUser, 'pat-1');

      expect(result).toBeDefined();
      expect(mockPrisma.patient.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            isActive: false,
            status: 'Discharged',
          }),
        }),
      );
    });
  });
});

