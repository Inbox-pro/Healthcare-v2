import { StaffController } from '../../backend/src/staff/staff.controller';
import { StaffService } from '../../backend/src/staff/staff.service';

describe('StaffController (Unit)', () => {
  let controller: StaffController;
  let mockService: Record<string, jest.Mock>;
  const mockUser = { id: 'user-1', hospitalId: 'hosp-1', role: 'hospital_admin' };
  const mockReq = { user: mockUser };

  beforeEach(() => {
    mockService = {
      listStaff: jest.fn().mockResolvedValue({ staff: [{ id: 'stf-1', name: 'Alice Smith' }], total: 1 }),
      getStaffById: jest.fn().mockResolvedValue({ id: 'stf-1', name: 'Alice Smith' }),
      createStaff: jest.fn().mockResolvedValue({ id: 'stf-1', name: 'Alice Smith' }),
      updateStaff: jest.fn().mockResolvedValue({ id: 'stf-1', name: 'Alice Smith-UPD' }),
      deleteStaff: jest.fn().mockResolvedValue({ success: true, message: 'Staff deleted' }),
    };

    controller = new StaffController(mockService as unknown as StaffService);
  });

  describe('GET /staff (listStaff)', () => {
    it('should list staff members with filters and pagination', async () => {
      const result = await controller.listStaff(
        mockReq,
        'Nurse',
        'dept-1',
        'Active',
        'Alice',
        '10',
        '0',
      );
      expect(mockService.listStaff).toHaveBeenCalledWith(mockUser, {
        role: 'Nurse',
        department: 'dept-1',
        status: 'Active',
        search: 'Alice',
        limit: 10,
        skip: 0,
      });
      expect(result).toHaveProperty('total', 1);
    });

    it('should propagate service errors', async () => {
      mockService.listStaff.mockRejectedValueOnce(new Error('Staff list error'));
      await expect(controller.listStaff(mockReq)).rejects.toThrow('Staff list error');
    });
  });

  describe('GET /staff/:id (getStaffById)', () => {
    it('should retrieve staff details by ID', async () => {
      const result = await controller.getStaffById(mockReq, 'stf-1');
      expect(mockService.getStaffById).toHaveBeenCalledWith(mockUser, 'stf-1');
      expect(result).toHaveProperty('name', 'Alice Smith');
    });
  });

  describe('POST /staff (createStaff)', () => {
    it('should create new staff profile', async () => {
      const dto: any = { name: 'Alice Smith', role: 'Nurse' };
      const result = await controller.createStaff(mockReq, dto);
      expect(mockService.createStaff).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('id', 'stf-1');
    });
  });

  describe('PATCH /staff/:id (updateStaff)', () => {
    it('should update staff details', async () => {
      const dto: any = { name: 'Alice Smith-UPD' };
      const result = await controller.updateStaff(mockReq, 'stf-1', dto);
      expect(mockService.updateStaff).toHaveBeenCalledWith(mockUser, 'stf-1', dto);
      expect(result).toHaveProperty('name', 'Alice Smith-UPD');
    });
  });

  describe('DELETE /staff/:id (deleteStaff)', () => {
    it('should delete staff member', async () => {
      const result = await controller.deleteStaff(mockReq, 'stf-1');
      expect(mockService.deleteStaff).toHaveBeenCalledWith(mockUser, 'stf-1');
      expect(result).toHaveProperty('success', true);
    });
  });
});

