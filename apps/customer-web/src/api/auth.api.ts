import api from '@/lib/api-client';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface UserProfile {
  id: string;
  role: string;
  phone: string | null;
  email: string | null;
  fullName: string | null;
  locale: string;
  tenantId: string | null;
}

export const authApi = {
  sendOtp: (phone: string) =>
    api.post<{ data: { challengeId: string } }>('/api/v1/auth/phone/send-otp', { phone }),

  verifyOtp: (phone: string, code: string) =>
    api.post<{ data: AuthTokens }>('/api/v1/auth/phone/verify-otp', { phone, code }),

  refresh: (refreshToken: string) =>
    api.post<{ data: AuthTokens }>('/api/v1/auth/refresh', { refreshToken }),

  getMe: () =>
    api.get<{ data: UserProfile }>('/api/v1/auth/me'),

  logout: (refreshToken: string) =>
    api.post('/api/v1/auth/logout', { refreshToken }),
};
