import api from './client';

export type TicketStatus = 'OPEN' | 'IN_PROGRESS' | 'ESCALATED' | 'RESOLVED' | 'CLOSED';
export type TicketPriority = 'LOW' | 'MEDIUM' | 'HIGH';
export type TicketCategory = 'ORDER_ISSUE' | 'PAYMENT_ISSUE' | 'DELIVERY_ISSUE' | 'ACCOUNT_ISSUE' | 'APP_BUG' | 'OTHER';

export interface SupportTicket {
  id: string;
  ticketNumber: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  subject: string;
  description: string;
  createdById: string;
  orderId: string | null;
  vendorId: string | null;
  assignedToId: string | null;
  escalatedToId: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  escalatedAt: string | null;
  createdAt: string;
  createdBy?: { fullName: string | null; email?: string | null; role: string };
  assignedTo?: { fullName: string | null; email?: string | null } | null;
  order?: { orderNumber: string } | null;
}

export interface TicketMessage {
  id: string;
  ticketId: string;
  senderId: string;
  body: string;
  isInternal: boolean;
  createdAt: string;
  sender?: { fullName: string | null; role: string };
}

export interface TicketListQuery {
  page?: number;
  limit?: number;
  status?: TicketStatus;
  priority?: TicketPriority;
  category?: TicketCategory;
  assignedToMe?: boolean;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: { total: number };
}

export const ticketsApi = {
  list: (params?: TicketListQuery) =>
    api.get<PaginatedResponse<SupportTicket>>('/api/v1/support/tickets', { params }),

  getById: (id: string) =>
    api.get<{ data: SupportTicket }>(`/api/v1/support/tickets/${id}`),

  assign: (id: string, assignedToId: string) =>
    api.patch<{ data: SupportTicket }>(`/api/v1/support/tickets/${id}/assign`, { assignedToId }),

  escalate: (id: string) =>
    api.patch<{ data: SupportTicket }>(`/api/v1/support/tickets/${id}/escalate`),

  resolve: (id: string) =>
    api.patch<{ data: SupportTicket }>(`/api/v1/support/tickets/${id}/resolve`),

  close: (id: string) =>
    api.patch<{ data: SupportTicket }>(`/api/v1/support/tickets/${id}/close`),

  updatePriority: (id: string, priority: TicketPriority) =>
    api.patch<{ data: SupportTicket }>(`/api/v1/support/tickets/${id}/priority`, { priority }),

  getMessages: (ticketId: string, params?: { page?: number; limit?: number }) =>
    api.get<PaginatedResponse<TicketMessage>>(`/api/v1/support/tickets/${ticketId}/messages`, { params }),

  sendMessage: (ticketId: string, body: string, isInternal?: boolean) =>
    api.post<{ data: TicketMessage }>(`/api/v1/support/tickets/${ticketId}/messages`, { body, isInternal }),
};
