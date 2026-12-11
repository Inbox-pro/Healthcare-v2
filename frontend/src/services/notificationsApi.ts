import { apiClient, apiRequest } from './apiClient';
import { NotificationItem } from '../types/hms';

export interface NotificationListResponse {
  notifications: NotificationItem[];
  total: number;
  unreadCount: number;
}

export const notificationsApi = {
  async listNotifications(params?: { unreadOnly?: boolean }): Promise<NotificationItem[]> {
    const res = await apiRequest<NotificationListResponse>(() =>
      apiClient.get('/api/notifications', { params })
    );
    return res.notifications || [];
  },

  async getUnreadCount(): Promise<number> {
    const res = await apiRequest<{ count: number }>(() =>
      apiClient.get('/api/notifications/unread-count')
    );
    return res.count || 0;
  },

  async markAsRead(id: string): Promise<NotificationItem> {
    return apiRequest<NotificationItem>(() =>
      apiClient.patch(`/api/notifications/${encodeURIComponent(id)}/read`)
    );
  },

  async markAllAsRead(): Promise<any> {
    return apiRequest<any>(() => apiClient.patch('/api/notifications/read-all'));
  },

  async create(payload: Partial<NotificationItem> & { userId?: string }): Promise<NotificationItem> {
    return apiRequest<NotificationItem>(() =>
      apiClient.post('/api/notifications', payload)
    );
  },

  async delete(id: string): Promise<any> {
    return apiRequest<any>(() => apiClient.delete(`/api/notifications/${encodeURIComponent(id)}`));
  },
};

