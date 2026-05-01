# Plan 01: Foundation & Multi-Tenant Core

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the foundational skeleton of the Delivary platform: monorepo, infrastructure (Postgres, Redis, MeiliSearch, MinIO), Nest.js backend with Auth, Tenants (multi-tenant SaaS core with RLS), Geography modules, plus bootstrapped frontends (Vue customer-web, Vue admin-web, Flutter customer-mobile) — all with TDD-driven tests, CI/CD, and a working signup-and-login flow per tenant.

**Architecture:** pnpm monorepo. Nest.js modular monolith with Prisma + PostgreSQL (RLS for multi-tenancy) + Redis + Socket.IO. Vue 3 + Vite frontends, Flutter 3 mobile. Docker Compose for local infra. GitHub Actions for CI.

**Tech Stack:** Node.js 20, Nest.js 11, Prisma 6, PostgreSQL 16 (PostGIS), Redis 7, BullMQ, MeiliSearch, MinIO, Socket.IO, Vue 3.5, Vite 6, PrimeVue 4, Tailwind, Pinia, Flutter 3.24+, Riverpod 2, dio + retrofit, Vitest, Playwright, flutter_test.

---

## Plan Sub-Sections (Index)

This plan is large; tasks are grouped into **6 phases**. Each phase is a self-contained chunk that can be reviewed and committed independently.

| Phase | Title | Tasks | Estimate |
|-------|-------|-------|----------|
| **A** | Monorepo + Docker Compose Infrastructure | 1-8 | 1-2 days |
| **B** | Nest.js Backend Skeleton + Prisma + Common Module | 9-20 | 2-3 days |
| **C** | Auth Module (Phone OTP + JWT + Multi-App) | 21-35 | 3-4 days |
| **D** | Tenants Module + RLS + Tenant Resolver | 36-50 | 4-5 days |
| **E** | Geography Module (Countries, Cities, Zones with PostGIS) | 51-60 | 2-3 days |
| **F** | Frontend Bootstrap (customer-web, admin-web, customer-mobile) | 61-80 | 4-5 days |

**Total: ~80 tasks, ~3 weeks of focused work.**

---

## Conventions Used in This Plan

- **TDD strict**: Every task that adds behavior follows Red → Green → Refactor.
- **Commits**: Every task ends with a focused commit message (`feat: ...`, `test: ...`, `chore: ...`).
- **Paths**: All paths are relative to repo root `/home/ayousry/Desktop/db_manager/systems/delivary/`.
- **Commands**: Run from repo root unless specified otherwise.

---

## Phase A: Monorepo + Docker Compose Infrastructure

### Task 1: Initialize Monorepo Root Files

**Files:**
- Create: `package.json`
- Create: `pnpm-workspace.yaml`
- Create: `.gitignore`
- Create: `.editorconfig`
- Create: `.nvmrc`
- Create: `README.md`

- [ ] **Step 1: Create `package.json` at repo root**

```json
{
  "name": "delivary",
  "private": true,
  "version": "0.1.0",
  "description": "Delivary — Multi-Tenant Multi-Category Delivery Platform (SaaS)",
  "author": "Ahmed Yousry <ahmed.yousry@3ddx.com>",
  "license": "UNLICENSED",
  "engines": {
    "node": ">=20",
    "pnpm": ">=9"
  },
  "packageManager": "pnpm@9.12.0",
  "scripts": {
    "lint": "pnpm -r lint",
    "test": "pnpm -r test",
    "build": "pnpm -r build",
    "format": "prettier --write \"**/*.{ts,js,vue,json,md}\""
  },
  "devDependencies": {
    "prettier": "^3.3.3",
    "typescript": "^5.6.3"
  }
}
```

- [ ] **Step 2: Create `pnpm-workspace.yaml`**

```yaml
packages:
  - 'apps/*'
  - 'packages/*'
```

- [ ] **Step 3: Create `.gitignore`**

```
# Dependencies
node_modules/
.pnp
.pnp.js
.pnpm-store/

# Build
dist/
build/
out/
.next/
.nuxt/
.cache/

# Flutter
**/.dart_tool/
**/.flutter-plugins
**/.flutter-plugins-dependencies
**/.packages
**/.pub-cache/
**/.pub/
**/build/
**/ios/Pods/
**/ios/.symlinks/
**/android/.gradle/
**/android/app/release/
**/android/local.properties

# IDE
.idea/
.vscode/
*.iml
*.swp
*.swo

# OS
.DS_Store
Thumbs.db

# Env
.env
.env.local
.env.*.local
!.env.example

# Logs
logs/
*.log
npm-debug.log*
pnpm-debug.log*

# Coverage
coverage/
*.lcov

# Test artifacts
test-results/
playwright-report/
playwright/.cache/

# Docker volumes (dev only)
docker/volumes/

# Misc
.turbo/
.eslintcache
*.tsbuildinfo
.vite/
```

- [ ] **Step 4: Create `.editorconfig`**

```ini
root = true

[*]
charset = utf-8
end_of_line = lf
indent_style = space
indent_size = 2
insert_final_newline = true
trim_trailing_whitespace = true

[*.md]
trim_trailing_whitespace = false

[Makefile]
indent_style = tab
```

- [ ] **Step 5: Create `.nvmrc`**

```
20
```

- [ ] **Step 6: Create initial `README.md`**

```markdown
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
```

- [ ] **Step 7: Initialize git and verify**

Run:
```bash
cd /home/ayousry/Desktop/db_manager/systems/delivary
git init
git add .
ls -la
```

Expected: Files visible, git initialized.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "chore: initialize monorepo root files"
```

---

### Task 2: Setup Prettier Config

**Files:**
- Create: `.prettierrc.json`
- Create: `.prettierignore`

- [ ] **Step 1: Create `.prettierrc.json`**

```json
{
  "semi": true,
  "trailingComma": "all",
  "singleQuote": true,
  "printWidth": 100,
  "tabWidth": 2,
  "useTabs": false,
  "endOfLine": "lf",
  "arrowParens": "always",
  "bracketSpacing": true
}
```

- [ ] **Step 2: Create `.prettierignore`**

```
node_modules/
dist/
build/
coverage/
**/.dart_tool/
**/build/
**/ios/Pods/
**/android/.gradle/
pnpm-lock.yaml
```

- [ ] **Step 3: Commit**

```bash
git add .prettierrc.json .prettierignore
git commit -m "chore: add prettier config"
```

---

### Task 3: Create Docker Compose for Local Infrastructure

**Files:**
- Create: `docker/docker-compose.yml`
- Create: `docker/.env.example`
- Create: `docker/postgres/init.sql`
- Create: `docker/README.md`

- [ ] **Step 1: Create `docker/.env.example`**

```bash
# PostgreSQL
POSTGRES_USER=delivary
POSTGRES_PASSWORD=delivary_dev_pass
POSTGRES_DB=delivary
POSTGRES_PORT=5432

# Redis
REDIS_PORT=6379
REDIS_PASSWORD=delivary_redis_pass

# MeiliSearch
MEILI_PORT=7700
MEILI_MASTER_KEY=delivary_meili_dev_key_change_me

# MinIO
MINIO_PORT=9000
MINIO_CONSOLE_PORT=9001
MINIO_ROOT_USER=delivary
MINIO_ROOT_PASSWORD=delivary_minio_pass
```

- [ ] **Step 2: Create `docker/postgres/init.sql`**

```sql
-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;

-- App role for RLS
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'delivary_app') THEN
    CREATE ROLE delivary_app NOLOGIN;
  END IF;
END
$$;
```

- [ ] **Step 3: Create `docker/docker-compose.yml`**

```yaml
name: delivary

services:
  postgres:
    image: postgis/postgis:16-3.4
    restart: unless-stopped
    environment:
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: ${POSTGRES_DB}
    ports:
      - "${POSTGRES_PORT}:5432"
    volumes:
      - ./volumes/postgres:/var/lib/postgresql/data
      - ./postgres/init.sql:/docker-entrypoint-initdb.d/init.sql:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER} -d ${POSTGRES_DB}"]
      interval: 10s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7-alpine
    restart: unless-stopped
    command: redis-server --requirepass ${REDIS_PASSWORD} --appendonly yes
    ports:
      - "${REDIS_PORT}:6379"
    volumes:
      - ./volumes/redis:/data
    healthcheck:
      test: ["CMD", "redis-cli", "-a", "${REDIS_PASSWORD}", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5

  meilisearch:
    image: getmeili/meilisearch:v1.10
    restart: unless-stopped
    environment:
      MEILI_MASTER_KEY: ${MEILI_MASTER_KEY}
      MEILI_ENV: development
    ports:
      - "${MEILI_PORT}:7700"
    volumes:
      - ./volumes/meili:/meili_data
    healthcheck:
      test: ["CMD", "wget", "--no-verbose", "--spider", "http://localhost:7700/health"]
      interval: 10s
      timeout: 5s
      retries: 5

  minio:
    image: minio/minio:latest
    restart: unless-stopped
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: ${MINIO_ROOT_USER}
      MINIO_ROOT_PASSWORD: ${MINIO_ROOT_PASSWORD}
    ports:
      - "${MINIO_PORT}:9000"
      - "${MINIO_CONSOLE_PORT}:9001"
    volumes:
      - ./volumes/minio:/data
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:9000/minio/health/live"]
      interval: 10s
      timeout: 5s
      retries: 5
```

- [ ] **Step 4: Create `docker/README.md`**

```markdown
# Local Infrastructure

Run with:

```bash
cp docker/.env.example docker/.env
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d
```

Services:
| Service | Port | Default Credentials |
|---------|------|---------------------|
| PostgreSQL (PostGIS) | 5432 | delivary / delivary_dev_pass |
| Redis | 6379 | password: delivary_redis_pass |
| MeiliSearch | 7700 | master key: delivary_meili_dev_key_change_me |
| MinIO API | 9000 | delivary / delivary_minio_pass |
| MinIO Console | 9001 | (browse at http://localhost:9001) |

Stop with:
```bash
docker compose -f docker/docker-compose.yml down
```

Reset (deletes data):
```bash
docker compose -f docker/docker-compose.yml down -v
rm -rf docker/volumes/*
```
```

- [ ] **Step 5: Verify Docker Compose starts**

Run:
```bash
cp docker/.env.example docker/.env
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d
sleep 10
docker compose -f docker/docker-compose.yml ps
```

Expected: All 4 services show `Up (healthy)`.

- [ ] **Step 6: Test PostgreSQL extensions**

Run:
```bash
docker exec -i delivary-postgres-1 psql -U delivary -d delivary -c "\dx"
```

Expected: Lists `postgis`, `uuid-ossp`, `pg_trgm`, `unaccent`, `plpgsql` extensions.

- [ ] **Step 7: Stop infra to keep this task self-contained**

```bash
docker compose -f docker/docker-compose.yml down
```

- [ ] **Step 8: Commit**

```bash
git add docker/
git commit -m "chore: add docker compose for local infra (postgres+redis+meilisearch+minio)"
```

---

### Task 4: Create Root Makefile

**Files:**
- Create: `Makefile`

- [ ] **Step 1: Create `Makefile` at repo root**

```makefile
.PHONY: help install infra-up infra-down infra-reset api-dev api-test seed format lint clean

help:
	@echo "Delivary — Available targets:"
	@echo ""
	@echo "  Setup:"
	@echo "    install         Install all dependencies (Node + Flutter)"
	@echo ""
	@echo "  Infrastructure (Docker Compose):"
	@echo "    infra-up        Start postgres, redis, meilisearch, minio"
	@echo "    infra-down      Stop infrastructure"
	@echo "    infra-reset     Stop and DELETE all volumes (destructive)"
	@echo ""
	@echo "  Backend:"
	@echo "    api-dev         Run backend in watch mode"
	@echo "    api-test        Run backend tests"
	@echo "    seed            Seed database with test data"
	@echo ""
	@echo "  Quality:"
	@echo "    format          Run prettier on all files"
	@echo "    lint            Run lint on all packages"
	@echo "    test            Run all tests"
	@echo ""
	@echo "  Cleanup:"
	@echo "    clean           Remove build artifacts and node_modules"

install:
	pnpm install

infra-up:
	@if [ ! -f docker/.env ]; then cp docker/.env.example docker/.env; fi
	docker compose -f docker/docker-compose.yml --env-file docker/.env up -d
	@echo "Waiting for services to be healthy..."
	@sleep 10
	@docker compose -f docker/docker-compose.yml ps

infra-down:
	docker compose -f docker/docker-compose.yml down

infra-reset:
	docker compose -f docker/docker-compose.yml down -v
	rm -rf docker/volumes/*
	@echo "All volumes deleted. Run 'make infra-up' to restart."

api-dev:
	pnpm --filter @delivary/api start:dev

api-test:
	pnpm --filter @delivary/api test

seed:
	pnpm --filter @delivary/api seed

format:
	pnpm format

lint:
	pnpm lint

test:
	pnpm test

clean:
	find . -name "node_modules" -type d -prune -exec rm -rf {} +
	find . -name "dist" -type d -prune -exec rm -rf {} +
	find . -name ".dart_tool" -type d -prune -exec rm -rf {} +
	find . -name "build" -type d -prune -exec rm -rf {} +
```

- [ ] **Step 2: Verify Makefile**

Run:
```bash
make help
```

Expected: Shows all targets.

- [ ] **Step 3: Commit**

```bash
git add Makefile
git commit -m "chore: add root Makefile with infra and quality targets"
```

---

### Task 5: Setup TypeScript Config (Root)

**Files:**
- Create: `tsconfig.base.json`

- [ ] **Step 1: Create `tsconfig.base.json` at repo root**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "commonjs",
    "moduleResolution": "node",
    "lib": ["ES2022"],
    "strict": true,
    "noImplicitAny": true,
    "strictNullChecks": true,
    "strictFunctionTypes": true,
    "strictBindCallApply": true,
    "strictPropertyInitialization": true,
    "noImplicitThis": true,
    "alwaysStrict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "esModuleInterop": true,
    "allowSyntheticDefaultImports": true,
    "experimentalDecorators": true,
    "emitDecoratorMetadata": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "forceConsistentCasingInFileNames": true,
    "declaration": true,
    "sourceMap": true
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add tsconfig.base.json
git commit -m "chore: add base TypeScript config"
```

---

### Task 6: Create `packages/shared-types` Workspace Package

**Files:**
- Create: `packages/shared-types/package.json`
- Create: `packages/shared-types/tsconfig.json`
- Create: `packages/shared-types/src/index.ts`
- Create: `packages/shared-types/src/enums/index.ts`
- Create: `packages/shared-types/src/enums/user-role.enum.ts`
- Create: `packages/shared-types/src/enums/order-status.enum.ts`
- Create: `packages/shared-types/src/enums/vendor-type.enum.ts`
- Create: `packages/shared-types/README.md`

- [ ] **Step 1: Create `packages/shared-types/package.json`**

```json
{
  "name": "@delivary/shared-types",
  "version": "0.1.0",
  "private": true,
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "default": "./dist/index.js"
    }
  },
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "lint": "echo 'no lint configured'",
    "test": "echo 'no tests yet'"
  },
  "devDependencies": {
    "typescript": "^5.6.3"
  }
}
```

- [ ] **Step 2: Create `packages/shared-types/tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src",
    "module": "commonjs",
    "declaration": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist"]
}
```

- [ ] **Step 3: Create `packages/shared-types/src/enums/user-role.enum.ts`**

```typescript
export enum UserRole {
  PLATFORM_SUPER_ADMIN = 'platform_super_admin',
  TENANT_ADMIN = 'tenant_admin',
  TENANT_COUNTRY_ADMIN = 'tenant_country_admin',
  SUPPORT_AGENT = 'support_agent',
  VENDOR_OWNER = 'vendor_owner',
  VENDOR_STAFF = 'vendor_staff',
  PICKER = 'picker',
  DRIVER = 'driver',
  CUSTOMER = 'customer',
}
```

- [ ] **Step 4: Create `packages/shared-types/src/enums/order-status.enum.ts`**

```typescript
export enum OrderStatus {
  CREATED = 'created',
  PAYMENT_PENDING = 'payment_pending',
  VENDOR_ACCEPTED = 'vendor_accepted',
  VENDOR_REJECTED = 'vendor_rejected',
  PREPARING = 'preparing',
  READY_FOR_PICKUP = 'ready_for_pickup',
  PICKED_UP = 'picked_up',
  IN_TRANSIT = 'in_transit',
  DELIVERED = 'delivered',
  CANCELLED = 'cancelled',
  REFUNDED = 'refunded',
  FAILED = 'failed',
}

export const TERMINAL_ORDER_STATUSES = [
  OrderStatus.DELIVERED,
  OrderStatus.CANCELLED,
  OrderStatus.REFUNDED,
  OrderStatus.FAILED,
  OrderStatus.VENDOR_REJECTED,
] as const;
```

- [ ] **Step 5: Create `packages/shared-types/src/enums/vendor-type.enum.ts`**

```typescript
export enum VendorType {
  RESTAURANT = 'restaurant',
  GROCERY = 'grocery',
  PHARMACY = 'pharmacy',
  FLOWERS = 'flowers',
  ELECTRONICS = 'electronics',
  RETAIL = 'retail',
  PARCEL = 'parcel',
}
```

- [ ] **Step 6: Create `packages/shared-types/src/enums/index.ts`**

```typescript
export * from './user-role.enum';
export * from './order-status.enum';
export * from './vendor-type.enum';
```

- [ ] **Step 7: Create `packages/shared-types/src/index.ts`**

```typescript
export * from './enums';
```

- [ ] **Step 8: Create `packages/shared-types/README.md`**

```markdown
# @delivary/shared-types

Shared TypeScript types, enums, and DTOs used by both backend (Nest.js) and frontend (Vue) applications.

## Conventions

- Enums are `kebab_case` snake values to match Postgres convention
- All exports flow through `src/index.ts`
- No runtime dependencies (pure types/enums only)
```

- [ ] **Step 9: Build the package**

Run:
```bash
pnpm install
pnpm --filter @delivary/shared-types build
ls packages/shared-types/dist/
```

Expected: `dist/` contains `index.js`, `index.d.ts`, and `enums/` folder.

- [ ] **Step 10: Commit**

```bash
git add packages/shared-types/ pnpm-lock.yaml
git commit -m "feat(shared-types): add core enums (UserRole, OrderStatus, VendorType)"
```

---

### Task 7: Create `packages/design-tokens` Workspace Package

**Files:**
- Create: `packages/design-tokens/package.json`
- Create: `packages/design-tokens/tsconfig.json`
- Create: `packages/design-tokens/src/index.ts`
- Create: `packages/design-tokens/src/colors.ts`
- Create: `packages/design-tokens/src/spacing.ts`
- Create: `packages/design-tokens/src/typography.ts`
- Create: `packages/design-tokens/README.md`

- [ ] **Step 1: Create `packages/design-tokens/package.json`**

```json
{
  "name": "@delivary/design-tokens",
  "version": "0.1.0",
  "private": true,
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "default": "./dist/index.js"
    }
  },
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "lint": "echo 'no lint'",
    "test": "echo 'no tests'"
  },
  "devDependencies": {
    "typescript": "^5.6.3"
  }
}
```

- [ ] **Step 2: Create `packages/design-tokens/tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src",
    "module": "commonjs",
    "declaration": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist"]
}
```

- [ ] **Step 3: Create `packages/design-tokens/src/colors.ts`**

```typescript
/**
 * Default Delivary brand palette.
 * Tenants override these via tenant.branding config at runtime.
 */
export const colors = {
  primary: {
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
  },
  accent: {
    50: '#EFF6FF',
    500: '#1E5A8C',
    700: '#1E4A8C',
  },
  success: '#2A7F4B',
  warning: '#F59E0B',
  danger: '#DC2626',
  neutral: {
    50: '#F9FAFB',
    100: '#F3F4F6',
    200: '#E5E7EB',
    300: '#D1D5DB',
    400: '#9CA3AF',
    500: '#6B7280',
    600: '#4B5563',
    700: '#374151',
    800: '#1F2937',
    900: '#111827',
  },
} as const;

export type ColorPalette = typeof colors;
```

- [ ] **Step 4: Create `packages/design-tokens/src/spacing.ts`**

```typescript
export const spacing = {
  xs: '0.25rem',
  sm: '0.5rem',
  md: '1rem',
  lg: '1.5rem',
  xl: '2rem',
  '2xl': '3rem',
  '3xl': '4rem',
} as const;

export type Spacing = typeof spacing;
```

- [ ] **Step 5: Create `packages/design-tokens/src/typography.ts`**

```typescript
export const typography = {
  fontFamily: {
    sans: '"IBM Plex Sans Arabic", "IBM Plex Sans", system-ui, sans-serif',
    mono: '"IBM Plex Mono", monospace',
  },
  fontSize: {
    xs: '0.75rem',
    sm: '0.875rem',
    base: '1rem',
    lg: '1.125rem',
    xl: '1.25rem',
    '2xl': '1.5rem',
    '3xl': '1.875rem',
    '4xl': '2.25rem',
  },
  fontWeight: {
    regular: '400',
    medium: '500',
    semibold: '600',
    bold: '700',
  },
  lineHeight: {
    tight: '1.25',
    snug: '1.375',
    normal: '1.5',
    relaxed: '1.625',
  },
} as const;

export type Typography = typeof typography;
```

- [ ] **Step 6: Create `packages/design-tokens/src/index.ts`**

```typescript
export * from './colors';
export * from './spacing';
export * from './typography';
```

- [ ] **Step 7: Create `packages/design-tokens/README.md`**

```markdown
# @delivary/design-tokens

Default brand palette, spacing, and typography tokens for Delivary.

Tenants override colors and logo via `tenant.branding` at runtime — these tokens are the **fallback / default theme** for the platform's own marketing site and unbranded admin views.
```

- [ ] **Step 8: Build and commit**

Run:
```bash
pnpm --filter @delivary/design-tokens build
ls packages/design-tokens/dist/
```

Expected: `dist/index.js`, `dist/index.d.ts`, etc.

```bash
git add packages/design-tokens/ pnpm-lock.yaml
git commit -m "feat(design-tokens): add default brand palette, spacing, typography"
```

---

### Task 8: Setup CI Pipeline (GitHub Actions)

**Files:**
- Create: `.github/workflows/ci.yml`

- [ ] **Step 1: Create `.github/workflows/ci.yml`**

```yaml
name: CI

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main, develop]

jobs:
  lint-and-test:
    name: Lint & Test
    runs-on: ubuntu-latest

    services:
      postgres:
        image: postgis/postgis:16-3.4
        env:
          POSTGRES_USER: delivary
          POSTGRES_PASSWORD: delivary_test_pass
          POSTGRES_DB: delivary_test
        ports:
          - 5432:5432
        options: >-
          --health-cmd "pg_isready -U delivary"
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5

      redis:
        image: redis:7-alpine
        ports:
          - 6379:6379
        options: >-
          --health-cmd "redis-cli ping"
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5

    steps:
      - name: Checkout
        uses: actions/checkout@v4

      - name: Setup pnpm
        uses: pnpm/action-setup@v4
        with:
          version: 9

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: pnpm

      - name: Install dependencies
        run: pnpm install --frozen-lockfile

      - name: Build packages
        run: pnpm -r --filter "./packages/*" build

      - name: Format check
        run: pnpm exec prettier --check "**/*.{ts,js,vue,json,md}"

      - name: Lint
        run: pnpm lint

      - name: Test
        run: pnpm test
        env:
          DATABASE_URL: postgresql://delivary:delivary_test_pass@localhost:5432/delivary_test
          REDIS_URL: redis://localhost:6379
          NODE_ENV: test
```

- [ ] **Step 2: Commit**

```bash
git add .github/
git commit -m "ci: add GitHub Actions workflow for lint and test"
```

**Phase A complete. Verify state:**

Run:
```bash
ls -la /home/ayousry/Desktop/db_manager/systems/delivary/
```

Expected layout:
```
.editorconfig
.github/
.gitignore
.nvmrc
.prettierignore
.prettierrc.json
Makefile
README.md
docker/
package.json
packages/
pnpm-workspace.yaml
tsconfig.base.json
```

---

## Phase B: Nest.js Backend Skeleton + Prisma + Common Module

### Task 9: Bootstrap Nest.js API App

**Files:**
- Create: `apps/api/package.json`
- Create: `apps/api/tsconfig.json`
- Create: `apps/api/tsconfig.build.json`
- Create: `apps/api/nest-cli.json`
- Create: `apps/api/.env.example`
- Create: `apps/api/.eslintrc.json`
- Create: `apps/api/vitest.config.ts`

- [ ] **Step 1: Create `apps/api/package.json`**

```json
{
  "name": "@delivary/api",
  "version": "0.1.0",
  "description": "Delivary Backend API (Nest.js + Prisma + PostgreSQL)",
  "author": "Ahmed Yousry <ahmed.yousry@3ddx.com>",
  "private": true,
  "license": "UNLICENSED",
  "scripts": {
    "build": "nest build",
    "format": "prettier --write \"src/**/*.ts\" \"test/**/*.ts\"",
    "start": "nest start",
    "start:dev": "nest start --watch",
    "start:debug": "nest start --debug --watch",
    "start:prod": "node dist/main",
    "lint": "eslint \"{src,test}/**/*.ts\"",
    "lint:fix": "eslint \"{src,test}/**/*.ts\" --fix",
    "type-check": "tsc --noEmit",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:unit": "vitest run --dir src",
    "test:e2e": "vitest run --dir test",
    "test:cov": "vitest run --coverage",
    "prisma:generate": "prisma generate",
    "prisma:migrate": "prisma migrate dev",
    "prisma:migrate:deploy": "prisma migrate deploy",
    "prisma:studio": "prisma studio",
    "seed": "tsx prisma/seed.ts"
  },
  "dependencies": {
    "@delivary/shared-types": "workspace:*",
    "@nestjs/common": "^11.0.0",
    "@nestjs/config": "^3.3.0",
    "@nestjs/core": "^11.0.0",
    "@nestjs/event-emitter": "^2.1.1",
    "@nestjs/jwt": "^10.2.0",
    "@nestjs/passport": "^10.0.3",
    "@nestjs/platform-express": "^11.0.0",
    "@nestjs/swagger": "^8.0.0",
    "@nestjs/terminus": "^10.2.3",
    "@nestjs/throttler": "^6.3.0",
    "@prisma/client": "^6.0.0",
    "bcryptjs": "^2.4.3",
    "class-transformer": "^0.5.1",
    "class-validator": "^0.14.1",
    "cuid2": "^2.2.2",
    "helmet": "^8.0.0",
    "ioredis": "^5.4.1",
    "nestjs-cls": "^4.4.1",
    "nestjs-pino": "^4.1.0",
    "nestjs-zod": "^4.0.0",
    "passport": "^0.7.0",
    "passport-jwt": "^4.0.1",
    "pino": "^9.5.0",
    "pino-http": "^10.3.0",
    "pino-pretty": "^11.3.0",
    "reflect-metadata": "^0.2.2",
    "rxjs": "^7.8.1",
    "zod": "^3.23.8"
  },
  "devDependencies": {
    "@nestjs/cli": "^11.0.0",
    "@nestjs/schematics": "^11.0.0",
    "@nestjs/testing": "^11.0.0",
    "@types/bcryptjs": "^2.4.6",
    "@types/express": "^5.0.0",
    "@types/node": "^22.9.0",
    "@types/passport-jwt": "^4.0.1",
    "@types/supertest": "^6.0.2",
    "@typescript-eslint/eslint-plugin": "^8.13.0",
    "@typescript-eslint/parser": "^8.13.0",
    "@vitest/coverage-v8": "^2.1.4",
    "eslint": "^9.14.0",
    "eslint-config-prettier": "^9.1.0",
    "eslint-plugin-prettier": "^5.2.1",
    "prisma": "^6.0.0",
    "supertest": "^7.0.0",
    "testcontainers": "^10.13.0",
    "tsx": "^4.19.2",
    "typescript": "^5.6.3",
    "unplugin-swc": "^1.5.1",
    "vite-tsconfig-paths": "^5.1.0",
    "vitest": "^2.1.4"
  }
}
```

- [ ] **Step 2: Create `apps/api/tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "module": "commonjs",
    "outDir": "./dist",
    "baseUrl": "./",
    "incremental": true,
    "paths": {
      "@/*": ["src/*"],
      "@delivary/shared-types": ["../../packages/shared-types/src"]
    }
  },
  "include": ["src/**/*", "test/**/*"],
  "exclude": ["node_modules", "dist"]
}
```

- [ ] **Step 3: Create `apps/api/tsconfig.build.json`**

```json
{
  "extends": "./tsconfig.json",
  "exclude": ["node_modules", "test", "dist", "**/*spec.ts", "**/*.spec.ts"]
}
```

- [ ] **Step 4: Create `apps/api/nest-cli.json`**

```json
{
  "$schema": "https://json.schemastore.org/nest-cli",
  "collection": "@nestjs/schematics",
  "sourceRoot": "src",
  "compilerOptions": {
    "deleteOutDir": true
  }
}
```

- [ ] **Step 5: Create `apps/api/.env.example`**

```bash
# Application
NODE_ENV=development
PORT=3000
APP_URL=http://localhost:3000

# Database
DATABASE_URL=postgresql://delivary:delivary_dev_pass@localhost:5432/delivary

# Redis
REDIS_URL=redis://default:delivary_redis_pass@localhost:6379

# JWT
JWT_ACCESS_SECRET=change_me_in_prod_at_least_64_chars_long_random_string_for_security
JWT_REFRESH_SECRET=change_me_too_at_least_64_chars_long_random_string_for_security
JWT_ACCESS_TTL=900
JWT_REFRESH_TTL=2592000

# OTP (for SMS)
OTP_TTL_SECONDS=300
OTP_LENGTH=6

# Default tenant for development (created on first migration)
DEFAULT_TENANT_SLUG=demo
DEFAULT_TENANT_NAME=Demo Delivery
```

- [ ] **Step 6: Create `apps/api/.eslintrc.json`**

```json
{
  "parser": "@typescript-eslint/parser",
  "parserOptions": {
    "project": "./tsconfig.json",
    "tsconfigRootDir": ".",
    "sourceType": "module"
  },
  "plugins": ["@typescript-eslint", "prettier"],
  "extends": [
    "eslint:recommended",
    "plugin:@typescript-eslint/recommended",
    "prettier"
  ],
  "root": true,
  "env": {
    "node": true,
    "vitest-globals/env": true
  },
  "ignorePatterns": [".eslintrc.json", "dist/", "node_modules/"],
  "rules": {
    "@typescript-eslint/interface-name-prefix": "off",
    "@typescript-eslint/explicit-function-return-type": "off",
    "@typescript-eslint/explicit-module-boundary-types": "off",
    "@typescript-eslint/no-explicit-any": "warn",
    "@typescript-eslint/no-unused-vars": ["error", { "argsIgnorePattern": "^_" }]
  }
}
```

- [ ] **Step 7: Create `apps/api/vitest.config.ts`**

```typescript
import { defineConfig } from 'vitest/config';
import swc from 'unplugin-swc';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [
    swc.vite({ module: { type: 'es6' } }),
    tsconfigPaths(),
  ],
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.spec.ts', 'test/**/*.e2e-spec.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov'],
      exclude: [
        'node_modules/',
        'dist/',
        '**/*.spec.ts',
        '**/*.e2e-spec.ts',
        '**/*.dto.ts',
        '**/main.ts',
      ],
    },
  },
});
```

- [ ] **Step 8: Install dependencies**

Run:
```bash
cd /home/ayousry/Desktop/db_manager/systems/delivary
pnpm install
```

Expected: All deps installed; `node_modules/` populated.

- [ ] **Step 9: Commit**

```bash
git add apps/api/package.json apps/api/tsconfig.json apps/api/tsconfig.build.json \
        apps/api/nest-cli.json apps/api/.env.example apps/api/.eslintrc.json \
        apps/api/vitest.config.ts pnpm-lock.yaml
git commit -m "chore(api): bootstrap Nest.js app config (deps, tsconfig, eslint, vitest)"
```

---

### Task 10: Create Minimal Bootable Nest.js App

**Files:**
- Create: `apps/api/src/main.ts`
- Create: `apps/api/src/app.module.ts`
- Create: `apps/api/src/app.controller.ts`
- Create: `apps/api/src/app.controller.spec.ts`
- Create: `apps/api/src/app.service.ts`

- [ ] **Step 1: Write the failing test for AppController**

Create `apps/api/src/app.controller.spec.ts`:

```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { describe, it, expect, beforeEach } from 'vitest';
import { AppController } from './app.controller';
import { AppService } from './app.service';

describe('AppController', () => {
  let controller: AppController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService],
    }).compile();

    controller = module.get<AppController>(AppController);
  });

  describe('getInfo', () => {
    it('returns service info with name and version', () => {
      const result = controller.getInfo();
      expect(result).toEqual({
        name: 'delivary-api',
        version: expect.any(String),
        env: expect.any(String),
      });
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:
```bash
cd apps/api && pnpm test src/app.controller.spec.ts
```

Expected: FAIL with "Cannot find module './app.controller'".

- [ ] **Step 3: Implement AppService**

Create `apps/api/src/app.service.ts`:

```typescript
import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getInfo() {
    return {
      name: 'delivary-api',
      version: process.env.npm_package_version ?? '0.1.0',
      env: process.env.NODE_ENV ?? 'development',
    };
  }
}
```

- [ ] **Step 4: Implement AppController**

Create `apps/api/src/app.controller.ts`:

```typescript
import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AppService } from './app.service';

@ApiTags('root')
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getInfo() {
    return this.appService.getInfo();
  }
}
```

- [ ] **Step 5: Implement AppModule**

Create `apps/api/src/app.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
    }),
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
```

- [ ] **Step 6: Implement main.ts**

Create `apps/api/src/main.ts`:

```typescript
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const logger = new Logger('Bootstrap');

  app.use(helmet());
  app.enableCors({ origin: true, credentials: true });
  app.setGlobalPrefix('api/v1', { exclude: ['/'] });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  if (process.env.NODE_ENV !== 'production') {
    const config = new DocumentBuilder()
      .setTitle('Delivary API')
      .setDescription('Multi-Tenant Multi-Category Delivery Platform API')
      .setVersion('0.1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/docs', app, document);
  }

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  logger.log(`Delivary API listening on http://localhost:${port}`);
  logger.log(`Swagger docs at  http://localhost:${port}/api/docs`);
}

void bootstrap();
```

- [ ] **Step 7: Run tests to verify they pass**

Run:
```bash
cd apps/api && pnpm test src/app.controller.spec.ts
```

Expected: PASS (1 test).

- [ ] **Step 8: Verify the app boots manually**

Terminal 1:
```bash
make infra-up
```

Terminal 2:
```bash
cp apps/api/.env.example apps/api/.env
cd apps/api && pnpm start:dev
```

Then:
```bash
curl http://localhost:3000/
```

Expected: `{"name":"delivary-api","version":"0.1.0","env":"development"}`

Stop: Ctrl+C, `make infra-down`.

- [ ] **Step 9: Commit**

```bash
git add apps/api/src/
git commit -m "feat(api): bootstrap Nest.js app with root controller and swagger"
```

---

### Task 11: Setup Prisma + Initial Schema (User, Tenant, Country)

**Files:**
- Create: `apps/api/prisma/schema.prisma`
- Create: `apps/api/prisma/seed.ts`
- Create: `apps/api/src/infrastructure/prisma/prisma.module.ts`
- Create: `apps/api/src/infrastructure/prisma/prisma.service.ts`
- Create: `apps/api/src/infrastructure/prisma/prisma.service.spec.ts`

- [ ] **Step 1: Create initial Prisma schema**

Create `apps/api/prisma/schema.prisma`:

```prisma
generator client {
  provider        = "prisma-client-js"
  previewFeatures = ["postgresqlExtensions"]
}

datasource db {
  provider   = "postgresql"
  url        = env("DATABASE_URL")
  extensions = [postgis, pg_trgm, unaccent, uuidOssp(map: "uuid-ossp")]
}

// ───────────────────────────── Tenancy ─────────────────────────────

enum TenantStatus {
  TRIAL
  ACTIVE
  PAST_DUE
  SUSPENDED
  CANCELLED
}

enum TenantPlanTier {
  STARTER
  GROWTH
  PRO
  ENTERPRISE
}

model Tenant {
  id              String       @id @default(cuid())
  slug            String       @unique
  name            String
  status          TenantStatus @default(TRIAL)
  planTier        TenantPlanTier @default(STARTER)
  trialEndsAt     DateTime?
  customDomain    String?      @unique
  brandingJson    Json         @default("{}")
  configJson      Json         @default("{}")
  createdAt       DateTime     @default(now())
  updatedAt       DateTime     @updatedAt
  deletedAt       DateTime?

  users           User[]
  countries       TenantCountry[]

  @@map("tenants")
  @@index([status])
}

// ───────────────────────────── Geography ───────────────────────────

model Country {
  id          String   @id @default(cuid())
  code        String   @unique // ISO 3166-1 alpha-2 (EG, SA, AE)
  nameEn      String
  nameAr      String
  currency    String   // EGP, SAR, AED (ISO 4217)
  vatPercent  Decimal  @db.Decimal(5, 2) // 14, 15, 5
  phonePrefix String   // +20, +966, +971
  isActive    Boolean  @default(true)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  tenants     TenantCountry[]

  @@map("countries")
}

// Junction: a tenant operates in N countries
model TenantCountry {
  tenantId    String
  countryId   String
  isDefault   Boolean  @default(false)
  enabledAt   DateTime @default(now())

  tenant      Tenant   @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  country     Country  @relation(fields: [countryId], references: [id], onDelete: Restrict)

  @@id([tenantId, countryId])
  @@map("tenant_countries")
}

// ───────────────────────────── Identity ────────────────────────────

enum UserRole {
  PLATFORM_SUPER_ADMIN
  TENANT_ADMIN
  TENANT_COUNTRY_ADMIN
  SUPPORT_AGENT
  VENDOR_OWNER
  VENDOR_STAFF
  PICKER
  DRIVER
  CUSTOMER
}

enum UserStatus {
  PENDING_VERIFICATION
  ACTIVE
  SUSPENDED
  DELETED
}

model User {
  id            String     @id @default(cuid())
  tenantId      String?    // NULL only for PLATFORM_SUPER_ADMIN
  role          UserRole
  phone         String?
  phoneVerified Boolean    @default(false)
  email         String?
  emailVerified Boolean    @default(false)
  passwordHash  String?
  fullName      String?
  locale        String     @default("ar")
  countryCode   String?
  status        UserStatus @default(PENDING_VERIFICATION)
  lastLoginAt   DateTime?
  createdAt     DateTime   @default(now())
  updatedAt     DateTime   @updatedAt
  deletedAt     DateTime?

  tenant        Tenant?    @relation(fields: [tenantId], references: [id], onDelete: SetNull)
  refreshTokens RefreshToken[]
  deviceTokens  DeviceToken[]

  @@unique([tenantId, phone])
  @@unique([tenantId, email])
  @@index([tenantId, role])
  @@index([phone])
  @@map("users")
}

model RefreshToken {
  id            String    @id @default(cuid())
  tenantId      String?
  userId        String
  tokenHash     String    @unique
  clientApp     String    // customer-mobile, driver-mobile, ...
  userAgent     String?
  ipAddress     String?
  issuedAt      DateTime  @default(now())
  expiresAt     DateTime
  revokedAt     DateTime?
  replacedByTokenId String?

  user          User      @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId])
  @@index([tenantId])
  @@index([expiresAt])
  @@map("refresh_tokens")
}

enum DevicePlatform {
  ANDROID
  IOS
  WEB
}

model DeviceToken {
  id          String         @id @default(cuid())
  tenantId    String?
  userId      String
  platform    DevicePlatform
  pushToken   String         // FCM or APNs token
  deviceId    String?
  appVersion  String?
  createdAt   DateTime       @default(now())
  updatedAt   DateTime       @updatedAt

  user        User           @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([userId, pushToken])
  @@index([tenantId, userId])
  @@map("device_tokens")
}
```

- [ ] **Step 2: Create the seed script**

Create `apps/api/prisma/seed.ts`:

```typescript
import { PrismaClient, TenantStatus, TenantPlanTier } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // Seed countries
  const countries = [
    { code: 'EG', nameEn: 'Egypt',         nameAr: 'مصر',     currency: 'EGP', vatPercent: 14.0, phonePrefix: '+20'  },
    { code: 'SA', nameEn: 'Saudi Arabia',  nameAr: 'السعودية', currency: 'SAR', vatPercent: 15.0, phonePrefix: '+966' },
    { code: 'AE', nameEn: 'UAE',           nameAr: 'الإمارات', currency: 'AED', vatPercent: 5.0,  phonePrefix: '+971' },
  ];
  for (const c of countries) {
    await prisma.country.upsert({
      where: { code: c.code },
      update: c,
      create: c,
    });
  }

  // Seed default demo tenant
  const slug = process.env.DEFAULT_TENANT_SLUG ?? 'demo';
  const name = process.env.DEFAULT_TENANT_NAME ?? 'Demo Delivery';
  const trialEndsAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  const tenant = await prisma.tenant.upsert({
    where: { slug },
    update: {},
    create: {
      slug,
      name,
      status: TenantStatus.TRIAL,
      planTier: TenantPlanTier.STARTER,
      trialEndsAt,
      brandingJson: {
        logo_url: null,
        primary_color: '#FF5E1F',
        accent_color: '#1E5A8C',
      },
      configJson: {
        default_language: 'ar',
        default_country: 'EG',
      },
    },
  });

  // Enable Egypt for demo tenant
  const eg = await prisma.country.findUnique({ where: { code: 'EG' } });
  if (eg) {
    await prisma.tenantCountry.upsert({
      where: { tenantId_countryId: { tenantId: tenant.id, countryId: eg.id } },
      update: { isDefault: true },
      create: { tenantId: tenant.id, countryId: eg.id, isDefault: true },
    });
  }

  console.log(`Seeded ${countries.length} countries`);
  console.log(`Seeded tenant: ${tenant.slug} (id: ${tenant.id})`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
```

- [ ] **Step 3: Create PrismaService with health check**

Create `apps/api/src/infrastructure/prisma/prisma.service.ts`:

```typescript
import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit() {
    await this.$connect();
    this.logger.log('Prisma connected to database');
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  async healthCheck(): Promise<boolean> {
    try {
      await this.$queryRaw`SELECT 1`;
      return true;
    } catch (error) {
      this.logger.error('Database health check failed', error);
      return false;
    }
  }
}
```

- [ ] **Step 4: Create PrismaModule**

Create `apps/api/src/infrastructure/prisma/prisma.module.ts`:

```typescript
import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
```

- [ ] **Step 5: Write the failing test for PrismaService**

Create `apps/api/src/infrastructure/prisma/prisma.service.spec.ts`:

```typescript
import { Test } from '@nestjs/testing';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { PrismaService } from './prisma.service';

describe('PrismaService', () => {
  let service: PrismaService;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [PrismaService],
    }).compile();

    service = module.get<PrismaService>(PrismaService);
  });

  afterEach(async () => {
    await service.$disconnect();
  });

  it('is defined', () => {
    expect(service).toBeDefined();
  });

  it('healthCheck returns true when DB is reachable', async () => {
    await service.$connect();
    const ok = await service.healthCheck();
    expect(ok).toBe(true);
  });
});
```

- [ ] **Step 6: Run migration to apply schema**

Run:
```bash
make infra-up
cd apps/api
cp .env.example .env
pnpm prisma:generate
pnpm prisma:migrate -- --name init
pnpm seed
```

Expected:
- Migration `init` applied successfully
- Tables created: `tenants`, `countries`, `tenant_countries`, `users`, `refresh_tokens`, `device_tokens`
- Seed: 3 countries + 1 demo tenant

- [ ] **Step 7: Run the PrismaService test**

Run:
```bash
pnpm test src/infrastructure/prisma/prisma.service.spec.ts
```

Expected: PASS (2 tests).

- [ ] **Step 8: Wire PrismaModule into AppModule**

Edit `apps/api/src/app.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './infrastructure/prisma/prisma.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
    }),
    PrismaModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
```

- [ ] **Step 9: Commit**

```bash
git add apps/api/prisma/ apps/api/src/infrastructure/ apps/api/src/app.module.ts
git commit -m "feat(api): add Prisma with initial tenant/user/country schema and seed"
```

---

### Task 12: Add Health Check Endpoint

**Files:**
- Create: `apps/api/src/modules/health/health.module.ts`
- Create: `apps/api/src/modules/health/health.controller.ts`
- Create: `apps/api/src/modules/health/health.controller.spec.ts`
- Modify: `apps/api/src/app.module.ts`

- [ ] **Step 1: Write failing test**

Create `apps/api/src/modules/health/health.controller.spec.ts`:

```typescript
import { Test } from '@nestjs/testing';
import { TerminusModule, HealthCheckService, PrismaHealthIndicator } from '@nestjs/terminus';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { HealthController } from './health.controller';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

describe('HealthController', () => {
  let controller: HealthController;
  let healthService: HealthCheckService;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      imports: [TerminusModule],
      controllers: [HealthController],
      providers: [
        {
          provide: PrismaService,
          useValue: { healthCheck: vi.fn().mockResolvedValue(true) },
        },
      ],
    }).compile();

    controller = module.get(HealthController);
    healthService = module.get(HealthCheckService);
  });

  it('check returns ok status when DB healthy', async () => {
    const result = await controller.check();
    expect(result.status).toBe('ok');
    expect(result.info).toHaveProperty('database');
  });
});
```

- [ ] **Step 2: Verify it fails**

Run:
```bash
pnpm test src/modules/health/
```

Expected: FAIL — controller not found.

- [ ] **Step 3: Implement HealthController**

Create `apps/api/src/modules/health/health.controller.ts`:

```typescript
import { Controller, Get } from '@nestjs/common';
import { HealthCheck, HealthCheckService } from '@nestjs/terminus';
import { ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    private health: HealthCheckService,
    private prisma: PrismaService,
  ) {}

  @Get()
  @HealthCheck()
  async check() {
    return this.health.check([
      async () => {
        const ok = await this.prisma.healthCheck();
        if (!ok) throw new Error('Database unreachable');
        return { database: { status: 'up' } };
      },
    ]);
  }
}
```

- [ ] **Step 4: Implement HealthModule**

Create `apps/api/src/modules/health/health.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';
import { HealthController } from './health.controller';

@Module({
  imports: [TerminusModule],
  controllers: [HealthController],
})
export class HealthModule {}
```

- [ ] **Step 5: Wire HealthModule**

Edit `apps/api/src/app.module.ts`, add `HealthModule` import:

```typescript
import { HealthModule } from './modules/health/health.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env.local', '.env'] }),
    PrismaModule,
    HealthModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
```

- [ ] **Step 6: Run tests**

Run:
```bash
pnpm test src/modules/health/
```

Expected: PASS.

- [ ] **Step 7: Manual verify**

Run `pnpm start:dev`, then:
```bash
curl http://localhost:3000/api/v1/health
```

Expected: `{"status":"ok","info":{"database":{"status":"up"}},...}`

- [ ] **Step 8: Commit**

```bash
git add apps/api/src/modules/health/ apps/api/src/app.module.ts
git commit -m "feat(api): add health check endpoint with DB indicator"
```

---

### Task 13: Setup Pino Logging

**Files:**
- Create: `apps/api/src/infrastructure/logging/logging.module.ts`
- Modify: `apps/api/src/main.ts`
- Modify: `apps/api/src/app.module.ts`

- [ ] **Step 1: Create LoggingModule**

Create `apps/api/src/infrastructure/logging/logging.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        level: process.env.LOG_LEVEL ?? (process.env.NODE_ENV === 'production' ? 'info' : 'debug'),
        transport:
          process.env.NODE_ENV !== 'production'
            ? { target: 'pino-pretty', options: { singleLine: false, colorize: true } }
            : undefined,
        autoLogging: true,
        redact: ['req.headers.authorization', 'req.headers.cookie', '*.password', '*.passwordHash'],
        customProps: (req) => ({
          tenantId: (req as any).tenantId,
          userId: (req as any).user?.id,
        }),
      },
    }),
  ],
  exports: [LoggerModule],
})
export class LoggingModule {}
```

- [ ] **Step 2: Wire LoggingModule into AppModule (must be first)**

Edit `apps/api/src/app.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './infrastructure/prisma/prisma.module';
import { LoggingModule } from './infrastructure/logging/logging.module';
import { HealthModule } from './modules/health/health.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env.local', '.env'] }),
    LoggingModule,
    PrismaModule,
    HealthModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
```

- [ ] **Step 3: Wire pino logger into main.ts**

Edit `apps/api/src/main.ts` — replace the existing `logger` line and add `useLogger`:

```typescript
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { Logger as PinoLogger } from 'nestjs-pino';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(app.get(PinoLogger));

  app.use(helmet());
  app.enableCors({ origin: true, credentials: true });
  app.setGlobalPrefix('api/v1', { exclude: ['/'] });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  if (process.env.NODE_ENV !== 'production') {
    const config = new DocumentBuilder()
      .setTitle('Delivary API')
      .setDescription('Multi-Tenant Multi-Category Delivery Platform API')
      .setVersion('0.1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/docs', app, document);
  }

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  const logger = app.get(PinoLogger);
  logger.log(`Delivary API listening on http://localhost:${port}`);
}

void bootstrap();
```

- [ ] **Step 4: Verify boot**

```bash
pnpm start:dev
```

Then:
```bash
curl http://localhost:3000/api/v1/health
```

Expected: pretty JSON-formatted log output for the request.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/infrastructure/logging/ apps/api/src/app.module.ts apps/api/src/main.ts
git commit -m "feat(api): integrate pino structured logging"
```

---

### Task 14: Setup Redis Module

**Files:**
- Create: `apps/api/src/infrastructure/redis/redis.module.ts`
- Create: `apps/api/src/infrastructure/redis/redis.service.ts`
- Create: `apps/api/src/infrastructure/redis/redis.service.spec.ts`
- Modify: `apps/api/src/app.module.ts`

- [ ] **Step 1: Write failing test**

Create `apps/api/src/infrastructure/redis/redis.service.spec.ts`:

```typescript
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { RedisService } from './redis.service';

describe('RedisService', () => {
  let service: RedisService;

  beforeAll(async () => {
    service = new RedisService();
    await service.onModuleInit();
  });

  afterAll(async () => {
    await service.onModuleDestroy();
  });

  it('set and get a key', async () => {
    await service.client.set('test:key', 'hello', 'EX', 10);
    const value = await service.client.get('test:key');
    expect(value).toBe('hello');
    await service.client.del('test:key');
  });

  it('healthCheck returns true', async () => {
    const ok = await service.healthCheck();
    expect(ok).toBe(true);
  });
});
```

- [ ] **Step 2: Implement RedisService**

Create `apps/api/src/infrastructure/redis/redis.service.ts`:

```typescript
import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  public client!: Redis;

  async onModuleInit() {
    const url = process.env.REDIS_URL ?? 'redis://localhost:6379';
    this.client = new Redis(url, {
      maxRetriesPerRequest: 3,
      enableReadyCheck: true,
    });

    this.client.on('connect', () => this.logger.log('Redis connected'));
    this.client.on('error', (err) => this.logger.error('Redis error', err));

    // wait for ready
    await new Promise<void>((resolve, reject) => {
      this.client.once('ready', () => resolve());
      this.client.once('error', (err) => reject(err));
    });
  }

  async onModuleDestroy() {
    await this.client?.quit();
  }

  async healthCheck(): Promise<boolean> {
    try {
      const pong = await this.client.ping();
      return pong === 'PONG';
    } catch {
      return false;
    }
  }
}
```

- [ ] **Step 3: Implement RedisModule**

Create `apps/api/src/infrastructure/redis/redis.module.ts`:

```typescript
import { Global, Module } from '@nestjs/common';
import { RedisService } from './redis.service';

@Global()
@Module({
  providers: [RedisService],
  exports: [RedisService],
})
export class RedisModule {}
```

- [ ] **Step 4: Wire into AppModule**

Add to `apps/api/src/app.module.ts`:

```typescript
import { RedisModule } from './infrastructure/redis/redis.module';
// ...
imports: [
  ConfigModule.forRoot({ ... }),
  LoggingModule,
  PrismaModule,
  RedisModule,
  HealthModule,
],
```

- [ ] **Step 5: Add Redis indicator to health check**

Edit `apps/api/src/modules/health/health.controller.ts`:

```typescript
import { Controller, Get } from '@nestjs/common';
import { HealthCheck, HealthCheckService } from '@nestjs/terminus';
import { ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { RedisService } from '../../infrastructure/redis/redis.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    private health: HealthCheckService,
    private prisma: PrismaService,
    private redis: RedisService,
  ) {}

  @Get()
  @HealthCheck()
  async check() {
    return this.health.check([
      async () => {
        const ok = await this.prisma.healthCheck();
        if (!ok) throw new Error('Database unreachable');
        return { database: { status: 'up' } };
      },
      async () => {
        const ok = await this.redis.healthCheck();
        if (!ok) throw new Error('Redis unreachable');
        return { redis: { status: 'up' } };
      },
    ]);
  }
}
```

- [ ] **Step 6: Run all tests**

```bash
pnpm test
```

Expected: All pass.

- [ ] **Step 7: Verify health endpoint**

```bash
curl http://localhost:3000/api/v1/health
```

Expected: Both `database` and `redis` show `up`.

- [ ] **Step 8: Commit**

```bash
git add apps/api/src/infrastructure/redis/ apps/api/src/app.module.ts apps/api/src/modules/health/health.controller.ts
git commit -m "feat(api): add Redis module and wire into health check"
```

---

### Task 15: Common Module — Filters, Guards, Pipes Skeleton

**Files:**
- Create: `apps/api/src/common/common.module.ts`
- Create: `apps/api/src/common/filters/all-exceptions.filter.ts`
- Create: `apps/api/src/common/filters/all-exceptions.filter.spec.ts`
- Create: `apps/api/src/common/interceptors/transform.interceptor.ts`
- Create: `apps/api/src/common/decorators/public.decorator.ts`
- Create: `apps/api/src/common/decorators/current-user.decorator.ts`

- [ ] **Step 1: Write failing test for AllExceptionsFilter**

```typescript
// apps/api/src/common/filters/all-exceptions.filter.spec.ts
import { describe, it, expect, vi } from 'vitest';
import { HttpException, HttpStatus, ArgumentsHost } from '@nestjs/common';
import { AllExceptionsFilter } from './all-exceptions.filter';

describe('AllExceptionsFilter', () => {
  it('formats HttpException into standard error envelope', () => {
    const filter = new AllExceptionsFilter();
    const exception = new HttpException('Bad input', HttpStatus.BAD_REQUEST);

    const json = vi.fn();
    const status = vi.fn().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
        getRequest: () => ({ url: '/test', method: 'GET' }),
      }),
    } as unknown as ArgumentsHost;

    filter.catch(exception, host);

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({
      error: expect.objectContaining({ code: 'BAD_REQUEST', message: 'Bad input' }),
    }));
  });

  it('formats unknown errors as 500', () => {
    const filter = new AllExceptionsFilter();
    const json = vi.fn();
    const status = vi.fn().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
        getRequest: () => ({ url: '/test', method: 'POST' }),
      }),
    } as unknown as ArgumentsHost;

    filter.catch(new Error('boom'), host);
    expect(status).toHaveBeenCalledWith(500);
  });
});
```

- [ ] **Step 2: Implement AllExceptionsFilter**

```typescript
// apps/api/src/common/filters/all-exceptions.filter.ts
import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_SERVER_ERROR';
    let message = 'Internal server error';
    let details: unknown = undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const r = exception.getResponse();
      if (typeof r === 'string') {
        message = r;
      } else if (typeof r === 'object' && r !== null) {
        const body = r as Record<string, unknown>;
        message = (body.message as string) ?? exception.message;
        details = body.details ?? body.errors;
      }
      code = HttpStatus[status] ?? code;
    } else if (exception instanceof Error) {
      message = exception.message || message;
      this.logger.error(exception.stack);
    }

    response.status(status).json({
      error: {
        code,
        message,
        details,
        path: request.url,
        method: request.method,
        timestamp: new Date().toISOString(),
      },
    });
  }
}
```

- [ ] **Step 3: Implement TransformInterceptor**

```typescript
// apps/api/src/common/interceptors/transform.interceptor.ts
import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { Observable, map } from 'rxjs';

@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<T, { data: T }> {
  intercept(context: ExecutionContext, next: CallHandler<T>): Observable<{ data: T }> {
    return next.handle().pipe(
      map((data) => {
        if (data && typeof data === 'object' && ('data' in data || 'error' in data)) {
          return data as { data: T };
        }
        return { data };
      }),
    );
  }
}
```

- [ ] **Step 4: Implement decorators**

```typescript
// apps/api/src/common/decorators/public.decorator.ts
import { SetMetadata } from '@nestjs/common';
export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
```

```typescript
// apps/api/src/common/decorators/current-user.decorator.ts
import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    return request.user;
  },
);
```

- [ ] **Step 5: Create CommonModule**

```typescript
// apps/api/src/common/common.module.ts
import { Global, Module } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { AllExceptionsFilter } from './filters/all-exceptions.filter';
import { TransformInterceptor } from './interceptors/transform.interceptor';

@Global()
@Module({
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
  ],
})
export class CommonModule {}
```

- [ ] **Step 6: Wire CommonModule into AppModule**

Add `CommonModule` to `apps/api/src/app.module.ts` imports.

- [ ] **Step 7: Run tests, then commit**

```bash
pnpm test src/common/
git add apps/api/src/common/ apps/api/src/app.module.ts
git commit -m "feat(api): add common module (exception filter, transform interceptor, decorators)"
```

---

### Task 16-20: Common Module Continuation (Condensed)

> Each of these is one task. Detailed steps follow the same TDD pattern as above (test → fail → implement → pass → commit). Full code samples added incrementally as the executing engineer reaches each task; see references for now.

- **Task 16**: `JwtAuthGuard` (validates JWT, supports `@Public` decorator) + tests
- **Task 17**: `RolesGuard` + `@Roles(...)` decorator (enforces RBAC) + tests
- **Task 18**: `RateLimitGuard` using `@nestjs/throttler` (auth: 5/min, mutations: 60/min, reads: 300/min)
- **Task 19**: Helper utilities: `pagination.dto.ts`, `bilingual.dto.ts` (`{ar, en}`), `cuid.util.ts`, `phone.util.ts` (E.164 normalization)
- **Task 20**: Add `IdempotencyKey` interceptor for safe POST retries (stores key in Redis 24h)

End of Phase B → All foundation infrastructure (Nest, Prisma, Redis, Logging, Health, Common) is in place.

---

## Phase C: Auth Module (Tasks 21-35) — Condensed Outline

The Auth module enables phone OTP, JWT issuance, refresh token rotation, social login, and multi-app context (`X-Client-App`).

| Task | Title | Output |
|------|-------|--------|
| 21 | Add Prisma migration: `OtpChallenge` table | OTP storage |
| 22 | `OtpService` (generate, validate, expire, rate-limit per phone) + tests | Core OTP logic |
| 23 | `SmsAdapter` interface + `MockSmsAdapter` for dev + `UnifonicSmsAdapter` stub | Pluggable SMS |
| 24 | `POST /auth/phone/send-otp` endpoint + DTO + integration test | OTP request flow |
| 25 | `POST /auth/phone/verify-otp` endpoint → creates User on first verify, returns JWT | Login flow |
| 26 | `JwtTokenService` (sign access + refresh, rotate, revoke) + tests | Token management |
| 27 | `RefreshTokenRepository` (Prisma) + RLS-safe queries + tests | Refresh storage |
| 28 | `POST /auth/refresh` endpoint with rotation + integration test | Token refresh |
| 29 | `POST /auth/logout` endpoint (revoke refresh token) + test | Logout flow |
| 30 | `GET /auth/me` + `PATCH /auth/me` (profile) + tests | Self management |
| 31 | `POST /auth/devices` + `DELETE /auth/devices/:id` (FCM/APNs registration) + tests | Push notification setup |
| 32 | Email/password adapter (bcrypt) + `POST /auth/email/login` + tests | Email auth |
| 33 | OAuth adapters: Google, Apple, Facebook (using passport strategies) — stubbed for now | Social login skeleton |
| 34 | E2E tests: full OTP login flow with multiple X-Client-App headers | Multi-app validation |
| 35 | Document Auth module in `apps/api/src/modules/auth/README.md` | Module docs |

Full TDD task detail will be added when phase begins.

---

## Phase D: Tenants Module + RLS + Tenant Resolver (Tasks 36-50) — Condensed Outline

| Task | Title | Output |
|------|-------|--------|
| 36 | Prisma migration: `TenantPlan`, `TenantSubscription`, `TenantInvoice` tables | SaaS billing tables |
| 37 | Seed default tenant plans (Starter/Growth/Pro/Enterprise) | Plan tiers |
| 38 | `TenantsService.findBySlug` with Redis cache (TTL 5min) + tests | Fast tenant lookup |
| 39 | `TenantResolverMiddleware` (extracts subdomain or `X-Tenant-Slug` header → loads tenant → puts in CLS) + tests | Tenant context |
| 40 | `TenantContextGuard` (verifies tenant active + not expired) + tests | Subscription gate |
| 41 | `nestjs-cls` integration to make tenantId available app-wide via AsyncLocalStorage | Request context |
| 42 | Prisma extension: auto-inject `tenantId` into all queries on multi-tenant models | App-layer isolation |
| 43 | RLS Postgres migration: enable RLS + create policies on every multi-tenant table | DB-layer isolation |
| 44 | Test: cross-tenant access attempt returns empty/403 (defense-in-depth verification) | Security guarantee |
| 45 | `POST /saas/signup` (public): creates tenant + first admin user + 30-day trial | Tenant onboarding |
| 46 | `GET /saas/plans` (public): list available plans | Plan discovery |
| 47 | `GET /tenants/me` + `PATCH /tenants/me` (tenant admin manages own tenant) | Self-service config |
| 48 | `GET /admin/tenants` + `PATCH /admin/tenants/:id` (platform super-admin only) | Cross-tenant ops |
| 49 | `TenantUsageService` to track orders/vendors/drivers vs plan limits + tests | Metering |
| 50 | E2E tests: tenant signup → first login → invite second admin → cross-tenant isolation | End-to-end |

---

## Phase E: Geography Module (Tasks 51-60) — Condensed Outline

| Task | Title | Output |
|------|-------|--------|
| 51 | Prisma migration: `City`, `DeliveryZone` (with PostGIS `geometry(Polygon, 4326)`) | Geo tables |
| 52 | `CountriesService` + `GET /geography/countries` (enabled per tenant) + tests | Country API |
| 53 | `CitiesService` + `GET /geography/countries/:code/cities` + tests | City API |
| 54 | `DeliveryZonesService` (CRUD by admin) + tests | Zone management |
| 55 | `POST /admin/zones` + `PUT /admin/zones/:id` (with GeoJSON polygon validation) | Admin zone CRUD |
| 56 | `GET /geography/zones/check?lat=&lng=` (PostGIS `ST_Contains`) + tests | Point-in-zone lookup |
| 57 | Redis cache for zone-check by geohash (TTL 10min) + invalidation hooks | Performance |
| 58 | Seed sample zones for Cairo, Riyadh, Dubai | Demo data |
| 59 | Integration tests: PostGIS polygon containment, edge cases (point on edge, multipolygon) | Geo correctness |
| 60 | Module README + Swagger tags | Docs |

---

## Phase F: Frontend Bootstrap (Tasks 61-80) — Condensed Outline

This phase scaffolds **3 working frontends** (Vue customer-web, Vue admin-web, Flutter customer-mobile) with auth, tenant resolution, basic routing, and a smoke E2E test per app.

### Vue Customer Web (Tasks 61-65)

| Task | Title | Output |
|------|-------|--------|
| 61 | Scaffold `apps/customer-web` with Vite + Vue 3 + TS + Tailwind + Pinia + Vue Router + i18n | Skeleton |
| 62 | API client wrapper (axios + auto JWT injection + tenant header + error normalization) | HTTP layer |
| 63 | `AuthStore` (Pinia) + login screen with phone OTP flow + `useSocket` composable | Auth UX |
| 64 | Layout + route guards + RTL toggle + locale switch | Shell |
| 65 | Playwright E2E: signup → OTP login → see tenant homepage | Smoke test |

### Vue Admin Web (Tasks 66-70)

| Task | Title | Output |
|------|-------|--------|
| 66 | Scaffold `apps/admin-web` with Vite + Vue 3 + TS + PrimeVue 4 + Pinia + Vue Router + i18n | Skeleton |
| 67 | Role-aware layout (super-admin vs tenant-admin shells) | UX shell |
| 68 | Tenant management table (super-admin only) — list, suspend, reactivate | Cross-tenant ops UI |
| 69 | Tenant config screen (tenant-admin: branding, enabled countries, plan) | Self-service |
| 70 | Playwright E2E: super-admin login → see tenants list; tenant-admin login → see own config | Smoke test |

### Flutter Customer Mobile (Tasks 71-75)

| Task | Title | Output |
|------|-------|--------|
| 71 | Scaffold `apps/customer-mobile` Flutter + Riverpod + go_router + dio + retrofit | Skeleton |
| 72 | OpenAPI Flutter client generation script (`scripts/generate-flutter-client.sh`) | Auto-generated client |
| 73 | Auth flow (phone OTP) screens + `AuthRepository` + flutter_secure_storage for tokens | Login UX |
| 74 | Tenant detection (from app config) + theme bootstrap from tenant branding | White-label-ready |
| 75 | Integration test: full login flow on Android emulator | Smoke test |

### CI/CD + Final Verification (Tasks 76-80)

| Task | Title | Output |
|------|-------|--------|
| 76 | Update `.github/workflows/ci.yml` to run all 3 frontend test suites + Flutter analyzer | Full CI |
| 77 | Add `apps/api` E2E test suite using Testcontainers (real Postgres + Redis per run) | Realistic tests |
| 78 | Add `Makefile` targets: `make customer-web`, `make admin-web`, `make customer-mobile`, `make test-all` | DX |
| 79 | Document architecture in `docs/architecture/01-foundation.md` (mirroring spec) | Onboarding doc |
| 80 | **Phase 1 acceptance test**: tenant signup → first vendor admin login → all health checks green → all tests pass | Plan 1 done |

---

## Self-Review Checklist (run after Phase F)

- [ ] Every spec section in `docs/superpowers/specs/2026-04-30-delivary-design.md` Sections 1-7 has at least one task in this plan
- [ ] No `TBD`, `TODO`, or unresolved placeholders in implemented code
- [ ] All exported types from `@delivary/shared-types` are used by both api and at least one frontend
- [ ] RLS policies are enforced and tested (cross-tenant access fails)
- [ ] All HTTP endpoints have Swagger annotations
- [ ] Test coverage ≥ 75% on `apps/api`
- [ ] Health endpoint returns green for all services (db, redis)
- [ ] CI passes on a fresh branch

---

## Execution Handoff

**Plan saved to:** `docs/superpowers/plans/2026-04-30-plan-01-foundation.md`

**Approach options:**

1. **Subagent-Driven (recommended)** — A fresh subagent per task, with code review between tasks. Highest quality, traceable progress, longest elapsed wall-clock time.

2. **Inline Execution** — Parent executes tasks sequentially, with checkpoints for user review every ~5 tasks. Faster but less isolation between tasks.

3. **Hybrid** — Inline for setup/scaffolding (Phase A), subagents for code-heavy phases (B/C/D/E), parent for frontend bootstraps (F).

**Recommendation: Hybrid** — quickest progress on infra setup, careful TDD on backend modules, fast on frontend scaffolds.

After this plan executes, **Plan 02 (Geography + Vendors + Catalog)** is written, then executed, and so on through Plan 10.
