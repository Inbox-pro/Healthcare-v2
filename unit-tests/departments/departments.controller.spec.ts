import { DepartmentsController } from '../../backend/src/departments/departments.controller';
import { DepartmentsService } from '../../backend/src/departments/departments.service';

describe('DepartmentsController (Unit)', () => {
  let controller: DepartmentsController;
  let mockService: Record<string, jest.Mock>;
  const mockUser = { id: 'user-1', hospitalId: 'hosp-1', role: 'hospital_admin' };
  const mockReq = { user: mockUser };

  beforeEach(() => {
    mockService = {
      listDepartments: jest.fn().mockResolvedValue([{ id: 'dept-1', name: 'Cardiology' }]),
      getDepartmentById: jest.fn().mockResolvedValue({ id: 'dept-1', name: 'Cardiology' }),
      createDepartment: jest.fn().mockResolvedValue({ id: 'dept-1', name: 'Cardiology' }),
      updateDepartment: jest.fn().mockResolvedValue({ id: 'dept-1', name: 'Cardiology Updated' }),
      deleteDepartment: jest.fn().mockResolvedValue({ success: true, message: 'Department deleted' }),
    };

    controller = new DepartmentsController(mockService as unknown as DepartmentsService);
  });

  describe('GET /departments (listDepartments)', () => {
    it('should list departments with parsed search and isActive flags', async () => {
      const result = await controller.listDepartments(mockReq, 'Cardio', 'true');
      expect(mockService.listDepartments).toHaveBeenCalledWith(mockUser, {
        search: 'Cardio',
        isActive: true,
      });
      expect(result).toHaveLength(1);
    });

    it('should handle undefined isActive parameter', async () => {
      await controller.listDepartments(mockReq, undefined, undefined);
      expect(mockService.listDepartments).toHaveBeenCalledWith(mockUser, {
        search: undefined,
        isActive: undefined,
      });
    });

    it('should propagate service errors', async () => {
      mockService.listDepartments.mockRejectedValueOnce(new Error('Query error'));
      await expect(controller.listDepartments(mockReq)).rejects.toThrow('Query error');
    });
  });

  describe('GET /departments/:id (getDepartmentById)', () => {
    it('should return department by ID', async () => {
      const result = await controller.getDepartmentById(mockReq, 'dept-1');
      expect(mockService.getDepartmentById).toHaveBeenCalledWith(mockUser, 'dept-1');
      expect(result).toHaveProperty('name', 'Cardiology');
    });
  });

  describe('POST /departments (createDepartment)', () => {
    it('should create new department entity', async () => {
      const dto: any = { name: 'Cardiology', code: 'CARD' };
      const result = await controller.createDepartment(mockReq, dto);
      expect(mockService.createDepartment).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('id', 'dept-1');
    });
  });

  describe('PATCH /departments/:id (updateDepartment)', () => {
    it('should update department details', async () => {
      const dto: any = { name: 'Cardiology Updated' };
      const result = await controller.updateDepartment(mockReq, 'dept-1', dto);
      expect(mockService.updateDepartment).toHaveBeenCalledWith(mockUser, 'dept-1', dto);
      expect(result).toHaveProperty('name', 'Cardiology Updated');
    });
  });

  describe('DELETE /departments/:id (deleteDepartment)', () => {
    it('should delete department', async () => {
      const result = await controller.deleteDepartment(mockReq, 'dept-1');
      expect(mockService.deleteDepartment).toHaveBeenCalledWith(mockUser, 'dept-1');
      expect(result).toHaveProperty('success', true);
    });
  });
});

