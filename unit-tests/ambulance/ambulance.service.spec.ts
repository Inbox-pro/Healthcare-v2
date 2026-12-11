import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { AmbulanceService } from '../../backend/src/ambulance/ambulance.service';
import { PrismaService } from '../../backend/src/database/prisma.service';
import { createMockPrismaService } from '../test-mocks';

describe('AmbulanceService (Unit)', () => {
  let service: AmbulanceService;
  let mockPrisma: any;

  beforeEach(async () => {
    mockPrisma = createMockPrismaService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AmbulanceService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<AmbulanceService>(AmbulanceService);
  });

  describe('listAmbulances', () => {
    it('should return list of ambulances scoped to hospital', async () => {
      const mockFleet = [
        {
          id: 'amb-1',
          vehicleNumber: 'MED-EMG-101',
          driverName: 'Gary Kasparov',
          driverPhone: '+1 555-301-1101',
          paramedicName: 'Sarah Connor',
          status: 'Available',
          equipmentLevel: 'ACLS',
          hospitalId: 'hosp-1',
        },
      ];
      mockPrisma.ambulance.findMany.mockResolvedValue(mockFleet);
      mockPrisma.ambulance.count.mockResolvedValue(1);

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      const result = await service.listAmbulances(staffUser);

      expect(result).toBeDefined();
      expect(result.ambulances.length).toBe(1);
      expect(result.total).toBe(1);
      expect(result.ambulances[0].vehicleNumber).toBe('MED-EMG-101');
    });
  });

  describe('getAmbulanceById', () => {
    it('should throw NotFoundException if ambulance does not exist', async () => {
      mockPrisma.ambulance.findFirst.mockResolvedValue(null);

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      await expect(service.getAmbulanceById(staffUser, 'amb-999')).rejects.toThrow(NotFoundException);
    });

    it('should return ambulance details when found', async () => {
      const amb = {
        id: 'amb-1',
        vehicleNumber: 'MED-EMG-101',
        driverName: 'Gary Kasparov',
        driverPhone: '+1 555-301-1101',
        hospitalId: 'hosp-1',
        status: 'Available',
      };
      mockPrisma.ambulance.findFirst.mockResolvedValue(amb);

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      const result = await service.getAmbulanceById(staffUser, 'amb-1');

      expect(result).toBeDefined();
      expect(result.vehicleNumber).toBe('MED-EMG-101');
    });
  });

  describe('createAmbulance', () => {
    it('should throw ConflictException if ambulance with vehicleNumber already exists', async () => {
      mockPrisma.ambulance.findUnique.mockResolvedValue({
        id: 'amb-existing',
        vehicleNumber: 'MED-EMG-101',
      });

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      await expect(
        service.createAmbulance(staffUser, {
          vehicleNumber: 'MED-EMG-101',
          driverName: 'Gary Kasparov',
          driverPhone: '+1 555-301-1101',
        } as any),
      ).rejects.toThrow(ConflictException);
    });

    it('should successfully create an ambulance in the fleet', async () => {
      mockPrisma.ambulance.findUnique.mockResolvedValue(null);
      const createdAmb = {
        id: 'amb-new',
        vehicleNumber: 'MED-EMG-200',
        driverName: 'Dominic Toretto',
        driverPhone: '+1 555-301-2000',
        hospitalId: 'hosp-1',
        status: 'Available',
      };
      mockPrisma.ambulance.create.mockResolvedValue(createdAmb);

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      const result = await service.createAmbulance(staffUser, {
        vehicleNumber: 'MED-EMG-200',
        driverName: 'Dominic Toretto',
        driverPhone: '+1 555-301-2000',
        equipmentLevel: 'Advanced Cardiac Life Support (ACLS)',
      } as any);

      expect(result).toBeDefined();
      expect(result.vehicleNumber).toBe('MED-EMG-200');
    });
  });

  describe('updateStatus', () => {
    it('should throw NotFoundException if ambulance to update does not exist', async () => {
      mockPrisma.ambulance.findFirst.mockResolvedValue(null);

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      await expect(
        service.updateStatus(staffUser, 'amb-404', 'Maintenance'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should update ambulance status and log audit event', async () => {
      const amb = {
        id: 'amb-1',
        vehicleNumber: 'MED-EMG-101',
        status: 'Available',
        hospitalId: 'hosp-1',
      };
      // 'Dispatched' was never a valid status; status is now validated. The update is
      // conditional on the status it was read with (updateMany), then re-read.
      mockPrisma.ambulance.findFirst
        .mockResolvedValueOnce(amb)
        .mockResolvedValueOnce({ ...amb, status: 'Maintenance' });

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      const result = await service.updateStatus(staffUser, 'amb-1', 'Maintenance');

      expect(result).toBeDefined();
      expect(result.status).toBe('Maintenance');
      expect(mockPrisma.ambulance.updateMany).toHaveBeenCalledWith({
        where: { id: 'amb-1', isActive: true, status: 'Available' },
        data: { status: 'Maintenance' },
      });
    });
  });
});

describe('AmbulanceService hardening', () => {
  const { BadRequestException: BadReq, ConflictException, ForbiddenException: Forbidden } = require('@nestjs/common');
  let svc: AmbulanceService;
  let prisma: any;
  const admin = { id: 'u-1', role: 'hospital_admin', hospitalId: 'hosp-1', name: 'Admin' };
  const amb = { id: 'amb-1', vehicleNumber: 'MED-101', status: 'Available', isActive: true, hospitalId: 'hosp-1' };

  beforeEach(() => {
    prisma = createMockPrismaService();
    svc = new AmbulanceService(prisma);
    jest.spyOn(svc as any, 'createAuditLog').mockResolvedValue(undefined);
  });

  describe('dispatch', () => {
    it('stores destination, patient, emergency case and notes', async () => {
      prisma.ambulance.findFirst.mockResolvedValue(amb);
      prisma.emergency.findFirst.mockResolvedValue({ id: 'er-1', customId: 'EMG-1', hospitalId: 'hosp-1' });
      const res = await svc.dispatchAmbulance(admin, 'amb-1', {
        destination: 'Highway 14', patientName: 'Jo', emergencyId: 'EMG-1', notes: 'RTA',
      });
      const { where, data } = prisma.ambulance.updateMany.mock.calls[0][0];
      expect(where).toEqual({ id: 'amb-1', isActive: true, status: 'Available' });
      expect(data).toMatchObject({
        status: 'Emergency Dispatched', dispatchDestination: 'Highway 14', dispatchPatientName: 'Jo',
        dispatchEmergencyId: 'er-1', dispatchNotes: 'RTA', dispatchedBy: 'Admin',
      });
      expect(res.dispatchDetails.emergencyId).toBe('er-1');
    });

    it('refuses an ambulance that is not Available', async () => {
      for (const status of ['Emergency Dispatched', 'On Trip', 'Maintenance']) {
        prisma.ambulance.findFirst.mockResolvedValue({ ...amb, status });
        await expect(svc.dispatchAmbulance(admin, 'amb-1', { destination: 'x' })).rejects.toThrow(BadReq);
      }
      expect(prisma.ambulance.updateMany).not.toHaveBeenCalled();
    });

    it('loses a race cleanly instead of double-dispatching', async () => {
      prisma.ambulance.findFirst.mockResolvedValue(amb);
      prisma.ambulance.updateMany.mockResolvedValue({ count: 0 });
      await expect(svc.dispatchAmbulance(admin, 'amb-1', { destination: 'x' })).rejects.toThrow(ConflictException);
    });

    it('the status endpoint dispatches with the same rules (the UI uses it)', async () => {
      prisma.ambulance.findFirst.mockResolvedValue({ ...amb, status: 'On Trip' });
      await expect(svc.updateStatus(admin, 'amb-1', 'Emergency Dispatched', 'Main St')).rejects.toThrow(BadReq);
      prisma.ambulance.findFirst.mockResolvedValue(amb);
      await svc.updateStatus(admin, 'amb-1', 'Emergency Dispatched', 'Main St');
      expect(prisma.ambulance.updateMany.mock.calls[0][0].data.dispatchDestination).toBe('Main St');
    });

    it('refuses an emergency case from another hospital', async () => {
      prisma.ambulance.findFirst.mockResolvedValue(amb);
      prisma.emergency.findFirst.mockResolvedValue({ id: 'er-9', hospitalId: 'hosp-2' });
      await expect(svc.dispatchAmbulance(admin, 'amb-1', { destination: 'x', emergencyId: 'er-9' })).rejects.toThrow(Forbidden);
    });

    it('returning to Available clears the dispatch', async () => {
      prisma.ambulance.findFirst.mockResolvedValue({ ...amb, status: 'On Trip' });
      await svc.updateStatus(admin, 'amb-1', 'Available');
      expect(prisma.ambulance.updateMany.mock.calls[0][0].data).toMatchObject({
        status: 'Available', dispatchDestination: null, dispatchedAt: null,
      });
    });
  });

  describe('deactivated units', () => {
    it('are looked up only among active units', async () => {
      await expect(svc.getAmbulanceById(admin, 'amb-1')).rejects.toThrow(NotFoundException);
      expect(prisma.ambulance.findFirst.mock.calls[0][0].where.isActive).toBe(true);
      await expect(svc.updateStatus(admin, 'amb-1', 'Maintenance')).rejects.toThrow(NotFoundException);
      await expect(svc.dispatchAmbulance(admin, 'amb-1', { destination: 'x' })).rejects.toThrow(NotFoundException);
      await expect(svc.updateAmbulance(admin, 'amb-1', { driverName: 'x' })).rejects.toThrow(NotFoundException);
    });

    it('can be restored with isActive: true, coming back Available', async () => {
      prisma.ambulance.findFirst
        .mockResolvedValueOnce({ ...amb, isActive: false, status: 'On Trip' })
        .mockResolvedValueOnce({ ...amb });
      await svc.updateAmbulance(admin, 'amb-1', { isActive: true });
      expect(prisma.ambulance.findFirst.mock.calls[0][0].where.isActive).toBeUndefined();
      expect(prisma.ambulance.updateMany.mock.calls[0][0].data).toMatchObject({ isActive: true, status: 'Available' });
    });

    it('a unit on a trip cannot be deactivated', async () => {
      prisma.ambulance.findFirst.mockResolvedValue({ ...amb, status: 'Emergency Dispatched' });
      await expect(svc.deleteAmbulance(admin, 'amb-1')).rejects.toThrow(/once it is back/);
      await expect(svc.updateAmbulance(admin, 'amb-1', { isActive: false })).rejects.toThrow(/once it is back/);
    });
  });

  describe('vehicle number uniqueness', () => {
    it('pre-checks a renamed plate', async () => {
      prisma.ambulance.findFirst.mockResolvedValue(amb);
      prisma.ambulance.findUnique.mockResolvedValue({ id: 'amb-2', vehicleNumber: 'MED-102' });
      await expect(svc.updateAmbulance(admin, 'amb-1', { vehicleNumber: 'MED-102' })).rejects.toThrow(ConflictException);
    });

    it('maps a racing P2002 to 409 on update and create', async () => {
      prisma.ambulance.findFirst.mockResolvedValue(amb);
      prisma.ambulance.updateMany.mockRejectedValue(Object.assign(new Error('unique'), { code: 'P2002' }));
      await expect(svc.updateAmbulance(admin, 'amb-1', { vehicleNumber: 'MED-102' })).rejects.toThrow(ConflictException);

      prisma.ambulance.create.mockRejectedValue(Object.assign(new Error('unique'), { code: 'P2002' }));
      await expect(
        svc.createAmbulance(admin, { vehicleNumber: 'MED-103', driverName: 'D', driverPhone: '1' }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('tenant checks', () => {
    it('fail closed for users without a hospital', async () => {
      prisma.ambulance.findFirst.mockResolvedValue(amb);
      await expect(svc.getAmbulanceById({ id: 'x', role: 'nurse' }, 'amb-1')).rejects.toThrow(Forbidden);
      await expect(svc.listAmbulances({ id: 'x', role: 'nurse' })).resolves.toEqual({ ambulances: [], total: 0 });
      await expect(
        svc.createAmbulance({ id: 'x', role: 'nurse' }, { vehicleNumber: 'A-1', driverName: 'D', driverPhone: '1' }),
      ).rejects.toThrow(Forbidden);
    });
  });
});

describe('Ambulance DTOs', () => {
  const { plainToInstance } = require('class-transformer');
  const { validate } = require('class-validator');
  const dto = require('../../backend/src/ambulance/dto');
  const props = async (cls: any, body: any) => (await validate(plainToInstance(cls, body))).map((e: any) => e.property);
  const base = { vehicleNumber: 'MED-101', driverName: 'D', driverPhone: '1' };

  it('status and equipment level must be known values', async () => {
    expect(await props(dto.CreateAmbulanceDto, { ...base, status: 'Available', equipmentLevel: 'Neonatal Transport' })).toEqual([]);
    expect(await props(dto.CreateAmbulanceDto, { ...base, status: 'Dispatched' })).toContain('status');
    expect(await props(dto.CreateAmbulanceDto, { ...base, status: 'On Trip' })).toContain('status');
    expect(await props(dto.CreateAmbulanceDto, { ...base, type: 'Spaceship' })).toContain('type');
    expect(await props(dto.UpdateAmbulanceDto, { status: 'Broken' })).toContain('status');
    expect(await props(dto.UpdateAmbulanceStatusDto, { status: 'Emergency Dispatched' })).toEqual([]);
    expect(await props(dto.UpdateAmbulanceStatusDto, { status: 'Dispatched' })).toContain('status');
  });

  it('vehicle numbers are trimmed and checked', async () => {
    const ok = plainToInstance(dto.CreateAmbulanceDto, { ...base, vehicleNumber: '  KA 01 AB 1234 ' });
    expect(await validate(ok)).toHaveLength(0);
    expect(ok.vehicleNumber).toBe('KA 01 AB 1234');
    expect(await props(dto.CreateAmbulanceDto, { ...base, vehicleNumber: '<script>' })).toContain('vehicleNumber');
  });
});
