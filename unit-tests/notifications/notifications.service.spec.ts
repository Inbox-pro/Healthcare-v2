import { ForbiddenException, ServiceUnavailableException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { NotificationsService } from '../../backend/src/notifications/notifications.service';
import { CreateNotificationDto } from '../../backend/src/notifications/dto';
import { createMockPrismaService } from '../test-mocks';

describe('NotificationsService', () => {
  let svc: NotificationsService;
  let prisma: any;
  const admin = { id: 'u-a', role: 'hospital_admin', hospitalId: 'hosp-1' };
  const body = { title: 'Hi', message: 'Msg' };

  beforeEach(() => {
    prisma = createMockPrismaService();
    svc = new NotificationsService(prisma);
    prisma.notification.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'n-1', ...data }));
  });

  describe('createNotification hospital isolation', () => {
    it('refuses a recipient without a hospital (before: allowed)', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'u-x', hospitalId: null });
      await expect(svc.createNotification(admin, { ...body, userId: 'u-x' } as any)).rejects.toThrow(ForbiddenException);
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('refuses a caller without a hospital (before: allowed)', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'u-x', hospitalId: 'hosp-2' });
      const noHosp = { id: 'u-n', role: 'nurse' };
      await expect(svc.createNotification(noHosp, { ...body, userId: 'u-x' } as any)).rejects.toThrow(ForbiddenException);
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it('refuses a recipient in another hospital and a foreign hospitalId', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'u-x', hospitalId: 'hosp-2' });
      await expect(svc.createNotification(admin, { ...body, userId: 'u-x' } as any)).rejects.toThrow(/other hospitals/);
      prisma.user.findUnique.mockResolvedValue({ id: 'u-x', hospitalId: 'hosp-1' });
      await expect(
        svc.createNotification(admin, { ...body, userId: 'u-x', hospitalId: 'hosp-2' } as any),
      ).rejects.toThrow(/strictly prohibited/);
    });

    it('creates for a same-hospital recipient, stamped with the caller hospital', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'u-x', hospitalId: 'hosp-1' });
      const res = await svc.createNotification(admin, { ...body, userId: 'u-x', type: 'warning', link: 'pharmacy' } as any);
      expect(prisma.notification.create.mock.calls[0][0].data).toMatchObject({
        userId: 'u-x', hospitalId: 'hosp-1', type: 'warning', link: 'pharmacy',
      });
      expect(res).toMatchObject({ type: 'warning', isRead: false });
    });

    it('super admin: hospitalId must agree with the recipient', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'u-x', hospitalId: 'hosp-1' });
      const sa = { id: 's', role: 'super_admin' };
      await expect(svc.createNotification(sa, { ...body, userId: 'u-x', hospitalId: 'hosp-2' } as any)).rejects.toThrow(/does not match/);
      await svc.createNotification(sa, { ...body, userId: 'u-x' } as any);
      expect(prisma.notification.create.mock.calls[0][0].data.hospitalId).toBe('hosp-1');
    });

    it('a database error during the recipient lookup is not reported as "not found"', async () => {
      prisma.user.findUnique.mockRejectedValue(new Error('connection reset'));
      await expect(svc.createNotification(admin, { ...body, userId: 'u-x' } as any)).rejects.toThrow('connection reset');
    });
  });

  describe('database unavailable', () => {
    beforeEach(() => {
      prisma.isAvailable = false;
      prisma.notification.findUnique.mockResolvedValue({ id: 'n-1', userId: 'u-a', hospitalId: 'hosp-1' });
    });

    it.each([
      ['listNotifications', (s: NotificationsService) => s.listNotifications(admin)],
      ['getUnreadCount', (s: NotificationsService) => s.getUnreadCount(admin)],
      ['markAsRead', (s: NotificationsService) => s.markAsRead(admin, 'n-1')],
      ['markAllAsRead', (s: NotificationsService) => s.markAllAsRead(admin)],
      ['deleteNotification', (s: NotificationsService) => s.deleteNotification(admin, 'n-1')],
      ['createNotification', (s: NotificationsService) => s.createNotification(admin, body as any)],
    ])('%s fails with 503 instead of reporting success', async (_name, call) => {
      await expect(call(svc)).rejects.toThrow(ServiceUnavailableException);
    });
  });

  describe('own notifications', () => {
    it('a user without a hospital only sees system-wide notifications', async () => {
      await svc.listNotifications({ id: 'u-n', role: 'nurse' });
      expect(prisma.notification.findMany.mock.calls[0][0].where).toEqual({ userId: 'u-n', hospitalId: null });
    });

    it('cannot mark or delete another hospital notification, even when the user has none', async () => {
      prisma.notification.findUnique.mockResolvedValue({ id: 'n-1', userId: 'u-n', hospitalId: 'hosp-2' });
      const noHosp = { id: 'u-n', role: 'nurse' };
      await expect(svc.markAsRead(noHosp, 'n-1')).rejects.toThrow(ForbiddenException);
      await expect(svc.deleteNotification(noHosp, 'n-1')).rejects.toThrow(ForbiddenException);
      expect(prisma.notification.delete).not.toHaveBeenCalled();
    });
  });
});

describe('CreateNotificationDto', () => {
  const props = async (b: any) => (await validate(plainToInstance(CreateNotificationDto, b))).map((e) => e.property);

  it('only accepts known types and module-id links', async () => {
    expect(await props({ title: 't', message: 'm', type: 'emergency', link: 'pharmacy' })).toEqual([]);
    expect(await props({ title: 't', message: 'm', type: 'critical' })).toContain('type');
    expect(await props({ title: 't', message: 'm', type: '<script>' })).toContain('type');
    expect(await props({ title: 't', message: 'm', link: 'javascript:alert(1)' })).toContain('link');
    expect(await props({ title: 't', message: 'm', linkModule: 'https://evil.example' })).toContain('linkModule');
  });
});
