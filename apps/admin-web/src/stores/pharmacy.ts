import { defineStore } from 'pinia';
import { ref } from 'vue';
import {
  pharmacyApi,
  type Prescription,
  type PrescriptionListQuery,
  type ControlledSubstanceItem,
  type ControlledReportQuery,
} from '@/api/pharmacy.api';

export const usePharmacyStore = defineStore('pharmacy', () => {
  const prescriptions = ref<Prescription[]>([]);
  const currentPrescription = ref<Prescription | null>(null);
  const controlledItems = ref<ControlledSubstanceItem[]>([]);
  const prescriptionsTotal = ref(0);
  const controlledTotal = ref(0);
  const loading = ref(false);

  async function fetchPrescriptions(query?: PrescriptionListQuery) {
    loading.value = true;
    try {
      const res = await pharmacyApi.listPrescriptions(query);
      prescriptions.value = res.data.data;
      prescriptionsTotal.value = res.data.meta.total;
    } finally {
      loading.value = false;
    }
  }

  async function fetchPrescription(id: string) {
    loading.value = true;
    try {
      const res = await pharmacyApi.getPrescription(id);
      currentPrescription.value = res.data.data;
    } finally {
      loading.value = false;
    }
  }

  async function fetchControlledReport(query?: ControlledReportQuery) {
    loading.value = true;
    try {
      const res = await pharmacyApi.controlledReport(query);
      controlledItems.value = res.data.data;
      controlledTotal.value = res.data.meta.total;
    } finally {
      loading.value = false;
    }
  }

  return {
    prescriptions, currentPrescription, controlledItems,
    prescriptionsTotal, controlledTotal, loading,
    fetchPrescriptions, fetchPrescription, fetchControlledReport,
  };
});
