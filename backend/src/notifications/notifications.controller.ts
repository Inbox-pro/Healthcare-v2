import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../rbac/guards/permissions.guard';
import { ScopeGuard } from '../rbac/guards/scope.guard';
import { RequirePermission } from '../rbac/decorators/permissions.decorator';
import { NotificationsService } from './notifications.service';
import { CreateNotificationDto } from './dto';

@Controller('notifications')
@UseGuards(JwtAuthGuard, PermissionsGuard, ScopeGuard)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @RequirePermission('notifications', 'VIEW')
  async listNotifications(
    @Req() req: any,
    @Query('unreadOnly') unreadOnly?: string,
  ) {
    return this.notificationsService.listNotifications(req.user, {
      unreadOnly: unreadOnly === 'true',
    });
  }

  @Get('unread-count')
  @RequirePermission('notifications', 'VIEW')
  async getUnreadCount(@Req() req: any) {
    return this.notificationsService.getUnreadCount(req.user);
  }

  @Patch('read-all')
  @RequirePermission('notifications', 'EDIT')
  async markAllAsRead(@Req() req: any) {
    return this.notificationsService.markAllAsRead(req.user);
  }

  @Patch(':id/read')
  @RequirePermission('notifications', 'EDIT')
  async markAsRead(@Req() req: any, @Param('id') id: string) {
    return this.notificationsService.markAsRead(req.user, id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('notifications', 'CREATE')
  async createNotification(
    @Req() req: any,
    @Body() dto: CreateNotificationDto,
  ) {
    return this.notificationsService.createNotification(req.user, dto);
  }

  @Delete(':id')
  @RequirePermission('notifications', 'DELETE')
  async deleteNotification(@Req() req: any, @Param('id') id: string) {
    return this.notificationsService.deleteNotification(req.user, id);
  }
}

