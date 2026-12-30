# AI_CONTEXT.md

> Single entry point for AI agents and developers. If this file and the code
> disagree, the code wins; update this file when you change structure or contracts.

## What this repository is

**True Casting**: one marketplace for Brand Collaborations (influencer
marketing) and Casting Calls (film, OTT, ads). This repository holds the web
(marketing website, Super Admin panel, company web access) and the API that
also serves the React Native mobile app (`my-expo-app/`).

The product specification, roles, data model plan and phase plan live in
[`docs/PROJECT_SPEC.md`](docs/PROJECT_SPEC.md) and
[`docs/plans/`](docs/plans/). The Phase 1 backend
([`docs/plans/PHASE_1_BACKEND.md`](docs/plans/PHASE_1_BACKEND.md)) is implemented:
phone OTP + email/password auth with staff MFA, onboarding, talent and company
profiles, media, verification and KYC, listings, feed and search,
applications, chat, credits, billing (GST invoices), notifications, safety,
admin and platform jobs. See [`README.md`](README.md) for setup,
[`docs/API.md`](docs/API.md) for the HTTP contract,
[`docs/ERRORS.md`](docs/ERRORS.md) for error codes and
[`docs/REALTIME.md`](docs/REALTIME.md) for Socket.io events.

## Stack

| Layer | Technology |
| --- | --- |
| Web | Next.js 16 (App Router, React 19), TypeScript, Tailwind CSS 4, Radix UI, TanStack Query, react-hook-form + zod |
| API | `nestjs-backend/`: NestJS 12 + Fastify 5, Prisma 7 (`@prisma/adapter-pg`), PostgreSQL 16, argon2, zod 4, React Email + Resend, pino, prom-client |
| Jobs + realtime | Redis (cache + queue instances), BullMQ worker process (`dist/worker.js`) with a transactional outbox, Socket.io with the Redis adapter |
| Storage | Backblaze B2 (S3 API, presigned uploads), sharp + ffprobe/ffmpeg processing |
| Tooling | Biome (lint + format), Jest unit + e2e (embedded PostgreSQL 16 locally, service containers in CI), Conventional Commits (by convention, no hooks) |

Ports: web 3000, API 5003, worker health/metrics 5010.

## Brand system ("Spotlight")

Premiere Red `#D7263D` (dark `#FF5C70`) is the primary; Spotlight Gold `#F2A93B` the secondary highlight. Light mode is warm ivory (`--bg #FBF8F4`), dark mode velvet night (`--bg #0B0910`). Values live in `config/project.ts` (`colors`) and the tokens in `app/globals.css`; backgrounds are `.tc-stage` (hero spotlight), `.tc-velvet` (deep band), `.tc-grain-layer` (`src/styles/components.css`). Type: Bricolage Grotesque (display, `font-display`), Plus Jakarta Sans (UI, `font-sans`), Noto Sans Telugu / Devanagari fallbacks, set in `app/layout.tsx`.

## Data model (`nestjs-backend/prisma/schema.prisma`)

`Member` (auth fields plus `phoneE164`, `accountType` TALENT|COMPANY|STAFF,
`status` ACTIVE|SUSPENDED|BLOCKED|PENDING_DELETION|DELETED (`isActive` is kept
in sync by a trigger), `onboardingStep`, `locale`, MFA fields), sessions,
devices, consents; catalog tables; `MediaAsset`; talent profile tables, social
accounts, KYC and guardian consent; company profile and verification; wallets
and the append-only `credit_ledger`; packs, plans, subscriptions, orders,
payments, invoices (gap-free `invoice_sequences`); listings, roles,
applications, negotiations, auditions, shortlists; chat threads, messages,
agreed terms; notifications; reports, blocks, moderation actions, append-only
`audit_logs`; `outbox`, `app_config`, `idempotency_keys`, `daily_metrics`.
Roles: `Admin` (Super Admin) | `Manager` (unused in v1) | `Support` (Trust &
Safety Moderator) | `member`. Partial/GIN/trigram indexes, CHECKs and triggers
live in raw-SQL migrations; `prisma migrate diff` must stay empty. Change the
schema with `npm run db:migrate` in `nestjs-backend/`.

## Where things live

```
nestjs-backend/src/app.module.ts            global guards (origin → rate limit → JWT → roles → access → member rate limit), filter, idempotency interceptor; import new modules here
nestjs-backend/src/worker.module.ts         worker process: BullMQ consumers, schedules, outbox relay; processors in src/processors.module.ts
nestjs-backend/src/bootstrap/http-app.ts    Fastify app factory shared by main.ts and the e2e harness
nestjs-backend/src/core/                    errors, crypto, prisma, redis, cache, rate limiter, queue + outbox, storage, adapters, i18n, session, audit, realtime, idempotency, openapi
nestjs-backend/src/modules/<domain>/        auth, accounts, catalog, media, talent, company, credits, verification, listings, feed, applications, talent-search, notifications, chat, billing, reports, blocks, safety, content, admin, platform, health
nestjs-backend/src/common/                  decorators (@Public, @Roles, @AccountType, @RateLimit, @RequireTrustedOrigin, @CurrentUser, ZBody/ZQuery/ZParam, @Idempotent), guards, permissions, http adapter, pagination
nestjs-backend/src/integrations/            provider adapters: storage-b2/memory, otp-console, noop channels, payments disabled/fake, kyc-manual, identity-local, email-resend
nestjs-backend/src/config/env.validation.ts validated env; production fails fast on unsafe adapters and secrets
nestjs-backend/test/                        e2e suites + harness (real Postgres + Redis, jobs inline)
my-expo-app/                                Expo (React Native) app for talent and companies; see my-expo-app/README.md
app/(landing)/                              marketing site (features, about, contact, faq, legal)
app/(landing)/l/[slug]/                     public share page of a live listing; app/.well-known/ = app-link files
app/(app)/auth/                              sign-in (phone OTP/email), signup (Figma: role → OTP access → company details → business proof), staff (password + TOTP), staff/mfa-setup, staff/accept, forgot/reset password, verify-email
app/(app)/(talent)/member/                   member area for talent accounts (feeds, apply, applications, chat, profile setup, settings)
app/(app)/(company)/company/               company portal (onboarding, listings, applicants, talent search, shortlists, chat, notifications, wallet, settings)
app/(app)/(admin)/admin/                    admin panel, served on admin.<domain> by proxy.ts (role-scoped by /admin/me/permissions)
components/layout/                          app shell (sidebar, header, bottom dock, mobile drawer); nav comes from shell-config.tsx per surface
components/company/ components/admin/       feature components; components/shared/ = cross-surface pieces (listing view, report dialog, page parts)
lib/api/                                    typed API client, ApiError + code→copy map, query keys, per-domain hooks, response types (see docs/WEB.md)
lib/realtime/ lib/upload/                   Socket.io client; direct-to-storage uploader
components/landing/                         marketing sections, navbar, footer, marketing-kit primitives
proxy.ts                                    admin host routing, CSP (nonce on app surfaces, none on the static marketing site)
app/(landing)/layout.tsx, app/(app)/layout.tsx  the two root layouts (marketing: static, CDN-cacheable; app: per-request nonce); shared pieces in lib/root-layout.ts + components/providers/root-providers.tsx; app/global-not-found.tsx = 404
lib/auth-context.tsx                        session owner (useAuth): OTP, staff MFA, sign-out
lib/bff-api-client.ts                       in-memory access token, Web Lock refresh + cross-tab broadcast
lib/server/                                 BFF proxy, origin check and client-IP signing (bff-security.ts), public API reads for landing pages
components/ui/                              design-system primitives (reuse; do not add another component library)
config/project.ts                           project identity; `npm run sync:project` copies it into the API
seed/demo/content/                          marketing FAQ content
```

## Account approval

Every talent and company account is approved by hand in the admin panel after the document review
(talent: Aadhaar or PAN plus a selfie, or guardian documents for minors; companies: one business
proof). The upload is a required onboarding step on mobile and web; until approval members can
browse, but applying, publishing listings and unlocking chats are refused by the API. The pending
state is shown by `ApprovalCard` (mobile) and `ApprovalNotice` (web).

## Rules for changes

1. Do not weaken the auth layer: token hashing, refresh rotation + reuse detection, the per-request session check, lockout, and anti-enumeration responses stay. Auth changes planned in `docs/PROJECT_SPEC.md` §4 are reviewed additions, not rewrites.
2. Every new endpoint: the default global JWT guard (no `@Public()` unless the route is genuinely public), `@Roles(...)` when restricted, a zod DTO, a `@RateLimit(...)` policy, and `@RequireTrustedOrigin()` when it mutates state (the origin check applies to cookie-bearing requests; mobile bearer requests carry no cookies).
3. Register new modules only in `nestjs-backend/src/app.module.ts`.
4. A change to the HTTP contract updates `docs/API.md`.
5. Read brand values from `config/project.ts` (`project.*`); never hardcode names, domains or colors. Colors come from the CSS tokens in `src/styles/theme.css`.
6. Do not store tokens or personal data in `localStorage`/`sessionStorage`.
7. TypeScript strict, no new `any`, Biome clean, Conventional Commits. No dead code or unused imports.
8. Marketing copy: no invented testimonials, logos or usage numbers.

## Checks

```powershell
# web (repo root)
npm run type-check; npm run lint; npm test; npm run build; npm run check:project
# mobile (my-expo-app)
npm run typecheck; npm run lint; npm test
# API (nestjs-backend)
npx tsc --noEmit; npm run lint; npm run test:unit; npm run test:e2e; npm run build
```

`test:e2e` starts an embedded PostgreSQL 16 (or uses `E2E_DATABASE_URL`) and needs a local Redis
(`E2E_REDIS_URL`, default `redis://127.0.0.1:6379/15`) and ffmpeg on `PATH` for video tests.

## Known limits

- Provider adapters are safe placeholders until contracts exist (ADR 0006): payments are off in production, phone OTP needs an SMS adapter before it can be enabled, KYC and social checks are manual.
- No Sentry SDK yet (structured pino logs + Prometheus metrics only); the queue dashboard is the JSON `/api/v1/admin/queues` endpoints rather than Bull Board.
- OpenAPI documents request schemas; response schemas are not declared per endpoint yet.
- `te` and `hi` message catalogs (`src/core/i18n/`) fall back to English until translations are supplied.
- Infrastructure provisioning and backup scripts are not part of this repository yet. The k6 load script is `nestjs-backend/test/load/flows.js`; baselines and dashboards: `docs/runbooks/performance-baseline.md`.
- The email transport is Resend only; another provider needs a new `src/integrations/email-<provider>/` exporting `createEmailTransport`.
- Sign-up checks username/email availability through `/check-account`, which is rate limited but is an enumeration oracle by design (UX trade-off).
