import { BloodBankController } from '../../backend/src/blood-bank/blood-bank.controller';
import { BloodBankService } from '../../backend/src/blood-bank/blood-bank.service';

describe('BloodBankController (Unit)', () => {
  let controller: BloodBankController;
  let mockService: Record<string, jest.Mock>;
  const mockUser = { id: 'user-1', hospitalId: 'hosp-1', role: 'hospital_admin' };
  const mockReq = { user: mockUser };

  beforeEach(() => {
    mockService = {
      listStock: jest.fn().mockResolvedValue([{ id: 'bb-1', bloodGroup: 'O_POSITIVE', unitsAvailable: 10 }]),
      getStats: jest.fn().mockResolvedValue({ totalUnits: 50, criticalShortages: [] }),
      getStockById: jest.fn().mockResolvedValue({ id: 'bb-1', bloodGroup: 'O_POSITIVE', unitsAvailable: 10 }),
      createStock: jest.fn().mockResolvedValue({ id: 'bb-1', bloodGroup: 'O_POSITIVE', unitsAvailable: 10 }),
      updateStock: jest.fn().mockResolvedValue({ id: 'bb-1', bloodGroup: 'O_POSITIVE', unitsAvailable: 15 }),
      adjustUnits: jest.fn().mockResolvedValue({ id: 'bb-1', bloodGroup: 'O_POSITIVE', unitsAvailable: 12 }),
    };

    controller = new BloodBankController(mockService as unknown as BloodBankService);
  });

  describe('GET /blood-bank/stock (listStock)', () => {
    it('should list all blood inventory stock', async () => {
      const result = await controller.listStock(mockReq);
      expect(mockService.listStock).toHaveBeenCalledWith(mockUser);
      expect(result).toHaveLength(1);
    });

    it('should propagate service errors', async () => {
      mockService.listStock.mockRejectedValueOnce(new Error('Blood bank lookup failed'));
      await expect(controller.listStock(mockReq)).rejects.toThrow('Blood bank lookup failed');
    });
  });

  describe('GET /blood-bank/stats (getStats)', () => {
    it('should retrieve blood bank statistics', async () => {
      const result = await controller.getStats(mockReq);
      expect(mockService.getStats).toHaveBeenCalledWith(mockUser);
      expect(result).toHaveProperty('totalUnits', 50);
    });
  });

  describe('GET /blood-bank/stock/:id (getStockById)', () => {
    it('should retrieve specific blood stock record', async () => {
      const result = await controller.getStockById(mockReq, 'bb-1');
      expect(mockService.getStockById).toHaveBeenCalledWith(mockUser, 'bb-1');
      expect(result).toHaveProperty('bloodGroup', 'O_POSITIVE');
    });
  });

  describe('POST /blood-bank/stock (createStock)', () => {
    it('should create new blood stock unit', async () => {
      const dto: any = { bloodGroup: 'O_POSITIVE', unitsAvailable: 10 };
      const result = await controller.createStock(mockReq, dto);
      expect(mockService.createStock).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('id', 'bb-1');
    });
  });

  describe('PATCH /blood-bank/stock/:id (updateStock)', () => {
    it('should update blood stock parameters', async () => {
      const dto: any = { unitsAvailable: 15 };
      const result = await controller.updateStock(mockReq, 'bb-1', dto);
      expect(mockService.updateStock).toHaveBeenCalledWith(mockUser, 'bb-1', dto);
      expect(result).toHaveProperty('unitsAvailable', 15);
    });
  });

  describe('PATCH /blood-bank/stock/:id/units (adjustUnits)', () => {
    it('should adjust units available up or down', async () => {
      const dto: any = { unitsDelta: 2, reason: 'Donation received' };
      const result = await controller.adjustUnits(mockReq, 'bb-1', dto);
      expect(mockService.adjustUnits).toHaveBeenCalledWith(mockUser, 'bb-1', dto);
      expect(result).toHaveProperty('unitsAvailable', 12);
    });
  });
});

