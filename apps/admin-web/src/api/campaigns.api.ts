import api from './client';

export type CampaignChannel = 'PUSH' | 'EMAIL';
export type CampaignAudience = 'ALL_USERS' | 'ALL_CUSTOMERS' | 'ALL_DRIVERS' | 'ALL_VENDOR_OWNERS';
export type CampaignStatus = 'DRAFT' | 'SCHEDULED' | 'SENDING' | 'SENT' | 'CANCELLED';

export interface Campaign {
  id: string;
  name: string;
  channel: CampaignChannel;
  audience: CampaignAudience;
  status: CampaignStatus;
  titleEn: string;
  titleAr: string;
  bodyEn: string;
  bodyAr: string;
  scheduledAt: string | null;
  sentAt: string | null;
  recipientCount: number;
  createdAt: string;
}

export interface CreateCampaignPayload {
  name: string;
  channel: CampaignChannel;
  audience: CampaignAudience;
  titleEn: string;
  titleAr: string;
  bodyEn: string;
  bodyAr: string;
  emailTemplateId?: string;
}

export interface CampaignListQuery {
  page?: number;
  limit?: number;
  status?: CampaignStatus;
  channel?: CampaignChannel;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: { total: number };
}

export const campaignsApi = {
  list: (params?: CampaignListQuery) =>
    api.get<PaginatedResponse<Campaign>>('/api/v1/marketing/campaigns', { params }),

  getById: (id: string) =>
    api.get<{ data: Campaign }>(`/api/v1/marketing/campaigns/${id}`),

  create: (data: CreateCampaignPayload) =>
    api.post<{ data: Campaign }>('/api/v1/marketing/campaigns', data),

  update: (id: string, data: Partial<CreateCampaignPayload>) =>
    api.patch<{ data: Campaign }>(`/api/v1/marketing/campaigns/${id}`, data),

  schedule: (id: string, scheduledAt: string) =>
    api.post<{ data: Campaign }>(`/api/v1/marketing/campaigns/${id}/schedule`, { scheduledAt }),

  send: (id: string) =>
    api.post<{ data: Campaign }>(`/api/v1/marketing/campaigns/${id}/send`),

  cancel: (id: string) =>
    api.post<{ data: Campaign }>(`/api/v1/marketing/campaigns/${id}/cancel`),
};
