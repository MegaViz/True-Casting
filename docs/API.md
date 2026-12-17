# True Casting API reference

Served by `nestjs-backend/` (NestJS 12 + Fastify 5, port 5003). The machine-readable contract is
`GET /api/v1/openapi.json` (also written by `npm run openapi:generate` and uploaded by CI); this page
explains the conventions and lists every route. Error codes: [`ERRORS.md`](ERRORS.md). Socket.io
events: [`REALTIME.md`](REALTIME.md).

All product routes live under `/api/v1`. Auth routes are served under `/api/v1/auth/*` and, for
existing web clients, under the legacy alias `/api/auth/*` (same handlers).

## Conventions

- Success: `{ "success": true, "data": ..., "message"?: "..." }`.
- Error: `{ "success": false, "error": { "code", "message", "requestId", "timestamp", "details"? } }`.
  Clients switch on `error.code` only; messages are localised (`Accept-Language`: `en`, `te`, `hi`;
  a member's saved locale wins) and may change.
- Validation: zod schemas reject unknown fields; failures are `422 VALIDATION_ERROR` with per-field
  `details`.
- IDs are UUIDv7. Money is integer paise (`*Paise`), serialised as numbers; timestamps are ISO 8601 UTC.
- Lists use keyset pagination: `?limit=` (default 20, max 50; admin lists 25/100) and `?cursor=` from the previous page's
  `nextCursor` (`null` on the last page). Cursors are opaque.
- Optimistic concurrency: editable listings carry `version`; a stale `PATCH` returns
  `409 VERSION_CONFLICT`.
- Idempotency: routes marked *Idempotency-Key* below require an `Idempotency-Key: <uuid>` header.
  A retry with the same key and body replays the first response (24 h); a different body returns
  `409 IDEMPOTENCY_MISMATCH`, a concurrent duplicate `409 REQUEST_IN_PROGRESS`.
- Rate limits are GCRA buckets in Redis. Every request passes the `global` IP policy (300/min;
  1 200/min for bearer requests) and, once authenticated, `globalMember` (600/min); routes add the
  named policies listed below. Exceeding one returns `429 RATE_LIMITED` with `Retry-After`.
- Request tracing: send or receive `X-Request-Id`; every error carries the same `requestId`.
- Maintenance mode (`app_config`) returns `503 MAINTENANCE` for member traffic; staff and health
  routes keep working.

## Clients and sessions

| | Web (Next.js BFF) | Mobile (React Native) |
| --- | --- | --- |
| Identify | default | `X-Client: mobile`, `X-App-Version: 1.4.0` |
| Access token | `Authorization: Bearer <jwt>` (15 min; staff 10 min) | same |
| Refresh token | HttpOnly `refresh_token` cookie, `Path=/api`, 7 days | returned in the body as `refreshToken`, 60 days; send it as `{ "refreshToken" }` to `/auth/refresh` and `/auth/sign-out` |
| CSRF | mutations carrying cookies need an allowed `Origin`/`Referer` (`403 CSRF_ORIGIN_BLOCKED`) | no cookies, so no origin check |
| Client IP | the BFF signs it: `X-TC-Client-IP`, `X-TC-Client-Ts`, `X-TC-Client-Sig` (HMAC with `BFF_SHARED_SECRET`) | socket address via the trusted proxy |

Refresh tokens rotate on every use; replaying a used one revokes the whole family
(`401 REFRESH_REUSED`). A short grace window tolerates the race where two tabs refresh at once.
Suspension, blocking, password reset, "sign out everywhere" and admin revocation invalidate sessions
immediately (session snapshot cache + pub/sub), including open sockets.

Session payload (sign-in, OTP verify, MFA verify, refresh):

```json
{
  "accessToken": "<jwt>", "tokenType": "Bearer", "expiresIn": 900,
  "refreshToken": "<mobile only>",
  "user": { "id": "uuid", "username": "...", "role": "member", "accountType": "TALENT",
            "status": "ACTIVE", "onboardingStep": "BASIC", "locale": "te", "...": "..." },
  "isNewMember": false
}
```

### Sign-in flows

- **Members (phone OTP).** `POST /auth/otp/request { phone }` (Indian numbers, E.164 or 10 digits;
  identical response for new and existing numbers; the response gives `resendAfter` (30 s) and `expiresIn`) → `POST /auth/otp/verify
  { phone, code, accountType?, consents? }`. A first sign-in must send `accountType`
  (`TALENT`|`COMPANY`) and the current terms + privacy consent versions, otherwise
  `422 NEW_MEMBER_ACCOUNT_TYPE_REQUIRED` / `CONSENT_REQUIRED` (the code stays valid for the retry).
  Five wrong codes burn the challenge (`429 OTP_TOO_MANY_ATTEMPTS`). Disabled in production until an
  SMS adapter exists (`403 PHONE_LOGIN_DISABLED`).
- **Email + password** (`/auth/sign-in`) remains for web companies and staff. Public email sign-up is
  off unless `EMAIL_SIGNUP_ENABLED` (`404 SIGNUP_DISABLED`).
- **Two-factor authentication** applies after every first factor: password, phone code and Google.
  The first factor returns `{ mfaRequired: true, mfaToken, expiresIn, method, emailHint?, resendAfter? }`
  (10 min, never a session) → `POST /auth/mfa/verify { mfaToken, code | recoveryCode }`.
  One method at a time: `TOTP` (authenticator app) or `EMAIL` (a 6-digit code to the verified account
  email; `POST /auth/mfa/email/send { mfaToken }` replaces it). **Email is never a fallback for an
  authenticator account**: recovery codes (16 characters, shown once) are the only fallback. Super Admins
  must use the authenticator app; other staff may use either. A challenge is bound to the account's
  `sessionVersion` and `authVersion`, so a reset or any 2FA change refuses it. Ten wrong codes lock
  the member (15 min, then 1 h, 4 h, 24 h) and the owner is emailed (`423 MFA_LOCKED`).
  Member enrolment is behind the `memberMfa` feature flag; an enrolled account is always challenged.
- **Staff (Admin, Support)** without 2FA get `403 MFA_REQUIRED` when it is required (the
  `STAFF_MFA_REQUIRED` environment variable for all staff, or the Super Admin policy
  `PUT /admin/security-policy`) and enrol with `/auth/mfa/totp/setup` → `/confirm` or `/auth/mfa/email/setup`
  → `/confirm`. A lost device and lost codes are recovered by an audited reset by another Super Admin
  (`POST /admin/team/:id/mfa-reset`), or by `npm run admin:reset-mfa` for a sole Super Admin.
- **Forgot password:** `POST /auth/request-password-reset { email }` always answers 200 with the same body and does no
  lookup in the request (a worker sends the link for real accounts). The link is
  `/auth/reset-password#token=…` (staff: `ADMIN_URL`). `POST /auth/reset-password { token, newPassword,
  code? | recoveryCode? }` needs an authenticator or recovery code when the account has 2FA (an emailed code does
  not count; without one `403 RESET_SECOND_FACTOR_REQUIRED` and the link stays valid). It returns `{ surface }`
  (`STAFF` or `MEMBER`) and ends every session.
- **Re-authentication:** `POST /auth/reauth { password | smsCode | googleIdToken, code | recoveryCode }`
  proves a primary factor and, with 2FA on, the second one. A completed sign-in counts for 10 minutes.
  Routes behind it answer `403 REAUTH_REQUIRED` (never 401, so clients do not refresh and resend): 2FA setup,
  confirm, switch, disable, new recovery codes, email change, password change, deletion when 2FA is on, the
  security policy and admin 2FA resets. Changing 2FA keeps the caller's session and ends all others. Staff sessions expire after 30 minutes idle (`401 STAFF_IDLE_TIMEOUT`) and 12 h
  absolute. Staff join through `POST /admin/team/invites` → `/auth/staff/accept-invite`.

## Media variants

Every `MediaView` of an image carries `variants`: WebP renditions keyed by width, written once by the
media processor (`VARIANT_WIDTHS` in `media.policy.ts`; the web `lib/media.ts` and mobile `MediaVariant`
mirror them). Ask for the smallest one that covers the rendered size and fall back to `url` while
variants are not ready.

| Key | Width | Use |
| --- | --- | --- |
| `w320` | 320 px | avatars, logos, thumbnails (company `logoUrl` in listing and chat DTOs is `w320`) |
| `w720` | 720 px | cards and inline previews |
| `w1280` | 1280 px | detail and full-width views |

`url` is the re-encoded original. Stored objects are immutable (`Cache-Control: ..., max-age=31536000, immutable`)
and private presigned URLs are signed on 5-minute boundaries, so the same image keeps the same URL for the
window and client caches should key on `${media.id}:${variant}` rather than the URL.

## Access model

- Every route requires a bearer token unless listed as *public*.
- *talent* / *company* routes check `accountType` (`403 ACCOUNT_TYPE_REQUIRED`); company actions that
  need verification return `403 COMPANY_NOT_VERIFIED`.
- **Manual approval.** Every account is approved by an admin after a document review; nothing is
  approved automatically. Onboarding is not `DONE` until the documents are submitted (talent: the
  `KYC` step; companies: the `VERIFICATION` step), and a rejection moves the member back to that
  step. Until approved, members can browse and edit their profile, but talent cannot apply
  (`403 KYC_NOT_APPROVED`) and companies cannot submit listings for review or unlock chats
  (`403 COMPANY_NOT_VERIFIED`). Drafts are allowed while verification is pending.
- Staff routes list their roles and the permission checked (`src/common/auth/permissions.ts`);
  `GET /admin/me/permissions` returns the caller's set so the admin UI can hide the rest.
- Suspended members are read-only (`403 ACCOUNT_SUSPENDED` on writes); blocked and deleted members
  cannot sign in.
- Contact details (phone, email, social handles in free text) are masked in chat and listings until
  the platform reveals them (selected talent, paid unlock).

## Endpoints

Paths below are relative to `/api/v1`. "global" means only the default policies apply.

### admin

| Method | Path | Who | Rate limit | Notes |
| --- | --- | --- | --- | --- |
| GET | `/admin/analytics` | Admin (`analytics.read`) | global | Daily metric series from daily_metrics |
| GET | `/admin/app-config` | Admin (`app_config.manage`) | global |  |
| PUT | `/admin/app-config` | Admin (`app_config.manage`) | adminWrite |  |
| GET | `/admin/auth-events` | Admin (`audit.read`) | global | Sign-in and security events (180 days), keyset `cursor`; filters `type`, `memberId`, `ip`, `from`, `to` |
| GET, PUT | `/admin/security-policy` | Admin (`team.manage`) | adminWrite | Require 2FA for Super Admins (PUT needs re-auth; the environment is a floor) |
| POST | `/admin/team/{id}/mfa-reset` | Admin (`team.manage`) + re-auth | adminWrite | Reset a staff member's 2FA with a reason (not your own) |
| POST | `/admin/users/{id}/mfa-reset` | Admin + re-auth | adminWrite | Reset a member's 2FA with a reason |
| GET | `/admin/audit-logs` | Admin (`audit.read`) | global | Filters: `actorId`, `action` (exact, or a prefix ending in `.`), `entityType`, `entityId`, `requestId`, `from`, `to` (IST days) |
| GET | `/admin/banners` | Admin (`banners.manage`) | global |  |
| POST | `/admin/banners` | Admin (`banners.manage`) | adminWrite |  |
| PUT | `/admin/banners/{id}` | Admin (`banners.manage`) | adminWrite |  |
| DELETE | `/admin/banners/{id}` | Admin (`banners.manage`) | adminWrite |  |
| GET | `/admin/catalog/{kind}` | Admin (`catalog.manage`) | global |  |
| POST | `/admin/catalog/{kind}` | Admin (`catalog.manage`) | adminWrite | Create (or replace by code) a catalog item |
| PUT | `/admin/catalog/{kind}/{id}` | Admin (`catalog.manage`) | adminWrite |  |
| DELETE | `/admin/catalog/{kind}/{id}` | Admin (`catalog.manage`) | adminWrite | Deactivate a catalog item (kept for history) |
| GET | `/admin/credit-packs` | Admin (`pricing.manage`) | global |  |
| POST | `/admin/credit-packs` | Admin (`pricing.manage`) | adminWrite |  |
| PUT | `/admin/credit-packs/{id}` | Admin (`pricing.manage`) | adminWrite |  |
| DELETE | `/admin/credit-packs/{id}` | Admin (`pricing.manage`) | adminWrite |  |
| POST | `/admin/credits/adjust` | Admin (`payments.manage`) | adminWrite | Manual credit grant or debit (audited) |
| GET | `/admin/credits/ledger` | Admin (`payments.manage`) | global |  |
| GET | `/admin/dashboard` | Admin, Support (`dashboard.read`) | global | Needs-attention counts and today's activity (cached 30 s) |
| POST | `/admin/disclosures` | Admin (`catalog.manage`) | adminWrite | Publish a new disclosure version (old versions are never edited) |
| GET | `/admin/insights/{view}` | Admin (`analytics.read`) | global | `engagement`, `retention`, `funnels`, `marketplace`, `revenue`, `adoption`, `operations`; `days` 7, 30, 90 or 365 (cached 5 min) |
| GET | `/admin/listings` | Admin, Support (`listings.moderate`) | global | Moderation queue (UNDER_REVIEW oldest first) |
| GET | `/admin/listings/{id}` | Admin, Support (`listings.moderate`) | global |  |
| POST | `/admin/listings/{id}/approve` | Admin, Support (`listings.moderate`) | adminWrite |  |
| POST | `/admin/listings/{id}/feature` | Admin (`listings.feature`) | adminWrite | Complimentary featured placement (Admin) |
| GET | `/admin/listings/{id}/performance` | Admin, Support (`listings.moderate`) | global | Views, applications and outcomes of one post |
| POST | `/admin/listings/{id}/reject` | Admin, Support (`listings.moderate`) | adminWrite |  |
| POST | `/admin/listings/{id}/remove` | Admin, Support (`listings.moderate`) | adminWrite |  |
| GET | `/admin/me/permissions` | Admin, Support | global | Permissions, `sections` and `roleName` of the signed-in staff member (the admin UI hides the rest) |
| GET | `/admin/media/{id}/view` | Admin, Support (`documents.view`) | global | 60-second document link (audited); only `KYC_DOC`, `SELFIE`, `VERIFICATION_DOC`, `AUDITION` and `BANNER` media |
| GET | `/admin/offensive-terms` | Admin, Support (`offensive_terms.manage`) | global |  |
| POST | `/admin/offensive-terms` | Admin, Support (`offensive_terms.manage`) | adminWrite |  |
| DELETE | `/admin/offensive-terms/{id}` | Admin, Support (`offensive_terms.manage`) | adminWrite |  |
| GET | `/admin/orders` | Admin (`payments.manage`) | global |  |
| POST | `/admin/orders/{id}/refund` | Admin (`payments.manage`) | adminWrite |  |
| GET | `/admin/payments` | Admin (`payments.manage`) | global |  |
| GET | `/admin/plans` | Admin (`pricing.manage`) | global |  |
| POST | `/admin/plans` | Admin (`pricing.manage`) | adminWrite |  |
| PUT | `/admin/plans/{id}` | Admin (`pricing.manage`) | adminWrite |  |
| DELETE | `/admin/plans/{id}` | Admin (`pricing.manage`) | adminWrite |  |
| GET | `/admin/pricing-settings` | Admin (`pricing.manage`) | global |  |
| PUT | `/admin/pricing-settings` | Admin (`pricing.manage`) | adminWrite |  |
| GET | `/admin/roles` | Admin (`team.manage`) | global | Staff roles with their sections and member counts |
| POST | `/admin/roles` | Admin (`team.manage`) | adminWrite | Create a staff role (`name`, `sections[]`: dashboard, verifications, listings, reports, users, payments, pricing, analytics, settings; `team` is Super Admin only and answers `422`) |
| PUT | `/admin/roles/{id}` | Admin (`team.manage`) | adminWrite | Edit a role (the system Super Admin role is read-only) |
| DELETE | `/admin/roles/{id}` | Admin (`team.manage`) | adminWrite | Delete an unused role (`409 ROLE_IN_USE`) |
| GET | `/admin/queues` | Admin, Support (`queues.read`) | global | Job counts per queue (Support: read-only) |
| GET | `/admin/queues/{queue}/failed` | Admin, Support (`queues.read`) | global |  |
| POST | `/admin/queues/{queue}/jobs/{jobId}/retry` | Admin (`queues.manage`) | adminWrite |  |
| GET | `/admin/rate-benchmarks` | Admin (`catalog.manage`) | global |  |
| PUT | `/admin/rate-benchmarks` | Admin (`catalog.manage`) | adminWrite |  |
| DELETE | `/admin/rate-benchmarks/{id}` | Admin (`catalog.manage`) | adminWrite |  |
| GET | `/admin/reports` | Admin, Support (`reports.resolve`) | global | Report queue (priority, then oldest first) |
| GET | `/admin/reports/{id}` | Admin, Support (`reports.resolve`) | global | Report with target and decrypted chat context (access audited) |
| POST | `/admin/reports/{id}/assign` | Admin, Support (`reports.resolve`) | adminWrite |  |
| POST | `/admin/reports/{id}/resolve` | Admin, Support (`reports.resolve`) | adminWrite | Resolve: DISMISS, WARN, SUSPEND, BLOCK, REMOVE_LISTING or REMOVE_MESSAGE |
| POST | `/admin/reports/{id}/start` | Admin, Support (`reports.resolve`) | adminWrite |  |
| GET | `/admin/system/errors` | Admin (`audit.read`) | global | Server errors and failed jobs grouped by cause; `status` open or resolved |
| POST | `/admin/system/errors/{fingerprint}/resolve` | Admin (`audit.read`) | adminWrite | Reopens by itself when the error recurs |
| GET | `/admin/system/events` | Admin (`audit.read`) | global | Domain events of the last 7 days, without payloads |
| GET | `/admin/system/health` | Admin (`audit.read`) | global | Alerts and system health (cached 30 s) |
| GET | `/admin/team` | Admin (`team.manage`) | global |  |
| PATCH | `/admin/team/{id}` | Admin (`team.manage`) | adminWrite | Change a member's role (`staffRoleId`, or the legacy `role`) |
| POST | `/admin/team/{id}/deactivate` | Admin (`team.manage`) | adminWrite |  |
| POST | `/admin/team/invites` | Admin (`team.manage`) | adminWrite | Invite a staff member by email (72-hour link) |
| DELETE | `/admin/team/invites/{id}` | Admin (`team.manage`) | adminWrite |  |
| GET | `/admin/users` | Admin, Support (`users.read`) | global |  |
| GET | `/admin/users/{id}` | Admin, Support (`users.read`) | global | Member 360°: profile, sessions, applications, listings, threads, reports, ledger (audited) |
| GET | `/admin/users/{id}/activity` | Admin, Support (`users.read`) | global | One member's timeline, newest first; `kind` filter (audited) |
| POST | `/admin/users/{id}/block` | Admin, Support (`users.moderate`) | adminWrite |  |
| POST | `/admin/users/{id}/reactivate` | Admin, Support (`users.moderate`) | adminWrite |  |
| POST | `/admin/users/{id}/revoke-sessions` | Admin, Support (`users.moderate`) | adminWrite |  |
| POST | `/admin/users/{id}/suspend` | Admin, Support (`users.moderate`) | adminWrite | Suspend (read-only); optional days make it timed |
| POST | `/admin/users/{id}/warn` | Admin, Support (`users.moderate`) | adminWrite |  |
| GET | `/admin/verifications/{type}` | Admin, Support (`verifications.review`) | global | Review queue, oldest first |
| GET | `/admin/verifications/{type}/{id}` | Admin, Support (`verifications.review`) | global | Detail with 60-second document URLs (every view audited) |
| POST | `/admin/verifications/{type}/{id}/approve` | Admin, Support (`verifications.review`) | adminWrite |  |
| POST | `/admin/verifications/{type}/{id}/reject` | Admin, Support (`verifications.review`) | adminWrite | Reject with a reason shown to the member |

### agreed-terms

| Method | Path | Who | Rate limit | Notes |
| --- | --- | --- | --- | --- |
| POST | `/agreed-terms/{id}/confirm` | talent | memberWrite |  |

### applications

| Method | Path | Who | Rate limit | Notes |
| --- | --- | --- | --- | --- |
| POST | `/applications` | talent | apply | Apply (Idempotency-Key required; needs admin-approved KYC: 403 KYC_NOT_APPROVED); disclosures and audition rules enforced · Idempotency-Key |
| GET | `/applications/{id}` | member | global | Application detail (talent owner or company owner view) |
| GET | `/applications/{id}/audition` | company | global | Audition video URL; the first view marks it VIEWED and notifies the talent |
| POST | `/applications/{id}/complete` | company | memberWrite |  |
| POST | `/applications/{id}/decline` | company | memberWrite |  |
| POST | `/applications/{id}/negotiations` | talent | memberWrite | Ask the company for a different rate (one pending at a time) |
| POST | `/applications/{id}/select` | company | memberWrite | Select (paid work requires the talent's approved KYC: 409 KYC_REQUIRED) |
| POST | `/applications/{id}/shortlist` | company | memberWrite |  |
| GET | `/applications/{id}/timeline` | member | global |  |
| POST | `/applications/{id}/withdraw` | talent | memberWrite |  |
| GET | `/applications/mine` | talent | global | My applications (newest first) with `listing.companyName`, the latest `negotiation` (`status`, `requestedPaise`) and `auditionStatus` |

### auth

| Method | Path | Who | Rate limit | Notes |
| --- | --- | --- | --- | --- |
| POST | `/auth/change-password` | member + re-auth | reauth, memberWrite | Change the password (current + new); ends every session |
| POST | `/auth/check-account` | public | availability | Username availability only (`email` is no longer answered) |
| GET | `/auth/security` | member | global | 2FA method, masked email, codes left, allowed methods, whether it is required, re-auth factors |
| POST | `/auth/reauth`, `/auth/reauth/email-code` | member | reauth | Prove it is you (10 minutes) |
| POST | `/auth/mfa/email/send` | public | mfaVerify | Send or replace the sign-in code of an EMAIL account |
| POST | `/auth/mfa/email/setup`, `/auth/mfa/email/confirm` | member + re-auth | mfaManage | Enrol email-code 2FA; confirm returns recovery codes once |
| POST | `/auth/mfa/recovery-codes` | member + re-auth | mfaManage | Replace all recovery codes |
| POST | `/auth/mfa/disable` | member + re-auth | mfaManage | Turn 2FA off (`409 MFA_REQUIRED_BY_POLICY` when mandatory) |
| POST | `/auth/email/change`, `/auth/email/confirm` | member + re-auth | emailChange | Add or change the account email; the code goes to the new address |
| GET | `/auth/config` | public | global | Public auth configuration |
| GET | `/auth/me` | member | global | The signed-in member |
| POST | `/auth/mfa/totp/confirm` | member + re-auth | mfaManage | Confirm authenticator enrolment; returns recovery codes once |
| POST | `/auth/mfa/totp/setup` | member + re-auth | mfaManage | Start authenticator enrolment (first time, new device or switch) |
| POST | `/auth/mfa/verify` | public | mfaVerify | Second factor of a sign-in (authenticator or emailed code, or a recovery code) |
| POST | `/auth/otp/request` | public | otpRequestIp | Request a sign-in code by SMS (same response for new and existing numbers) |
| POST | `/auth/otp/verify` | public | otpVerifyIp | Verify the code; creates the member on first sign-in |
| POST | `/auth/refresh` | public | refresh | Rotate the refresh token (cookie on web, body on mobile) |
| POST | `/auth/request-password-reset` | public | passwordResetIp | Same answer and work for every address; a worker sends the link |
| POST | `/auth/resend-verification` | public | emailAction |  |
| POST | `/auth/reset-password` | public | tokenRedeem | Token (+ `code` or `recoveryCode` with 2FA); returns `{ surface }` |
| POST | `/auth/revoke-all` | member | refresh | Sign out of every device |
| POST | `/auth/sign-in` | public | signInBurst, signIn | Email/username + password sign-in; an account with 2FA gets a challenge |
| POST | `/auth/sign-out` | public | refresh | Revoke this session family |
| POST | `/auth/signup` | public | signUp | Email + password sign-up (web companies; disabled unless EMAIL_SIGNUP_ENABLED) |
| POST | `/auth/staff/accept-invite` | public | tokenRedeem | Accept a staff invitation and set a password |
| POST | `/auth/verify-email` | public | tokenRedeem |  |

### banners

| Method | Path | Who | Rate limit | Notes |
| --- | --- | --- | --- | --- |
| GET | `/banners` | member | global | Active banners for a placement (cached 5 minutes) |

### billing

| Method | Path | Who | Rate limit | Notes |
| --- | --- | --- | --- | --- |
| GET | `/billing/catalog` | company | global | Packs, plans and featured price with GST |
| GET | `/billing/invoices/{id}/pdf` | company | global | Five-minute download link for an invoice PDF |
| POST | `/billing/orders` | company | purchase | Create an order (403 PURCHASES_DISABLED while payments are off) · Idempotency-Key |
| GET | `/billing/orders` | company | global |  |
| GET | `/billing/orders/{id}` | company | global |  |
| POST | `/billing/subscriptions` | company | purchase | Idempotency-Key |
| DELETE | `/billing/subscriptions/current` | company | memberWrite |  |

### blocks

| Method | Path | Who | Rate limit | Notes |
| --- | --- | --- | --- | --- |
| POST | `/blocks` | member | memberWrite | Block a member (hides them everywhere and closes shared chats) |
| GET | `/blocks` | member | global |  |
| DELETE | `/blocks/{memberId}` | member | memberWrite |  |

### chat

| Method | Path | Who | Rate limit | Notes |
| --- | --- | --- | --- | --- |
| GET | `/chat/threads` | member | global | My conversations with unread counts |
| GET | `/chat/threads/{id}` | member | global |  |
| GET | `/chat/threads/{id}/agreed-terms` | member | global |  |
| POST | `/chat/threads/{id}/agreed-terms` | company | memberWrite | Propose agreed terms (a new version supersedes the previous one) |
| GET | `/chat/threads/{id}/messages` | member | global | History (before= for older, after= to resync after reconnect) |
| POST | `/chat/threads/{id}/messages` | member | global | REST fallback of the socket message.send event · Idempotency-Key |
| POST | `/chat/threads/{id}/post-link` | talent | memberWrite | Share the published post (selected talent; Instagram, YouTube, Facebook only) |
| POST | `/chat/threads/{id}/read` | member | memberWrite |  |
| POST | `/chat/unlock` | company | unlock | Unlock a chat with a talent for a listing (verified companies only: 403 COMPANY_NOT_VERIFIED; 1 credit; free if it already exists) · Idempotency-Key |

### company

| Method | Path | Who | Rate limit | Notes |
| --- | --- | --- | --- | --- |
| GET | `/company/me` | company | global | Own company profile with onboarding status |
| PUT | `/company/me` | company | memberWrite | Update the company profile; a new work email must be re-verified |
| POST | `/company/me/verification` | company | memberWrite | Submit documents (GSTIN optional) for review (one open request at a time); completes the required `VERIFICATION` onboarding step |
| GET | `/company/me/verification` | company | global | Verification status with the rejection reason, if any |
| POST | `/company/me/work-email/send-code` | company | workEmailCode | Email a 6-digit code to the work email (10 minutes) |
| POST | `/company/me/work-email/verify` | company | memberWrite |  |

### credits

| Method | Path | Who | Rate limit | Notes |
| --- | --- | --- | --- | --- |
| GET | `/credits/ledger` | company | global | Credit ledger, newest first |
| GET | `/credits/wallet` | company | global | Wallet balance (always read from Postgres) |

### dev

| Method | Path | Who | Rate limit | Notes |
| --- | --- | --- | --- | --- |
| GET | `/dev/fake-checkout/{orderId}` | public | publicRead |  |
| POST | `/dev/fake-checkout/{orderId}/{outcome}` | public | publicRead |  |

### feed

| Method | Path | Who | Rate limit | Notes |
| --- | --- | --- | --- | --- |
| GET | `/feed/casting` | talent | search | Casting call feed (minors see child roles only) |
| GET | `/feed/collabs` | talent | search | Brand collab feed (ranked, filterable, keyset paged) |

### guardian-consent

| Method | Path | Who | Rate limit | Notes |
| --- | --- | --- | --- | --- |
| POST | `/guardian-consent` | talent | memberWrite | Guardian consent for a minor (requires GUARDIAN and CHILD KYC submissions) |

### kyc

| Method | Path | Who | Rate limit | Notes |
| --- | --- | --- | --- | --- |
| POST | `/kyc/submissions` | talent | memberWrite | Submit KYC (masked Aadhaar or PAN); minors submit GUARDIAN and CHILD |
| GET | `/kyc/submissions/mine` | talent | global |  |

### listings

| Method | Path | Who | Rate limit | Notes |
| --- | --- | --- | --- | --- |
| POST | `/listings` | company | memberWrite | Create a DRAFT (casting calls require a verified company) |
| DELETE | `/listings/{id}` | company | memberWrite | Delete an unused DRAFT listing (must have 0 applications) |
| PATCH | `/listings/{id}` | company | memberWrite | Step save (send the current version; 409 VERSION_CONFLICT on a stale one) |
| GET | `/listings/{id}` | member | global | Listing detail with disclosures, company badge and myApplication |
| GET | `/listings/{id}/applicants` | company | global | Applicants with counts per status |
| POST | `/listings/{id}/applicants/decline-remaining` | company | memberWrite |  |
| POST | `/listings/{id}/close` | company | memberWrite |  |
| POST | `/listings/{id}/complete` | company | memberWrite |  |
| POST | `/listings/{id}/feature` | company | purchase | Feature a live listing (uses a plan perk when available, else creates an order) · Idempotency-Key |
| GET | `/listings/{id}/preview` | company | global | Owner preview with the problems that would block submission |
| PUT | `/listings/{id}/roles` | company | memberWrite | Replace casting roles |
| POST | `/listings/{id}/submit` | company | memberWrite | Submit for review (DRAFT|REJECTED → UNDER_REVIEW); verified companies only (403 COMPANY_NOT_VERIFIED) |
| GET | `/listings/mine` | company | global | Own listings, newest activity first. Filters `status`, `type` (`COLLAB`, `CASTING`). Each row has `applicationsCount` and `newApplicantsCount` (applied, not yet opened) |

### me

| Method | Path | Who | Rate limit | Notes |
| --- | --- | --- | --- | --- |
| GET | `/me` | member | global | Member, profile summary, onboarding, feature flags, pending deletion |
| PATCH | `/me` | member | memberWrite | Update names and locale |
| POST | `/me/consents` | member | memberWrite | Grant or revoke a consent version |
| GET | `/me/consents` | member | global | Consent history |
| POST | `/me/deletion` | member | tokenRedeem, memberWrite | Request deletion (7-day grace; re-confirm with otpCode, password or totpCode) |
| DELETE | `/me/deletion` | member | memberWrite | Cancel a scheduled deletion during the grace period |
| PUT | `/me/devices/{deviceId}` | member | memberWrite | Register or update this app install (push token stored for the future push adapter) |
| DELETE | `/me/devices/{deviceId}` | member | memberWrite |  |
| POST | `/me/export` | member | export | Build a data export (JSON + media links) and email a 7-day link |
| GET | `/me/notification-preferences` | member | global |  |
| PUT | `/me/notification-preferences` | member | memberWrite |  |
| GET | `/me/onboarding` | member | global | Next onboarding step, completed steps and missing fields |
| GET | `/me/sessions` | member | global | Signed-in devices |
| DELETE | `/me/sessions/{family}` | member | memberWrite | Sign one device out |

### media

| Method | Path | Who | Rate limit | Notes |
| --- | --- | --- | --- | --- |
| GET | `/media/{id}` | member | global | Status and URLs (CDN or 10-minute presigned) for the owner; public-bucket media is visible to anyone. Staff get `404` for private media: they use the audited `/admin/media/{id}/view` |
| POST | `/media/uploads` | member | uploadInit | Start an upload: presigned PUT under 8 MB, multipart (8 MB parts) above |
| POST | `/media/uploads/{id}/complete` | member | memberWrite | Finish an upload; processing is queued |
| POST | `/media/uploads/{id}/parts` | member | memberWrite | Re-issue part URLs to resume or retry a multipart upload |

### negotiations

| Method | Path | Who | Rate limit | Notes |
| --- | --- | --- | --- | --- |
| POST | `/negotiations/{id}/accept` | company | memberWrite |  |
| POST | `/negotiations/{id}/decline` | company | memberWrite |  |

### notifications

| Method | Path | Who | Rate limit | Notes |
| --- | --- | --- | --- | --- |
| GET | `/notifications` | member | global | Notification feed, newest first (rendered in the member's locale) |
| POST | `/notifications/read` | member | memberWrite |  |
| GET | `/notifications/unread-count` | member | global |  |

### openapi.json

| Method | Path | Who | Rate limit | Notes |
| --- | --- | --- | --- | --- |
| GET | `/openapi.json` | public | publicRead |  |

### public

| Method | Path | Who | Rate limit | Notes |
| --- | --- | --- | --- | --- |
| GET | `/public/app-config` | public | publicRead | Minimum app versions, maintenance, feature flags, upload limits, support contacts |
| GET | `/public/banners` | public | publicRead |  |
| GET | `/public/catalog` | public | publicRead | Categories, interests, niches, languages, cities, scene options, body types, disclosures |
| POST | `/public/contact` | public | contact | Landing-page contact form (emailed to support) |
| GET | `/public/listings/{slug}` | public | publicRead | Share-link preview of a LIVE listing (no budget details); includes `id` so app links can open the detail |
| GET | `/public/listings/index/shares` | public | publicRead | Lists LIVE share links in slug order for crawlable navigation and the sitemap. Optional `after` slug, `type` (`COLLAB` or `CASTING`), and `limit` (1–2500, default 2500). Returns `{ items: [{ slug, title, type, updatedAt }], nextCursor }`. |
| GET | `/public/pricing` | public | publicRead | Pricing for the landing page (CDN-cacheable) |

### reports

| Method | Path | Who | Rate limit | Notes |
| --- | --- | --- | --- | --- |
| POST | `/reports` | member | report | Report a member, listing, message or thread (one open report per target) |
| GET | `/reports/mine` | member | global |  |

### shortlists

| Method | Path | Who | Rate limit | Notes |
| --- | --- | --- | --- | --- |
| GET | `/shortlists` | company | global |  |
| POST | `/shortlists` | company | memberWrite |  |
| GET | `/shortlists/{id}` | company | global |  |
| PATCH | `/shortlists/{id}` | company | memberWrite |  |
| DELETE | `/shortlists/{id}` | company | memberWrite |  |
| PUT | `/shortlists/{id}/items/{talentId}` | company | memberWrite |  |
| DELETE | `/shortlists/{id}/items/{talentId}` | company | memberWrite |  |

### talent-search

| Method | Path | Who | Rate limit | Notes |
| --- | --- | --- | --- | --- |
| GET | `/talent-search` | company | search | Search talent (visible profiles; minors for verified companies only) |

### talent

| Method | Path | Who | Rate limit | Notes |
| --- | --- | --- | --- | --- |
| GET | `/talent/{id}` | company | search | Talent profile for companies (no contact details; minors for verified companies only) |
| GET | `/talent/me` | talent | global | Own talent profile with onboarding status |
| POST | `/talent/me/adult-handover` | talent | memberWrite | Switch a profile that turned 18 to adult mode (own KYC required) |
| PUT | `/talent/me/basic` | talent | memberWrite | Basic details; a DOB under 18 requires guardian details and hides the profile until consent |
| PUT | `/talent/me/casting` | talent | memberWrite | Casting tab: height, body type, screen age, scene comfort, skills, day rate |
| PUT | `/talent/me/categories` | talent | memberWrite |  |
| PUT | `/talent/me/creator` | talent | memberWrite | Creator tab: niches, rate card and up to 2 `sampleReelUrls` (https Instagram, YouTube or Facebook links; each counts toward the 2 sample reels alongside uploaded `SAMPLE_REEL` media) |
| PUT | `/talent/me/interests` | talent | memberWrite |  |
| PUT | `/talent/me/media/{slot}/{position}` | talent | memberWrite | Attach a READY media asset to a slot (3 casting photos, 2 reels, 1 showreel, 6 portfolio) |
| DELETE | `/talent/me/media/{slot}/{position}` | talent | memberWrite |  |
| GET | `/talent/me/rate-suggestions` | talent | global | Rate benchmarks for the talent's categories and follower tier |
| PUT | `/talent/me/rates` | talent | memberWrite |  |
| PUT | `/talent/me/social/{platform}` | talent | memberWrite | Self-reported social account (badge: self_reported) |
| DELETE | `/talent/me/social/{platform}` | talent | memberWrite |  |

### webhooks

| Method | Path | Who | Rate limit | Notes |
| --- | --- | --- | --- | --- |
| POST | `/webhooks/payments` | public | global | Payment provider webhook |

### operations

| Method | Path | Who | Rate limit | Notes |
| --- | --- | --- | --- | --- |
| GET | `/health` | public | global |  |
| GET | `/livez` | public | global |  |
| GET | `/metrics` | `Authorization: Bearer $METRICS_TOKEN` | global | Prometheus metrics; `404` without the token (required in production) |
| POST | `/api/v1/telemetry/web-vitals` | public + trusted origin | publicRead | Real-user Web Vitals (`LCP`, `INP`, `CLS`, `FCP`, `TTFB`) by normalized route (`204`) |

`/dev/fake-checkout/*` exists only with `PAYMENTS_PROVIDER=fake` (local and staging) and is refused in
production. `/metrics` needs `METRICS_TOKEN` (required in production, also on the worker's port 5010) and should
stay blocked at the edge as a second layer. The web BFF answers `404` for any path with a `.`, `..`,
empty or slash-containing segment, so it cannot be steered outside `/api/v1`.

## Uploads

1. `POST /media/uploads { kind, mime, sizeBytes, filename? }` → `{ mediaId, expiresAt, upload }`, where `upload` is
   `{ method: "PUT", url, headers }` for files up to 8 MB, or
   `{ method: "MULTIPART", uploadId, partSize, parts: [{ partNumber, url }] }` above.
2. Upload to B2 directly (presigned, 15 min). For multipart keep each part's `ETag`.
3. `POST /media/uploads/{id}/complete { parts? }` returns the current media view. Processing
   (sniffing, EXIF strip, resize, ffprobe limits) runs in the worker. In development the
   API also starts processing on upload confirmation or a status request from the owner.
   Status arrives as the `media.status` socket event or via
   `GET /media/{id}` (`PENDING_UPLOAD` → `UPLOADED` → `PROCESSING` → `READY` or `FAILED`).
4. Attach READY media (for example `PUT /talent/me/media/{slot}/{position}`).

KYC, GST and guardian documents are private: they are only reachable through 60-second presigned
links, and every staff view is audited.

## Payments

Production checkout uses Razorpay when configured. The disabled adapter returns `403 PURCHASES_DISABLED`. The fake adapter exercises the same fulfillment flow in local tests. The browser receives opaque checkout details. The API grants credits, plan entitlements, and promotions after a verified webhook or a captured order is confirmed through reconciliation. [Razorpay runbook](runbooks/razorpay.md)

GST invoices use CGST and SGST inside the seller's state or IGST for interstate sales, with gap-free numbering per financial year. Company owners manage purchases, subscriptions, promotions, and invoice downloads.

## Company workspaces and identity

`GET /me` includes `companyRole`, `companySeatLocked`, and `deletionFactor`. A company seat is required for marketplace routes. An unavailable seat returns `403 COMPANY_SEAT_LOCKED`. Company members can operate company listings, applications, shortlists, invitations, and chat with their own unread counts. Owner-only endpoints return `403 COMPANY_OWNER_REQUIRED` to other members.

| Method and path | Contract |
| --- | --- |
| `GET /company/team` | Company members, roles, last-active times, seats in use, and seat limit. The owner also sees open invites. |
| `POST /company/team/invites` | Owner sends `{ email, name }`. Returns `201` or `409 SEAT_LIMIT_REACHED`. |
| `DELETE /company/team/invites/:id` | Owner revokes the invitation. |
| `DELETE /company/team/:memberId` | Owner removes a teammate and revokes the teammate's sessions. |
| `GET /company/activity` | The workspace's latest 20 application events, post submissions, and conversation unlocks. |
| `GET /auth/company-invites/:token` | Public preview with company name, invitee name, and expiry. |
| `POST /auth/company-invites/accept` | `{ token, phone, code, deviceId, consents }` verifies a new phone and issues a company member session. |
| `POST /auth/google` | `{ idToken, deviceId?, accountType?, name?, workEmail?, consents? }` verifies Google credentials for a marketplace member and issues a session; optional `name`/`workEmail` seed initial profile details on creation (`B_041`). `POST /auth/otp/verify` also accepts optional `name` and `workEmail` when creating new accounts. `GET /auth/config` advertises the flag and web client ID. |
| `POST /me/deletion` | Account re-confirmation can use `googleIdToken` for an account whose sole factor is Google. |

## Marketplace additions

- `/talent/me/links` manages profile links. `/talent/me/social/:platform/connect` returns the provider URL, and `/social/callback/:platform` completes the connection. Companies get contact-free profile views before an unlock. Verified social stats sync separately from self-reported statistics.
- `/company/search` searches talent, posts, and applications within the signed-in workspace. `/company/dashboard` includes weekly listing views and reviewed applicant counts. Listing feeds include `total` and `totalCapped`. Talent and applicant search accept the added engagement, screen age, verified, follower, and rate filters where applicable.
- `POST /listings/:id/revise` takes a live post offline for re-review. The roles update accepts existing IDs to preserve applications. `/listings/:id/promote` uses a plan slot or starts checkout for a fixed featured or boost product.
- `GET /chat/unlock-quote` supplies the applicable cost. Sending the accepted `expectedCost` with the unlock gives a conflict response if the price has changed. `GET /chat/leads` lists shortlisted applicants without existing threads.
- `/invitations`, `/invitations/mine`, `/invitations/sent` and the `accept`, `decline`, and `cancel` actions cover invitations to live posts. A funded acceptance creates an applicant-priced conversation. Applicants and shortlists have gated CSV exports.
- `GET /support/threads/team/summary` returns `{thread:null}` before the first staff message, then the authenticated member’s support thread with a 160-character preview. Support thread responses include `isTeam` for sidebar unread counts. Only this result represents the verified Team Broadcasting identity. Use the existing member message and read endpoints with its ID.
- Staff with `support.manage` use `GET /admin/support/threads/team/:memberId/messages` with support pagination (`before`, `after`, `limit`) for an audited page of messages. Empty history does not create a thread. POST to the same path with `{text,clientMsgId}` (1–4000 characters, nonblank, UUID retry key) returns the staff message (201). The first send creates the private thread for an active or suspended member. Existing support events and notification links apply.
- `/support/threads` is available to suspended members for appeals. `/admin/support/threads` requires the support permission. Staff queue, profile, billing, and analytics routes retain their section permissions.
