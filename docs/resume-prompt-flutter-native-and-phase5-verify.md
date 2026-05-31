# Resume Prompt — Make the Flutter app build/run + visually verify the Phase 5 Saffron theme

> Paste everything **below the line** into a fresh Claude Code session. Technical English with
> Arabic notes. Anti-hallucination: **the code is the source of truth — run the command / read the
> real file before asserting anything.** Continues the `redesign/saffron-customer-web-phase3` branch
> after the 2026-05-31 session (full-data web QA + ADM-1/ADM-2 + Flutter Phase 5 theme).

---

## RECOMMENDATION (why this is next)

The **web** redesign is fully done + full-data QA'd (admin/vendor/customer, light/dark/RTL). The
Flutter **Phase 5 theme** is implemented and unit-tested — BUT it was **only verified by
`flutter analyze` + `flutter test`**, never seen rendered, because the Flutter app **has no native
projects and does not build/run at all**. The single highest-value next step is the first slice of
**master-plan Point 10**: make the Flutter customer app actually **build and run**, then **visually
confirm the Saffron theme** on an emulator. This unblocks the entire mobile track and validates the
theme work that's currently unproven on a device.

(Defer the heavier parts of Point 10 — payment wiring via webview, FCM delivery — to a follow-up.
This session's job is: **builds → runs → theme looks right**.)

## STATE — what is DONE (2026-05-31, branch `redesign/saffron-customer-web-phase3`)

7 commits this session (newest first): `1cded28` Flutter Phase 5 theme · `29b3c84` admin ADM-2 colors ·
`77187cc` admin ADM-1 currency · `fed5635` QA report+screenshots · `80ddde9` customer-web orders
real-contract · `af1a350` customer-web RTL initial-dir · `909ae0d` brand cleanups. Branch is **NOT
merged to main** (~13 commits total on it).

- **Web (all 3, Cairo Carbon / Saffron Table): DONE + populated QA.** customer-web orders sub-system
  was a phantom contract (never rendered) — fixed end-to-end; admin-web currency (was hardcoded SAR)
  + dashboard off-brand colors fixed. Full report: `docs/qa-report-2026-05-31.md`.
- **Flutter Phase 5 (theme from tokens): DONE** (`1cded28`, `apps/mobile/packages/ui/lib/src/theme/`):
  - `colors.dart` already mirrored the tokens exactly (Saffron surfaces light+dark, brand #FF5E1F).
  - `typography.dart` rewritten: Plus Jakarta Sans + Cairo (display), IBM Plex Sans + IBM Plex Sans
    Arabic (body) via `fontFamilyFallback` on `.copyWith`; added `mono()` (IBM Plex Mono, tabular).
  - `delivary_theme.dart`: shared `_base(brightness)`; `ColorScheme` pinned to tokens via new public
    `colorScheme(Brightness)`; **fixed light scaffold (was pure white) → warm canvas `#FBF7F2`**;
    appbar=canvas; brand-400 focus; full light/dark parity (dark previously lacked card/bottomNav/
    outlined themes).
  - `test/theme_test.dart` (4 tests, all pass). **This is the work to verify visually.**

## ⚠️ VERIFIED Flutter blocker state (2026-05-31 — re-confirm, then fix in order)

`apps/mobile` = Melos workspace (`melos.yaml` name `delivary_mobile`): `apps/customer` + `packages/{core,ui,maps}`.
1. **[BLOCKER] No native projects.** `apps/mobile/apps/customer/` has **no `android/ ios/ web/`** (all
   missing). → `flutter create --platforms=android,ios,web .` (or as needed) in `apps/customer`, then
   merge the existing snippets in `apps/customer/platform_config/` (`android_manifest_additions.xml`,
   `ios_info_plist_additions.xml`) into the generated `AndroidManifest.xml` / `Info.plist` (permissions,
   Google Maps API key meta-data, etc.).
2. **[BLOCKER] Firebase not configured.** `apps/customer/lib/main.dart:12` calls
   `await Firebase.initializeApp();` with **no options** → throws at startup. Run FlutterFire
   (`flutterfire configure`) to generate `firebase_options.dart` + platform configs, and pass
   `options: DefaultFirebaseOptions.currentPlatform`. (If no real Firebase project, create a throwaway
   dev one, or guard init so a debug run without push still boots.)
3. **[BLOCKER] Generated code not present.** `0` `*.g.dart`/`*.freezed.dart` on disk or tracked — the
   project will not compile (Riverpod/freezed/json_serializable). Run
   `melos run build_runner` (= `dart run build_runner build --delete-conflicting-outputs`) across the
   workspace. Decide: commit the generated files OR add a CI codegen step (don't leave it broken).
4. **Bug — `apps/customer/lib/features/tracking/providers/tracking_providers.dart:44`:**
   `LatLng(order.deliveryLat, order.deliveryLng)` — if `deliveryLat/Lng` are `double?`, `LatLng` needs
   non-null → guard (skip the marker / fallback to `_kCairoCenter` when null).
5. **`FcmService.registerWithBackend` (`.../notifications/services/fcm_service.dart:41`) is defined but
   never called** — call it after login once the device token exists (defer if push isn't wired yet).
6. Confirm `googleMapsApiKey` / `paymobIframeId` config values (search the config; wire the Maps key in
   the Android manifest from `platform_config`).

## TASK (this session)

1. `melos bootstrap` (or per-package `flutter pub get`); create native projects (#1); FlutterFire (#2);
   run codegen (#3); fix the LatLng bug (#4).
2. Get it to **build** (`flutter build apk --debug` or run on an emulator) and **launch** to the login/
   home screen without crashing.
3. **Visually verify the Phase 5 Saffron theme** (the point of this session): warm canvas `#FBF7F2`,
   brand `#FF5E1F` primary actions, Cairo/Plus-Jakarta display + IBM Plex body fonts, dark mode
   (`ThemeMode.system`), AR/RTL. Capture screenshots → `docs/design/screenshots/saffron-mobile-*.png`.
   (App entry: `apps/customer/lib/main.dart` → `DelivaryApp` in `app.dart`, `MaterialApp.router` with
   `theme: DelivaryTheme.light()` / `darkTheme: DelivaryTheme.dark()`, locales en/ar.)
4. Work TDD where logic changes; keep `flutter analyze` clean and `flutter test` green.

## ⚠️ CRITICAL OPS KNOWLEDGE

- **Flutter:** 3.44.0 stable on PATH at `~/development/flutter`. Dart side uses **pub/melos — NOT
  pnpm** (safe; the pnpm destructive-install warning below is for the JS apps only). `flutter analyze`
  auto-runs `pub get`. **`pubspec.lock` files are untracked in this repo** (e.g. `packages/core`,
  `packages/ui`) — follow that convention; don't commit them unless you decide to.
- **google_fonts fetches fonts at RUNTIME.** In `flutter test`: build the font-laden `ThemeData` only
  inside `testWidgets` (font-load is tolerated); plain `test()` should hit `DelivaryTheme.colorScheme(...)`
  (no fonts). `GoogleFonts.config.allowRuntimeFetching = false` **throws** (fonts not bundled) — don't
  use it. On a real device the first render fetches fonts over the network (or bundle them for offline).
- **JS apps — NEVER `pnpm install`/`pnpm add`** (purges the root `.pnpm` store, breaks every app + the
  running API). To record a dep: `pnpm install --lockfile-only` + symlink. Recovery: `pnpm install
  --no-frozen-lockfile` then `cd apps/api && node_modules/.bin/prisma generate`.
- **Kill servers by specific PID** (never broad `pkill`). **Foreground `sleep` is blocked** — poll with
  `curl --retry`.

## ENVIRONMENT (verified 2026-05-31)

- Docker up & healthy: postgres `:25432` (`delivary`/`delivary_dev_pass`, DB `delivary`, migrated +
  seeded incl. **3 demo orders** `DEMO-QA-0001..0003`), redis `:26379`, minio `:29000`, meili `:27700`.
- API: `cd apps/api && pnpm build` (RED-but-emits, 24 pre-existing tsc errors, 0 new) then
  `THROTTLER_DISABLED=1 node dist/main.js` (NOT watch — rebuild+restart after backend edits). Global
  prefix `api/v1`; `GET /api/v1/health` → 200. Web dev ports: customer `:3200`, admin `:3100`, vendor
  `:3402`. For the mobile app the API base URL must point at the host (emulator: Android `10.0.2.2:3000`).
- IDs (demo tenant `demo` = `cmom7x4ex00034yas4mad5zlp`): vendor `shawarma-house` =
  `cmow32vl7000n4yxst4gn3ovf` (4 products, **3 orders now**); vendor-owner `owner@shawarma-house.demo`
  / `VendorOwner123!`; super-admin `admin@demo` / `Admin123!` (id `cmprmnucj00014ytnrlmv3nek`); customer
  `Demo Customer` / `+201234567890` (id `cmomfezf200024yyifxbip7jp`). Seed script (idempotent):
  `/tmp/delivary-seed-orders.cjs` (re-create from `docs/qa-report-2026-05-31.md` if gone).
- Brand truth: orange `#FF5E1F`; Saffron surfaces light canvas `#FBF7F2`/surface `#FFFFFF`/sunken
  `#F5ECE2`/ink `#1A1410`/inkSoft `#6E5F54`/line `#EFE6DC`; dark canvas `#14110F`/surface `#1F1A17`/
  surface2 `#2A2320`/ink `#FBF7F2`/inkSoft `#B8A99E`/line `#3A322D`. Accents teal `#0F6E63`, saffron
  `#F2A900`, noorGold `#E8B23A`. These already live in `apps/mobile/packages/ui/lib/src/theme/colors.dart`.

## OPEN (not blocking this session)

- **CW-6 (backend feature):** customer Home/browse 403s on `GET /vendors` (admin-only role; **no public
  guest vendor-browse endpoint exists**). Needs a public storefront/catalog browse API. The mobile home
  will hit the same wall for guest browse.
- 3 pre-existing `info` lints in `apps/mobile/packages/ui/lib/src/widgets/delivary_button.dart` (trailing
  commas) — fix opportunistically.
- After this: **Phase 6** polish (real logo, illustrations, motion, **WCAG AA** audit) → then prepare the
  redesign branch for **merge to main**.

## DEFINITION OF DONE (this session)

- Flutter customer app **builds** and **launches** on an emulator/device without crashing.
- Native projects created (platform_config merged), Firebase init resolved, codegen run (committed or
  CI-generated), LatLng bug fixed.
- Phase 5 Saffron theme **visually confirmed** (light + dark + AR/RTL) with screenshots in
  `docs/design/screenshots/saffron-mobile-*`.
- `flutter analyze` clean (no new issues), `flutter test` green. No `pnpm install` run.

## REFERENCES

- Master plan (Point 10 has the original verified prompt): `docs/REMAINING-WORK-PLAN.md`.
- This session's QA + fixes: `docs/qa-report-2026-05-31.md`.
- Flutter plan: `docs/superpowers/plans/2026-05-26-flutter-customer-app.md`.
- Theme: `apps/mobile/packages/ui/lib/src/theme/{colors,typography,delivary_theme}.dart` +
  `test/theme_test.dart`. App entry: `apps/mobile/apps/customer/lib/{main,app,router}.dart`.
- Branch: `redesign/saffron-customer-web-phase3` (NOT merged to main).
