import api from './client';

export interface SendOtpPayload {
  phone: string;
  purpose?: string;
}

export interface VerifyOtpPayload {
  phone: string;
  code: string;
}

export interface EmailLoginPayload {
  email: string;
  password: string;
}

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
  status: string;
}

export const authApi = {
  sendOtp: (data: SendOtpPayload) =>
    api.post<{ data: { challengeId: string } }>('/api/v1/auth/phone/send-otp', data),

  verifyOtp: (data: VerifyOtpPayload) =>
    api.post<{ data: AuthTokens }>('/api/v1/auth/phone/verify-otp', data),

  emailLogin: (data: EmailLoginPayload) =>
    api.post<{ data: AuthTokens }>('/api/v1/auth/email/login', data),

  refresh: (refreshToken: string) =>
    api.post<{ data: AuthTokens }>('/api/v1/auth/refresh', { refreshToken }),

  getMe: () =>
    api.get<{ data: UserProfile }>('/api/v1/auth/me'),

  updateMe: (data: Partial<UserProfile>) =>
    api.patch<{ data: UserProfile }>('/api/v1/auth/me', data),

  logout: (refreshToken: string) =>
    api.post('/api/v1/auth/logout', { refreshToken }),
};
