import { ConsultationsController } from '../../backend/src/consultations/consultations.controller';
import { ConsultationsService } from '../../backend/src/consultations/consultations.service';

describe('ConsultationsController (Unit)', () => {
  let controller: ConsultationsController;
  let mockService: Record<string, jest.Mock>;
  const mockUser = { id: 'user-1', hospitalId: 'hosp-1', role: 'doctor' };
  const mockReq = { user: mockUser };

  beforeEach(() => {
    mockService = {
      listConsultations: jest.fn().mockResolvedValue({ consultations: [{ id: 'cons-1', status: 'Completed' }], total: 1 }),
      getConsultationById: jest.fn().mockResolvedValue({ id: 'cons-1', status: 'Completed' }),
      createConsultation: jest.fn().mockResolvedValue({ id: 'cons-1', status: 'Draft' }),
      finalizeConsultation: jest.fn().mockResolvedValue({ id: 'cons-1', status: 'Completed' }),
      updateConsultation: jest.fn().mockResolvedValue({ id: 'cons-1', status: 'In_Progress' }),
      updateConsultationStatus: jest.fn().mockResolvedValue({ id: 'cons-1', status: 'Completed' }),
      deleteConsultation: jest.fn().mockResolvedValue({ success: true, message: 'Consultation deleted' }),
    };

    controller = new ConsultationsController(mockService as unknown as ConsultationsService);
  });

  describe('GET /consultations (listConsultations)', () => {
    it('should list consultations with filter query', async () => {
      const query: any = { page: 1, limit: 10, patientId: 'pat-1' };
      const result = await controller.listConsultations(mockReq, query);
      expect(mockService.listConsultations).toHaveBeenCalledWith(mockUser, query);
      expect(result).toHaveProperty('total', 1);
    });

    it('should propagate service errors', async () => {
      mockService.listConsultations.mockRejectedValueOnce(new Error('Fetch failed'));
      await expect(controller.listConsultations(mockReq, {} as any)).rejects.toThrow('Fetch failed');
    });
  });

  describe('GET /consultations/:id (getConsultationById)', () => {
    it('should retrieve consultation by ID', async () => {
      const result = await controller.getConsultationById(mockReq, 'cons-1');
      expect(mockService.getConsultationById).toHaveBeenCalledWith(mockUser, 'cons-1');
      expect(result).toHaveProperty('id', 'cons-1');
    });
  });

  describe('POST /consultations (createConsultation)', () => {
    it('should create new consultation encounter', async () => {
      const dto: any = { patientId: 'pat-1', chiefComplaint: 'Headache' };
      const result = await controller.createConsultation(mockReq, dto);
      expect(mockService.createConsultation).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('status', 'Draft');
    });
  });

  describe('POST /consultations/finalize (finalizeConsultation)', () => {
    it('should finalize consultation', async () => {
      const dto: any = { patientId: 'pat-1', diagnosis: 'Migraine' };
      const result = await controller.finalizeConsultation(mockReq, dto);
      expect(mockService.finalizeConsultation).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('status', 'Completed');
    });
  });

  describe('PATCH /consultations/:id (updateConsultation)', () => {
    it('should update consultation notes', async () => {
      const dto: any = { notes: 'Updated notes' };
      const result = await controller.updateConsultation(mockReq, 'cons-1', dto);
      expect(mockService.updateConsultation).toHaveBeenCalledWith(mockUser, 'cons-1', dto);
      expect(result).toHaveProperty('status', 'In_Progress');
    });
  });

  describe('PATCH /consultations/:id/status (updateConsultationStatus)', () => {
    it('should update consultation status', async () => {
      const dto: any = { status: 'Completed' };
      const result = await controller.updateConsultationStatus(mockReq, 'cons-1', dto);
      expect(mockService.updateConsultationStatus).toHaveBeenCalledWith(mockUser, 'cons-1', dto);
      expect(result).toHaveProperty('status', 'Completed');
    });
  });

  describe('DELETE /consultations/:id (deleteConsultation)', () => {
    it('should delete consultation record', async () => {
      const result = await controller.deleteConsultation(mockReq, 'cons-1');
      expect(mockService.deleteConsultation).toHaveBeenCalledWith(mockUser, 'cons-1');
      expect(result).toHaveProperty('success', true);
    });
  });
});

