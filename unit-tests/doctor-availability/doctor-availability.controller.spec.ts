import {
  DoctorAvailabilityController,
  DoctorAvailabilityGlobalController,
} from '../../backend/src/doctor-availability/doctor-availability.controller';
import { DoctorAvailabilityService } from '../../backend/src/doctor-availability/doctor-availability.service';

describe('DoctorAvailabilityController & DoctorAvailabilityGlobalController (Unit)', () => {
  let controller: DoctorAvailabilityController;
  let globalController: DoctorAvailabilityGlobalController;
  let mockService: Record<string, jest.Mock>;
  const mockUser = { id: 'user-1', hospitalId: 'hosp-1', role: 'doctor' };
  const mockReq = { user: mockUser };

  beforeEach(() => {
    mockService = {
      getAvailability: jest.fn().mockResolvedValue({ id: 'avail-1', doctorId: 'doc-1', slots: [] }),
      getAvailableSlots: jest.fn().mockResolvedValue(['09:00', '09:30', '10:00']),
      setAvailability: jest.fn().mockResolvedValue({ id: 'avail-1', doctorId: 'doc-1' }),
      updateAvailability: jest.fn().mockResolvedValue({ id: 'avail-1', doctorId: 'doc-1' }),
      deactivateAvailability: jest.fn().mockResolvedValue({ id: 'avail-1', isActive: false }),
      deleteAvailability: jest.fn().mockResolvedValue({ success: true, message: 'Availability deleted' }),
      listAvailabilities: jest.fn().mockResolvedValue([{ id: 'avail-1', doctorId: 'doc-1' }]),
    };

    controller = new DoctorAvailabilityController(mockService as unknown as DoctorAvailabilityService);
    globalController = new DoctorAvailabilityGlobalController(mockService as unknown as DoctorAvailabilityService);
  });

  describe('DoctorAvailabilityController (/doctors/:doctorId/availability)', () => {
    it('GET / should retrieve doctor availability', async () => {
      const result = await controller.getAvailability(mockReq, 'doc-1');
      expect(mockService.getAvailability).toHaveBeenCalledWith(mockUser, 'doc-1');
      expect(result).toHaveProperty('id', 'avail-1');
    });

    it('GET /slots should retrieve available slots for date', async () => {
      const result = await controller.getAvailableSlots(mockReq, 'doc-1', '2026-11-05');
      expect(mockService.getAvailableSlots).toHaveBeenCalledWith(mockUser, 'doc-1', '2026-11-05', undefined);
      expect(result).toContain('09:00');
    });

    it('POST / should set doctor availability', async () => {
      const dto: any = { dayOfWeek: 1, startTime: '09:00', endTime: '17:00' };
      const result = await controller.setAvailability(mockReq, 'doc-1', dto);
      expect(mockService.setAvailability).toHaveBeenCalledWith(mockUser, 'doc-1', dto);
      expect(result).toHaveProperty('id', 'avail-1');
    });

    it('PATCH / should update doctor availability', async () => {
      const dto: any = { startTime: '10:00' };
      const result = await controller.updateAvailability(mockReq, 'doc-1', dto);
      expect(mockService.updateAvailability).toHaveBeenCalledWith(mockUser, 'doc-1', dto);
      expect(result).toHaveProperty('id', 'avail-1');
    });

    it('PATCH /deactivate should deactivate doctor availability', async () => {
      const result = await controller.deactivateAvailability(mockReq, 'doc-1');
      expect(mockService.deactivateAvailability).toHaveBeenCalledWith(mockUser, 'doc-1');
      expect(result).toHaveProperty('isActive', false);
    });

    it('DELETE / should delete doctor availability', async () => {
      const result = await controller.deleteAvailability(mockReq, 'doc-1');
      expect(mockService.deleteAvailability).toHaveBeenCalledWith(mockUser, 'doc-1');
      expect(result).toHaveProperty('success', true);
    });
  });

  describe('DoctorAvailabilityGlobalController (/doctor-availability)', () => {
    it('GET / should list all availabilities', async () => {
      const result = await globalController.listAvailabilities(mockReq, {});
      expect(mockService.listAvailabilities).toHaveBeenCalledWith(mockUser, {});
      expect(result).toHaveLength(1);
    });

    it('GET /:doctorId should get availability', async () => {
      const result = await globalController.getAvailability(mockReq, 'doc-1');
      expect(mockService.getAvailability).toHaveBeenCalledWith(mockUser, 'doc-1');
      expect(result).toHaveProperty('id', 'avail-1');
    });

    it('GET /:doctorId/slots should get available slots', async () => {
      const result = await globalController.getAvailableSlots(mockReq, 'doc-1', '2026-11-05');
      expect(mockService.getAvailableSlots).toHaveBeenCalledWith(mockUser, 'doc-1', '2026-11-05', undefined);
      expect(result).toContain('09:00');
    });

    it('POST /:doctorId should set availability', async () => {
      const dto: any = { dayOfWeek: 1 };
      const result = await globalController.setAvailability(mockReq, 'doc-1', dto);
      expect(mockService.setAvailability).toHaveBeenCalledWith(mockUser, 'doc-1', dto);
      expect(result).toHaveProperty('id', 'avail-1');
    });

    it('PATCH /:doctorId should update availability', async () => {
      const dto: any = { dayOfWeek: 2 };
      const result = await globalController.updateAvailability(mockReq, 'doc-1', dto);
      expect(mockService.updateAvailability).toHaveBeenCalledWith(mockUser, 'doc-1', dto);
      expect(result).toHaveProperty('id', 'avail-1');
    });

    it('PATCH /:doctorId/deactivate should deactivate availability', async () => {
      const result = await globalController.deactivateAvailability(mockReq, 'doc-1');
      expect(mockService.deactivateAvailability).toHaveBeenCalledWith(mockUser, 'doc-1');
      expect(result).toHaveProperty('isActive', false);
    });

    it('DELETE /:doctorId should delete availability', async () => {
      const result = await globalController.deleteAvailability(mockReq, 'doc-1');
      expect(mockService.deleteAvailability).toHaveBeenCalledWith(mockUser, 'doc-1');
      expect(result).toHaveProperty('success', true);
    });
  });
});

