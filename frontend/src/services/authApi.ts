import { apiClient } from './apiClient';

export interface ForgotPasswordPayload {
  email: string;
}

export interface ResetPasswordPayload {
  token: string;
  newPassword: string;
  confirmPassword?: string;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
  confirmPassword?: string;
}

export interface VerifyTokenResponse {
  valid: boolean;
  email?: string;
}

export const authApi = {
  forgotPassword: async (payload: ForgotPasswordPayload): Promise<{ success: boolean; message: string }> => {
    return apiClient.post('/auth/forgot-password', payload);
  },

  verifyResetToken: async (token: string): Promise<{ success: boolean; message: string; data: VerifyTokenResponse }> => {
    return apiClient.get(`/auth/verify-reset-token?token=${encodeURIComponent(token)}`);
  },

  resetPassword: async (payload: ResetPasswordPayload): Promise<{ success: boolean; message: string }> => {
    return apiClient.post('/auth/reset-password', payload);
  },

  changePassword: async (payload: ChangePasswordPayload): Promise<{ success: boolean; message: string }> => {
    return apiClient.post('/auth/change-password', payload);
  },
};

