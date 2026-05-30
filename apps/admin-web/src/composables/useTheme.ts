import { ref } from 'vue';

// Cairo Carbon dark mode. The PrimeVue preset (main.ts) and the shell tokens
// (style.css) both key off the `.dark-mode` class on <html>; this composable is
// the single place that applies it. The initial class is set pre-paint by the
// inline script in index.html (no FOUC), so we seed state from the live DOM.
const STORAGE_KEY = 'delivary-theme';
const DARK_CLASS = 'dark-mode';

const isDark = ref(
  typeof document !== 'undefined' &&
    document.documentElement.classList.contains(DARK_CLASS),
);

function apply(dark: boolean) {
  isDark.value = dark;
  document.documentElement.classList.toggle(DARK_CLASS, dark);
  try {
    localStorage.setItem(STORAGE_KEY, dark ? 'dark' : 'light');
  } catch {
    /* localStorage unavailable (private mode) — theme just won't persist */
  }
}

// Module-level singleton so the toggle and any other consumer stay in sync.
export function useTheme() {
  return {
    isDark,
    toggle: () => apply(!isDark.value),
    setDark: (dark: boolean) => apply(dark),
  };
}
