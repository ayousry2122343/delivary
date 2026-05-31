# Resume Prompt — Execute the launch critical path (P0 → MLP)

> الصق كل اللي **تحت الخط** في جلسة Claude Code جديدة. إنجليزي تقني + ملاحظات عربية.
> Anti-hallucination: **الكود مصدر الحقيقة — شغّل الأمر / اقرأ الملف قبل أي ادعاء.**
> الخريطة الكاملة المتحقَّقة: `docs/LAUNCH-ROADMAP.md` (code-verified 2026-05-31, audit بـ15 agent).

---

## WHERE WE ARE (verified 2026-05-31)

The Saffron/Carbon UI redesign + mobile en/ar l10n are **DONE and merged to `main`** (merge `782c08b`).
Working tree clean. **No git remote exists** — `main` is local only. **`gh` is NOT installed.**

A code-level launch audit produced `docs/LAUNCH-ROADMAP.md`: **14 items remain** (item #9 vendor-portal
is ~90% done/merged). True readiness ~**55% MLP / ~42% full**. The single highest-value, cheapest entry
point is **Item 1 (fix tsc → green CI)**, which unblocks everything else.

## CRITICAL OPS KNOWLEDGE (hard-won — do not relearn)

- **NEVER run `pnpm install` / `pnpm add`** (any form) — it PURGES the root `.pnpm` store and breaks every
  app + the API. To record a dep: `pnpm install --lockfile-only` (online, never touches node_modules) +
  manually symlink from `node_modules/.pnpm/<pkg@ver>/node_modules/<pkg>` into the app. If a real install
  is truly needed, STOP and ask the human. Recovery if broken: `pnpm install --no-frozen-lockfile` then
  `cd apps/api && node_modules/.bin/prisma generate`.
- **API build is RED but RUNS** — `tsc -p tsconfig.build.json` emits despite type errors. So the API can
  boot today; the CI **type-check gate** (`.github/workflows/ci.yml:39` → `pnpm --filter @delivary/api run
  type-check` = `tsc --noEmit`) is what's RED.
- **Frontend builds must be fully GREEN.** After any FE build, assert no `.js`/`.jsx` leaked into
  `apps/*/src` (`find apps/*/src \( -name '*.js' -o -name '*.jsx' \) ! -name '*.config.js'` → empty).
- Kill servers by specific PID, never broad `pkill`. Foreground `sleep` is blocked — poll with `curl --retry`.
- Docker stack (dev): postgres `:25432` (`delivary`/`delivary_dev_pass`, DB `delivary`), redis `:26379`,
  minio `:29000`, meili `:27700`. API prefix `api/v1`. Demo: super-admin `admin@demo`/`Admin123!`;
  vendor owner `owner@shawarma-house.demo`/`VendorOwner123!`.

## STACK

monorepo (pnpm). `apps/api` = NestJS 11 + Prisma 6 + Postgres/PostGIS + Redis + Vitest (62 e2e + 34 unit).
`apps/customer-web` + `apps/vendor-web` = React 19 + Vite + Tailwind 4. `apps/admin-web` = Vue 3 + PrimeVue.
`apps/mobile/apps/customer` = Flutter (Melos). Work with TDD; verify build/typecheck before claiming done.

---

# TASK — do the items IN ORDER. Stop after each for review.

## ITEM 1 — Fix the 38 TS errors → green CI  (effort: days · 🔴 launch-critical · START HERE)

**Verified state (re-confirm first):** `cd apps/api && npx tsc --noEmit 2>&1 | grep -c "error TS"` = **38**.
Distribution (verified 2026-05-31):
- **src (24):** `payments/dto/paymob.dto.ts` (9: TS6133 unused `IsOptional` import + 8× TS2564 no-initializer
  props) · `payments/gateways/paymob-gateway.adapter.ts` (7: TS6133 + 6× TS18046 `unknown` response data) ·
  `payments/gateways/fawry-gateway.adapter.ts` (5: TS2339/TS18046) · `quick-commerce/dto/inventory.dto.ts` (2)
  · `quick-commerce/services/express-config.service.ts` (1 TS6138).
- **test (14):** mostly TS6133 unused vars across `adversarial/race-conditions`(3), `support-chat`(2),
  `corporate-members`(2), `qc-express-sla`(1), `qc-express-config`(1), `corporate-accounts`(1), `campaigns`(1),
  `audit/auth-boundaries`(1), `adversarial/cross-tenant`(1), **+ 1 REAL type bug**
  `test/audit/untested-endpoints.e2e-spec.ts:480` TS2339 `deletedAt` not on `Vehicle` (decide: add soft-delete
  field to schema, or fix the test).

**Approach:**
1. Trivial first: delete/underscore-prefix the unused vars in test/* + the unused imports in src DTOs.
2. `paymob.dto.ts` 8× TS2564 — add `!` definite-assignment or defaults (it's a DTO; `!` is fine).
3. **Substantive (do carefully — live payment code):** type the gateway HTTP response payloads instead of
   leaving `unknown`. Define response interfaces for Paymob/Fawry `fetch().json()` results + safe casts with
   guards. **Do not change runtime behavior** — only types.
4. Decide the `Vehicle.deletedAt` bug (schema field vs test fix).
5. **CI gate already exists and is correct — do NOT touch ci.yml.** Just make `npx tsc --noEmit` exit 0.
**Done when:** `cd apps/api && npx tsc --noEmit` → 0 errors; `npx nest build` succeeds.

## ITEM 2 — Lazy payment config + env validation → tests run green  (effort: days · 🔴 critical)

**Verified state:** `paymob-gateway.adapter.ts:24-28` + `fawry-gateway.adapter.ts:20-21` call
`config.getOrThrow('PAYMOB_*'/'FAWRY_*')` **inside `@Injectable` constructors** → AppModule eager-instantiates
→ throws when keys unset → **all 62 e2e die at `Test.createTestingModule({imports:[AppModule]}).compile()`**
(see `payments.e2e-spec.ts:42`). `app.module.ts:46` `ConfigModule.forRoot` has **no** `validate`/`validationSchema`.
CI test job HAS postgres+redis+migrate but **zero `PAYMOB_*` env** → red.

**Approach (TDD):**
1. Make gateways lazy: move `getOrThrow` out of constructors → lazy getters / factory read at first use /
   `onModuleInit` with graceful skip. AppModule.compile() must succeed with PAYMOB unset. (This one change
   unblocks all 62 e2e.)
2. Add `ConfigModule` `validationSchema` (zod or Joi) — fail-fast on missing prod vars (JWT, DB, Redis;
   PAYMOB only required in prod). Add dummy `PAYMOB_*`/`FAWRY_*` to `.env.example` + `ci.yml` test env.
3. Run `cd apps/api && node_modules/.bin/vitest run` against the dev Postgres+Redis. **Report real pass/fail
   counts.** (Note: use the config's include globs — `vitest run --dir test` mis-globs and says "no files".)
**Done when:** the suite boots and runs; you report actual numbers; CI test job goes green.

## ITEM 3 — Real SMS provider (OTP login)  (effort: days · 🔴 critical)

**Verified state:** `apps/api/src/modules/auth/sms/` has interface + DI token + `MockSmsAdapter`(+spec) +
`unifonic-sms.adapter.ts` which is a **789-byte stub that throws** (`unifonic-sms.adapter.ts:11,14`).
`auth.module.ts:53` selects by `process.env.SMS_PROVIDER ?? 'mock'`. Mock works; real sender absent.

**Approach (TDD, mock the HTTP client):**
1. Implement `UnifonicSmsAdapter` (or Twilio — compare & pick) with a real HTTP call, timeouts, retry/backoff,
   provider-error mapping surfaced to the OTP flow.
2. Add `UNIFONIC_APP_SID`/`UNIFONIC_SENDER_ID`/base-url to config + `.env.example` (none today).
3. Keep Mock default in dev/test. Add a unit spec for the new adapter. Confirm `otp.service.ts` consumes it
   via the DI token end-to-end.
**Done when:** unit tests green; OTP send works in staging (or mock-verified) with a real provider selected.

## THEN (next session, per `docs/LAUNCH-ROADMAP.md` order)
- **MLP money path:** Item 6 (card payment prod + checkout wiring) → Item 4 (FCM push + email delivery) →
  Item 5 (commission + ledger + payout — the profit core, heaviest at ~8% done, 4-6wk).
- **Then UIs:** Item 8 (customer-web variants/error/tracking), Item 10 (Flutter native+Firebase+payment).
- **Then prod:** Item 13 (deploy+TLS+secrets+monitoring), Item 12 (RLS), Item 14 (tests+UAT), Item 15 (compliance).
- **Deferred:** Item 7 (SaaS billing) for single-tenant MLP; Item 11 (driver app) — manual dispatch in pilot.

## DEFINITION OF DONE (this session = Items 1-3)
- `cd apps/api && npx tsc --noEmit` → 0 errors; `nest build` succeeds.
- Payment gateways lazy; AppModule compiles without PAYMOB keys; `vitest run` executes (report real counts).
- ConfigModule env validation added. Real SMS adapter implemented + unit-tested + env-selectable.
- Commit each item separately on a branch off `main`. Update `docs/LAUNCH-ROADMAP.md` percentages.

## REFERENCES
- `docs/LAUNCH-ROADMAP.md` (ordered, code-verified) · `docs/REMAINING-WORK-PLAN.md` (original 16-point plan).
- Audit evidence: this roadmap's table cites file:line per item. CI: `.github/workflows/ci.yml`.
