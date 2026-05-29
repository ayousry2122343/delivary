import { createApp } from 'vue';
import { createPinia } from 'pinia';
import PrimeVue from 'primevue/config';
import { definePreset } from '@primevue/themes';
import Aura from '@primevue/themes/aura';
import ToastService from 'primevue/toastservice';
import ConfirmationService from 'primevue/confirmationservice';
import Tooltip from 'primevue/tooltip';

import App from './App.vue';
import router from './router';
import { i18n, setLocale } from './i18n';
import './style.css';

// ── Cairo Carbon ──────────────────────────────────────────────────────────
// Sleek monochrome operational shell; brand orange #FF5E1F is the ONE action.
// Values inlined from packages/design-tokens (brand ramp + adminSurfaces) since
// design-tokens is not a dependency of admin-web. Surface ramp anchors match the
// spec: light canvas #F7F8FA / card #FFFFFF / border #E4E7EC; dark canvas #0E1115
// / surface #171B21 / surface-2 #21262E. Aura picks the per-scheme indices.
const carbonSurface = {
  0: '#FFFFFF',
  50: '#F7F8FA',
  100: '#EEF0F3',
  200: '#E4E7EC',
  300: '#CBD2DB',
  400: '#9AA5B3',
  500: '#6B7685',
  600: '#5A6573',
  700: '#2A2F38',
  800: '#21262E',
  900: '#171B21',
  950: '#0E1115',
};

const brandRamp = {
  50: '#FFF4ED',
  100: '#FFE6D5',
  200: '#FFC8AA',
  300: '#FFA174',
  400: '#FF7A3C',
  500: '#FF5E1F',
  600: '#F04205',
  700: '#C73206',
  800: '#9D290D',
  900: '#7E250F',
  950: '#5E1C0C',
};

const DelivaryPreset = definePreset(Aura, {
  semantic: {
    primary: brandRamp,
    // Focus reads as "the one action" — brand-400 in both themes.
    focusRing: {
      width: '2px',
      style: 'solid',
      color: '{primary.400}',
      offset: '2px',
    },
    colorScheme: {
      light: {
        surface: carbonSurface,
      },
      dark: {
        // brand-400 as the dark primary so the orange doesn't vibrate on carbon.
        primary: {
          color: '{primary.400}',
          contrastColor: '#0E1115',
          hoverColor: '{primary.300}',
          activeColor: '{primary.500}',
        },
        surface: carbonSurface,
      },
    },
  },
});

const app = createApp(App);

app.use(createPinia());
app.use(router);
app.use(i18n);

app.use(PrimeVue, {
  theme: {
    preset: DelivaryPreset,
    options: {
      darkModeSelector: '.dark-mode',
      cssLayer: false,
    },
  },
  ripple: true,
});

app.use(ToastService);
app.use(ConfirmationService);
app.directive('tooltip', Tooltip);

const savedLocale = (localStorage.getItem('delivary-locale') as 'ar' | 'en') ?? 'ar';
setLocale(savedLocale);

app.mount('#app');
