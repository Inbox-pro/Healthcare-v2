import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { CreateNotificationDto } from './dto';

const DEFAULT_NOTIFICATIONS = [
  {
    title: 'Emergency Room Triage Alert',
    message:
      'Critical trauma case incoming to Bay #1 via Ambulance MED-EMG-102.',
    type: 'emergency',
    isRead: false,
    link: 'emergency',
  },
  {
    title: 'Low Stock Medicine Warning',
    message:
      'Augmentin 625mg and Prednisolone have dropped below minimum threshold of 25 units.',
    type: 'warning',
    isRead: false,
    link: 'pharmacy',
  },
  {
    title: 'Critical Lab Value Flagged',
    message:
      'Fasting Glucose 128 mg/dL and elevated HbA1c flagged for patient Johnathan Doe.',
    type: 'warning',
    isRead: false,
    link: 'laboratory',
  },
  {
    title: 'Insurance Claim Settled',
    message:
      'TPA approved payment of $2,380 for patient Margaret Thatcher claim #CLM-TPA-9004.',
    type: 'success',
    isRead: true,
    link: 'insurance',
  },
  {
    title: 'New Appointment Booked',
    message:
      'Patient Sophia Clark confirmed for Cardiology consultation at 02:00 PM today.',
    type: 'info',
    isRead: true,
    link: 'appointments',
  },
];

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Every operation needs the database. Without it the request fails with 503 instead of
   * pretending to succeed (empty lists, "marked as read", "deleted") while nothing happened.
   */
  private requireDb() {
    if (!this.prisma?.isAvailable) {
      throw new ServiceUnavailableException('Notifications are temporarily unavailable: database connection unavailable');
    }
  }

  private userIdOf(user: any): string {
    const id = user?.id || user?._id?.toString();
    if (!id) throw new ForbiddenException('Authenticated user id is required');
    return id.toString();
  }

  /**
   * Hospital filter for a user's own notifications: their hospital's plus system-wide ones
   * (hospitalId null). A user without a hospital only sees system-wide ones.
   */
  private hospitalScope(user: any): Record<string, any> {
    if (user?.role === 'super_admin') return {};
    if (!user?.hospitalId) return { hospitalId: null };
    return { OR: [{ hospitalId: user.hospitalId.toString() }, { hospitalId: null }] };
  }

  private async findOwnNotification(user: any, id: string) {
    const notif = await this.prisma.notification.findUnique({ where: { id } });
    if (!notif) {
      throw new NotFoundException(`Notification '${id}' not found`);
    }
    if (user?.role !== 'super_admin') {
      if (notif.userId !== this.userIdOf(user)) {
        throw new ForbiddenException('Access denied to notification belonging to another user');
      }
      const userHosp = user?.hospitalId ? user.hospitalId.toString() : null;
      if (notif.hospitalId && notif.hospitalId.toString() !== userHosp) {
        throw new ForbiddenException('Cross-hospital notification access is strictly prohibited');
      }
    }
    return notif;
  }

  private formatNotification(n: any) {
    const id = n.id || n._id?.toString();
    const isRead = n.isRead !== undefined ? !!n.isRead : !!n.read;
    const linkModule = n.link || n.linkModule || null;

    let timeAgo = 'Just now';
    if (n.createdAt) {
      const diffMinutes = Math.floor(
        (Date.now() - new Date(n.createdAt).getTime()) / 60000,
      );
      if (diffMinutes < 1) timeAgo = 'Just now';
      else if (diffMinutes < 60) timeAgo = `${diffMinutes} mins ago`;
      else if (diffMinutes < 1440)
        timeAgo = `${Math.floor(diffMinutes / 60)} hours ago`;
      else timeAgo = `${Math.floor(diffMinutes / 1440)} days ago`;
    }

    return {
      id,
      title: n.title,
      message: n.message,
      type: n.type || 'info',
      read: isRead,
      isRead,
      linkModule,
      link: linkModule,
      timestamp: timeAgo,
      createdAt: n.createdAt,
      userId: n.userId ? n.userId.toString() : null,
      hospitalId: n.hospitalId ? n.hospitalId.toString() : null,
    };
  }

  private async ensureDefaultNotifications(user: any) {
    if (process.env.SEED_DEMO_DATA !== 'true') return;
    const userId = user?.id || user?._id?.toString();
    if (!userId) return;

    try {
      const count = await this.prisma.notification.count({
        where: { userId },
      });

      if (count === 0) {
        for (const item of DEFAULT_NOTIFICATIONS) {
          await this.prisma.notification.create({
            data: {
              userId,
              hospitalId: user?.hospitalId || undefined,
              title: item.title,
              message: item.message,
              type: item.type,
              isRead: item.isRead,
              link: item.link,
            },
          });
        }
      }
    } catch (err: any) {
      this.logger.warn(`Could not seed default notifications: ${err.message}`);
    }
  }

  async listNotifications(user: any, query?: { unreadOnly?: boolean }) {
    this.requireDb();
    const userId = this.userIdOf(user);
    await this.ensureDefaultNotifications(user);

    const where: any = { userId, ...this.hospitalScope(user) };
    const unreadOnly = (query?.unreadOnly as any) === true || (query?.unreadOnly as any) === 'true';
    if (unreadOnly) {
      where.isRead = false;
    }

    const list = await this.prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });

    const unreadCount = await this.prisma.notification.count({
      where: { ...where, isRead: false },
    });

    return {
      notifications: list.map((n) => this.formatNotification(n)),
      total: list.length,
      unreadCount,
    };
  }

  async getUnreadCount(user: any) {
    this.requireDb();
    const count = await this.prisma.notification.count({
      where: { userId: this.userIdOf(user), isRead: false, ...this.hospitalScope(user) },
    });
    return { count };
  }

  async markAsRead(user: any, id: string) {
    this.requireDb();
    await this.findOwnNotification(user, id);
    const updated = await this.prisma.notification.update({
      where: { id },
      data: { isRead: true },
    });
    return this.formatNotification(updated);
  }

  async markAllAsRead(user: any) {
    this.requireDb();
    const result = await this.prisma.notification.updateMany({
      where: { userId: this.userIdOf(user), isRead: false, ...this.hospitalScope(user) },
      data: { isRead: true },
    });
    return {
      success: true,
      updatedCount: result.count,
    };
  }

  async createNotification(user: any, dto: CreateNotificationDto) {
    if (user?.role === 'patient') {
      throw new ForbiddenException(
        'Patients are not authorized to create notifications',
      );
    }
    this.requireDb();

    const isSuperAdmin = user?.role === 'super_admin';
    const callerHospitalId = user?.hospitalId ? user.hospitalId.toString() : null;
    if (!isSuperAdmin && !callerHospitalId) {
      throw new ForbiddenException('User does not have an assigned hospital ID');
    }

    const targetUserId = dto.userId || dto.recipientUserId || this.userIdOf(user);

    // Database errors propagate; only a missing user is reported as 404.
    const u = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, hospitalId: true },
    });
    if (!u) {
      throw new NotFoundException(`Target user '${targetUserId}' not found`);
    }
    const targetHospitalId = u.hospitalId ? u.hospitalId.toString() : null;
    const requestedHospitalId = dto.hospitalId ? dto.hospitalId.toString() : null;

    let finalHospitalId: string | null;
    if (isSuperAdmin) {
      if (requestedHospitalId && targetHospitalId && requestedHospitalId !== targetHospitalId) {
        throw new BadRequestException('hospitalId does not match the recipient user hospital');
      }
      finalHospitalId = requestedHospitalId || targetHospitalId || callerHospitalId || null;
    } else {
      // Fail closed: the recipient must be in the caller's hospital. Users without a hospital
      // (e.g. platform administrators) cannot be reached from a hospital account.
      if (!targetHospitalId || targetHospitalId !== callerHospitalId) {
        throw new ForbiddenException(
          'Cannot create notifications for users in other hospitals',
        );
      }
      if (requestedHospitalId && requestedHospitalId !== callerHospitalId) {
        throw new ForbiddenException(
          'Cross-hospital notification creation is strictly prohibited',
        );
      }
      finalHospitalId = callerHospitalId;
    }

    const created = await this.prisma.notification.create({
      data: {
        userId: u.id,
        hospitalId: finalHospitalId || undefined,
        title: dto.title,
        message: dto.message,
        type: dto.type || 'info',
        link: dto.link || dto.linkModule || null,
        isRead: false,
      },
    });

    return this.formatNotification(created);
  }

  async deleteNotification(user: any, id: string) {
    this.requireDb();
    await this.findOwnNotification(user, id);
    await this.prisma.notification.delete({
      where: { id },
    });
    return { success: true, message: 'Notification deleted successfully' };
  }
}
