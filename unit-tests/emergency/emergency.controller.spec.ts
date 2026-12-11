import { EmergencyController } from '../../backend/src/emergency/emergency.controller';
import { EmergencyService } from '../../backend/src/emergency/emergency.service';

describe('EmergencyController (Unit)', () => {
  let controller: EmergencyController;
  let mockService: Record<string, jest.Mock>;
  const mockUser = { id: 'user-1', hospitalId: 'hosp-1', role: 'doctor' };
  const mockReq = { user: mockUser };

  beforeEach(() => {
    mockService = {
      listCases: jest.fn().mockResolvedValue([{ id: 'em-1', triageAcuity: 'Level 1 - Resuscitation' }]),
      getStats: jest.fn().mockResolvedValue({ activeCases: 4, triageSummary: { level1: 1, level2: 3 } }),
      getCaseById: jest.fn().mockResolvedValue({ id: 'em-1', triageAcuity: 'Level 1 - Resuscitation' }),
      createCase: jest.fn().mockResolvedValue({ id: 'em-1', triageAcuity: 'Level 1 - Resuscitation' }),
      updateStatus: jest.fn().mockResolvedValue({ id: 'em-1', status: 'In_Treatment' }),
      updateTriage: jest.fn().mockResolvedValue({ id: 'em-1', triageAcuity: 'Level 2 - Emergent' }),
      transferCase: jest.fn().mockResolvedValue({ id: 'em-1', status: 'Transferred' }),
    };

    controller = new EmergencyController(mockService as unknown as EmergencyService);
  });

  describe('GET /emergency/cases (listCases)', () => {
    it('should list emergency cases with query', async () => {
      const query: any = { status: 'Triaged' };
      const result = await controller.listCases(mockReq, query);
      expect(mockService.listCases).toHaveBeenCalledWith(mockUser, query);
      expect(result).toHaveLength(1);
    });

    it('should propagate service errors', async () => {
      mockService.listCases.mockRejectedValueOnce(new Error('ER query error'));
      await expect(controller.listCases(mockReq, {} as any)).rejects.toThrow('ER query error');
    });
  });

  describe('GET /emergency/stats (getStats)', () => {
    it('should return ER department statistics', async () => {
      const result = await controller.getStats(mockReq);
      expect(mockService.getStats).toHaveBeenCalledWith(mockUser);
      expect(result).toHaveProperty('activeCases', 4);
    });
  });

  describe('GET /emergency/cases/:id (getCaseById)', () => {
    it('should return emergency case by ID', async () => {
      const result = await controller.getCaseById(mockReq, 'em-1');
      expect(mockService.getCaseById).toHaveBeenCalledWith(mockUser, 'em-1');
      expect(result).toHaveProperty('id', 'em-1');
    });
  });

  describe('POST /emergency/cases (createCase)', () => {
    it('should create new emergency admission case', async () => {
      const dto: any = { patientId: 'pat-1', chiefComplaint: 'Chest pain', triageAcuity: 'Level 1 - Resuscitation' };
      const result = await controller.createCase(mockReq, dto);
      expect(mockService.createCase).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('id', 'em-1');
    });
  });

  describe('PATCH /emergency/cases/:id/status (updateStatus)', () => {
    it('should update emergency case workflow status', async () => {
      const dto: any = { status: 'In_Treatment' };
      const result = await controller.updateStatus(mockReq, 'em-1', dto);
      expect(mockService.updateStatus).toHaveBeenCalledWith(mockUser, 'em-1', dto);
      expect(result).toHaveProperty('status', 'In_Treatment');
    });
  });

  describe('PATCH /emergency/cases/:id/triage (updateTriage)', () => {
    it('should update clinical triage level', async () => {
      const dto: any = { triageAcuity: 'Level 2 - Emergent' };
      const result = await controller.updateTriage(mockReq, 'em-1', dto);
      expect(mockService.updateTriage).toHaveBeenCalledWith(mockUser, 'em-1', dto);
      expect(result).toHaveProperty('triageAcuity', 'Level 2 - Emergent');
    });
  });

  describe('POST /emergency/cases/:id/transfer (transferCase)', () => {
    it('should transfer patient to IPD or external facility', async () => {
      const dto: any = { targetWardId: 'ward-1', notes: 'Admitted to ICU' };
      const result = await controller.transferCase(mockReq, 'em-1', dto);
      expect(mockService.transferCase).toHaveBeenCalledWith(mockUser, 'em-1', dto);
      expect(result).toHaveProperty('status', 'Transferred');
    });
  });
});

