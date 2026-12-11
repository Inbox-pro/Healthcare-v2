import { AmbulanceController } from '../../backend/src/ambulance/ambulance.controller';
import { AmbulanceService } from '../../backend/src/ambulance/ambulance.service';

describe('AmbulanceController (Unit)', () => {
  let controller: AmbulanceController;
  let mockService: Record<string, jest.Mock>;
  const mockUser = { id: 'user-1', hospitalId: 'hosp-1', role: 'hospital_admin' };
  const mockReq = { user: mockUser };

  beforeEach(() => {
    mockService = {
      listAmbulances: jest.fn().mockResolvedValue({ ambulances: [{ id: 'amb-1', vehicleNumber: 'AMB-101' }], total: 1 }),
      getStats: jest.fn().mockResolvedValue({ total: 5, available: 3, dispatched: 1, maintenance: 1 }),
      getAmbulanceById: jest.fn().mockResolvedValue({ id: 'amb-1', vehicleNumber: 'AMB-101' }),
      createAmbulance: jest.fn().mockResolvedValue({ id: 'amb-1', vehicleNumber: 'AMB-101' }),
      updateAmbulance: jest.fn().mockResolvedValue({ id: 'amb-1', vehicleNumber: 'AMB-101-UPD' }),
      updateStatus: jest.fn().mockResolvedValue({ id: 'amb-1', status: 'Maintenance' }),
      dispatchAmbulance: jest.fn().mockResolvedValue({ id: 'amb-1', status: 'Dispatched' }),
      deleteAmbulance: jest.fn().mockResolvedValue({ success: true, message: 'Ambulance deleted successfully' }),
    };

    controller = new AmbulanceController(mockService as unknown as AmbulanceService);
  });

  describe('GET /ambulances (listAmbulances)', () => {
    it('should call ambulanceService.listAmbulances with filter parameters', async () => {
      const result = await controller.listAmbulances(mockReq, 'Available', 'AMB');
      expect(mockService.listAmbulances).toHaveBeenCalledWith(mockUser, { status: 'Available', search: 'AMB' });
      expect(result).toHaveProperty('total', 1);
    });

    it('should propagate service errors', async () => {
      mockService.listAmbulances.mockRejectedValueOnce(new Error('DB failure'));
      await expect(controller.listAmbulances(mockReq)).rejects.toThrow('DB failure');
    });
  });

  describe('GET /ambulances/stats (getStats)', () => {
    it('should return aggregated fleet stats', async () => {
      const result = await controller.getStats(mockReq);
      expect(mockService.getStats).toHaveBeenCalledWith(mockUser);
      expect(result).toHaveProperty('total', 5);
    });
  });

  describe('GET /ambulances/:id (getAmbulanceById)', () => {
    it('should return ambulance details by ID', async () => {
      const result = await controller.getAmbulanceById(mockReq, 'amb-1');
      expect(mockService.getAmbulanceById).toHaveBeenCalledWith(mockUser, 'amb-1');
      expect(result).toHaveProperty('id', 'amb-1');
    });
  });

  describe('POST /ambulances (createAmbulance)', () => {
    it('should create an ambulance unit', async () => {
      const dto: any = { vehicleNumber: 'AMB-101', type: 'Advanced Life Support' };
      const result = await controller.createAmbulance(mockReq, dto);
      expect(mockService.createAmbulance).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('vehicleNumber', 'AMB-101');
    });
  });

  describe('PATCH /ambulances/:id (updateAmbulance)', () => {
    it('should update ambulance configuration', async () => {
      const dto: any = { driverName: 'John Doe' };
      const result = await controller.updateAmbulance(mockReq, 'amb-1', dto);
      expect(mockService.updateAmbulance).toHaveBeenCalledWith(mockUser, 'amb-1', dto);
      expect(result).toHaveProperty('vehicleNumber', 'AMB-101-UPD');
    });
  });

  describe('PATCH /ambulances/:id/status (updateStatus)', () => {
    it('should update status and location', async () => {
      const dto: any = { status: 'Maintenance', location: 'Garage Bay 2' };
      const result = await controller.updateStatus(mockReq, 'amb-1', dto);
      expect(mockService.updateStatus).toHaveBeenCalledWith(mockUser, 'amb-1', 'Maintenance', 'Garage Bay 2');
      expect(result).toHaveProperty('status', 'Maintenance');
    });
  });

  describe('POST /ambulances/:id/dispatch (dispatchAmbulance)', () => {
    it('should dispatch an ambulance to emergency scene', async () => {
      const dto: any = { destination: 'Main St 101', emergencyType: 'Cardiac' };
      const result = await controller.dispatchAmbulance(mockReq, 'amb-1', dto);
      expect(mockService.dispatchAmbulance).toHaveBeenCalledWith(mockUser, 'amb-1', dto);
      expect(result).toHaveProperty('status', 'Dispatched');
    });
  });

  describe('DELETE /ambulances/:id (deleteAmbulance)', () => {
    it('should delete or decommission an ambulance unit', async () => {
      const result = await controller.deleteAmbulance(mockReq, 'amb-1');
      expect(mockService.deleteAmbulance).toHaveBeenCalledWith(mockUser, 'amb-1');
      expect(result).toHaveProperty('success', true);
    });
  });
});

