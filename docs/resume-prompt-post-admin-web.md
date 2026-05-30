# Resume Prompt — Post-admin-web: full-data QA + remaining redesign phases

> Paste everything **below the line** into a fresh Claude Code session. Technical English with
> Arabic notes. Anti-hallucination: **the code is the source of truth — curl the real endpoint /
> read the real file before asserting anything.** Continues from the admin-web completion documented
> in `docs/qa-report-2026-05-30.md` (the `2026-05-30 (cont.)` section) and commits `6f5cee5`, `f0809fd`.

---

## STATE — what is DONE (2026-05-30)

The Delivary redesign (brand `#FF5E1F`, design-tokens = source of truth) is implemented across all web
surfaces; **admin-web is now contract-complete + dark mode + visually QA'd**.

- **admin-web (Cairo Carbon, Vue 3 + PrimeVue) — COMPLETE.**
  - A 12-module contract audit found the API layer was phantom-wired (like vendor-web had been). All
    views now consume the **real** backend contract; every view loads with **zero 4xx + zero console
    errors** in light/dark/RTL (Playwright-verified, screenshots `docs/design/screenshots/qa2-*.png`).
  - **Backend gaps closed** (commit `6f5cee5`): `RolesGuard` now has a **`PLATFORM_SUPER_ADMIN`
    god-bypass** (it was 403'ing the super-admin console on corporate/orders-detail/pharmacy-detail/
    tickets-escalate); new `GET /orders/admin/:id` + admin order list/detail **enriched with nested
    customer/vendor/driver names** (driver resolved via `driverProfile` — `Order` has NO driver
    relation) + optional `search` param; drivers `user`/full vehicle+doc includes; corporate
    `_count`+department; pharmacy customer/vendor includes; new `GET /admin/zones` flat all-zones list.
  - **Frontend** (commit `f0809fd`): tenants (`.items`, flat `tenants/me`, PATCH `branding/config`),
    orders (admin path, nested names, `item.nameEn`, `history.toStatus`, cancel via `PATCH /status`),
    pharmacy (per-order controlled-report flatten), vendors (`avgRating`/`totalRatings`,
    `addressEn`/`latitude`/`isDefault`), geography/banners/cosmetics. **Dark mode**:
    `composables/useTheme.ts` + topbar toggle + no-FOUC `<script>` in `index.html`.
- **customer-web (Saffron Table) — restyle DONE** (phases 1–3); **authed full-data QA still pending.**
- **vendor-web (Cairo Carbon) — DONE** (real-API rewire + dark mode + Tailwind pipeline fix).
- **Branch:** `redesign/saffron-customer-web-phase3` — **NOT merged to main** (now ~10 commits).

## ⚠️ Loose ends to clean up FIRST
1. **Two files are still uncommitted** (intentionally left from prior phases): `apps/vendor-web/src/App.tsx`
   and `packages/design-tokens/src/colors.ts`. Decide: commit them (which phase?) or revert. `git diff`
   them — do NOT blindly commit.
2. **Verification gap:** admin-web orders/corporate/drivers **enrichment is compile-verified + returns
   `200`-empty only** (demo tenant has 0 orders/drivers/corporate). Never seen populated. → Phase 1 below.

## NEXT PHASE — recommended order

### Phase 1 (HIGH) — Seed demo data → populated full-data QA
- **Seed ~1–2 orders** for the demo tenant against vendor `shawarma-house` (4 products, customer
  `cmomfezf2…`). The `Order` needs FKs (userId, vendorId, branchId, addressId), `OrderItem[]`, and
  `OrderStatusHistory[]` — read `apps/api/prisma/schema.prisma` + `prisma/seed.ts` first; seed via a
  standalone Prisma script (pattern below) or extend the seed idempotently. **Do NOT re-run the full
  seed** (it has non-idempotent `create`s for vendor/products → duplicates).
- Then re-run the admin-web visual QA (recipe below) and **confirm the enrichment renders populated**:
  orders list customer/vendor columns, order detail customer/vendor/driver cards, corporate `_count`.
- **customer-web authed QA**: seed a `CUSTOMER` (or use the existing one), log in, verify Home/Orders/
  Cart/Profile with real data in light/dark/RTL. (Customer login DTO requires a valid email format.)

### Phase 2 (MED) — Flutter Phase 5
- Generate Flutter `ThemeData` from `packages/design-tokens` (brand `#FF5E1F`, Cairo/IBM fonts, Saffron
  surfaces). `apps/mobile`. See `docs/superpowers/plans/2026-05-26-flutter-customer-app.md`.

### Phase 3 (MED) — Phase 6 polish
- Real logo + illustrations, motion, **WCAG AA contrast audit** across all surfaces.

### Phase 4 (when QA all green) — prepare the redesign branch for merge to `main`.

## ⚠️ CRITICAL OPS KNOWLEDGE (hard-won — do not relearn)
1. **NEVER `pnpm install`/`pnpm add`** — destructive reinstall that purges the root `.pnpm` store and
   breaks every app. To record a dep: `pnpm install --lockfile-only` (online, never touches
   node_modules) + manually symlink from `node_modules/.pnpm/<pkg@ver>` into the app's node_modules.
   Recovery if broken: `pnpm install --no-frozen-lockfile` then `cd apps/api && node_modules/.bin/prisma generate`.
2. **API runs `node dist/main.js` — NOT watch mode.** Backend `.ts` edits are dormant until you
   `cd apps/api && pnpm build` (`nest build` — exits 1 on the ~24 known errors but **emits dist** + the
   process keeps the old code in memory) **then restart**: `kill <PID>` (SIGTERM is ignored → use
   `kill -9`), confirm `:3000` free, relaunch `node dist/main.js` (background), poll
   `curl --retry … /api/v1/health`.
3. **`auth` throttle = 5 req / 60s** (`apps/api/src/common/throttle/throttle.config.ts`). `/auth/me`
   fires on every full page load (App.vue + router guard), so rapid full-reload QA trips a **429**
   (which logs the session out). Mitigate: set **`THROTTLER_DISABLED=1`** in the API env for burst QA,
   OR navigate within the SPA (recipe below) so `/auth/me` only fires once.
4. **API `tsc` is RED but RUNS** (38 errors via `tsconfig.json` incl. tests / 24 via `nest build`, ALL
   pre-existing in `payments`/`quick-commerce`/`test`). Baseline at `/tmp/delivary-api-tsc-baseline.txt`
   if still present — your changes must add **zero** new errors. Frontend builds must be fully GREEN.
5. **Global `ValidationPipe` `forbidNonWhitelisted`**: a query/body param the DTO doesn't declare → **400**
   "property X should not exist". Match the real DTO exactly.
6. **Kill servers by specific PID** (never broad `pkill`). **Foreground `sleep` is blocked** — wait via
   `curl --retry`/background `sleep`. **Do NOT reintroduce the admin/vendor double-prefix** (baseURL
   `''` + paths start `/api/v1/…`).

## AUTH / TOKENS (verified 2026-05-30)
- **Seeded `PLATFORM_SUPER_ADMIN`**: `admin@demo` / `Admin123!`, id `cmprmnucj00014ytnrlmv3nek` (created
  via idempotent `prisma.user.upsert` — UI login needs a valid-email format, so `@demo` fails `@IsEmail`;
  fine for token use). **Mint a JWT** (JwtStrategy trusts payload role, no DB re-fetch) — `sub` must be a
  real user id so `/auth/me` 200s:
  ```bash
  cd apps/api && export NODE_PATH="$PWD/node_modules" \
    DATABASE_URL=$(grep -E '^DATABASE_URL=' .env | sed 's/^DATABASE_URL=//' | tr -d '"')
  SECRET=$(grep -E '^JWT_ACCESS_SECRET=' .env | sed 's/^JWT_ACCESS_SECRET=//' | tr -d '"'"'"'')
  b64(){ openssl base64 -e -A | tr '+/' '-_' | tr -d '='; }
  H=$(printf '%s' '{"alg":"HS256","typ":"JWT"}'|b64); I=$(date +%s); E=$((I+21600))
  P=$(printf '{"sub":"cmprmnucj00014ytnrlmv3nek","tenantId":"cmom7x4ex00034yas4mad5zlp","role":"PLATFORM_SUPER_ADMIN","clientApp":"admin-web","iat":%s,"exp":%s}' $I $E|b64)
  S=$(printf '%s' "$H.$P"|openssl dgst -sha256 -hmac "$SECRET" -binary|b64); echo "$H.$P.$S"
  ```
- **Standalone Prisma script** (for seeding orders / users — `@prisma/client` + `bcryptjs` only resolve
  with `NODE_PATH=apps/api/node_modules` and `DATABASE_URL` exported, as above; put the `.cjs` ANYWHERE and
  `node it`).

## PLAYWRIGHT QA RECIPE (admin-web :3100)
1. `browser_resize` 1440×900 → `browser_navigate http://localhost:3100/login`.
2. Inject session via `browser_evaluate` into `localStorage`: `delivary-access-token`,
   `delivary-refresh-token` (both = the minted token), `delivary-tenant-slug` = `'demo'`,
   `delivary-locale` = `'en'`. Then `browser_navigate /` (one full load → `auth.init()` populates user).
3. **Navigate within the SPA** (avoids `/auth/me` 429) via the Vue router:
   `document.querySelector('#app').__vue_app__.config.globalProperties.$router.push('/<route>')`.
   Routes: `/ /tenants /orders /vendors /drivers /customers /corporate /promotions /campaigns /banners
   /tickets /pharmacy /tenant-config /zones`; detail e.g. `/vendors/<id>`.
4. Per view: `browser_network_requests` (filter `/api/`, confirm no 4xx), `browser_console_messages`
   (level error → 0), `browser_take_screenshot`, then **Read the PNG** (a 200 ≠ correct render).
5. Dark mode: click `button[aria-label="Dark mode"]` (topbar) → `.dark-mode` on `<html>` +
   `localStorage['delivary-theme']='dark'`; reload to confirm no-FOUC. RTL: click the `عر` locale button.

## ENVIRONMENT (verified 2026-05-30)
- Docker up (healthy): postgres `:25432` (`delivary`/`delivary_dev_pass`, DB `delivary`, migrated+seeded),
  redis `:26379`, minio `:29000`, meili `:27700`.
- Ports: API `:3000`, customer `:3200`, admin `:3100`, vendor `:3402`. Global API prefix `api/v1`.
- IDs: demo tenant `demo` → `cmom7x4ex00034yas4mad5zlp`; super-admin `cmprmnucj00014ytnrlmv3nek`;
  vendor-owner `cmprd6s7d000n4yxelbltuinz` (`owner@shawarma-house.demo` / `VendorOwner123!`);
  vendor `shawarma-house` → `cmow32vl7000n4yxst4gn3ovf` (4 products, **0 orders** → seed an order for
  non-empty visuals). Carbon dark surfaces: canvas `#0E1115`/surface `#171B21`/ink `#EDF0F4`.
- Build/run:
  ```bash
  pnpm --filter @delivary/admin-web build         # vue-tsc --noEmit && vite build — must be GREEN
  cd apps/admin-web && node_modules/.bin/vite --port 3100 --strictPort &
  cd apps/api && pnpm build && node dist/main.js & # after backend edits (RED-but-emits)
  ```

## DEFINITION OF DONE (this resume)
- Demo order(s) seeded; admin-web orders/corporate/drivers enrichment seen **populated** (screenshots).
- customer-web authed screens QA'd with real data (light/dark/RTL).
- Loose-end files (`vendor-web/App.tsx`, `design-tokens/colors.ts`) resolved.
- Every touched app builds GREEN; no `pnpm install` run; fixes root-caused + re-verified.

## REFERENCES
- QA report (full audit + fixes + live verification): `docs/qa-report-2026-05-30.md`
- admin-web completion commits: `6f5cee5` (api), `f0809fd` (admin-web + docs)
- Prior admin-web spec: `docs/resume-prompt-admin-web-completion.md`
- Backend controllers/DTOs: `apps/api/src/modules/**` · RolesGuard `apps/api/src/common/guards/roles.guard.ts`
  · throttle `apps/api/src/common/throttle/throttle.config.ts` · ValidationPipe `apps/api/src/main.ts`
- Design tokens / Carbon surfaces: `packages/design-tokens/src/colors.ts`
- Branch: `redesign/saffron-customer-web-phase3` (NOT merged to main).
