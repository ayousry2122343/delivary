export type { UserProfile, AuthTokens } from '@/api/auth.api';
export type { Tenant, TenantMe } from '@/api/tenants.api';
export type { Country, City, DeliveryZone } from '@/api/geography.api';

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean;
    guest?: boolean;
    role?: string;
  }
}
