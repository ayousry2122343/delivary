# Delivary

Multi-Tenant Multi-Category Delivery Platform (White-Label SaaS).

See `docs/superpowers/specs/2026-04-30-delivary-design.md` for the design spec.
See `docs/superpowers/plans/` for implementation plans.

## Quickstart

```bash
make install      # install all deps (Node + Flutter)
make infra-up     # start Postgres, Redis, MeiliSearch, MinIO
make seed         # seed DB with test data
make api-dev      # run backend in watch mode
```

## Apps

| App | Path | Tech |
|-----|------|------|
| Backend API | `apps/api` | Nest.js + Prisma + PostgreSQL |
| Customer Web | `apps/customer-web` | Vue 3 + Vite + Tailwind |
| Admin Web | `apps/admin-web` | Vue 3 + Vite + PrimeVue |
| Vendor Web | `apps/vendor-web` | Vue 3 + Vite + PrimeVue |
| Customer Mobile | `apps/customer-mobile` | Flutter |
| Driver Mobile | `apps/driver-mobile` | Flutter |
| Vendor Mobile | `apps/vendor-mobile` | Flutter |
