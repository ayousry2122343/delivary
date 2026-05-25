import { defineStore } from 'pinia';
import { ref } from 'vue';
import {
  ticketsApi,
  type SupportTicket,
  type TicketListQuery,
  type TicketPriority,
  type TicketMessage,
} from '@/api/tickets.api';

export const useTicketsStore = defineStore('tickets', () => {
  const tickets = ref<SupportTicket[]>([]);
  const currentTicket = ref<SupportTicket | null>(null);
  const messages = ref<TicketMessage[]>([]);
  const messagesTotal = ref(0);
  const total = ref(0);
  const loading = ref(false);

  async function fetchTickets(query?: TicketListQuery) {
    loading.value = true;
    try {
      const res = await ticketsApi.list(query);
      tickets.value = res.data.data;
      total.value = res.data.meta.total;
    } finally {
      loading.value = false;
    }
  }

  async function fetchTicket(id: string) {
    loading.value = true;
    try {
      const res = await ticketsApi.getById(id);
      currentTicket.value = res.data.data;
    } finally {
      loading.value = false;
    }
  }

  async function assignTicket(id: string, assignedToId: string) {
    const res = await ticketsApi.assign(id, assignedToId);
    if (currentTicket.value?.id === id) currentTicket.value = res.data.data;
    return res.data.data;
  }

  async function escalateTicket(id: string) {
    const res = await ticketsApi.escalate(id);
    if (currentTicket.value?.id === id) currentTicket.value = res.data.data;
    return res.data.data;
  }

  async function resolveTicket(id: string) {
    const res = await ticketsApi.resolve(id);
    if (currentTicket.value?.id === id) currentTicket.value = res.data.data;
    return res.data.data;
  }

  async function closeTicket(id: string) {
    const res = await ticketsApi.close(id);
    if (currentTicket.value?.id === id) currentTicket.value = res.data.data;
    return res.data.data;
  }

  async function updatePriority(id: string, priority: TicketPriority) {
    const res = await ticketsApi.updatePriority(id, priority);
    if (currentTicket.value?.id === id) currentTicket.value = res.data.data;
    return res.data.data;
  }

  async function fetchMessages(ticketId: string) {
    const res = await ticketsApi.getMessages(ticketId, { limit: 100 });
    messages.value = res.data.data;
    messagesTotal.value = res.data.meta.total;
  }

  async function sendMessage(ticketId: string, body: string, isInternal?: boolean) {
    const res = await ticketsApi.sendMessage(ticketId, body, isInternal);
    messages.value.push(res.data.data);
    return res.data.data;
  }

  return {
    tickets, currentTicket, messages, messagesTotal, total, loading,
    fetchTickets, fetchTicket, assignTicket, escalateTicket,
    resolveTicket, closeTicket, updatePriority, fetchMessages, sendMessage,
  };
});
