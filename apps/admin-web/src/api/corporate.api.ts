import api from './client';

export type CorporateStatus = 'ACTIVE' | 'SUSPENDED' | 'CLOSED';
export type PaymentTerms = 'NET_15' | 'NET_30' | 'NET_60';
export type MemberRole = 'ADMIN' | 'MEMBER';
export type MemberStatus = 'INVITED' | 'ACTIVE' | 'SUSPENDED' | 'REMOVED';
export type InvoiceStatus = 'DRAFT' | 'ISSUED' | 'PAID' | 'OVERDUE' | 'VOIDED';

export interface CorporateAccount {
  id: string;
  name: string;
  registrationNumber: string | null;
  billingEmail: string;
  contactPerson: string;
  contactEmail: string;
  paymentTerms: PaymentTerms;
  status: CorporateStatus;
  monthlyBudgetCap: number | null;
  perOrderMaxAmount: number | null;
  currency: string;
  createdAt: string;
  departments?: CorporateDepartment[];
  _count?: { members: number; orderTags: number };
}

export interface CorporateDepartment {
  id: string;
  name: string;
  code: string;
  monthlyBudget: number | null;
  isActive: boolean;
}

export interface CorporateMember {
  id: string;
  role: MemberRole;
  status: MemberStatus;
  inviteEmail: string | null;
  invitePhone: string | null;
  dailySpendingLimit: number | null;
  monthlySpendingLimit: number | null;
  joinedAt: string | null;
  user?: { id: string; fullName: string | null; email: string | null; phone: string | null };
  department?: { id: string; name: string; code: string } | null;
}

export interface CorporateInvoice {
  id: string;
  invoiceNumber: string;
  periodStart: string;
  periodEnd: string;
  status: InvoiceStatus;
  subtotal: number;
  tax: number;
  total: number;
  currency: string;
  issuedAt: string | null;
  dueAt: string | null;
  paidAt: string | null;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: { total: number };
}

export const corporateApi = {
  listAccounts: (params?: { status?: CorporateStatus; page?: number; limit?: number }) =>
    api.get<PaginatedResponse<CorporateAccount>>('/api/v1/corporate/accounts', { params }),

  getAccount: (id: string) =>
    api.get<{ data: CorporateAccount }>(`/api/v1/corporate/accounts/${id}`),

  updateAccountStatus: (id: string, status: CorporateStatus) =>
    api.patch<{ data: CorporateAccount }>(`/api/v1/corporate/accounts/${id}/status`, { status }),

  getDepartments: (accountId: string) =>
    api.get<{ data: CorporateDepartment[] }>(`/api/v1/corporate/accounts/${accountId}/departments`),

  getMembers: (accountId: string, params?: { page?: number; limit?: number; status?: MemberStatus }) =>
    api.get<PaginatedResponse<CorporateMember>>(`/api/v1/corporate/accounts/${accountId}/members`, { params }),

  updateMemberStatus: (accountId: string, memberId: string, status: MemberStatus) =>
    api.patch<{ data: CorporateMember }>(`/api/v1/corporate/accounts/${accountId}/members/${memberId}/status`, { status }),

  getInvoices: (accountId: string, params?: { page?: number; limit?: number; status?: InvoiceStatus }) =>
    api.get<PaginatedResponse<CorporateInvoice>>(`/api/v1/corporate/accounts/${accountId}/invoices`, { params }),

  updateInvoiceStatus: (accountId: string, invoiceId: string, status: InvoiceStatus) =>
    api.patch<{ data: CorporateInvoice }>(`/api/v1/corporate/accounts/${accountId}/invoices/${invoiceId}/status`, { status }),
};
