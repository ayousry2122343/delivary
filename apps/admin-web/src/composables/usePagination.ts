import { ref, computed } from 'vue';

export function usePagination(defaultLimit = 20) {
  const page = ref(1);
  const limit = ref(defaultLimit);
  const total = ref(0);

  const totalPages = computed(() => Math.ceil(total.value / limit.value));
  const offset = computed(() => (page.value - 1) * limit.value);
  const first = computed({
    get: () => (page.value - 1) * limit.value,
    set: (val: number) => { page.value = Math.floor(val / limit.value) + 1; },
  });

  function setFromMeta(meta: { total: number }) {
    total.value = meta.total;
  }

  function reset() {
    page.value = 1;
    total.value = 0;
  }

  return { page, limit, total, totalPages, offset, first, setFromMeta, reset };
}
