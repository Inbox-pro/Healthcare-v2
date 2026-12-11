import { MedicationsController } from '../../backend/src/prescriptions/medications.controller';
import { PrescriptionsService } from '../../backend/src/prescriptions/prescriptions.service';

describe('MedicationsController (Unit)', () => {
  let controller: MedicationsController;
  let mockService: Record<string, jest.Mock>;
  const mockUser = { id: 'user-1', hospitalId: 'hosp-1', role: 'doctor' };
  const mockReq = { user: mockUser };

  beforeEach(() => {
    mockService = {
      listMedications: jest.fn().mockResolvedValue([{ id: 'med-1', name: 'Paracetamol' }]),
      getMedicationById: jest.fn().mockResolvedValue({ id: 'med-1', name: 'Paracetamol' }),
    };

    controller = new MedicationsController(mockService as unknown as PrescriptionsService);
  });

  describe('GET /medications (listMedications)', () => {
    it('should list all medications for prescription selector', async () => {
      const result = await controller.listMedications(mockReq, { search: 'Para' });
      expect(mockService.listMedications).toHaveBeenCalledWith(mockUser, { search: 'Para' });
      expect(result).toHaveLength(1);
    });

    it('should propagate service errors', async () => {
      mockService.listMedications.mockRejectedValueOnce(new Error('Medications query error'));
      await expect(controller.listMedications(mockReq, {})).rejects.toThrow('Medications query error');
    });
  });

  describe('GET /medications/:id (getMedicationById)', () => {
    it('should retrieve single medication details by ID', async () => {
      const result = await controller.getMedicationById(mockReq, 'med-1');
      expect(mockService.getMedicationById).toHaveBeenCalledWith(mockUser, 'med-1');
      expect(result).toHaveProperty('name', 'Paracetamol');
    });
  });
});

