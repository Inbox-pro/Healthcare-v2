import { PatientsController } from '../../backend/src/patients/patients.controller';
import { PatientsService } from '../../backend/src/patients/patients.service';

describe('PatientsController (Unit)', () => {
  let controller: PatientsController;
  let mockService: Record<string, jest.Mock>;
  const mockUser = { id: 'user-1', hospitalId: 'hosp-1', role: 'doctor' };
  const mockReq = { user: mockUser };

  beforeEach(() => {
    mockService = {
      listPatients: jest.fn().mockResolvedValue({ patients: [{ id: 'pat-1', name: 'John Doe' }], total: 1 }),
      getPatientById: jest.fn().mockResolvedValue({ id: 'pat-1', name: 'John Doe' }),
      createPatient: jest.fn().mockResolvedValue({ id: 'pat-1', name: 'John Doe' }),
      createPatientPortalAccount: jest.fn().mockResolvedValue({ success: true, email: 'john@example.com' }),
      updatePatient: jest.fn().mockResolvedValue({ id: 'pat-1', name: 'John Doe Updated' }),
      updatePatientStatus: jest.fn().mockResolvedValue({ id: 'pat-1', status: 'Inactive' }),
      deletePatient: jest.fn().mockResolvedValue({ success: true, message: 'Patient archived' }),
    };

    controller = new PatientsController(mockService as unknown as PatientsService);
  });

  describe('GET /patients (listPatients)', () => {
    it('should list patients with filter and pagination', async () => {
      const query: any = { page: 1, limit: 10, search: 'John' };
      const result = await controller.listPatients(mockReq, query);
      expect(mockService.listPatients).toHaveBeenCalledWith(mockUser, query);
      expect(result).toHaveProperty('total', 1);
    });

    it('should propagate service errors', async () => {
      mockService.listPatients.mockRejectedValueOnce(new Error('Patient list query failed'));
      await expect(controller.listPatients(mockReq, {} as any)).rejects.toThrow('Patient list query failed');
    });
  });

  describe('GET /patients/:id (getPatientById)', () => {
    it('should retrieve patient profile by ID', async () => {
      const result = await controller.getPatientById(mockReq, 'pat-1');
      expect(mockService.getPatientById).toHaveBeenCalledWith(mockUser, 'pat-1');
      expect(result).toHaveProperty('name', 'John Doe');
    });
  });

  describe('POST /patients (createPatient)', () => {
    it('should register new patient profile', async () => {
      const dto: any = { name: 'John Doe', gender: 'Male', dob: '1990-01-01' };
      const result = await controller.createPatient(mockReq, dto);
      expect(mockService.createPatient).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('id', 'pat-1');
    });
  });

  describe('POST /patients/:id/portal-account (createPortalAccount)', () => {
    it('should create patient portal credentials', async () => {
      const dto: any = { password: 'InitialPassword123!' };
      const result = await controller.createPortalAccount(mockReq, 'pat-1', dto);
      expect(mockService.createPatientPortalAccount).toHaveBeenCalledWith(mockUser, 'pat-1', dto);
      expect(result).toHaveProperty('success', true);
    });
  });

  describe('PATCH /patients/:id (updatePatient)', () => {
    it('should update patient demographics and medical history', async () => {
      const dto: any = { name: 'John Doe Updated' };
      const result = await controller.updatePatient(mockReq, 'pat-1', dto);
      expect(mockService.updatePatient).toHaveBeenCalledWith(mockUser, 'pat-1', dto);
      expect(result).toHaveProperty('name', 'John Doe Updated');
    });
  });

  describe('PATCH /patients/:id/status (updatePatientStatus)', () => {
    it('should update patient active/inactive status', async () => {
      const dto: any = { status: 'Inactive' };
      const result = await controller.updatePatientStatus(mockReq, 'pat-1', dto);
      expect(mockService.updatePatientStatus).toHaveBeenCalledWith(mockUser, 'pat-1', dto);
      expect(result).toHaveProperty('status', 'Inactive');
    });
  });

  describe('DELETE /patients/:id (deletePatient)', () => {
    it('should soft-delete or archive patient', async () => {
      const result = await controller.deletePatient(mockReq, 'pat-1');
      expect(mockService.deletePatient).toHaveBeenCalledWith(mockUser, 'pat-1');
      expect(result).toHaveProperty('success', true);
    });
  });
});

