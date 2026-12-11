import { NursesController } from '../../backend/src/nurses/nurses.controller';
import { NursesService } from '../../backend/src/nurses/nurses.service';

describe('NursesController (Unit)', () => {
  let controller: NursesController;
  let mockService: Record<string, jest.Mock>;
  const mockUser = { id: 'user-1', hospitalId: 'hosp-1', role: 'hospital_admin' };
  const mockReq = { user: mockUser };

  beforeEach(() => {
    mockService = {
      listNurses: jest.fn().mockResolvedValue({ nurses: [{ id: 'nur-1', name: 'Nurse Jane' }], total: 1 }),
      getNurseById: jest.fn().mockResolvedValue({ id: 'nur-1', name: 'Nurse Jane' }),
      createNurse: jest.fn().mockResolvedValue({ id: 'nur-1', name: 'Nurse Jane' }),
      updateNurse: jest.fn().mockResolvedValue({ id: 'nur-1', name: 'Nurse Jane Updated' }),
      deleteNurse: jest.fn().mockResolvedValue({ success: true, message: 'Nurse deleted' }),
    };

    controller = new NursesController(mockService as unknown as NursesService);
  });

  describe('GET /nurses (listNurses)', () => {
    it('should list nurses with filters and pagination', async () => {
      const result = await controller.listNurses(
        mockReq,
        'ICU',
        'Ward-A',
        'Morning',
        'Jane',
        '10',
        '0',
      );
      expect(mockService.listNurses).toHaveBeenCalledWith(mockUser, {
        department: 'ICU',
        assignedWard: 'Ward-A',
        shift: 'Morning',
        search: 'Jane',
        limit: 10,
        skip: 0,
      });
      expect(result).toHaveProperty('total', 1);
    });

    it('should propagate service errors', async () => {
      mockService.listNurses.mockRejectedValueOnce(new Error('Nurse list error'));
      await expect(controller.listNurses(mockReq)).rejects.toThrow('Nurse list error');
    });
  });

  describe('GET /nurses/:id (getNurseById)', () => {
    it('should get nurse details by ID', async () => {
      const result = await controller.getNurseById(mockReq, 'nur-1');
      expect(mockService.getNurseById).toHaveBeenCalledWith(mockUser, 'nur-1');
      expect(result).toHaveProperty('name', 'Nurse Jane');
    });
  });

  describe('POST /nurses (createNurse)', () => {
    it('should register new nurse profile', async () => {
      const dto: any = { name: 'Nurse Jane', shift: 'Morning' };
      const result = await controller.createNurse(mockReq, dto);
      expect(mockService.createNurse).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('id', 'nur-1');
    });
  });

  describe('PATCH /nurses/:id (updateNurse)', () => {
    it('should update nurse profile', async () => {
      const dto: any = { shift: 'Night' };
      const result = await controller.updateNurse(mockReq, 'nur-1', dto);
      expect(mockService.updateNurse).toHaveBeenCalledWith(mockUser, 'nur-1', dto);
      expect(result).toHaveProperty('name', 'Nurse Jane Updated');
    });
  });

  describe('DELETE /nurses/:id (deleteNurse)', () => {
    it('should delete nurse record', async () => {
      const result = await controller.deleteNurse(mockReq, 'nur-1');
      expect(mockService.deleteNurse).toHaveBeenCalledWith(mockUser, 'nur-1');
      expect(result).toHaveProperty('success', true);
    });
  });
});

