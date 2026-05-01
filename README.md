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

> **Port conflicts?** If you have other services running on ports 5432, 6379, 7700, 9000, or 9001, copy `docker/.env.example` to `docker/.env` and override `POSTGRES_PORT`, `REDIS_PORT`, `MEILI_PORT`, `MINIO_PORT`, or `MINIO_CONSOLE_PORT` before `make infra-up`. Update `apps/api/.env`'s `DATABASE_URL` and `REDIS_URL` accordingly.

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
