# @delivary/shared-types

Shared TypeScript types, enums, and DTOs used by both backend (Nest.js) and frontend (Vue) applications.

## Conventions

- Enums are `kebab_case` snake values to match Postgres convention
- All exports flow through `src/index.ts`
- No runtime dependencies (pure types/enums only)
