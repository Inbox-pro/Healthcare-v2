import { NotificationsController } from '../../backend/src/notifications/notifications.controller';
import { NotificationsService } from '../../backend/src/notifications/notifications.service';

describe('NotificationsController (Unit)', () => {
  let controller: NotificationsController;
  let mockService: Record<string, jest.Mock>;
  const mockUser = { id: 'user-1', hospitalId: 'hosp-1', role: 'doctor' };
  const mockReq = { user: mockUser };

  beforeEach(() => {
    mockService = {
      listNotifications: jest.fn().mockResolvedValue([{ id: 'notif-1', title: 'Lab Ready', isRead: false }]),
      getUnreadCount: jest.fn().mockResolvedValue({ unreadCount: 3 }),
      markAllAsRead: jest.fn().mockResolvedValue({ success: true, count: 3 }),
      markAsRead: jest.fn().mockResolvedValue({ id: 'notif-1', isRead: true }),
      createNotification: jest.fn().mockResolvedValue({ id: 'notif-1', title: 'Lab Ready' }),
      deleteNotification: jest.fn().mockResolvedValue({ success: true, message: 'Notification deleted' }),
    };

    controller = new NotificationsController(mockService as unknown as NotificationsService);
  });

  describe('GET /notifications (listNotifications)', () => {
    it('should list notifications parsing unreadOnly string flag', async () => {
      const result = await controller.listNotifications(mockReq, 'true');
      expect(mockService.listNotifications).toHaveBeenCalledWith(mockUser, { unreadOnly: true });
      expect(result).toHaveLength(1);
    });

    it('should propagate service errors', async () => {
      mockService.listNotifications.mockRejectedValueOnce(new Error('Notification error'));
      await expect(controller.listNotifications(mockReq)).rejects.toThrow('Notification error');
    });
  });

  describe('GET /notifications/unread-count (getUnreadCount)', () => {
    it('should return unread count', async () => {
      const result = await controller.getUnreadCount(mockReq);
      expect(mockService.getUnreadCount).toHaveBeenCalledWith(mockUser);
      expect(result).toHaveProperty('unreadCount', 3);
    });
  });

  describe('PATCH /notifications/read-all (markAllAsRead)', () => {
    it('should mark all notifications as read', async () => {
      const result = await controller.markAllAsRead(mockReq);
      expect(mockService.markAllAsRead).toHaveBeenCalledWith(mockUser);
      expect(result).toHaveProperty('count', 3);
    });
  });

  describe('PATCH /notifications/:id/read (markAsRead)', () => {
    it('should mark single notification as read', async () => {
      const result = await controller.markAsRead(mockReq, 'notif-1');
      expect(mockService.markAsRead).toHaveBeenCalledWith(mockUser, 'notif-1');
      expect(result).toHaveProperty('isRead', true);
    });
  });

  describe('POST /notifications (createNotification)', () => {
    it('should create notification message', async () => {
      const dto: any = { title: 'Lab Ready', message: 'CBC is verified', userId: 'user-1' };
      const result = await controller.createNotification(mockReq, dto);
      expect(mockService.createNotification).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('id', 'notif-1');
    });
  });

  describe('DELETE /notifications/:id (deleteNotification)', () => {
    it('should delete notification', async () => {
      const result = await controller.deleteNotification(mockReq, 'notif-1');
      expect(mockService.deleteNotification).toHaveBeenCalledWith(mockUser, 'notif-1');
      expect(result).toHaveProperty('success', true);
    });
  });
});

