# Auth Module

Authentication and authorization for the Delivary platform.

## Endpoints

| Method | Path | Description | Auth Required |
|--------|------|-------------|---------------|
| POST | `/auth/phone/send-otp` | Request OTP via SMS | No |
| POST | `/auth/phone/verify-otp` | Verify OTP, get JWT tokens | No |
| POST | `/auth/email/register` | Register with email + password | No |
| POST | `/auth/email/login` | Login with email + password | No |
| POST | `/auth/social/login` | OAuth login (stub - 501) | No |
| POST | `/auth/refresh` | Rotate refresh token, get new pair | No (uses refresh token) |
| POST | `/auth/logout` | Revoke refresh token (or all `?all=true`) | Bearer access token |
| GET | `/auth/me` | Get current user profile | Bearer access token |
| PATCH | `/auth/me` | Update current user profile | Bearer access token |
| POST | `/auth/devices` | Register push notification device | Bearer access token |
| GET | `/auth/devices` | List my devices | Bearer access token |
| DELETE | `/auth/devices/:id` | Unregister a device | Bearer access token |

All paths are prefixed with the global `/api/v1` prefix in production.

## Token Model

- **Access token**: short-lived JWT (default 15 min), sent as `Authorization: Bearer ...`
- **Refresh token**: long-lived JWT (default 30 days), persisted as a bcrypt hash in the `refresh_tokens` table
- **Rotation**: every `POST /auth/refresh` revokes the old refresh-token row and creates a new one, linked via `replacedByTokenId` — replay attempts return `401 REFRESH_TOKEN_INVALID`
- **Client-app scoping**: each refresh token row is bound to the issuing `X-Client-App` value; using the token from a different client app returns `401 CLIENT_APP_MISMATCH`

## Headers

All authenticated requests must include:

- `Authorization: Bearer <accessToken>`
- `X-Client-App: customer-mobile | customer-web | driver-mobile | vendor-mobile | vendor-web | admin-web | tenant-admin-web`

The OTP send/verify and email register/login endpoints also accept `X-Client-App` to bind the resulting refresh token. Default when missing: `customer-mobile`.

## Phone Format

Phone numbers are normalized to E.164 (e.g., `+201234567890`). Accepted inputs:

- `+20...` — already E.164, used verbatim
- `0020...` — international prefix replaced with `+`
- `0...` — local format, requires the `countryCode` body field for context (e.g., `EG`)

## Password Policy

- Minimum 8 characters
- At least one letter (`A-Z` / `a-z`)
- At least one digit (`0-9`)
- Hashed with bcrypt at cost 12 in `passwordHash`
- Validated on registration; login only compares the hash

## OAuth (Social Login)

`POST /auth/social/login` is a stub that returns `501 OAUTH_NOT_CONFIGURED` until Phase 2. The strategy classes under `strategies/` (`GoogleStrategy`, `AppleStrategy`, `FacebookStrategy`) document the intended verification flow and the env vars each provider needs:

- **Google**: install `google-auth-library`; verify `id_token` via `OAuth2Client.verifyIdToken({idToken, audience: GOOGLE_CLIENT_ID})`. Required: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.
- **Apple**: fetch JWKS from `https://appleid.apple.com/auth/keys`; verify signature, `iss=https://appleid.apple.com`, audience matches your service id. Required: `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`, `APPLE_CLIENT_ID`.
- **Facebook**: verify access token via Graph API debug endpoint with app token `${FB_APP_ID}|${FB_APP_SECRET}`. Required: `FB_APP_ID`, `FB_APP_SECRET`.

When wiring real verification, upsert `User` by `(tenantId, email)`, link the provider subject (`google_subject`, `apple_subject`, `facebook_subject`), and issue our standard JWT pair via `RefreshTokenRepository.create`.

## Error Codes

| Code | HTTP | Meaning |
|------|------|---------|
| `OTP_TOO_MANY_REQUESTS` | 429 | More than 1 OTP per 60s for the same `(tenantId, identifier, purpose)` |
| `OTP_INVALID` | 400 | Wrong code |
| `OTP_EXPIRED` | 410 | Code expired (default TTL 5 min) |
| `OTP_MAX_ATTEMPTS` | 429 | Too many wrong attempts on the same challenge (default 5) |
| `OTP_ALREADY_CONSUMED` | 410 | Code already used |
| `INVALID_CREDENTIALS` | 401 | Email/password mismatch — generic to avoid user enumeration |
| `EMAIL_ALREADY_EXISTS` | 409 | Email already registered for this tenant |
| `USER_SUSPENDED` | 403 | User status not `ACTIVE` (login attempt) |
| `USER_INACTIVE` | 401 | User suspended (during refresh) |
| `WEAK_PASSWORD` | 400 | Password failed strength validation |
| `REFRESH_TOKEN_INVALID` | 401 | Refresh token unknown, revoked, or expired |
| `CLIENT_APP_MISMATCH` | 401 | Refresh token used from a different `X-Client-App` |
| `OAUTH_NOT_CONFIGURED` | 501 | Social login provider not yet wired |

## Internal Components

- **`OtpService`** — generates 6-digit OTP codes, bcrypt-hashes them in `otp_challenges`, rate-limits per `(tenantId, identifier, purpose)`, and verifies against the hash with attempt counting.
- **`JwtTokenService`** — signs and verifies access (`JWT_ACCESS_SECRET`) + refresh (`JWT_REFRESH_SECRET`) JWTs with separate secrets; also exposes `hashToken` / `compareToken` helpers (bcrypt cost 10) used by `RefreshTokenRepository`.
- **`PasswordService`** — bcrypt cost 12; `validateStrength` enforces ≥8 chars, letter, digit.
- **`RefreshTokenRepository`** — `create`, `findValidById` (verifies hash + expiry + revocation), atomic `rotate` (single transaction creates new + revokes old + sets `replacedByTokenId`), `revoke`, `revokeAllForUser` (scoped by `clientApp`).
- **`JwtStrategy`** (passport-jwt) — extracts Bearer token, verifies access JWT, populates `request.user` with `{id, tenantId, role, clientApp}`.
- **`JwtAuthGuard`** — protects routes by default; respects the `@Public()` decorator on endpoints that bootstrap auth.
- **`SmsAdapter` interface** — `MockSmsAdapter` (dev — captures messages in memory) and `UnifonicSmsAdapter` (Phase 2 stub for prod).

## Configuration

Required env vars:

| Var | Default | Notes |
|-----|---------|-------|
| `JWT_ACCESS_SECRET` | _required_ | ≥16 chars; use ≥32 random in prod |
| `JWT_REFRESH_SECRET` | _required_ | Distinct from access secret |
| `JWT_ACCESS_TTL` | `900` | Seconds (15 min) |
| `JWT_REFRESH_TTL` | `2592000` | Seconds (30 days) |
| `OTP_TTL_SECONDS` | `300` | OTP code validity (5 min) |
| `SMS_PROVIDER` | `mock` | `mock` (dev) or `unifonic` (prod) |
| `THROTTLER_DISABLED` | _unset_ | Set `1` in tests; never in prod |

## Tests

- **Unit** (47+ tests across the module): `password.service.spec.ts`, `jwt-token.service.spec.ts`, `otp.service.spec.ts`, `refresh-token.repository.spec.ts`, `auth.controller.spec.ts`, `social-auth.controller.spec.ts`, `mock-sms.adapter.spec.ts`.
- **E2E** (8 files): `auth-phone-send-otp`, `auth-phone-verify-otp`, `auth-email`, `auth-refresh`, `auth-logout`, `auth-me`, `auth-devices`, `auth-multi-app`. Each file uses a unique phone or email prefix to allow safe parallel execution.

## TODO (Phase 2)

- Wire real OAuth verification for Google, Apple, Facebook
- Add WhatsApp OTP fallback (channel `WHATSAPP` already in the schema)
- Implement `UnifonicSmsAdapter` against the Unifonic Send API
- 2FA for admin roles (TOTP / authenticator app)
- Account-lockout policy after N consecutive failed login attempts
- Replace the demo-tenant fallback in email + phone controllers with a proper `TenantContext` middleware (Phase D)
- Email verification flow: send code on register, gate sensitive actions on `emailVerified=true`
- Password reset flow: time-bound reset tokens via email
