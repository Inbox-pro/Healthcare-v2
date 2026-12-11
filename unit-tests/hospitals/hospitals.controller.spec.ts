import { HospitalsController } from '../../backend/src/hospitals/hospitals.controller';
import { HospitalsService } from '../../backend/src/hospitals/hospitals.service';

describe('HospitalsController (Unit)', () => {
  let controller: HospitalsController;
  let mockService: Record<string, jest.Mock>;
  const mockUser = { id: 'user-1', hospitalId: 'hosp-1', role: 'super_admin' };
  const mockReq = { user: mockUser };

  beforeEach(() => {
    mockService = {
      listHospitals: jest.fn().mockResolvedValue([{ id: 'hosp-1', name: 'General Hospital' }]),
      getCurrentSettings: jest.fn().mockResolvedValue({ id: 'hosp-1', name: 'General Hospital', currency: 'USD' }),
      updateCurrentSettings: jest.fn().mockResolvedValue({ id: 'hosp-1', name: 'General Hospital', currency: 'EUR' }),
      getHospitalById: jest.fn().mockResolvedValue({ id: 'hosp-1', name: 'General Hospital' }),
      createHospital: jest.fn().mockResolvedValue({ id: 'hosp-1', name: 'General Hospital' }),
      updateHospital: jest.fn().mockResolvedValue({ id: 'hosp-1', name: 'General Hospital Updated' }),
      deleteHospital: jest.fn().mockResolvedValue({ success: true, message: 'Hospital deleted' }),
    };

    controller = new HospitalsController(mockService as unknown as HospitalsService);
  });

  describe('GET /hospitals (listHospitals)', () => {
    it('should list all hospital facilities', async () => {
      const query: any = { page: 1, limit: 10 };
      const result = await controller.listHospitals(mockReq, query);
      expect(mockService.listHospitals).toHaveBeenCalledWith(mockUser, query);
      expect(result).toHaveLength(1);
    });

    it('should propagate service errors', async () => {
      mockService.listHospitals.mockRejectedValueOnce(new Error('Hospital list failed'));
      await expect(controller.listHospitals(mockReq, {} as any)).rejects.toThrow('Hospital list failed');
    });
  });

  describe('GET /hospitals/current/settings (getCurrentSettings)', () => {
    it('should retrieve current facility settings', async () => {
      const result = await controller.getCurrentSettings(mockReq);
      expect(mockService.getCurrentSettings).toHaveBeenCalledWith(mockUser);
      expect(result).toHaveProperty('currency', 'USD');
    });
  });

  describe('PATCH /hospitals/current/settings (updateCurrentSettings)', () => {
    it('should update current facility settings', async () => {
      const dto: any = { currency: 'EUR' };
      const result = await controller.updateCurrentSettings(mockReq, dto);
      expect(mockService.updateCurrentSettings).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('currency', 'EUR');
    });
  });

  describe('GET /hospitals/:id (getHospitalById)', () => {
    it('should return hospital by ID', async () => {
      const result = await controller.getHospitalById(mockReq, 'hosp-1');
      expect(mockService.getHospitalById).toHaveBeenCalledWith(mockUser, 'hosp-1');
      expect(result).toHaveProperty('name', 'General Hospital');
    });
  });

  describe('POST /hospitals (createHospital)', () => {
    it('should create new hospital facility', async () => {
      const dto: any = { name: 'New Hospital', code: 'NEW' };
      const result = await controller.createHospital(mockReq, dto);
      expect(mockService.createHospital).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('id', 'hosp-1');
    });
  });

  describe('PATCH /hospitals/:id (updateHospital)', () => {
    it('should update hospital facility details', async () => {
      const dto: any = { name: 'General Hospital Updated' };
      const result = await controller.updateHospital(mockReq, 'hosp-1', dto);
      expect(mockService.updateHospital).toHaveBeenCalledWith(mockUser, 'hosp-1', dto);
      expect(result).toHaveProperty('name', 'General Hospital Updated');
    });
  });

  describe('DELETE /hospitals/:id (deleteHospital)', () => {
    it('should delete hospital facility', async () => {
      const result = await controller.deleteHospital(mockReq, 'hosp-1');
      expect(mockService.deleteHospital).toHaveBeenCalledWith(mockUser, 'hosp-1');
      expect(result).toHaveProperty('success', true);
    });
  });
});

