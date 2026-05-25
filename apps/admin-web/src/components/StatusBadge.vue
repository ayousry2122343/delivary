<script setup lang="ts">
import Tag from 'primevue/tag';

const props = defineProps<{
  status: string;
  map?: Record<string, { label: string; severity: string }>;
}>();

const defaultMap: Record<string, { label: string; severity: string }> = {
  ACTIVE: { label: 'Active', severity: 'success' },
  PENDING: { label: 'Pending', severity: 'warn' },
  PENDING_KYC: { label: 'Pending KYC', severity: 'warn' },
  PENDING_ONBOARDING: { label: 'Onboarding', severity: 'info' },
  DOCUMENTS_SUBMITTED: { label: 'Docs Submitted', severity: 'info' },
  APPROVED: { label: 'Approved', severity: 'success' },
  SUSPENDED: { label: 'Suspended', severity: 'danger' },
  CLOSED: { label: 'Closed', severity: 'secondary' },
  BANNED: { label: 'Banned', severity: 'danger' },
  CANCELLED: { label: 'Cancelled', severity: 'secondary' },
  DELIVERED: { label: 'Delivered', severity: 'success' },
  PREPARING: { label: 'Preparing', severity: 'info' },
  READY: { label: 'Ready', severity: 'info' },
  PICKED_UP: { label: 'Picked Up', severity: 'info' },
  ON_THE_WAY: { label: 'On The Way', severity: 'info' },
  ACCEPTED: { label: 'Accepted', severity: 'success' },
  REFUNDED: { label: 'Refunded', severity: 'warn' },
  PENDING_RX_VERIFICATION: { label: 'Rx Pending', severity: 'warn' },
  DRAFT: { label: 'Draft', severity: 'secondary' },
  DISABLED: { label: 'Disabled', severity: 'secondary' },
  EXPIRED: { label: 'Expired', severity: 'warn' },
  SCHEDULED: { label: 'Scheduled', severity: 'info' },
  SENDING: { label: 'Sending', severity: 'info' },
  SENT: { label: 'Sent', severity: 'success' },
  INACTIVE: { label: 'Inactive', severity: 'secondary' },
  INVITED: { label: 'Invited', severity: 'info' },
  REMOVED: { label: 'Removed', severity: 'secondary' },
  PENDING_VERIFICATION: { label: 'Pending', severity: 'warn' },
  ISSUED: { label: 'Issued', severity: 'info' },
  PAID: { label: 'Paid', severity: 'success' },
  OVERDUE: { label: 'Overdue', severity: 'danger' },
  VOIDED: { label: 'Voided', severity: 'secondary' },
};

const resolved = props.map?.[props.status] || defaultMap[props.status] || {
  label: props.status.replace(/_/g, ' '),
  severity: 'secondary',
};
</script>

<template>
  <Tag :value="resolved.label" :severity="resolved.severity as any" />
</template>
