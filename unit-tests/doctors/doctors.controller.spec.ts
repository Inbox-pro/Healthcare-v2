import { DoctorsController } from '../../backend/src/doctors/doctors.controller';
import { DoctorsService } from '../../backend/src/doctors/doctors.service';

describe('DoctorsController (Unit)', () => {
  let controller: DoctorsController;
  let mockService: Record<string, jest.Mock>;
  const mockUser = { id: 'user-1', hospitalId: 'hosp-1', role: 'hospital_admin' };
  const mockReq = { user: mockUser };

  beforeEach(() => {
    mockService = {
      listDoctors: jest.fn().mockResolvedValue({ doctors: [{ id: 'doc-1', name: 'Dr. Smith' }], total: 1 }),
      getDoctorById: jest.fn().mockResolvedValue({ id: 'doc-1', name: 'Dr. Smith' }),
      createDoctor: jest.fn().mockResolvedValue({ id: 'doc-1', name: 'Dr. Smith' }),
      updateDoctor: jest.fn().mockResolvedValue({ id: 'doc-1', name: 'Dr. Smith Updated' }),
      setDoctorBlockStatus: jest.fn().mockResolvedValue({ id: 'doc-1', isBlocked: true }),
      deleteDoctor: jest.fn().mockResolvedValue({ success: true, message: 'Doctor deleted' }),
    };

    controller = new DoctorsController(mockService as unknown as DoctorsService);
  });

  describe('GET /doctors (listDoctors)', () => {
    it('should list doctors with filter and pagination parameters', async () => {
      const result = await controller.listDoctors(
        mockReq,
        'Cardiology',
        'true',
        'false',
        'Smith',
        '10',
        '0',
      );
      expect(mockService.listDoctors).toHaveBeenCalledWith(mockUser, {
        department: 'Cardiology',
        isAvailable: true,
        isBlocked: false,
        search: 'Smith',
        limit: 10,
        skip: 0,
      });
      expect(result).toHaveProperty('total', 1);
    });

    it('should propagate service errors', async () => {
      mockService.listDoctors.mockRejectedValueOnce(new Error('DB failure'));
      await expect(controller.listDoctors(mockReq)).rejects.toThrow('DB failure');
    });
  });

  describe('GET /doctors/:id (getDoctorById)', () => {
    it('should return doctor details by ID', async () => {
      const result = await controller.getDoctorById(mockReq, 'doc-1');
      expect(mockService.getDoctorById).toHaveBeenCalledWith(mockUser, 'doc-1');
      expect(result).toHaveProperty('id', 'doc-1');
    });
  });

  describe('POST /doctors (createDoctor)', () => {
    it('should register new doctor profile', async () => {
      const dto: any = { name: 'Dr. Smith', specialization: 'Cardiology' };
      const result = await controller.createDoctor(mockReq, dto);
      expect(mockService.createDoctor).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('id', 'doc-1');
    });
  });

  describe('PATCH /doctors/:id (updateDoctor)', () => {
    it('should update doctor profile', async () => {
      const dto: any = { consultationFee: 150 };
      const result = await controller.updateDoctor(mockReq, 'doc-1', dto);
      expect(mockService.updateDoctor).toHaveBeenCalledWith(mockUser, 'doc-1', dto);
      expect(result).toHaveProperty('name', 'Dr. Smith Updated');
    });
  });

  describe('PATCH /doctors/:id/block (blockDoctor)', () => {
    it('should update doctor block status', async () => {
      const result = await controller.blockDoctor(mockReq, 'doc-1', {
        isBlocked: true,
        blockReason: 'Disciplinary action',
      });
      expect(mockService.setDoctorBlockStatus).toHaveBeenCalledWith(
        mockUser,
        'doc-1',
        true,
        'Disciplinary action',
      );
      expect(result).toHaveProperty('isBlocked', true);
    });
  });

  describe('DELETE /doctors/:id (deleteDoctor)', () => {
    it('should remove doctor record', async () => {
      const result = await controller.deleteDoctor(mockReq, 'doc-1');
      expect(mockService.deleteDoctor).toHaveBeenCalledWith(mockUser, 'doc-1');
      expect(result).toHaveProperty('success', true);
    });
  });
});

