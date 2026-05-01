# Delivary — Multi-Tenant Multi-Category Delivery Platform

> **Design Specification**
> Date: 2026-04-30
> Status: Approved (brainstorming phase complete)
> Author: Ahmed Yousry
> Next Step: Implementation Plan (writing-plans skill)

---

## 1. Executive Summary

**Delivary** is a comprehensive, white-label, multi-tenant SaaS delivery platform serving the Middle East and beyond. It enables companies (tenants) to launch their own branded delivery business with multi-category offerings (food, grocery, pharmacy, parcels, etc.) across multiple countries.

The platform consists of:
- **1 Backend** (Nest.js modular monolith)
- **3 Web Frontends** (Vue 3): customer site, vendor dashboard, admin console
- **3 Mobile Apps** (Flutter): customer, driver/captain, vendor
- **24 Domain Modules** + Multi-Tenant SaaS layer
- **Full real-time** capabilities (WebSocket-based GPS tracking, live order updates, chat)
- **Heavy testing** (unit + integration + E2E across all layers)

---

## 2. Goals & Non-Goals

### Goals
- White-label SaaS that companies can subscribe to
- Multi-tenant isolation with optional dedicated DB for enterprise tenants
- Multi-country (EG, SA, AE first) with multi-currency, multi-language (ar+en)
- Real-time live driver tracking, order status, in-app chat
- All major payment methods (COD, cards, wallets, BNPL, in-app wallet)
- Auto-assignment dispatch with admin override
- Scheduled orders
- Heavy automated test coverage

### Non-Goals (Phase 1)
- Native iOS builds (code ready, build deferred until Mac available)
- ML/AI ranking and recommendations (rules-based first; ML in later phase)
- Microservices architecture (modular monolith first; can split later)
- Data lake/warehouse for analytics (BI tooling on top of Postgres first)

---

## 3. User Personas & Roles

| Persona | Primary Apps | Description |
|---------|-------------|-------------|
| **Customer** | Customer Mobile (Flutter), Customer Web (Vue) | End user placing orders |
| **Driver/Captain** | Driver Mobile (Flutter) | Delivery worker, online/offline, accepts dispatch offers |
| **Vendor Owner** | Vendor Web (Vue), Vendor Mobile (Flutter) | Restaurant/shop owner managing menu, orders, payouts |
| **Vendor Staff** | Vendor Web/Mobile | Limited access (kitchen-only / order-management roles) |
| **Picker** | Driver/Vendor Mobile | Grocery dark-store worker (Phase 2) |
| **Tenant Admin** | Admin Web | Manages a single tenant's vendors, drivers, ops, finance |
| **Tenant Country Admin** | Admin Web | Tenant admin scoped to specific country |
| **Support Agent** | Admin Web | Handles tickets, refunds, chat takeover |
| **Platform Super-Admin** | Admin Web (super mode) | The SaaS owner; manages tenants, billing, cross-tenant analytics |

---

## 4. Tech Stack

### Backend
| Layer | Choice | Rationale |
|-------|--------|-----------|
| Runtime | Node.js 20+ | LTS, mature ecosystem |
| Framework | Nest.js 11 (TypeScript) | Modular, enterprise-grade, matches existing systems |
| ORM | Prisma 6 | Superior DX vs TypeORM (used in newer azadoc, gym) |
| Database | PostgreSQL 16 + PostGIS | Geo support critical for delivery zones, dispatch radius |
| Cache + Queue | Redis 7 + BullMQ | Real-time pub/sub, background jobs |
| Search | MeiliSearch | Light, Arabic-friendly, simpler than ElasticSearch |
| Storage | MinIO (dev) / AWS S3 (prod) | S3-compatible |
| Real-time | Socket.IO + Redis adapter | Multi-instance scaling |
| Validation | class-validator + Zod | Layered validation |
| API Docs | Swagger/OpenAPI 3 | Auto-generated; consumed by mobile clients |
| Auth | Passport JWT | Access + refresh token rotation |
| Logging | Pino (structured) | High-performance |
| Testing | Vitest + Supertest + Testcontainers | Industry standard |

### Frontend Web
| Layer | Choice |
|-------|--------|
| Framework | Vue 3.5 (Composition API) |
| Build | Vite 6 |
| UI | PrimeVue 4 (admin/vendor) + Tailwind CSS (customer) |
| State | Pinia |
| HTTP | axios + TanStack Vue Query |
| Forms | VeeValidate + Zod |
| i18n | vue-i18n (RTL/LTR) |
| Real-time | Socket.IO Client |
| Maps | Google Maps JS API |
| Testing | Vitest + Vue Test Utils + Playwright |

### Frontend Mobile (Flutter)
| Layer | Choice |
|-------|--------|
| Framework | Flutter 3.24+ |
| State | Riverpod 2 |
| HTTP | dio + retrofit (auto-generated from OpenAPI) |
| Real-time | socket_io_client |
| Maps | google_maps_flutter |
| Local DB | drift (SQLite) |
| Secure Storage | flutter_secure_storage |
| Push | firebase_messaging (FCM) |
| Geolocation | geolocator + flutter_background_geolocation (driver only) |
| Testing | flutter_test + mockito + integration_test + golden_toolkit |

### Infrastructure
| Layer | Choice |
|-------|--------|
| Containers | Docker + Docker Compose |
| Reverse Proxy | Caddy (auto-HTTPS) |
| CI/CD | GitHub Actions |
| Monitoring | Pino → Loki, Prometheus + Grafana |
| Errors | Sentry |
| Hosting | Hetzner/DigitalOcean (Phase 1); K8s when needed |

---

## 5. Architecture: Modular Monolith

### High-Level Diagram

```
┌─────────────────────────────────────────────────────┐
│           6 Frontend Apps                           │
│  customer-web, customer-mobile, driver-mobile,       │
│  vendor-mobile, vendor-web, admin-web                │
└──────────────────────────┬──────────────────────────┘
                           ↓
              ┌───────────────────────────┐
              │  Caddy (TLS, reverse      │
              │  proxy, tenant resolver)  │
              └────────────┬──────────────┘
                           ↓
       ┌───────────────────────────────────────┐
       │  Nest.js Modular Monolith              │
       │  ┌─────────────────────────────────┐  │
       │  │  REST API + WebSocket Gateway    │  │
       │  └─────────────────────────────────┘  │
       │  ┌─────────────────────────────────┐  │
       │  │  24 Domain Modules               │  │
       │  └─────────────────────────────────┘  │
       │  Common: filters, guards, pipes        │
       └────┬────────┬─────────┬──────────┬─────┘
            ↓        ↓         ↓          ↓
       PostgreSQL  Redis  MeiliSearch   MinIO/S3
       + PostGIS   +Bull
            ↑                  ↑
            │                  │
       External:          Workers
       PayMob, Tap,       (BullMQ
       Twilio, FCM,        consumers)
       Google Maps
```

### Why Modular Monolith?

- **Speed of development**: Single repo, single deploy, single debug session
- **Atomic transactions**: No distributed transaction complexity
- **Matches existing patterns**: Same approach as elwarsha (proven in production)
- **Lower infra cost**: Single API instance + DB + Redis
- **Future-proof**: Hexagonal/DDD boundaries allow extracting modules to services later

### Boundaries (Hexagonal-Inspired)

Each module has:
- `*.module.ts` — Nest.js module
- `*.controller.ts` — HTTP layer
- `*.service.ts` — domain logic
- `dto/` — input/output DTOs (class-validator)
- `entities/` or `prisma references` — data shape
- `events/` — domain events (emitted via EventEmitter2)
- `*.spec.ts` — unit tests
- `*.integration.spec.ts` — integration tests

Modules communicate via:
- **Direct service injection** (preferred for tight coupling within a domain)
- **Domain events** (EventEmitter2) for loose coupling

---

## 6. Multi-Tenant SaaS Strategy

### Strategy: Shared DB + Row-Level Security (RLS)

All tenants share a single PostgreSQL database. Every multi-tenant table has a `tenant_id` column. Isolation is enforced at three layers:

1. **Application Layer**: Prisma middleware automatically injects `tenant_id` into every query (filter on read, set on create).
2. **Database Layer**: PostgreSQL RLS policies enforce `USING (tenant_id = current_setting('app.tenant_id'))` on every multi-tenant table.
3. **Session Layer**: AsyncLocalStorage carries the tenant context throughout the request.

> **Future**: Enterprise tenants can be migrated to a **dedicated DB** without code changes (same schema). A migration tool is planned for later.

### Tenant Resolution Flow

```
Request → Caddy
         ↓
  Extract subdomain (e.g., "acme") OR X-Tenant-Slug header
         ↓
  TenantResolverMiddleware (Nest.js)
         ↓
  Cache lookup: Redis(tenant:{slug}) → fallback Postgres
         ↓
  TenantContextGuard verifies:
    - status == 'active'
    - subscription not expired
         ↓
  AsyncLocalStorage.run({ tenantId, tenantConfig }, () => next())
         ↓
  All subsequent queries are tenant-scoped automatically
```

### Per-Tenant Configuration

Each tenant has:
- **Branding**: name, logo, colors, favicon, app icon, custom domain
- **Geography**: enabled countries, default country, default language
- **Feature flags**: multi_country, quick_commerce, pharmacy, corporate, custom_mobile_app, api_access, bidding_system
- **Limits** (by plan): max_vendors, max_drivers, max_orders_per_month, max_admin_users
- **Payment gateways**: enabled per country (e.g., EG → PayMob+Fawry, SA → HyperPay+Tap+STC Pay)
- **Commission model**: platform_fee % | flat subscription | hybrid

### Subscription Plans (Initial Tiers)

| Plan | Monthly | Commission | Limits |
|------|---------|------------|--------|
| **Starter** | $99 | 5% | 50 vendors, 100 drivers, 5K orders/mo |
| **Growth** | $299 | 3% | 200 vendors, 500 drivers, 25K orders/mo |
| **Pro** | $799 | 2% | Unlimited, multi-country, sponsored listings |
| **Enterprise** | Custom | Negotiated | Custom domain mobile apps, dedicated DB option, SLA |

### Multi-Level Admin

- **Platform Super-Admin**: SaaS owner — sees ALL tenants
- **Tenant Admin**: Sees ONLY their tenant
- **Country Admin** (within tenant): Scoped to specific country
- **Support Agent**: Per-tenant or platform-wide

---

## 7. Domain Modules (24)

### Module Catalog

| # | Module | Phase | Description |
|---|--------|-------|-------------|
| 1 | **Auth** | 1 | Phone OTP, email, social, JWT (access+refresh), multi-app context |
| 2 | **Tenants** | 1 | Tenant lifecycle, branding, config, RBAC, billing |
| 3 | **Geography** | 1 | Countries, cities, delivery zones (PostGIS polygons) |
| 4 | **Vendors** | 1 | Onboarding, KYC, branches, working hours, halal cert |
| 5 | **Catalog** | 1 | Categories, products, modifiers, photos, availability, bulk import |
| 6 | **Customers** | 1 | Profiles, addresses (GPS+landmark), favorites, preferences |
| 7 | **Cart** | 1 | Cart with modifiers, special instructions, scheduled |
| 8 | **Orders** | 1 | Order lifecycle, state machine, history, cancellation, refunds |
| 9 | **Drivers** | 1 | Onboarding, vehicle, online/offline, shifts, KPIs |
| 10 | **Dispatch** | 1 | Auto-assignment algorithm, retry, override, batching (Phase 2) |
| 11 | **Realtime** | 1 | WebSocket gateway, location streaming, status events, chat |
| 12 | **Payments** | 1 | Multiple gateways (PayMob, Tap, HyperPay), COD, BNPL, async states |
| 13 | **Wallet** | 1 | In-app multi-currency wallet, ledger, refunds |
| 14 | **Promotions** | 1 | Coupons, vouchers, BOGO, free delivery, targeted |
| 15 | **Reviews** | 1 | Multi-axis ratings (food/packaging/restaurant/driver), photos |
| 16 | **Notifications** | 1 | Push (FCM/APNs), SMS, WhatsApp, email, in-app inbox |
| 17 | **Search** | 1 | Full-text via MeiliSearch, autocomplete, trending |
| 18 | **Compliance** | 1 | VAT engine per country, tax invoices, ZATCA, FTA, audit logs |
| 19 | **Analytics** | 2 | Vendor dashboards, driver KPIs, admin BI, ML (Phase 3) |
| 20 | **Support** | 2 | Tickets linked to orders, agent console, chat takeover |
| 21 | **Marketing** | 2 | Banner CMS, push campaigns, A/B testing (Phase 3), sponsored ads (Phase 3) |
| 22 | **Pharmacy** | 2 | Rx upload, pharmacist review queue, OTC vs Rx, age-gate |
| 23 | **QuickCommerce** | 3 | Dark stores, picker role, 15-min SLA, cold chain, substitutions |
| 24 | **Corporate** | 3 | B2B accounts, allowances, monthly invoices, bulk pricing |

> Phasing is recommended; final phasing is determined in the implementation plan.

---

## 8. Data Model

Approximately **75 entities** organized in 14 groups. Highlights below; the full schema is produced in the implementation phase via Prisma.

### Tenancy Core (6 entities)
`Tenant, TenantPlan, TenantSubscription, TenantInvoice, TenantUsage, TenantBranding`

### Geography (4)
`Country, City, DeliveryZone (PostGIS), Currency`

### Identity (8)
`User, Customer, DriverProfile, VendorStaff, AdminUser, RefreshToken, DeviceToken, LoginAttempt`

### Vendors & Catalog (12)
`Vendor, VendorBranch, VendorWorkingHours, VendorDocument, VendorPayout, Category, Product, ProductVariant, ModifierGroup, Modifier, ProductImage, ProductAvailability`

### Cart & Orders (8)
`Cart, CartItem, Order, OrderItem, OrderStatusHistory, OrderModifier, ProofOfDelivery, CancellationReason`

### Drivers & Dispatch (9)
`DriverProfile, DriverDocument, DriverVehicle, DriverShift, DriverEarnings, DriverCashFloat, DriverPayout, DispatchOffer, DispatchAssignment`

### Real-Time (4)
`DriverLocationTrace (time-series), ChatThread, ChatMessage, NumberMaskingSession`

### Payments & Wallet (8)
`Payment, PaymentMethod, WalletAccount, WalletTransaction, Refund, GatewayWebhook, IdempotencyKey, BNPLApplication`

### Promotions (6)
`Promotion, PromotionRedemption, LoyaltyPoints, LoyaltyTransaction, CustomerSubscription, Referral`

### Reviews (2)
`Review, ReviewReply`

### Notifications (3)
`NotificationTemplate, NotificationLog, NotificationPreference`

### Compliance (4)
`TaxRule, TaxInvoice, AuditLog, RegulatoryReport`

### Optional Modules (~10)
`Ticket, TicketMessage, Banner, Campaign, Prescription, PrescriptionReview, DarkStore, Picker, CorporateAccount, EmployeeAllowance, AnythingDeliveryRequest, Bid (Mrsool style — Phase 3+)`

### Critical Conventions

- Every multi-tenant table has `tenant_id` (NOT NULL, indexed)
- Soft deletes via `deleted_at TIMESTAMP NULL`
- Audit columns: `created_at, updated_at, created_by_user_id, updated_by_user_id`
- Bilingual fields stored as JSON: `{ "ar": "...", "en": "..." }`
- Money stored as `BIGINT` in smallest unit (cents/halalas) to avoid float errors
- IDs are CUID2 (sortable, URL-safe)
- PostGIS columns for `location` (Point) and `polygon` (delivery zones)

---

## 9. API Design

### Conventions
- Base: `https://api.delivary.com/api/v1` or `https://{tenant}.delivary.com/api/v1`
- JWT in `Authorization: Bearer ...`
- `X-Client-App` header identifies which frontend
- `X-Idempotency-Key` for safe retries on POST/PUT
- Standard response envelope: `{ data, meta }` or `{ error: { code, message, details } }`
- i18n error messages via `Accept-Language`

### Endpoint Groups (~180 total)

| Group | Prefix | Count |
|-------|--------|-------|
| Auth | `/auth` | ~12 |
| Tenants & SaaS | `/tenants`, `/saas` | ~10 |
| Geography | `/geography` | ~5 |
| Vendors | `/vendors`, `/vendor` | ~15 |
| Catalog | `/catalog`, `/vendor/me/products` | ~12 |
| Cart & Orders | `/cart`, `/orders` | ~15 |
| Drivers | `/driver` | ~12 |
| Payments & Wallet | `/payments`, `/wallet` | ~10 |
| Promotions | `/promotions`, `/loyalty`, `/subscriptions` | ~10 |
| Reviews | `/reviews` | ~6 |
| Notifications | `/notifications` | ~5 |
| Search | `/search` | ~4 |
| Support | `/support` | ~6 |
| Admin | `/admin` | ~25 |
| Webhooks | `/webhooks` | ~8 |

### Versioning
- `/api/v1/...` current
- Breaking changes → `/api/v2/...` with 6-month overlap and `Sunset` headers

---

## 10. Real-Time Architecture

### Stack
- **Socket.IO** (`@WebSocketGateway` in Nest.js)
- **Redis Adapter** for multi-instance broadcast
- JWT in handshake, multi-room model

### Rooms (per connection)
- `customer:{user_id}` — personal events
- `driver:{driver_id}` — dispatch offers, location commands
- `vendor_branch:{branch_id}` — new orders for that branch
- `tenant:{tenant_id}:admin` — admin events
- `order:{order_id}` — anyone subscribed to track this order

### Server → Client Events
- `order:status_changed`
- `order:driver_assigned`
- `order:rating_request`
- `driver:location` (high-freq, 3-5s while order in-transit)
- `driver:offer` (new dispatch offer with 30s countdown)
- `driver:offer_cancelled`
- `vendor:new_order`
- `vendor:order_cancelled`
- `chat:message`
- `chat:typing`
- `tenant:announcement`
- `session:revoked`

### Client → Server Events
- `driver:location` (heartbeat, throttled 3s)
- `driver:offer_response` (accept/reject)
- `chat:send`
- `chat:typing`
- `order:subscribe` / `order:unsubscribe`

### Driver Location Pipeline
```
Driver app GPS → throttle 3s → WebSocket
  → Validate (auth, sanity)
  → Update Postgres driver.current_location
  → Set Redis driver:{id}:location (TTL 30s)
  → Append to DriverLocationTrace (partitioned by date)
  → Broadcast via Redis Pub/Sub to subscribed customers
```

### Optimization
- Throttle GPS to 3s; only emit if moved >10m
- Driver app uses smart sampling (lower freq when stationary)
- Customers see driver location only after assignment, until delivered
- Buffer locally during network drops; batch send on reconnect

---

## 11. Background Jobs (BullMQ)

| Queue | Concurrency | Purpose |
|-------|-------------|---------|
| `dispatch:assign` | 50 | Match driver to order |
| `dispatch:retry` | 50 | Re-offer if rejected/expired |
| `notifications:send` | 100 | FCM/APNs/SMS/WhatsApp/Email |
| `order:auto-cancel` | 10 (delayed 15m) | Cancel if vendor doesn't accept |
| `payment:reconcile` | 5 | Match gateway webhooks to orders |
| `analytics:event` | 20 | Stream events for analytics |
| `reports:generate` | 2 | PDF reports |
| `audit:archive` | 1 (daily cron) | Archive old logs |
| `driver:payout` | weekly cron | IBAN bulk transfers |
| `vendor:payout` | weekly cron | Vendor settlement |
| `subscription:billing` | daily cron | Tenant + customer subscriptions |
| `tenant:usage:meter` | hourly cron | Meter API/order usage |
| `fx:rates:update` | hourly cron | Update FX rates |
| `search:reindex` | nightly cron | MeiliSearch full reindex |

---

## 12. Caching Strategy (Redis)

| Key Pattern | TTL | Notes |
|-------------|-----|-------|
| `tenant:{slug}` | 5m | Tenant resolution; invalidate on update |
| `vendor:{id}` | 1m | Vendor detail |
| `vendor:{id}:menu` | 60s | Menu (invalidate on product change) |
| `zone:check:{geohash}` | 10m | Zone lookup by location |
| `driver:{id}:location` | 30s | Latest location |
| `dispatch:nearby:{geohash}` | 5s | Nearby drivers list (recomputed often) |
| `search:trending:{country}` | 30m | Trending searches |
| `user:{id}:cart` | 24h | Active cart shadow |
| `rate-limit:{ip}:{endpoint}` | 60s | Rate limiting |

---

## 13. Frontend Architecture

### Vue Web Apps (3)

Each app uses the same shared structure (`src/api`, `src/stores`, `src/composables`, `src/views`, `src/components`, `src/locales`, `src/router`). UI library and styling differ:

| App | UI Library | Notes |
|-----|-----------|-------|
| `customer-web` | Tailwind + custom | Mobile-responsive PWA, location, clean visual |
| `vendor-web` | PrimeVue 4 | Sound alerts, kitchen display mode |
| `admin-web` | PrimeVue 4 + Charts | Live ops dashboard, fleet map, BI; serves both Tenant Admin and Platform Super-Admin via role-based UI |

### Flutter Mobile Apps (3)

Each app uses **feature-first** organization (`lib/features/{feature}/data/domain/presentation/`), with shared `lib/core/` for API, socket, storage, i18n, theme, router.

| App | Special Features |
|-----|------------------|
| `customer-mobile` | Browse, order, track, chat, wallet, address pin |
| `driver-mobile` | Background GPS (`flutter_background_geolocation`), wake-lock, navigation deep-link, offer accept UI, cash float, earnings |
| `vendor-mobile` | Sound alerts, order accept/reject, KDS-style UI, pause toggle |

### Shared Packages (`packages/`)
- `shared-types` — TypeScript DTOs/enums (Vue ↔ API)
- `design-tokens` — colors, spacing, typography (per-tenant theming hook)
- `ui-vue` — reusable Vue components
- `api-client-flutter` — auto-generated Flutter HTTP client from OpenAPI

---

## 14. Testing Strategy

### Pyramid

```
         ┌──────────────┐
         │  E2E (10%)   │  Critical user journeys
         └──────────────┘
       ┌──────────────────┐
       │ Integration(30%) │  Module + DB + Redis
       └──────────────────┘
     ┌──────────────────────┐
     │   Unit (60%)          │  Logic, validators, utils
     └──────────────────────┘
```

### Backend Coverage Targets
- Unit: **80% line, 75% branch**
- Integration: critical flows
- E2E: every user journey

### Critical Tests
- **Pricing** (delivery fee, VAT, surge, discount stacking)
- **Modifier validation** (min/max, required)
- **Order state machine** (legal transitions only)
- **Discount stacking rules** (one promo + free delivery, etc.)
- **Driver dispatch scoring** (correctness + edge cases)
- **COD reconciliation** (cash float math)
- **Multi-tenant isolation** (tenant A cannot read tenant B)
- **RLS enforcement** (DB-level guarantee)
- **Payment webhook idempotency**
- **Concurrent order race conditions**

### Frontend Tests
- **Vue**: Vitest + Vue Test Utils (unit), msw (integration), Playwright (E2E + visual + a11y)
- **Flutter**: flutter_test (unit + widget), integration_test (E2E), golden_toolkit (visual)

### Infrastructure
- **Testcontainers** for backend (real PG + Redis + MinIO + Meilisearch per suite)
- **CI**: every PR runs full suite, parallelized
- Failed tests block merge
- Mutation testing (Stryker) quarterly on critical modules

---

## 15. Deployment

### Local Dev
- One-command setup: `make install && make infra-up && make seed`
- Per-app dev servers: `make api-dev`, `make customer-web`, etc.
- Run all tests: `make test`

### Environments

| Env | Infra | Purpose |
|-----|-------|---------|
| **Local** | Docker Compose | Per developer |
| **Staging** | Single VPS (4 vCPU, 8GB) | Internal testing, auto-deploy on `develop` |
| **Production** | Bigger VPS (8 vCPU, 16GB) → K8s later | Manual deploy on `main`, blue-green |

### Mobile Distribution
- **Android**: GitHub Actions builds APK → Firebase App Distribution → Google Play
- **iOS**: Code ready; build deferred (requires Mac + Apple Developer Account)

### Backups & DR
- PostgreSQL: hourly snapshot + WAL archive (7-day PITR)
- MinIO/S3: cross-region replication
- Redis: not backed up (cache only)
- RTO 1h, RPO 1h (documented runbook)

---

## 16. Monitoring & Observability

| Layer | Tool |
|-------|------|
| Logs | Pino (JSON) → Grafana Loki |
| Metrics | Prometheus → Grafana |
| Errors | Sentry (web + mobile + backend) |
| Uptime | UptimeRobot or BetterStack |
| Tracing (Phase 2) | OpenTelemetry → Jaeger |

### Alerting Rules (Phase 1)
- API error rate > 1% → critical
- API latency p95 > 500ms → warning
- DB connections > 80% → warning
- Queue depth > 1000 → warning
- Driver dispatch failure rate > 5% → critical
- Payment failure rate > 2% → critical
- Disk usage > 85% → warning

---

## 17. Security & Compliance

### Authentication & Authorization
- JWT access (15m) + refresh (30d, rotated)
- bcrypt password hashing (12 rounds)
- Multi-app context via `X-Client-App` header
- RBAC: per-role + per-tenant scope
- 2FA option for tenant admins (TOTP)

### Data Protection
- HTTPS everywhere (Caddy auto-TLS)
- PII encryption at app layer: AES-256-GCM for phone, email, national_id, IBAN
- Cards never stored — tokenized at gateway
- PCI-DSS scope minimized to gateway iframes/SDKs
- File uploads: virus scan, MIME validation, S3 isolated buckets

### Compliance
- VAT engines per country (EG 14%, SA 15%, AE 5%)
- ZATCA Phase 2 e-invoicing (KSA mandatory)
- UAE FTA e-invoicing (mandatory July 2026)
- GDPR-compatible data subject access (export + delete)
- Saudi PDPL, UAE Data Protection Law alignment
- Audit log immutability (append-only, partitioned by month)

### Rate Limiting
- Auth (login/OTP): 5 req/min per IP
- Mutations (POST): 60 req/min per user
- Reads (GET): 300 req/min per user
- WebSocket: server-side throttle 3s on driver location

---

## 18. Phasing (Recommended)

> Final phasing decided in the implementation plan; this is a working hypothesis.

### Phase 1: MVP Core (~6-8 months)
Modules 1-18 (excluding pharmacy specifics, quick-commerce, corporate)
- Multi-tenant SaaS foundation
- Vendor (restaurant + grocery basic)
- Customer + Driver apps
- Real-time tracking
- Auto-assignment dispatch
- COD + Cards + Wallet
- Promotions, reviews, notifications
- Multi-country (start with 1 country active)
- Vue web + Flutter Android
- All testing infrastructure

### Phase 2: Expansion (~3-4 months)
- Pharmacy (Module 22)
- Quick-Commerce / Dark Stores (Module 23)
- Subscriptions (delivary Pro)
- Sponsored listings & ad server
- Marketing campaigns + segmentation
- Multi-stop & DoubleDash
- Number masking
- iOS builds (when Mac available)

### Phase 3: Scale (~3-4 months)
- Mrsool-style "Anything delivery" + bidding
- ML ranking & recommendations
- ETA prediction model
- A/B testing platform
- Corporate accounts (B2B)
- Cloud kitchen integration
- Influencer/affiliate program

---

## 19. Risks & Mitigations

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Multi-tenant data leak | Low | Critical | Triple-layer isolation (App + Prisma middleware + DB RLS); test cross-tenant access |
| Real-time scaling issues | Medium | High | Redis adapter; throttling; load testing early |
| Payment gateway integration delays | Medium | High | Start with PayMob; design abstract gateway adapter; test sandbox first |
| Driver app battery drain | High | Medium | Smart GPS sampling; background fetch budgets; user-visible battery saver mode |
| iOS deployment delay | High | Medium | Code on parity; defer build; cloud build (Codemagic) as backup |
| Compliance gaps (ZATCA, FTA) | Medium | High | Start with internal invoice; integrate ZATCA Phase 2 in Phase 2; consult tax advisor |
| Vendor onboarding friction | Medium | Medium | Self-serve flow; doc upload + admin queue; clear status page |
| Driver supply gap at launch | High | High | Owner-side: aggressive recruitment; Tech-side: support for fleet partners (future) |
| Test maintenance overhead | Medium | Medium | Test factories, helpers; CI parallelization; flaky-test quarantine |
| Modular monolith → migration to microservices later | Low | Medium | Hexagonal boundaries; domain events; document module dependencies |

---

## 20. Open Questions (Resolved Before Implementation)

These will be addressed during implementation planning:

1. **Initial tenant**: Will Ahmed be the first tenant (a "self" tenant for own delivery business) or strictly SaaS-only from day one?
2. **First country to go live**: EG, SA, or AE?
3. **Domain name**: `delivary.com` or other? Will need DNS for tenant subdomains.
4. **Mobile app branding**: Single Delivary-branded app initially, or per-tenant white-label apps from day one (Enterprise feature)?
5. **Initial payment gateway**: PayMob first (Egypt) or HyperPay (Saudi)? Affects priority of country-specific tax rules.
6. **Driver supply model**: Will tenant own the drivers, or will there be a shared driver pool across tenants in the same city?
7. **Customer Privacy**: Will customer's location/order history be fully isolated per tenant, or does the platform retain a global customer view (with consent)?

---

## 21. Architecture Decision Records (ADRs) — to be filed

The following ADRs should be created in `docs/adr/` during implementation:

- ADR-001: Modular Monolith over Microservices
- ADR-002: Prisma over TypeORM
- ADR-003: Shared DB + RLS for Multi-Tenancy
- ADR-004: Socket.IO over native WebSocket
- ADR-005: MeiliSearch over ElasticSearch
- ADR-006: Vue.js for Web + Flutter for Mobile (parallel codebases)
- ADR-007: Riverpod over Bloc for Flutter state
- ADR-008: PrimeVue for admin/vendor + Tailwind for customer
- ADR-009: PostgreSQL + PostGIS over MongoDB
- ADR-010: BullMQ over RabbitMQ/Kafka

---

## 22. Glossary

- **Tenant**: A customer of the SaaS platform (a delivery company)
- **Vendor**: A merchant on a tenant's marketplace (restaurant, grocery, pharmacy)
- **Branch**: A physical location of a vendor
- **Customer**: An end user placing orders
- **Driver/Captain**: A delivery worker
- **Order**: A purchase from a vendor by a customer
- **Dispatch**: The process of assigning a driver to an order
- **COD**: Cash on Delivery
- **MOV**: Minimum Order Value
- **AOV**: Average Order Value
- **GMV**: Gross Merchandise Value
- **VAT**: Value Added Tax
- **PII**: Personally Identifiable Information
- **RLS**: Row-Level Security (PostgreSQL feature)
- **SLA**: Service Level Agreement
- **PWA**: Progressive Web App
- **ZATCA**: Zakat, Tax and Customs Authority (KSA)
- **FTA**: Federal Tax Authority (UAE)

---

## 23. References

- Talabat platform research (2026-04-30)
- Uber Eats + DoorDash platform research (2026-04-30)
- Mrsool, HungerStation, Careem, Jahez research (2026-04-30)
- Existing systems analyzed: elwarsha, azadoc, gym, medicin, booking
- Reference doc: `/home/ayousry/Desktop/db_manager/systems/elwarsha/خطة_تنفيذ_الباك_اند_NestJS_MySQL.md`
- Reference doc: `/home/ayousry/Desktop/db_manager/systems/elwarsha/خطة_تنفيذ_الفرونت_اند_Vue_PrimeVue.md`

---

## Approval

**Brainstorming Phase**: Approved by user (Ahmed Yousry) on 2026-04-30.

**Next Step**: Invoke `superpowers:writing-plans` to produce a phased, dependency-ordered implementation plan with TDD-driven tasks.
