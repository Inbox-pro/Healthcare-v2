import { UsersController } from '../../backend/src/users/users.controller';
import { UsersService } from '../../backend/src/users/users.service';

describe('UsersController (Unit)', () => {
  let controller: UsersController;
  let mockService: Record<string, jest.Mock>;
  const mockUser = { id: 'admin-1', hospitalId: 'hosp-1', role: 'super_admin' };
  const mockReq = { user: mockUser };

  beforeEach(() => {
    mockService = {
      listUsers: jest.fn().mockResolvedValue({ users: [{ id: 'user-1', email: 'user@hms.org' }], total: 1 }),
      getUserById: jest.fn().mockResolvedValue({ id: 'user-1', email: 'user@hms.org' }),
      createUser: jest.fn().mockResolvedValue({ id: 'user-1', email: 'user@hms.org' }),
      updateUser: jest.fn().mockResolvedValue({ id: 'user-1', name: 'User Updated' }),
      updateUserStatus: jest.fn().mockResolvedValue({ id: 'user-1', status: 'Suspended' }),
      deleteUser: jest.fn().mockResolvedValue({ success: true, message: 'User deleted' }),
    };

    controller = new UsersController(mockService as unknown as UsersService);
  });

  describe('GET /users (listUsers)', () => {
    it('should list users with filters and pagination', async () => {
      const result = await controller.listUsers(
        mockReq,
        'doctor',
        'active',
        'Smith',
        '10',
        '0',
      );
      expect(mockService.listUsers).toHaveBeenCalledWith(mockUser, {
        role: 'doctor',
        status: 'active',
        search: 'Smith',
        limit: 10,
        skip: 0,
      });
      expect(result).toHaveProperty('total', 1);
    });

    it('should propagate service errors', async () => {
      mockService.listUsers.mockRejectedValueOnce(new Error('User list error'));
      await expect(controller.listUsers(mockReq)).rejects.toThrow('User list error');
    });
  });

  describe('GET /users/:id (getUserById)', () => {
    it('should retrieve user details by ID', async () => {
      const result = await controller.getUserById(mockReq, 'user-1');
      expect(mockService.getUserById).toHaveBeenCalledWith(mockUser, 'user-1');
      expect(result).toHaveProperty('email', 'user@hms.org');
    });
  });

  describe('POST /users (createUser)', () => {
    it('should create new system user', async () => {
      const dto: any = { email: 'user@hms.org', name: 'Test User', role: 'doctor' };
      const result = await controller.createUser(mockReq, dto);
      expect(mockService.createUser).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('id', 'user-1');
    });
  });

  describe('PATCH /users/:id (updateUser)', () => {
    it('should update user profile details', async () => {
      const dto: any = { name: 'User Updated' };
      const result = await controller.updateUser(mockReq, 'user-1', dto);
      expect(mockService.updateUser).toHaveBeenCalledWith(mockUser, 'user-1', dto);
      expect(result).toHaveProperty('name', 'User Updated');
    });
  });

  describe('PATCH /users/:id/status (updateUserStatus)', () => {
    it('should update user account status', async () => {
      const dto: any = { status: 'Suspended' };
      const result = await controller.updateUserStatus(mockReq, 'user-1', dto);
      expect(mockService.updateUserStatus).toHaveBeenCalledWith(mockUser, 'user-1', dto);
      expect(result).toHaveProperty('status', 'Suspended');
    });
  });

  describe('DELETE /users/:id (deleteUser)', () => {
    it('should delete user account', async () => {
      const result = await controller.deleteUser(mockReq, 'user-1');
      expect(mockService.deleteUser).toHaveBeenCalledWith(mockUser, 'user-1');
      expect(result).toHaveProperty('success', true);
    });
  });
});

