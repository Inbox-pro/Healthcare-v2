import { OperationTheatreController } from '../../backend/src/operation-theatre/operation-theatre.controller';
import { OperationTheatreService } from '../../backend/src/operation-theatre/operation-theatre.service';

describe('OperationTheatreController (Unit)', () => {
  let controller: OperationTheatreController;
  let mockService: Record<string, jest.Mock>;
  const mockUser = { id: 'user-1', hospitalId: 'hosp-1', role: 'surgeon' };
  const mockReq = { user: mockUser };

  beforeEach(() => {
    mockService = {
      listOT: jest.fn().mockResolvedValue([{ id: 'ot-1', surgeryType: 'Appendectomy', status: 'Scheduled' }]),
      getStats: jest.fn().mockResolvedValue({ totalSurgeries: 5, activeTheatres: 2 }),
      getOTById: jest.fn().mockResolvedValue({ id: 'ot-1', surgeryType: 'Appendectomy' }),
      createOT: jest.fn().mockResolvedValue({ id: 'ot-1', surgeryType: 'Appendectomy' }),
      updateOT: jest.fn().mockResolvedValue({ id: 'ot-1', surgeryType: 'Laparoscopic Appendectomy' }),
      updateStatus: jest.fn().mockResolvedValue({ id: 'ot-1', status: 'In_Progress' }),
      updateChecklist: jest.fn().mockResolvedValue({ id: 'ot-1', checklistCompleted: true }),
      deleteOT: jest.fn().mockResolvedValue({ success: true, message: 'OT case cancelled' }),
    };

    controller = new OperationTheatreController(mockService as unknown as OperationTheatreService);
  });

  describe('GET /operation-theatre (listOT)', () => {
    it('should list scheduled surgeries with filters', async () => {
      const result = await controller.listOT(mockReq, 'Scheduled', 'Append', '2026-11-05');
      expect(mockService.listOT).toHaveBeenCalledWith(mockUser, {
        status: 'Scheduled',
        search: 'Append',
        date: '2026-11-05',
      });
      expect(result).toHaveLength(1);
    });

    it('should propagate service errors', async () => {
      mockService.listOT.mockRejectedValueOnce(new Error('OT list error'));
      await expect(controller.listOT(mockReq)).rejects.toThrow('OT list error');
    });
  });

  describe('GET /operation-theatre/stats (getStats)', () => {
    it('should return surgical department statistics', async () => {
      const result = await controller.getStats(mockReq);
      expect(mockService.getStats).toHaveBeenCalledWith(mockUser);
      expect(result).toHaveProperty('totalSurgeries', 5);
    });
  });

  describe('GET /operation-theatre/:id (getOTById)', () => {
    it('should retrieve OT case details by ID', async () => {
      const result = await controller.getOTById(mockReq, 'ot-1');
      expect(mockService.getOTById).toHaveBeenCalledWith(mockUser, 'ot-1');
      expect(result).toHaveProperty('surgeryType', 'Appendectomy');
    });
  });

  describe('POST /operation-theatre (createOT)', () => {
    it('should book new surgical operation', async () => {
      const dto: any = { patientId: 'pat-1', surgeryType: 'Appendectomy', scheduledTime: '2026-11-05T09:00:00Z' };
      const result = await controller.createOT(mockReq, dto);
      expect(mockService.createOT).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('id', 'ot-1');
    });
  });

  describe('PATCH /operation-theatre/:id (updateOT)', () => {
    it('should update surgical scheduling details', async () => {
      const dto: any = { surgeryType: 'Laparoscopic Appendectomy' };
      const result = await controller.updateOT(mockReq, 'ot-1', dto);
      expect(mockService.updateOT).toHaveBeenCalledWith(mockUser, 'ot-1', dto);
      expect(result).toHaveProperty('surgeryType', 'Laparoscopic Appendectomy');
    });
  });

  describe('PATCH /operation-theatre/:id/status (updateStatus)', () => {
    it('should update surgical operation status and notes', async () => {
      const dto: any = { status: 'In_Progress', surgicalNotes: 'Incision made' };
      const result = await controller.updateStatus(mockReq, 'ot-1', dto);
      expect(mockService.updateStatus).toHaveBeenCalledWith(mockUser, 'ot-1', 'In_Progress', 'Incision made');
      expect(result).toHaveProperty('status', 'In_Progress');
    });
  });

  describe('PATCH /operation-theatre/:id/checklist (updateChecklist)', () => {
    it('should update WHO surgical safety checklist', async () => {
      const dto: any = { signIn: { patientConfirmed: true } };
      const result = await controller.updateChecklist(mockReq, 'ot-1', dto);
      expect(mockService.updateChecklist).toHaveBeenCalledWith(mockUser, 'ot-1', dto);
      expect(result).toHaveProperty('checklistCompleted', true);
    });
  });

  describe('DELETE /operation-theatre/:id (deleteOT)', () => {
    it('should cancel and delete surgical booking', async () => {
      const result = await controller.deleteOT(mockReq, 'ot-1');
      expect(mockService.deleteOT).toHaveBeenCalledWith(mockUser, 'ot-1');
      expect(result).toHaveProperty('success', true);
    });
  });
});

