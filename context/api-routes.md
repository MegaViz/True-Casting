---
last_updated: 2026-12-17
status: stable
---
# API routes

Backend: `nestjs-backend/` (port 5003). Check this list before adding an endpoint. Detailed request/response contract: `docs/API.md`; error codes: `docs/ERRORS.md`; machine-readable request schemas: `GET /api/v1/openapi.json`.

**Auth column legend:** `JWT` = default global guard (any signed-in member); `Public` = `@Public()`; `TALENT` / `COMPANY` = `@AccountType(...)`; `Admin` / `Admin+Support` = `@Roles(...)` (staff routes are further gated by section permissions from `common/auth/permissions.ts`). Every mutating route should also carry a zod DTO, `@RateLimit(...)`, and `@RequireTrustedOrigin()` (see [code-quality.md](code-quality.md)). Prefix is `/api/v1` unless stated.

Extracted from controller decorators on 2026-11-28; method-level guards beyond those listed (rate-limit policy, trusted origin, section permission) are in the controller source.

## Infrastructure — [architecture](architecture.md)

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/` | Public | Service status metadata |
| GET | `/favicon.ico` | Public | `204 No Content` (silences browser 404s) |
| GET | `/health`, `/readyz`, `/api/v1/health` | Public | Readiness |
| GET | `/livez` | Public | Liveness |
| GET | `/metrics` | Public (token-protected in production via `METRICS_TOKEN`) | Prometheus |
| POST | `/api/v1/telemetry/web-vitals` | Public (`@RequireTrustedOrigin`) | RUM Web Vitals counters/histograms (`204 No Content`) |
| GET | `/api/v1/openapi.json` | Public | OpenAPI request schemas |

## Auth & sessions — [auth-and-sessions](features/auth-and-sessions.md)

Mounted at both `/api/auth/*` and `/api/v1/auth/*`.

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| POST | `/auth/signup` | Public | Email signup (flag-gated: `EMAIL_SIGNUP_ENABLED`) |
| POST | `/auth/check-account` | Public | Username/email availability (enumeration oracle by design, rate limited) |
| POST | `/auth/sign-in` | Public | Email/username + password |
| POST | `/auth/refresh` | Public | Rotate refresh token |
| POST | `/auth/sign-out` | Public | Revoke session |
| POST | `/auth/change-password` | JWT | |
| POST | `/auth/revoke-all` | JWT | Sign out everywhere |
| GET | `/auth/me` | JWT | Session payload |
| GET | `/auth/config` | Public | Auth feature flags for clients |
| POST | `/auth/verify-email`, `/auth/resend-verification` | Public | |
| POST | `/auth/request-password-reset`, `/auth/reset-password` | Public | Neutral request; reset needs `code` or `recoveryCode` with 2FA; returns `{ surface }` |
| POST | `/auth/otp/request`, `/auth/otp/verify` | Public | Phone OTP (talent/company) |
| POST | `/auth/google` | Public | Verify a Google ID token for talent or company and issue a session |
| GET | `/auth/company-invites/:token` | Public | Preview a valid team invitation |
| POST | `/auth/company-invites/accept` | Public | Verify a new phone by OTP, join a team, and issue a session |
| POST | `/auth/mfa/verify`, `/auth/mfa/email/send` | Public | Second factor of a sign-in (authenticator or emailed code, or recovery code) |
| GET | `/auth/security` | JWT | 2FA state |
| POST | `/auth/reauth`, `/auth/reauth/email-code` | JWT | Re-authentication (10 min) |
| POST | `/auth/mfa/totp/setup`, `/auth/mfa/totp/confirm`, `/auth/mfa/email/setup`, `/auth/mfa/email/confirm`, `/auth/mfa/recovery-codes`, `/auth/mfa/disable` | JWT + re-auth | Manage 2FA |
| POST | `/auth/email/change`, `/auth/email/confirm` | JWT + re-auth | Add or change the account email |
| POST | `/auth/staff/accept-invite` | Public | Accept admin invite |
| GET | `/me/sessions` | JWT | List sessions (families) |
| DELETE | `/me/sessions/:family` | JWT | Revoke one session |
| POST | `/me/deletion` | JWT | Request account deletion |

## Accounts & onboarding — [accounts-and-onboarding](features/accounts-and-onboarding.md)

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET / PATCH | `/me` | JWT | Own account |
| GET | `/me/onboarding` | JWT | Current step + resume info |
| PUT / DELETE | `/me/devices/:deviceId` | JWT | Register / revoke device (push token) |
| POST / GET | `/me/consents` | JWT | Grant/revoke, list consents |
| POST | `/me/export` | JWT | Request data export (job `export.build`) |
| DELETE | `/me/deletion` | JWT | Cancel pending deletion |

## Talent profile — [talent-profile](features/talent-profile.md)

| Method | Path | Auth |
| --- | --- | --- |
| GET | `/talent/me` | TALENT |
| PUT | `/talent/me/handle` (once per 30 days; `HANDLE_*` errors) | TALENT |
| PUT | `/talent/me/basic`, `/me/categories`, `/me/interests`, `/me/creator`, `/me/casting`, `/me/rates` | TALENT |
| PUT / DELETE | `/talent/me/social/:platform` | TALENT |
| POST | `/talent/me/social/:platform/connect` | TALENT |
| GET | `/social/callback/:platform` | Public with single-use OAuth state |
| GET / POST / DELETE | `/talent/me/links`, `/talent/me/links/:id` | TALENT |
| PUT / DELETE | `/talent/me/media/:slot/:position` | TALENT |
| GET | `/talent/me/rate-suggestions` | TALENT |
| GET | `/talent/me/stats` | TALENT (7d, prev-7d, and total profile views) |
| GET | `/talent/:id` | COMPANY (public view; no contact data) |

## Company profile — [company-profile](features/company-profile.md)

| Method | Path | Auth |
| --- | --- | --- |
| GET / PUT | `/company/me` | COMPANY read, owner write |
| PUT | `/company/me/handle` (once per 30 days) | Company owner |
| POST | `/company/me/work-email/send-code`, `/company/me/work-email/verify` | Company owner |
| GET | `/company/team`, `/company/activity`, `/company/search`, `/company/dashboard` | COMPANY with an active seat |
| POST | `/company/team/invites` | Company owner |
| DELETE | `/company/team/invites/:id`, `/company/team/:memberId` | Company owner |
| GET / POST | `/company/me/representative-id` | COMPANY read, owner write |

## Verification & KYC — [verification-and-kyc](features/verification-and-kyc.md)

| Method | Path | Auth |
| --- | --- | --- |
| POST / GET | `/company/me/verification` | COMPANY |
| POST | `/kyc/submissions` | TALENT |
| GET | `/kyc/submissions/mine` | TALENT |
| POST | `/guardian-consent` | TALENT |
| POST | `/talent/me/adult-handover` | TALENT |
| GET | `/admin/verifications/:type` | Admin+Support |
| GET | `/admin/verifications/:type/:id` | Admin+Support |
| POST | `/admin/verifications/:type/:id/approve`, `/reject` | Admin+Support |

## Media — [media-uploads](features/media-uploads.md)

| Method | Path | Auth |
| --- | --- | --- |
| POST | `/media/uploads` | JWT |
| POST | `/media/uploads/:id/parts` | JWT |
| POST | `/media/uploads/:id/complete` | JWT. Queues processing and starts it directly in development. |
| GET | `/media/:id` | JWT (owner/permitted) |
| GET | `/admin/media/:id/view` | Admin+Support (private doc view) |

## Listings — [listings](features/listings.md)

| Method | Path | Auth |
| --- | --- | --- |
| POST | `/listings` | COMPANY |
| GET | `/listings/mine` (`status`, `type`; rows carry `newApplicantsCount`) | COMPANY |
| DELETE | `/listings/:id` (delete unused `DRAFT`) | COMPANY |
| PATCH | `/listings/:id` | COMPANY |
| PUT | `/listings/:id/roles` | COMPANY |
| GET | `/listings/:id/preview` | COMPANY |
| POST | `/listings/:id/submit`, `/close`, `/complete` | COMPANY |
| POST | `/listings/:id/feature` | COMPANY (billing controller; buys featured placement) |
| GET | `/public/listings/:slug` | Public (share page; `company.handle` links `/c/handle`) |
| GET | `/public/handles/check?handle=`, `/public/handles/suggestions?name=` | Public (`handleCheck` rate limit) |
| GET | `/public/profiles/:handle` | Public: `live` / `moved` (retired handle), 404 hidden/minor/unknown, 410 deleted |
| GET | `/public/profiles/index?type=talent\|company` | Public (sitemap, cursor by handle) |
| GET | `/public/listings/index/shares` | Public (paginated LIVE share links and modification dates) |
| GET | `/admin/listings`, `/admin/listings/:id` | Admin+Support |
| POST | `/admin/listings/:id/approve`, `/reject`, `/remove` | Admin+Support |
| POST | `/admin/listings/:id/feature` | Admin |

## Feed & search — [feed-and-search](features/feed-and-search.md)

| Method | Path | Auth |
| --- | --- | --- |
| GET | `/feed/all`, `/feed/collabs`, `/feed/casting` (`?sort=match\|recent`) | TALENT |
| GET | `/feed/summary` | TALENT (`newMatches`, `topMatchPercent`) |
| GET | `/feed/saved` | TALENT (bookmarked listings) |
| PUT / DELETE | `/feed/saved/:listingId` | TALENT (bookmark / unbookmark listing) |
| GET | `/listings/:id` | JWT (detail incl. has-applied flag) |
| GET | `/talent-search` | COMPANY |
| GET / POST | `/shortlists` | COMPANY |
| GET / PATCH / DELETE | `/shortlists/:id` | COMPANY |
| PUT / DELETE | `/shortlists/:id/items/:talentId` | COMPANY |

## Applications & negotiation — [applications-and-negotiation](features/applications-and-negotiation.md)

| Method | Path | Auth |
| --- | --- | --- |
| POST | `/applications` | TALENT |
| GET | `/applications/mine` | TALENT |
| GET | `/applications/:id`, `/applications/:id/timeline` | JWT (participant) |
| POST | `/applications/:id/withdraw` | TALENT |
| POST | `/applications/:id/negotiations` | TALENT |
| GET | `/listings/:id/applicants` | COMPANY |
| POST | `/listings/:id/applicants/decline-remaining` | COMPANY |
| POST | `/applications/:id/shortlist`, `/decline`, `/select`, `/complete` | COMPANY |
| GET | `/applications/:id/audition` | COMPANY |
| POST | `/negotiations/:id/accept`, `/decline` | COMPANY |

## Chat — [chat](features/chat.md)

| Method | Path | Auth |
| --- | --- | --- |
| POST | `/chat/unlock` | COMPANY (spends credits, idempotent) |
| GET | `/chat/threads`, `/chat/threads/:id` | JWT (participant) |
| GET / POST | `/chat/threads/:id/messages` | JWT (participant) |
| POST | `/chat/threads/:id/read` | JWT |
| PUT / DELETE | `/e2ee/devices/:deviceId` | JWT (register or rotate / revoke this member's E2EE device) |
| GET | `/e2ee/devices` | JWT |
| POST | `/e2ee/devices/:deviceId/key-packages` | JWT |
| GET | `/e2ee/devices/:deviceId/key-packages/count` | JWT |
| POST | `/e2ee/key-packages/claim` | JWT (thread participant) |
| GET | `/e2ee/threads/:id/devices` | JWT (thread participant) |
| POST | `/e2ee/threads/:id/commits` | JWT (one commit per epoch) |
| GET | `/e2ee/inbox` | JWT (own device) |
| POST | `/e2ee/inbox/ack` | JWT (own device) |
| GET / PUT / DELETE | `/e2ee/backup` | JWT |
| POST | `/e2ee/telemetry` | JWT (coded decrypt-failure counts) |
| GET | `/chat/threads/:id/agreed-terms` | JWT |
| POST | `/chat/threads/:id/agreed-terms` | COMPANY |
| POST | `/agreed-terms/:id/confirm` | TALENT |
| POST | `/chat/threads/:id/post-link` | TALENT |
| GET / POST / DELETE | `/admin/offensive-terms` (`:id` on delete) | Admin+Support |

Socket.io `/chat` namespace events are listed in `docs/REALTIME.md` and [realtime-and-jobs](features/realtime-and-jobs.md).

## Credits & billing — [credits-and-billing](features/credits-and-billing.md)

| Method | Path | Auth |
| --- | --- | --- |
| GET | `/credits/wallet`, `/credits/ledger` | COMPANY |
| GET | `/billing/catalog`, `/billing/orders`, `/billing/orders/:id`, `/billing/invoices/:id/pdf` | COMPANY |
| POST | `/billing/orders` | Company owner (idempotent) |
| GET | `/billing/subscriptions/current` | COMPANY |
| POST / DELETE | `/billing/subscriptions` / `/billing/subscriptions/current` | Company owner |
| POST | `/listings/:id/promote`, `/listings/:id/feature` | Company owner (idempotent) |
| GET | `/public/pricing` | Public |
| POST | `/webhooks/payments` | Public (signature-verified) |
| GET / POST | `/dev/fake-checkout/:orderId` (`/:orderId/:outcome`) | Public, only meaningful with the `fake` payments adapter |
| GET | `/admin/orders`, `/admin/payments`, `/admin/credits/ledger` | Admin+Support |
| POST | `/admin/credits/adjust`, `/admin/orders/:id/refund` | Admin+Support (permission-gated) |
| GET/POST/PUT/DELETE | `/admin/credit-packs`, `/admin/plans` (+ `:id`) | Admin+Support (pricing permission) |

## Notifications — [notifications](features/notifications.md)

| Method | Path | Auth |
| --- | --- | --- |
| GET | `/notifications`, `/notifications/unread-count` | JWT |
| POST | `/notifications/read` | JWT |
| GET / PUT | `/me/notification-preferences` | JWT |
| GET / POST | `/email/unsubscribe?token=` | Public (HMAC token; POST is RFC 8058 one-click) |

## Invitations and support

| Method | Path | Auth |
| --- | --- | --- |
| POST | `/invitations` | Verified COMPANY |
| GET | `/invitations/sent`, `/invitations/mine` | COMPANY and TALENT respectively |
| POST | `/invitations/:id/accept`, `/invitations/:id/decline`, `/invitations/:id/cancel` | TALENT for accept or decline, COMPANY for cancel |
| GET | `/support/threads/team/summary` | Member’s private staff-initiated thread or null |
| GET / POST | `/admin/support/threads/team/:memberId/messages` | Staff with `support.manage`, audited history and first send or reply |
| GET / POST | `/support/threads` | JWT, including suspended members. Support thread DTOs include `isTeam`. |
| GET | `/support/threads/:id`, `/support/threads/:id/messages` | Thread owner |
| POST | `/support/threads/:id/messages`, `/support/threads/:id/read` | Thread owner |
| GET / POST | `/admin/support/threads`, `/admin/support/threads/:id` and actions `messages`, `assign`, `resolve`, `reopen`, `read` | Staff with `support.manage` |

## Safety — [safety-and-moderation](features/safety-and-moderation.md)

| Method | Path | Auth |
| --- | --- | --- |
| POST | `/reports` | JWT |
| GET | `/reports/mine` | JWT |
| POST / GET | `/blocks`; DELETE `/blocks/:memberId` | JWT |
| GET | `/admin/reports`, `/admin/reports/:id` | Admin+Support |
| POST | `/admin/reports/:id/assign`, `/start`, `/resolve` | Admin+Support |

## Admin — [admin-panel](features/admin-panel.md)

All under `/admin`, class-level `@Roles("Admin","Support")`; `Admin`-only where noted.

| Method | Path | Auth |
| --- | --- | --- |
| GET | `/admin/me/permissions`, `/admin/dashboard`, `/admin/analytics` | Admin+Support |
| GET | `/admin/users`, `/admin/users/:id` | Admin+Support |
| PUT | `/admin/users/:id/handle` (audited `profile.handle_rename`, skips the 30-day limit) | users.moderate |
| POST | `/admin/users/:id/warn`, `/suspend`, `/block`, `/reactivate`, `/revoke-sessions` | Admin+Support |
| GET | `/admin/team`, `/admin/roles` | Admin+Support |
| POST | `/admin/team/invites`; DELETE `/admin/team/invites/:id` | Admin |
| POST / PUT / DELETE | `/admin/roles`, `/admin/roles/:id` | Admin |
| PATCH | `/admin/team/:id`; POST `/admin/team/:id/deactivate` | Admin |
| GET | `/admin/insights/:view` (`engagement`, `retention`, `funnels`, `marketplace`, `revenue`, `adoption`, `operations`) | `analytics.read` |
| GET | `/admin/listings/:id/performance` | `listings.moderate` |
| GET | `/admin/users/:id/activity` | `users.read` (audited) |
| GET | `/admin/system/health`, `/admin/system/errors` (includes `OUTBOX_PARKED` job incidents), `/admin/system/events` | Admin |
| POST | `/admin/system/errors/:fingerprint/resolve` | Admin |
| GET | `/admin/audit-logs` (`action`, `requestId`, `from`, `to` filters) | Admin |
| GET | `/admin/auth-events` (`type`, `memberId`, `ip`, `from`, `to`, `cursor`) | Admin (`audit.read`) |
| GET, PUT | `/admin/security-policy` | Admin (`team.manage`; PUT re-auth) |
| POST | `/admin/team/:id/mfa-reset`, `/admin/users/:id/mfa-reset` | Admin (re-auth, reason) |
| GET | `/admin/queues`, `/admin/queues/:queue/failed` | Admin+Support |
| POST | `/admin/queues/:queue/jobs/:jobId/retry` | Admin |

## Catalog, config & content — [catalog-and-config](features/catalog-and-config.md)

| Method | Path | Auth |
| --- | --- | --- |
| GET | `/public/catalog`, `/public/app-config` | Public |
| GET | `/banners` | JWT |
| GET | `/public/banners` | Public |
| POST | `/public/contact` | Public (contact form, rate limited) |
| GET/POST/PUT/DELETE | `/admin/catalog/:kind` (`:id`) | Admin |
| POST | `/admin/disclosures` | Admin |
| GET/PUT/DELETE | `/admin/rate-benchmarks` | Admin |
| GET / PUT | `/admin/pricing-settings`, `/admin/app-config` | Admin |
| GET/POST/PUT/DELETE | `/admin/banners` (`:id`) | Admin |

## Next.js (web) routes — [web-app-shell](features/web-app-shell.md)

| Path | Purpose |
| --- | --- |
| `/api/auth/[...path]`, `/api/v1/[...path]` | BFF proxy to the API (GET/POST/PUT/… handlers) |
| `/api/health` | Web health check (dynamic) |
| `/.well-known/apple-app-site-association`, `/.well-known/assetlinks.json` | App-link files (env: `APPLE_TEAM_ID`, `IOS_BUNDLE_ID`, `ANDROID_APP_PACKAGE`, `ANDROID_CERT_SHA256`) |
| `/robots.txt`, `/sitemap.xml`, `/manifest.webmanifest` | SEO/PWA |

## December 12 retest

The billing catalog supplies a test pack when inventory is empty on a non-production fake gateway. Order validation uses the same availability rules.
