import { PrescriptionsController } from '../../backend/src/prescriptions/prescriptions.controller';
import { PrescriptionsService } from '../../backend/src/prescriptions/prescriptions.service';

describe('PrescriptionsController (Unit)', () => {
  let controller: PrescriptionsController;
  let mockService: Record<string, jest.Mock>;
  const mockUser = { id: 'user-1', hospitalId: 'hosp-1', role: 'doctor' };
  const mockReq = { user: mockUser };

  beforeEach(() => {
    mockService = {
      listPrescriptions: jest.fn().mockResolvedValue({ prescriptions: [{ id: 'pres-1', status: 'Draft' }], total: 1 }),
      getPrescriptionById: jest.fn().mockResolvedValue({ id: 'pres-1', status: 'Draft' }),
      createPrescription: jest.fn().mockResolvedValue({ id: 'pres-1', status: 'Draft' }),
      updatePrescription: jest.fn().mockResolvedValue({ id: 'pres-1', notes: 'Updated notes' }),
      issuePrescription: jest.fn().mockResolvedValue({ id: 'pres-1', status: 'Issued' }),
      cancelPrescription: jest.fn().mockResolvedValue({ id: 'pres-1', status: 'Cancelled' }),
      updatePrescriptionStatus: jest.fn().mockResolvedValue({ id: 'pres-1', status: 'Dispensed' }),
      deletePrescription: jest.fn().mockResolvedValue({ success: true, message: 'Prescription deleted' }),
    };

    controller = new PrescriptionsController(mockService as unknown as PrescriptionsService);
  });

  describe('GET /prescriptions (listPrescriptions)', () => {
    it('should list prescriptions with query filters', async () => {
      const query: any = { page: 1, limit: 10, patientId: 'pat-1' };
      const result = await controller.listPrescriptions(mockReq, query);
      expect(mockService.listPrescriptions).toHaveBeenCalledWith(mockUser, query);
      expect(result).toHaveProperty('total', 1);
    });

    it('should propagate service errors', async () => {
      mockService.listPrescriptions.mockRejectedValueOnce(new Error('Prescription query error'));
      await expect(controller.listPrescriptions(mockReq, {} as any)).rejects.toThrow('Prescription query error');
    });
  });

  describe('GET /prescriptions/:id (getPrescriptionById)', () => {
    it('should retrieve prescription details by ID', async () => {
      const result = await controller.getPrescriptionById(mockReq, 'pres-1');
      expect(mockService.getPrescriptionById).toHaveBeenCalledWith(mockUser, 'pres-1');
      expect(result).toHaveProperty('id', 'pres-1');
    });
  });

  describe('POST /prescriptions (createPrescription)', () => {
    it('should create new prescription order', async () => {
      const dto: any = { patientId: 'pat-1', items: [{ medicineId: 'med-1', dosage: '500mg' }] };
      const result = await controller.createPrescription(mockReq, dto);
      expect(mockService.createPrescription).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('id', 'pres-1');
    });
  });

  describe('PATCH /prescriptions/:id (updatePrescription)', () => {
    it('should update prescription items or notes', async () => {
      const dto: any = { notes: 'Updated notes' };
      const result = await controller.updatePrescription(mockReq, 'pres-1', dto);
      expect(mockService.updatePrescription).toHaveBeenCalledWith(mockUser, 'pres-1', dto);
      expect(result).toHaveProperty('notes', 'Updated notes');
    });
  });

  describe('POST /prescriptions/:id/issue (issuePrescription)', () => {
    it('should issue prescription to pharmacy', async () => {
      const result = await controller.issuePrescription(mockReq, 'pres-1');
      expect(mockService.issuePrescription).toHaveBeenCalledWith(mockUser, 'pres-1');
      expect(result).toHaveProperty('status', 'Issued');
    });
  });

  describe('POST /prescriptions/:id/cancel (cancelPrescription)', () => {
    it('should cancel active prescription', async () => {
      const dto: any = { reason: 'Adverse reaction risk' };
      const result = await controller.cancelPrescription(mockReq, 'pres-1', dto);
      expect(mockService.cancelPrescription).toHaveBeenCalledWith(mockUser, 'pres-1', dto);
      expect(result).toHaveProperty('status', 'Cancelled');
    });
  });

  describe('PATCH /prescriptions/:id/status (updatePrescriptionStatus)', () => {
    it('should update prescription status', async () => {
      const dto: any = { status: 'Dispensed' };
      const result = await controller.updatePrescriptionStatus(mockReq, 'pres-1', dto);
      expect(mockService.updatePrescriptionStatus).toHaveBeenCalledWith(mockUser, 'pres-1', dto);
      expect(result).toHaveProperty('status', 'Dispensed');
    });
  });

  describe('DELETE /prescriptions/:id (deletePrescription)', () => {
    it('should delete draft prescription', async () => {
      const result = await controller.deletePrescription(mockReq, 'pres-1');
      expect(mockService.deletePrescription).toHaveBeenCalledWith(mockUser, 'pres-1');
      expect(result).toHaveProperty('success', true);
    });
  });
});

