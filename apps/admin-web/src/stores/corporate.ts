import { defineStore } from 'pinia';
import { ref } from 'vue';
import {
  corporateApi,
  type CorporateAccount,
  type CorporateStatus,
  type CorporateDepartment,
  type CorporateMember,
  type CorporateInvoice,
  type MemberStatus,
  type InvoiceStatus,
} from '@/api/corporate.api';

export const useCorporateStore = defineStore('corporate', () => {
  const accounts = ref<CorporateAccount[]>([]);
  const currentAccount = ref<CorporateAccount | null>(null);
  const departments = ref<CorporateDepartment[]>([]);
  const members = ref<CorporateMember[]>([]);
  const membersTotal = ref(0);
  const invoices = ref<CorporateInvoice[]>([]);
  const invoicesTotal = ref(0);
  const total = ref(0);
  const loading = ref(false);

  async function fetchAccounts(params?: { status?: CorporateStatus; page?: number; limit?: number }) {
    loading.value = true;
    try {
      const res = await corporateApi.listAccounts(params);
      accounts.value = res.data.data;
      total.value = res.data.meta.total;
    } finally {
      loading.value = false;
    }
  }

  async function fetchAccount(id: string) {
    loading.value = true;
    try {
      const res = await corporateApi.getAccount(id);
      currentAccount.value = res.data.data;
    } finally {
      loading.value = false;
    }
  }

  async function updateAccountStatus(id: string, status: CorporateStatus) {
    const res = await corporateApi.updateAccountStatus(id, status);
    if (currentAccount.value?.id === id) {
      currentAccount.value = res.data.data;
    }
    return res.data.data;
  }

  async function fetchDepartments(accountId: string) {
    const res = await corporateApi.getDepartments(accountId);
    departments.value = res.data.data;
  }

  async function fetchMembers(accountId: string, params?: { page?: number; limit?: number; status?: MemberStatus }) {
    const res = await corporateApi.getMembers(accountId, params);
    members.value = res.data.data;
    membersTotal.value = res.data.meta.total;
  }

  async function updateMemberStatus(accountId: string, memberId: string, status: MemberStatus) {
    return (await corporateApi.updateMemberStatus(accountId, memberId, status)).data.data;
  }

  async function fetchInvoices(accountId: string, params?: { page?: number; limit?: number; status?: InvoiceStatus }) {
    const res = await corporateApi.getInvoices(accountId, params);
    invoices.value = res.data.data;
    invoicesTotal.value = res.data.meta.total;
  }

  async function updateInvoiceStatus(accountId: string, invoiceId: string, status: InvoiceStatus) {
    return (await corporateApi.updateInvoiceStatus(accountId, invoiceId, status)).data.data;
  }

  return {
    accounts, currentAccount, departments, members, membersTotal,
    invoices, invoicesTotal, total, loading,
    fetchAccounts, fetchAccount, updateAccountStatus,
    fetchDepartments, fetchMembers, updateMemberStatus,
    fetchInvoices, updateInvoiceStatus,
  };
});
