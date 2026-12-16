# Phase 1: Backend Implementation Plan

> **Product:** True Casting (Brand Collabs + Casting Calls marketplace)
> **Phase goal:** a complete, production-ready backend (`nestjs-backend/`) that serves the web (Phase 2) and the React Native app (Phase 3) with every PRD feature, deployed on the Hostinger KVM 2 VPS.
> **Design reference:** [`docs/BACKEND_ARCHITECTURE.md`](../BACKEND_ARCHITECTURE.md) (the "why"). This file is the "what and in which order". Where they differ, this plan wins, because it reflects the later decisions listed in §1.2.
> **Repository rules:** [`AI_CONTEXT.md`](../../AI_CONTEXT.md) and [`AGENTS.md`](../../AGENTS.md) apply to every task.

---

## Contents

1. [Scope and decisions](#1-scope-and-decisions)
2. [Target stack and new dependencies](#2-target-stack-and-new-dependencies)
3. [Target folder structure](#3-target-folder-structure)
4. [Engineering standards and Definition of Done](#4-engineering-standards-and-definition-of-done)
5. [Milestone plan overview](#5-milestone-plan-overview)
6. [M0: Repository and tooling](#m0-repository-and-tooling)
7. [M1: Core platform layer](#m1-core-platform-layer)
8. [M2: Authentication extension and hardening](#m2-authentication-extension-and-hardening)
9. [M3: Accounts, catalog, profiles and media](#m3-accounts-catalog-profiles-and-media)
10. [M4: Verification, KYC and guardian consent](#m4-verification-kyc-and-guardian-consent)
11. [M5: Listings, feeds, applications, negotiation, audition, talent search](#m5-listings-feeds-applications-negotiation-audition-talent-search)
12. [M6: Real-time layer, notifications and chat](#m6-real-time-layer-notifications-and-chat)
13. [M7: Credits, billing and invoices](#m7-credits-billing-and-invoices)
14. [M8: Safety, moderation and admin APIs](#m8-safety-moderation-and-admin-apis)
15. [M9: Account lifecycle and compliance](#m9-account-lifecycle-and-compliance)
16. [M10: Production hardening, deployment and handover](#m10-production-hardening-deployment-and-handover)
17. [Testing strategy](#17-testing-strategy)
18. [Environment variables](#18-environment-variables)
19. [Migration sequence](#19-migration-sequence)
20. [Phase 1 exit criteria and handover to Phases 2 and 3](#20-phase-1-exit-criteria-and-handover-to-phases-2-and-3)

---

## 1. Scope and decisions

### 1.1 In scope

Every backend capability in the PRD and in `BACKEND_ARCHITECTURE.md` §1:

- Auth and onboarding (phone OTP for talent/companies, email + password + TOTP for staff), roles, account status.
- Talent profile (basic, categories, interests, Creator tab, Casting tab, rates), company profile, work-email verification.
- Media uploads (photos, reels, showreels, audition videos, documents) to Backblaze B2.
- Company verification, talent KYC and minor/guardian consent (manual admin review).
- Brand Collabs and Casting Calls (create, review, publish, feeds, search, filters, disclosures, featured).
- Applications, status pipeline, timeline, negotiation, audition video.
- Talent search and shortlists.
- Real-time chat over Socket.io (masking, offensive-language flagging, agreed terms, report/block).
- Real-time notifications over Socket.io + in-app notification feed + email (Resend).
- Credits (wallet, ledger, unlock, 72-hour refund), credit packs, plans, orders, GST invoices.
- Reports, blocks, moderation, all admin APIs (dashboard, verifications, listings, reports, users, payments, pricing, banners, catalog, analytics, team, audit).
- Account deletion and data export.
- Production deployment on KVM 2 with backups, monitoring and rollback.

### 1.2 Decisions that change the architecture document

| Topic | Decision for this phase |
| --- | --- |
| Mobile client | **React Native** (Phase 3), not Flutter. The API is client-agnostic; mobile clients identify with `X-Client: mobile` |
| Third-party integrations | **Only Resend (email) and Backblaze B2 (storage) are integrated.** Everything else is built behind an interface with a local adapter (table below) so it can be plugged in later without touching business code |
| Real-time | Socket.io for **chat and notifications**, Redis adapter for multi-process fan-out |
| Cache and queues | Redis (two instances: cache and queue) + BullMQ |

### 1.3 Integration adapters (what ships in Phase 1)

| Capability | Interface (in `src/core/...`) | Phase 1 adapter(s) | Production behaviour in Phase 1 | Later adapter |
| --- | --- | --- | --- | --- |
| Email | `EmailTransport` (exists) | **`email-resend` (real)** | live | — |
| Object storage | `StorageService` | **`storage-b2` (real, S3 API)** | live | S3/R2 possible (same API) |
| OTP delivery | `OtpSender` | `console` (logs the code; non-production only) + **test-number list** with a fixed code | phone login is **feature-flagged off** in production until an SMS adapter exists; staff login works | `sms-msg91` / `sms-firebase` |
| Push notifications | `PushSender` | `noop` (records a skipped delivery) | in-app + Socket.io + email cover notifications | `push-fcm` (or Expo push) |
| WhatsApp | `WhatsAppSender` | `noop` | skipped deliveries recorded | `whatsapp-meta` / BSP |
| Payments | `PaymentProvider` | `disabled` (production) and `fake` (local/staging: simulated checkout + signed webhook) | purchases off; **admin manual credit grants** work; whole order → ledger → invoice pipeline is built and tested with `fake` | `payments-razorpay` / `payments-cashfree` |
| KYC verification | `KycVerifier` | `manual` (documents to private B2, admin decides) | live (manual) | `kyc-digio` / `signzy` / `idfy` |
| GSTIN / PAN checks | `IdentityFormatValidator` | **local** format + GSTIN checksum validation (no network) | live | provider lookup |
| Social stats | `SocialStatsProvider` | `manual` (talent enters handles and numbers; badge "self-reported") | live (manual) | Instagram / YouTube / Meta |
| Bot protection | `CaptchaVerifier` | `noop` | rate limits only | Cloudflare Turnstile |
| Error tracking | Sentry SDK | enabled only when `SENTRY_DSN` is set | optional | — |

Rule: **business code never imports an adapter**; it injects the interface token. Adapters are selected by env (`OTP_PROVIDER=console`, `PAYMENTS_PROVIDER=disabled`, ...). Production boot **fails** if an unsafe adapter is configured (`console` OTP, `fake` payments).

### 1.4 Out of scope for Phase 1

- Web UI (Phase 2) and mobile UI (Phase 3).
- Live SMS, WhatsApp, push, payment gateway, KYC provider, social API integrations (integration track after Phase 3, see `docs/plans/README.md`).
- PRD §8 items (escrow, e-sign, ratings, GPS, AI, more languages, chat attachments).

---

## 2. Target stack and new dependencies

Existing (keep): NestJS 12 + Fastify 5, Prisma 7 + `@prisma/adapter-pg`, PostgreSQL 16, zod 4, argon2, jsonwebtoken, Resend + React Email, Biome, Jest.

New dependencies (verify each package's NestJS 12 / Fastify 5 compatibility before installing; pin exact versions):

| Purpose | Package(s) |
| --- | --- |
| Redis client | `ioredis` |
| Queues | `bullmq`, `@nestjs/bullmq` |
| Queue dashboard | `@bull-board/api`, `@bull-board/fastify` |
| WebSockets | `@nestjs/websockets`, `@nestjs/platform-socket.io`, `socket.io`, `@socket.io/redis-adapter` |
| Logging | `pino`, `nestjs-pino` (or a thin Fastify-logger bridge), `pino-pretty` (dev only) |
| Metrics | `prom-client` |
| Error tracking (optional) | `@sentry/nestjs` |
| Storage | `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner` |
| Images | `sharp` (worker only) |
| Video probing | `ffprobe` binary in the worker image (`apt-get install ffmpeg` in a Debian-slim image) |
| Phones | `libphonenumber-js` |
| TOTP | `otplib` |
| OpenAPI | zod 4 native JSON Schema (`z.toJSONSchema`) + `zod-openapi` (or equivalent) to assemble the document |
| PDF invoices | `pdfkit` |
| Text matching | `aho-corasick`-style matcher (small in-repo implementation is fine) |
| Testing | `supertest`-style Fastify `inject`, `socket.io-client`, `@faker-js/faker` (seeds), `k6` (load, separate tool) |

Runtime image changes to **Debian slim** (`node:24-bookworm-slim`) because `sharp` and `ffprobe` are simpler and faster there than on Alpine.

---

## 3. Target folder structure

```
nestjs-backend/
├─ prisma/
│  ├─ schema.prisma
│  ├─ migrations/                     # committed, one folder per migration
│  └─ seed/                           # reference.ts (catalog, pricing, disclosures), demo.ts (staging fake data)
├─ src/
│  ├─ main.ts                         # api process (HTTP + Socket.io)
│  ├─ worker.ts                       # worker process (BullMQ + schedules, internal /health /metrics)
│  ├─ app.module.ts                   # api root; register modules ONLY here
│  ├─ worker.module.ts                # worker root
│  ├─ core/
│  │  ├─ config/                      # env.validation.ts (extended), feature-flags.ts
│  │  ├─ prisma/                      # prisma.service.ts, transaction.ts (retry P2034)
│  │  ├─ redis/                       # redis.module.ts (cache, queue, pub/sub clients)
│  │  ├─ cache/                       # cache.service.ts (getOrSet, invalidate, stampede lock)
│  │  ├─ rate-limit/                  # gcra.lua, redis-rate-limit.store.ts, policies.ts
│  │  ├─ queue/                       # queues.ts (names), queue.module.ts, outbox.relay.ts
│  │  ├─ events/                      # domain-events.ts (types), outbox.writer.ts
│  │  ├─ storage/                     # storage.interface.ts, storage.service.ts
│  │  ├─ crypto/                      # field-encryption.ts (AES-256-GCM key ring), hmac.ts
│  │  ├─ i18n/                        # en.json, te.json, hi.json, i18n.service.ts
│  │  ├─ realtime/                    # redis-io.adapter.ts, realtime.gateway.ts, realtime.service.ts
│  │  ├─ observability/               # logger.ts, request-context.ts (ALS), metrics.ts, sentry.ts
│  │  ├─ openapi/                     # registry.ts, generate.ts
│  │  ├─ idempotency/                 # idempotency.interceptor.ts
│  │  └─ errors/                      # domain-error.ts, codes.ts
│  ├─ common/                         # EXISTING decorators/guards/filters/pipes + new ones
│  ├─ integrations/
│  │  ├─ email-resend/                # EXISTING
│  │  ├─ storage-b2/
│  │  ├─ otp-console/
│  │  ├─ push-noop/
│  │  ├─ whatsapp-noop/
│  │  ├─ payments-disabled/  payments-fake/
│  │  ├─ kyc-manual/
│  │  ├─ social-manual/
│  │  └─ captcha-noop/
│  ├─ modules/
│  │  ├─ auth/ (+ otp/, mfa/, staff-invites/)
│  │  ├─ accounts/  catalog/  talent/  company/  verification/  media/
│  │  ├─ listings/  feed/  applications/  negotiations/  talent-search/
│  │  ├─ chat/  notifications/  credits/  billing/  safety/
│  │  ├─ content/ (banners, app-config, contact)  admin/ (dashboard, analytics, team, audit, queues)
│  │  └─ health/
│  ├─ scripts/                        # seed-admin.ts (existing), generate-openapi.ts, backfill-*.ts
│  └─ test/                           # setup, factories, helpers (auth tokens, sockets)
├─ test/e2e/                          # end-to-end suites per module
└─ docker/
   ├─ Dockerfile                      # multi-stage: deps → build → runtime (api/worker), migrate target
   └─ entrypoints/
```

Domain module layout (repeat for every module):

```
modules/<domain>/
├─ <domain>.module.ts
├─ <domain>.controller.ts           # /api/v1/<domain>
├─ <domain>.admin.controller.ts     # /api/v1/admin/<domain>, class-level @Roles
├─ <domain>.service.ts              # use cases, transactions, outbox events
├─ <domain>.repository.ts           # the only file that touches its tables
├─ <domain>.policy.ts               # ownership/visibility rules (pure, unit tested)
├─ <domain>.transitions.ts          # status machine (if any)
├─ <domain>.events.ts               # event payload types
├─ <domain>.processor.ts            # worker handlers (imported by worker.module only)
├─ dto/                             # zod schemas (input + response) → types + OpenAPI
└─ __tests__/
```

---

## 4. Engineering standards and Definition of Done

### 4.1 Rules (in addition to `AI_CONTEXT.md`)

1. A module reads and writes **only its own tables**. Other modules are reached through their exported service; cross-module work inside one transaction passes the `tx` client explicitly.
2. Side effects (notifications, emails, counters, socket pushes, refunds scheduling) are **outbox events** written in the same transaction as the business change.
3. Every status change is a **conditional update** (`WHERE status = :expected`) through the module's transitions table; illegal transitions return `409 INVALID_TRANSITION`.
4. Money and uniqueness rules are backed by **database constraints**, not only code.
5. Responses are built from **response DTOs** (explicit `select`); a Prisma row is never returned directly.
6. IDs are UUIDv7 (`@default(uuid(7))`); append-only high-volume tables use `bigint` identity.
7. All times `timestamptz` UTC; money integer paise.
8. Every job handler is **idempotent** (safe to run twice).
9. No `any`, Biome clean, Conventional Commits, no dead code (existing rules).

### 4.2 Definition of Done for an endpoint

- [ ] zod input schema (`.strict()`), response schema, both registered for OpenAPI
- [ ] global JWT guard applies (no `@Public()` unless truly public); `@Roles`/`@AccountType`/`@RequireVerifiedCompany` as needed
- [ ] `@RateLimit(...)` policy chosen
- [ ] `@RequireTrustedOrigin()` on cookie-authenticated mutations (see M2 change to the guard)
- [ ] `@Idempotent()` on money and create-type routes listed in §M1
- [ ] resource policy check in the service (BOLA) with a negative test (other member's id → `404`)
- [ ] admin mutations: `reason` (when a user is affected) + `audit_logs` row in the same transaction
- [ ] outbox event for side effects; notification type registered if the user is told
- [ ] error codes added to `core/errors/codes.ts`
- [ ] `docs/API.md` updated; OpenAPI regenerates without diff noise
- [ ] tests: happy path, validation failure, authz failure, state-conflict case
- [ ] metrics/logging do not leak PII (phone, email, message text)

### 4.3 Definition of Done for a milestone

- All tasks checked, migrations applied from zero in CI, all checks green:
  `npx tsc --noEmit; npm run lint; npm test; npm run test:e2e; npm run build`
- Staging deployed with the milestone and smoke-tested.
- `docs/API.md`, OpenAPI artifact and the Socket.io event catalogue updated.
- Demo seed (`prisma/seed/demo.ts`) extended so Phase 2/3 developers can use the new features on staging.

---

## 5. Milestone plan overview

| Milestone | Theme | Depends on | Indicative effort (1 senior backend dev) |
| --- | --- | --- | --- |
| M0 | Repository and tooling | — | 0.5 week |
| M1 | Core platform layer (Redis, queues, outbox, storage, logging, OpenAPI, realtime skeleton) | M0 | 2 weeks |
| M2 | Authentication extension and hardening | M1 | 1.5 weeks |
| M3 | Accounts, catalog, profiles, media | M2 | 2 weeks |
| M4 | Verification, KYC, guardian consent | M3 | 1 week |
| M5 | Listings, feeds, applications, negotiation, audition, talent search | M4 | 3 weeks |
| M6 | Real-time notifications and chat | M5 | 2.5 weeks |
| M7 | Credits, billing, invoices | M6 (unlock), M4 (sign-up grant) | 2 weeks |
| M8 | Safety, moderation, admin APIs | M5–M7 | 2 weeks |
| M9 | Account lifecycle and compliance | M3–M8 | 0.5 week |
| M10 | Hardening, load test, production deployment, handover | all | 1.5 weeks |
| | **Total** | | **≈ 18.5 weeks** for one developer; ≈ 10–11 weeks with two (M3/M4 ∥ M1 tail, M7 ∥ M6, M8 ∥ M7) |

Phase 2 (web) can start against staging after **M3** (company onboarding screens) and run in parallel; the admin panel needs **M4/M5/M8** endpoints as they land.

---

## M0: Repository and tooling

**Goal:** a versioned, reproducible project with CI before any feature work.

Tasks:

- [ ] `git init`; confirm `.gitignore` excludes `.env`, `.env.*` (except `.env.example`), `dist`, `node_modules`, `.next`; remove any committed secrets; rotate secrets currently present in local `.env` files if they were ever shared.
- [ ] Branch strategy: `main` (deployable), short-lived feature branches, PR required, squash merge, Conventional Commits (existing commitlint).
- [ ] GitHub Actions `ci-backend.yml`: Node 24, `npm ci`, Biome, `tsc --noEmit`, unit tests, e2e tests with **service containers** `postgres:16` and `redis:7`, `prisma migrate deploy` from zero, `prisma migrate diff --exit-code`, OpenAPI generation (artifact), `osv-scanner`.
- [ ] Local `docker-compose.yml`: switch `postgres:16-alpine` → `postgres:16`; add `redis-cache`, `redis-queue`, `worker`; bind all ports to `127.0.0.1`; keep the one-shot `migrate` service.
- [ ] npm scripts: `test:unit`, `test:e2e`, `db:seed:reference`, `db:seed:demo`, `openapi:generate`, `worker:dev` (`nest start --watch --entryFile worker`).
- [ ] ADRs: `0003-modular-monolith-api-worker.md`, `0004-integration-adapters.md`, `0005-redis-and-bullmq.md`, `0006-react-native-client.md`.
- [ ] Update ADR 0001 (NestJS 11 → 12 wording).

Done when: a PR runs the full pipeline green on an empty feature; `docker compose up` brings up postgres, both Redis, api and worker locally.

---

## M1: Core platform layer

**Goal:** all cross-cutting infrastructure, so feature modules only write business logic.

### M1.1 Configuration and feature flags

- [ ] Extend `src/config/env.validation.ts` (keep its fail-fast style) with every variable in §18; production refuses `OTP_PROVIDER=console`, `PAYMENTS_PROVIDER=fake`, missing `ENCRYPTION_KEYS`, missing B2 or Redis settings.
- [ ] `core/config/feature-flags.ts`: typed flags from env with runtime overrides from `app_config.feature_flags` (cached 60 s): `phoneLogin`, `purchases`, `featuredListings`, `emailNotifications`, `maintenance`.

### M1.2 Database access

- [ ] `PrismaService` (DI) wrapping the existing pg-adapter client; keep `config/db.config.ts` export for scripts.
- [ ] `runInTransaction(fn, { isolation, retries: 3 })` retrying Prisma `P2034` with jitter.
- [ ] Separate pools: api `DB_POOL_MAX=12`, worker `10`; `statement_timeout` per role.
- [ ] Postgres extensions migration: `pg_trgm`, `citext`, `btree_gin`, `pg_stat_statements`.

### M1.3 Redis, cache and rate limiting

- [ ] `RedisModule`: `cacheClient` (redis-cache), `queueConnection` (redis-queue), `pubClient`/`subClient` (adapter + invalidation broadcasts). Key prefix `tc:{env}:`.
- [ ] `CacheService`: `getOrSet(key, ttl, loader)` with `SET NX PX` stampede lock and ±10% TTL jitter; `del`, `delByTag` (tag sets); typed key builders in `cache.keys.ts`.
- [ ] Replace the in-memory `Map` in `RateLimitGuard` with a Redis **GCRA Lua script** (atomic), keeping `@RateLimit()` and the existing policy names.
- [ ] Add `MemberRateLimitGuard` registered **after** `JwtAuthGuard` for per-member policies; add policies from `BACKEND_ARCHITECTURE.md` §5.5.
- [ ] Emit `RateLimit-Limit/Remaining/Reset` headers.

### M1.4 Observability

- [ ] Replace the custom logger internals with **pino** (keep the `Logger` facade signature); redact `authorization`, `cookie`, `set-cookie`, `*.password`, `*.code`, `*.refreshToken`, `*.phone`, `*.email`, `*.text`.
- [ ] Request context: Fastify `genReqId` (accept incoming `X-Request-Id` only if `^[A-Za-z0-9-]{8,64}$`) + `onRequest` hook storing `{ requestId, memberId? }` in AsyncLocalStorage; delete `CorrelationInterceptor` once covered by a test that asserts the id appears in a service-level log.
- [ ] Access log per request: route template, status, latency, member id, client kind, app version.
- [ ] `prom-client`: default metrics, HTTP histogram (route, method, status), DB pool gauges, socket gauges, queue gauges (worker). `/metrics` served only on the internal network (Nginx returns 404 publicly).
- [ ] Optional Sentry when `SENTRY_DSN` is set (scrub PII, release = git SHA).
- [ ] Remove `@fastify/compress` (Nginx/Cloudflare compress).

### M1.5 Errors, idempotency, OpenAPI

- [ ] `DomainError(code, httpStatus, message, details?)` + `codes.ts` catalogue; `AllExceptionsFilter` maps it; Prisma `P2002` mapped by **constraint name** to domain codes; `P2024` → `503 DB_BUSY`.
- [ ] `@Idempotent()` decorator + interceptor: requires `Idempotency-Key` (UUID), stores `{ requestHash, status, body }` in redis-queue for 24 h; replay returns stored response; different body → `409 IDEMPOTENCY_MISMATCH`; concurrent duplicate → `409 REQUEST_IN_PROGRESS`.
- [ ] OpenAPI: registry where each controller registers its zod DTOs; `npm run openapi:generate` writes `openapi.json`; served at `/api/v1/openapi.json` outside production; CI publishes the artifact and runs `oasdiff` breaking-change check against `main`.

### M1.6 Outbox and queues

- [ ] Table `outbox_events` (migration).
- [ ] `OutboxWriter.add(tx, event)` used inside service transactions.
- [ ] Worker `OutboxRelay`: loop (500 ms or `LISTEN outbox`) → `SELECT … WHERE published_at IS NULL ORDER BY id LIMIT 100 FOR UPDATE SKIP LOCKED` → enqueue jobs (jobId = `outbox:{id}:{handler}`) → mark published.
- [ ] Queue registry (`core/queue/queues.ts`) with names, default job options (attempts, exponential backoff, `removeOnComplete: 1000`, `removeOnFail: 14 days`) and per-queue concurrency (`BACKEND_ARCHITECTURE.md` §5.3).
- [ ] `worker.ts` + `worker.module.ts`: processors, job schedulers, graceful shutdown (`worker.close()`), internal `/health` and `/metrics` on `WORKER_PORT`.
- [ ] Move the hourly token purge from `LifecycleService` into the worker schedule `auth.purge`.

### M1.7 Storage (Backblaze B2, real integration)

- [ ] `integrations/storage-b2`: S3 client (`forcePathStyle`, B2 endpoint/region), buckets `PUBLIC_MEDIA` and `PRIVATE` (documents, auditions, minors' media, invoices).
- [ ] `StorageService`: `presignPut(key, contentType, ttl)`, `createMultipart`, `presignParts(uploadId, partNumbers)`, `completeMultipart`, `abortMultipart`, `head`, `presignGet(key, ttl, disposition?)`, `delete`, `publicUrl(key)` (via `MEDIA_PUBLIC_BASE_URL`, i.e. Cloudflare in front of the public bucket).
- [ ] B2 bucket CORS rules (allowed origins: web domains; methods PUT/GET; exposed header `ETag`) documented in `docs/runbooks/b2-setup.md`; lifecycle rule to abort incomplete multipart uploads after 2 days.

### M1.8 Crypto and i18n

- [ ] `FieldEncryption`: AES-256-GCM, key ring `ENCRYPTION_KEYS="v2:<base64>,v1:<base64>"`, ciphertext `v2:<iv>:<tag>:<data>`; re-encrypt job for rotation.
- [ ] `hmac(value)` with `HMAC_PEPPER` for OTP codes, Aadhaar/PAN duplicate hashes.
- [ ] `I18nService`: `t(key, params, locale)` from `en/te/hi.json` (server-rendered strings: notification titles, emails, error messages); locale from member, else `Accept-Language`, else `en`.

### M1.9 Real-time skeleton

- [ ] `RedisIoAdapter` (Socket.io with `@socket.io/redis-adapter`), `transports: ['websocket']`, `perMessageDeflate: false`, `maxHttpBufferSize: 16384`, ping 25 s.
- [ ] Handshake auth middleware: `auth.token` = access token → same validation as `JwtAuthGuard` (session snapshot) → `socket.data.member`; origin allow-list for browser sockets.
- [ ] Rooms: `member:{id}` auto-joined; `RealtimeService.emitToMember(memberId, event, payload)` usable from api and worker (worker uses the Redis emitter).
- [ ] Re-validate sessions every 15 min; listen to `session.revoked` pub/sub to disconnect.

### M1.10 Health

- [ ] `/livez` (process only), `/readyz` and `/health` (Postgres + both Redis within 1 s), worker `/health`.

**Tests:** cache stampede lock, GCRA limits across two app instances (shared Redis), idempotency replay/mismatch, outbox relay at-least-once + idempotent consumer, presign round-trip against a B2 test bucket (staging only, skipped in CI without credentials) and against MinIO in CI, socket handshake auth.

Done when: a sample module can write an outbox event in a transaction and the worker delivers it to a socket room and to an email job; rate limits are shared across two api processes.

---

## M2: Authentication extension and hardening

**Goal:** the existing auth core supports phone users, mobile clients, staff MFA and account status, with the critical gaps closed. Rule: **extend, do not rewrite** (Argon2id, refresh rotation + reuse detection, `sessionVersion`, lockout, anti-enumeration stay as they are).

### M2.1 Fix critical gaps first

- [ ] **G1 CSRF for mobile:** change `TrustedOriginGuard` to require a trusted `Origin` only when the request carries cookies (or is marked `@RequireTrustedOrigin()` **and** has a cookie header). Requests with no cookies (Bearer or `X-Client: mobile`) pass. Update `AI_CONTEXT.md` rule 2 wording. Test: production-mode e2e with no `Origin` and a Bearer token succeeds on a mutating route; cookie request with a foreign origin fails.
- [ ] **G3:** remove the "first member becomes Admin" branch from `AuthService.signUp`.
- [ ] **G4:** `EMAIL_SIGNUP_ENABLED` (default `false` in production): `/signup` returns `404` when disabled.
- [ ] **G6/G7 client IP and BFF trust:** `TRUST_PROXY_CIDRS` (Docker network) for Fastify `trustProxy`; `BffTrustService` verifies `X-TC-Client-IP`, `X-TC-Ts`, `X-TC-Sig = HMAC(BFF_SHARED_SECRET, ip|ts)` (±60 s) and, when valid, overrides `req.ip` for rate limits and logs. (Phase 2 changes the BFF to send these headers and to check `Origin` itself.)
- [ ] **G9 cookie path:** web refresh/sign-out documented under `/api/auth/*` only; e2e test proving `/api/v1/auth/refresh` with cookie behaviour is either supported (cookie path widened to `/api`) or explicitly rejected with `REFRESH_MISSING` and documented. Choose: **widen cookie path to `/api`** (simplest for clients).
- [ ] **G18 lookup indexes:** email column to `citext`; username stored lower-case; replace `mode: "insensitive"` lookups.

### M2.2 Member schema expansion (expand-only migration)

- [ ] Add to `Member`: `phone_e164` (unique, nullable), `phone_verified_at`, `account_type` enum `TALENT|COMPANY` (nullable), `status` enum `ACTIVE|SUSPENDED|BLOCKED|PENDING_DELETION|DELETED` (default `ACTIVE`), `status_reason`, `status_changed_at`, `status_changed_by`, `onboarding_step` enum, `locale` enum `en|te|hi`, `mfa_totp_secret_enc`, `mfa_enabled_at`, `mfa_recovery_hashes text[]`, `last_seen_at`, `deleted_at`.
- [ ] Make `email` and `password_hash` nullable.
- [ ] Trigger keeping `is_active = (status = 'ACTIVE')` during transition (G30).
- [ ] `CHECK ((role = 'member') = (account_type IS NOT NULL)) NOT VALID`, backfill existing kit members (set `account_type` or delete test data), then `VALIDATE CONSTRAINT`.
- [ ] `sessions`: add `client_kind`, `device_id`, `app_version`, `last_used_at`; partial index for active sessions per member.

### M2.3 Access tokens and session snapshot

- [ ] New claims: `sub`, `sid`, `sv`, `role`, `acct`; remove `email` (G11). Verification accepts old and new claim shapes for one release.
- [ ] `kid` header with `JWT_ACCESS_SECRET` (current) and `JWT_ACCESS_SECRET_PREVIOUS` (verify-only) (G20).
- [ ] TTLs: app 15 min, staff 10 min.
- [ ] **Session snapshot cache** `sess:{sid}` (60 s) with `{ memberId, role, accountType, status, sessionVersion, talentId?, companyId?, companyVerified?, isMinor?, onboardingStep }`; `JwtAuthGuard` reads it and falls back to the DB (existing two queries) on miss (G8).
- [ ] `SessionInvalidator.invalidateMember(memberId)` deletes snapshots for all live families + publishes `session.revoked`; called on sign-out, revoke-all, refresh reuse, status change, role change, verification change, password reset.
- [ ] `AccountStatusGuard`: `SUSPENDED` → read-only allow-list (`GET /me`, `GET /notifications`, sign-out, support contact) else `403 ACCOUNT_SUSPENDED` (with reason); `BLOCKED` → `403 ACCOUNT_BLOCKED`.
- [ ] Decorators/guards: `@AccountType()`, `@RequireVerifiedCompany()`, `@RequireOnboarded()`, `@Permission()` + static permission map (`BACKEND_ARCHITECTURE.md` §4.5).

### M2.4 Mobile token transport (A3)

- [ ] When `X-Client: mobile`: sign-in/OTP verify/refresh return `refreshToken` in the body and set **no** cookie; `/refresh` and `/sign-out` accept `{ refreshToken }` in the body. Web behaviour unchanged.
- [ ] Mobile refresh absolute lifetime `MOBILE_REFRESH_TTL` (default 60 d); rotation + reuse detection unchanged.
- [ ] Session list: `GET /me/sessions`, `DELETE /me/sessions/:family` (sign out a device).

### M2.5 Phone OTP (adapter: `console`)

- [ ] `OtpSender` interface; `otp-console` adapter logs `OTP for +91******1234: 123456` (**non-production only**).
- [ ] `OTP_TEST_NUMBERS` (staging): numbers that always accept `OTP_TEST_CODE`; boot fails if set in production.
- [ ] `POST /auth/otp/request { phone, accountType? }`: normalise with `libphonenumber-js` (India `+91` only in v1), limits per phone/IP/device (§M1.3), store `HMAC(code)` + attempts in Redis (TTL 300 s), cooldown 30 s, enqueue `sms` job → adapter. Always `200 { resendAfter }`.
- [ ] `POST /auth/otp/verify { phone, code, accountType?, deviceId }`: constant-time compare, max 5 attempts then invalidate; find-or-create member in a serializable transaction (new members require `accountType`), then **existing `issueSession()`**; response adds `isNewMember`, `onboardingStep`.
- [ ] Feature flag `phoneLogin` (off in production until an SMS adapter exists; staging on).
- [ ] Metrics: `otp_requested_total`, `otp_verified_total`, `otp_failed_total`.

### M2.6 Staff authentication and MFA (A2)

- [ ] Staff sign-in (existing `/sign-in`) returns `{ mfaRequired: true, mfaToken }` when the member is staff with MFA enabled; `mfaToken` = 5-minute signed single-use token (jti in Redis).
- [ ] `POST /auth/mfa/verify { mfaToken, code }` (TOTP via `otplib`, ±1 step) → session; recovery codes (10, Argon2-hashed, single use).
- [ ] Email OTP fallback via **Resend** (`POST /auth/mfa/email-code`).
- [ ] Enrolment: `POST /auth/mfa/totp/setup` (returns otpauth URI; secret encrypted), `POST /auth/mfa/totp/confirm`.
- [ ] Production: staff without MFA can only reach the enrolment endpoints.
- [ ] Staff session lifetime `STAFF_REFRESH_TTL=12h` + idle 30 min (refresh denied if `last_used_at` older than 30 min).
- [ ] Lockout keyed on (account, IP) with progressive delay; alert log event on staff lockout (G19).
- [ ] Staff invites: `admin_invites` table; `POST /admin/team/invites` (Admin) emails a link via Resend; `POST /auth/staff/accept-invite { token, password, firstName, lastName }` creates the staff member and forces MFA enrolment.

### M2.7 Webhook raw body

- [ ] `NestFactory.create(..., { rawBody: true })`; `WebhookSignatureGuard` (per provider secret) for `/api/v1/webhooks/*` (used by `payments-fake` in M7) (G13).

**Endpoints delivered:** `/auth/otp/request`, `/auth/otp/verify`, `/auth/mfa/*`, `/auth/staff/accept-invite`, `/me/sessions`, changes to `/auth/sign-in`, `/auth/refresh`, `/auth/sign-out`.

**Tests:** OTP limits and lockout, enumeration-safe responses, mobile refresh rotation + reuse detection with body tokens, MFA happy/replay/expired, suspended member gets read-only access, session snapshot invalidation is immediate (suspend → next request 401/403), production-mode boot fails with unsafe adapters.

Done when: a staging talent and company can sign in with a test number; a staff member signs in with password + TOTP; the Phase 2/3 teams have the auth contract frozen in `docs/API.md`.

---

## M3: Accounts, catalog, profiles and media

### M3.1 Accounts and onboarding

- [ ] `GET /me` (member + profile summary + onboarding + flags), `PATCH /me` (names, locale).
- [ ] `GET /me/onboarding` → `{ step, completedSteps, missing: [...] }`; step machine for TALENT (`BASIC_DETAILS → CATEGORIES → INTERESTS → CREATOR? → CASTING? → RATES → KYC → DONE`, Creator/Casting steps depend on chosen categories) and COMPANY (`COMPANY_PROFILE → WORK_EMAIL → VERIFICATION → DONE`, verification skippable).
- [ ] `devices` table + `PUT /me/devices/:deviceId { platform, appVersion, locale, pushToken? }`, `DELETE /me/devices/:deviceId` (push token stored for the future push adapter).
- [ ] `member_consents` + `POST /me/consents { kind, version }`; terms/privacy consent required at first OTP verify.
- [ ] `GET/PUT /me/notification-preferences`.

### M3.2 Catalog (reference data)

- [ ] Tables: `categories`, `interests`, `niches`, `languages`, `cities` (with `state_code`), `scene_comfort_options`, `body_types`, `disclosure_texts` (versioned), `rate_benchmarks`, `pricing_settings`, `app_config`.
- [ ] `prisma/seed/reference.ts` (idempotent upserts): talent categories from the PRD (Influencer, Actor, Model, Dancer, Anchor, Voice, Director, Musician, DOP, Editor, Makeup, Crew), company categories (D2C brand, ad agency, production house, OTT team, casting director/agency), Telangana + Andhra cities first, languages, ASCI #ad text v1, scene disclosure options, pricing defaults (`unlock_cost=1`, `refund_window_hours=72`, `signup_free_credits`, `gst_rate_bps=1800`, `seller_state_code=36`). Labels in en/te/hi (te/hi translations supplied by the client; English fallback until then).
- [ ] `GET /public/catalog?locale=` (ETag, `Cache-Control: public, s-maxage=3600`), `GET /public/app-config` (min app versions, maintenance, feature flags, media limits per kind from §M3.3 so clients validate before uploading, grievance/support contact).
- [ ] Admin CRUD lands in M8; cache invalidation hook ready now.

### M3.3 Media pipeline

- [ ] `media_assets` table (§3.3 of architecture).
- [ ] Per-kind policy (`media.policy.ts`): allowed MIME, max size, max duration, bucket, visibility:

  | Kind | MIME | Max size | Max duration | Bucket |
  | --- | --- | --- | --- | --- |
  | PROFILE_PHOTO, CASTING_PHOTO, LOGO | image/jpeg, png, webp, heic | 10 MB | — | public (private if minor) |
  | SAMPLE_REEL | video/mp4, quicktime | 100 MB | 90 s | public (private if minor) |
  | SHOWREEL | video/mp4, quicktime | 200 MB | 5 min | public (private if minor) |
  | AUDITION | video/mp4, quicktime | 150 MB | 3 min **[CONFIRM]** | private |
  | KYC_DOC, SELFIE, VERIFICATION_DOC | image/*, application/pdf | 10 MB | — | private |
  | BANNER, LISTING_REF | image/*, application/pdf | 10 MB | — | public |

- [ ] `POST /media/uploads { kind, mime, sizeBytes, fileName? }` → single presigned PUT (< 8 MB) or multipart (`partSize` 8 MB, all part URLs, 15-min expiry); row `PENDING_UPLOAD`.
- [ ] `POST /media/uploads/:id/parts { partNumbers }` re-issues URLs (resume/retry).
- [ ] `POST /media/uploads/:id/complete { parts }` → `HEAD` checks real size → `UPLOADED` → enqueue `media.process`; oversize → delete object, `FAILED`.
- [ ] Worker `media.process`: magic-byte sniff; images via `sharp` (rotate, strip EXIF/GPS, WebP variants 320/720/1280, store `variants`); video via `ffprobe` (duration, codec, dimensions; poster frame JPEG via `ffmpeg -frames:v 1`); `READY` or `FAILED(reason)`; emit `media.status` to `member:{owner}`.
- [ ] `GET /media/:id` → status + URLs (public CDN URL or 10-min presigned GET for private, only for allowed viewers via `media.policy.canView`).
- [ ] Schedules: `media.orphans` (daily), `audition.stale` (hourly, from M5).

### M3.4 Talent profile

- [ ] Tables: `talent_profiles`, `talent_creator_details`, `social_accounts` (manual mode fields; token columns present but unused), `talent_casting_details`, `talent_media`.
- [ ] Endpoints: `GET /talent/me`, `PUT /talent/me/basic` (name, stage name, gender, DOB, city, languages, photo media id; DOB < 18 sets `is_minor`, visibility `HIDDEN_PENDING_CONSENT`, requires guardian fields), `PUT /talent/me/categories`, `PUT /talent/me/interests`, `PUT /talent/me/creator` (niches, rate card), `PUT /talent/me/social/:platform` (manual handle + followers + avg views, badge `self_reported`), `DELETE /talent/me/social/:platform`, `PUT /talent/me/casting` (height, body type, screen age, scene comfort, skills, day rate), `PUT /talent/me/media/:slot/:position`, `DELETE …`, `PUT /talent/me/rates`, `GET /talent/me/rate-suggestions`.
- [ ] Validation rules: Creator tab complete needs ≥ 1 social account + niche + 2 sample reels; Casting tab complete needs height, body type, screen age, 3 casting photos, scene comfort (showreel optional **[CONFIRM]**).
- [ ] Denormalised search fields maintained in the same transaction: `followers_total`, `min_rate_paise`, `day_rate_paise`, `completeness`, generated `search_text`.
- [ ] `GET /talent/:id` (company view) with policy: visible, not blocked, minor only for verified companies; contact fields never included; cached DTO `talent:{id}:public`.
- [ ] Contact masking applied to `bio` and free-text fields on save (shared masker from M6, built here as `core/text/contact-masker.ts`).

### M3.5 Company profile

- [ ] `company_profiles` + `wallets` row created on company onboarding (balance 0).
- [ ] `GET /company/me`, `PUT /company/me` (name, representative, designation, work email, category, city, website, logo, about, billing address/state).
- [ ] Work email: `POST /company/me/work-email/send-code` (6-digit, HMAC in Redis, 10 min, via **Resend** with a React Email template in en/te/hi), `POST /company/me/work-email/verify`; free-mail domains flagged (`work_email_is_freemail`).

**Tests:** onboarding step progression per role, minor DOB path, media upload end-to-end with MinIO (CI) including oversize rejection, image EXIF stripped, visibility of minors to unverified companies, BOLA on media and profiles.

Done when: a talent can complete every onboarding step except KYC on staging and a company can complete its profile and verify a work email; Phase 2 starts the company onboarding UI.

---

## M4: Verification, KYC and guardian consent

All reviews are **manual** in Phase 1 (`kyc-manual` adapter); the adapter interface allows automated checks later.

- [ ] Tables: `company_verifications`, `kyc_submissions`, `guardian_consents`.
- [ ] Local validators: GSTIN format + checksum, PAN format, Aadhaar: **masked Aadhaar only** (user uploads the masked copy; store last 4 + HMAC of the full number only if the user enters it, never the full number).
- [ ] Company: `POST /company/me/verification { gstin, documentMediaIds[] }` → `UNDER_REVIEW` (one open request), `GET /company/me/verification` (status + rejection reason). Casting Call publishing is locked until `VERIFIED`.
- [ ] Talent KYC: `POST /kyc/submissions { subject: SELF|GUARDIAN|CHILD, docType: AADHAAR|PAN, idLast4, docMediaIds[], selfieMediaId? }`, `GET /kyc/submissions/mine`; denormalised `talent_profiles.kyc_status`.
- [ ] Guardian: `POST /guardian-consent { guardianName, relationship, relationshipProofMediaId, consentTextVersion }` (requires GUARDIAN + CHILD KYC submissions).
- [ ] Admin (`Admin`, `Support`): `GET /admin/verifications/companies|kyc|minors?status=&cursor=` (oldest first), `GET /admin/verifications/:type/:id` (documents as 60-second presigned URLs; each view audited), `POST …/:id/approve`, `POST …/:id/reject { reason }` (reason required, shown to the user).
- [ ] On company approve: `VERIFIED`, verified badge, **sign-up credit grant** (ledger `SIGNUP_GRANT`, unique per company; ledger tables are created here and completed in M7), invalidate session snapshots, notify.
- [ ] On guardian consent approve: profile `VISIBLE`, notify.
- [ ] Schedule `verification.sla` (every 30 min): items older than 20 h → notify admins (in-app + email).
- [ ] KYC document retention job: delete document images 30 days after a decision **[CONFIRM]**, keep metadata.

**Tests:** GSTIN checksum, one open verification per company, reject requires reason, approval idempotent (double click grants credits once), minors invisible before approval and visible after, document URL expiry.

Done when: admins can clear all three queues via API; a verified company sees its badge and free credits.

---

## M5: Listings, feeds, applications, negotiation, audition, talent search

### M5.1 Listings

- [ ] Tables: `listings`, `listing_roles`, `listing_media` (+ indexes from architecture §3.4, partial/GIN in raw SQL).
- [ ] Company endpoints: `POST /listings { type }` (CASTING requires verified company → `403 COMPANY_NOT_VERIFIED`), `PATCH /listings/:id` (step saves with `version`), `PUT /listings/:id/roles` (casting), `GET /listings/:id/preview`, `POST /listings/:id/submit` (full validation per type, disclosures present; `DRAFT|REJECTED → UNDER_REVIEW`), `POST /listings/:id/close`, `POST /listings/:id/complete`, `GET /listings/mine?status=&cursor=`.
- [ ] Type rules: COLLAB requires compensation type and matching fields (Paid: budget range; Barter: item + value; Affiliate: terms; Reimbursement: cap), platforms, deliverables, ASCI #ad flag forced on; CASTING requires ≥ 1 role, scene disclosure codes (may be empty but explicitly confirmed), child roles set `has_child_roles`.
- [ ] Contact masking on title/description.
- [ ] Admin: `GET /admin/listings?status=UNDER_REVIEW` (oldest first), `GET /admin/listings/:id`, `POST /approve` (→ `LIVE`, `published_at`), `POST /reject { reason }`, `POST /remove { reason }` (live → `REMOVED`), all audited and notified.
- [ ] Events: `listing.submitted`, `listing.approved`, `listing.rejected`, `listing.removed`, `listing.published` → **match fan-out** job (talent whose categories/city/languages overlap; in-app + socket + email digest; capped 3 per talent per day; minors excluded from non-child roles).
- [ ] Schedules: `listings.autoclose` (stop accepting after `apply_by`), `featured.expire`.
- [ ] Public: `GET /public/listings/:slug` (limited fields for share links/SEO; only `LIVE`).

### M5.2 Feeds

- [ ] `GET /feed/collabs` and `GET /feed/casting` with filters: `payType`, `city`, `lang`, `category`/`role`, `age`, `gender`, `platform`, `q`; keyset cursors.
- [ ] Ranking query (raw SQL): `LIVE` + filters → score = featured boost + category/interest/city/language overlap + recency; top 500 ids cached per member/filters for 5 min; pages read from the cached list + `listing:{id}` DTO cache. **Minors:** no interest-based scoring (DPDP), child roles only.
- [ ] `GET /listings/:id` (talent view): DTO + disclosures + company badge + `myApplication`; blocked companies hidden.
- [ ] `GET /banners?placement=` (served from cache; admin CRUD in M8).

### M5.3 Applications

- [ ] Tables: `applications` (unique `NULLS NOT DISTINCT (listing_id, role_id, talent_id)`), `application_events`.
- [ ] `POST /applications` (`@Idempotent`): checks talent onboarded and visible (minor consent approved), listing `LIVE` and before `apply_by`, role fit (minors → child roles only), disclosures accepted (COLLAB: ASCI version; CASTING: scene version; child role: guardian notice), audition required → media `UPLOADED|READY` owned by the talent; stores `profile_snapshot`; optional inline `negotiation`; event `application.created`.
- [ ] Talent: `GET /applications/mine?status=&cursor=`, `GET /applications/:id`, `GET /applications/:id/timeline`, `POST /applications/:id/withdraw` **[CONFIRM]**.
- [ ] Company: `GET /listings/:id/applicants?status=&q=&cursor=` (+ `counts` per status, cached 30 s), `GET /applications/:id` (company view: snapshot + live profile + audition URL + negotiation), `POST /applications/:id/shortlist`, `POST /applications/:id/decline { reason? }`, `POST /applications/:id/select` (**KYC gate** for paid work → `409 KYC_REQUIRED` + talent notified), `POST /applications/:id/complete`, `POST /listings/:id/applicants/decline-remaining` (async job).
- [ ] Transitions table: `APPLIED → SHORTLISTED | DECLINED | SELECTED`, `SHORTLISTED → SELECTED | DECLINED`, (`APPLIED|SHORTLISTED → WITHDRAWN` by talent if confirmed). Each transition writes `application_events` and an outbox event.
- [ ] On `SELECTED`: set `chat_threads.contacts_revealed_at` if a thread exists (M6 hook), notify talent.

### M5.4 Negotiation

- [ ] Table `negotiations` (one pending per application).
- [ ] `POST /applications/:id/negotiations { requestedPaise, reason }` (talent), `POST /negotiations/:id/accept` / `decline` (company) → `agreed_paise` on accept; notifications both ways.

### M5.5 Audition video

- [ ] Table `audition_videos`; statuses `UPLOADING → UPLOADED (FAILED → retry) → SUBMITTED → VIEWED`.
- [ ] Media kind `AUDITION` created before/while applying; status follows the media pipeline; on application submit → `SUBMITTED`; first company view (`GET /applications/:id/audition`) → `VIEWED` + talent notified.
- [ ] Retry path: `POST /media/uploads/:id/parts` for missing parts; a new upload replaces a `FAILED` one.

### M5.6 Talent search and shortlists

- [ ] `GET /talent-search` filters: categories, city, languages, gender, age range (from DOB), height range, body type, screen age, platform, follower range, niche, rate range, KYC approved, has showreel, `q` (trigram on names); sort: relevance, followers, recently active; keyset; count capped at 1,000.
- [ ] Visibility: `VISIBLE` only, no blocks either way, minors only for verified companies.
- [ ] Tables `shortlists`, `shortlist_items`; `GET/POST /shortlists`, `PATCH/DELETE /shortlists/:id`, `PUT/DELETE /shortlists/:id/items/:talentId`.

**Tests:** casting publish blocked for unverified, apply uniqueness under concurrency, disclosure enforcement per type, minor rules (role fit, visibility, no personalisation), KYC gate on select, conditional transitions under double-click, search filters and visibility, feed cache invalidation on listing change, query plans of feed/search/applicants use the intended indexes (`EXPLAIN` assertions on seeded data).

Done when: the complete flow "post → approve → live → apply (with audition) → shortlist → negotiate → select" runs on staging.

---

## M6: Real-time layer, notifications and chat

### M6.1 Notifications (Socket.io + in-app + email)

- [ ] Tables: `notifications`, `notification_preferences`, `notification_deliveries`.
- [ ] Notification type registry (`notifications/types.ts`): type → category, channels (in-app, socket, email, push*, whatsapp*), i18n keys, deep link builder. Covers every event in architecture §5.4.
- [ ] `notify.dispatch` job: resolve recipient(s) and locale → insert `notifications` row → `RealtimeService.emitToMember(member, 'notification.new', dto)` + `unread.count` → email job when enabled for that type/preference (Resend templates per locale) → `push`/`whatsapp` jobs call `noop` adapters (delivery recorded as `SKIPPED`).
- [ ] Endpoints: `GET /notifications?cursor=`, `GET /notifications/unread-count`, `POST /notifications/read { ids? | all: true }`.
- [ ] Batching: "new applicants" for companies aggregated hourly; chat-message notifications only when the recipient is offline and not more than once per thread per 10 minutes.
- [ ] Retention schedule (90 days notifications, 30 days deliveries).

### M6.2 Chat

- [ ] Tables: `chat_threads` (unique `(company_id, talent_id, listing_id)`), `chat_messages` (bigint id, `UNIQUE(sender_member_id, client_msg_id)`), `chat_read_state`, `agreed_terms`, `offensive_terms` (seed en/te/hi + transliterated lists supplied by the client's moderation team).
- [ ] Unlock (`POST /chat/unlock { listingId, talentId }`, `@Idempotent`) per architecture §4.7: returns existing thread without charge, else debits 1 credit (`402 INSUFFICIENT_CREDITS` with purchase hints) and creates the thread with `refund_due_at`; event `chat.unlocked` (schedules refund check, notifies talent). Wallet/ledger tables come from M4/M7; if M7 is not merged yet, the debit uses the M4 ledger tables.
- [ ] Gateway `/chat` namespace: `thread.join`/`leave` (access check), `message.send` (ack), `typing` (throttled, not stored), `read`.
- [ ] Send path (shared by socket and `POST /chat/threads/:id/messages`): participant check → talent may send only if `first_company_msg_at` set (`403 CHAT_NOT_STARTED`) → thread `OPEN` and no block → per-member rate limit → **contact masker** (unless `contacts_revealed_at` and message after it) → insert message + update thread (`last_message_*`, `first_company_msg_at`, `first_talent_reply_at` + `refund_status=NOT_DUE`) + outbox in one transaction → ack → broadcast `message.new` to `thread:{id}` → `chat.moderation` job.
- [ ] `core/text/contact-masker.ts`: NFKC normalise, strip zero-width chars, map Telugu/Devanagari/emoji digits and number words, detect phones/emails/URLs/handles/contact intents (patterns in architecture §4.8); returns masked text + hit count; fixture corpus with evasion and false-positive cases (prices, dates).
- [ ] Moderation job: Aho-Corasick over `offensive_terms` (reloaded via pub/sub on change) → `moderation=FLAGGED` + `reports(source=AUTO_FLAG)`; 3 masking hits in a thread → `CONTACT_SHARING` auto-report.
- [ ] REST: `GET /chat/threads?cursor=` (with unread counts), `GET /chat/threads/:id`, `GET /chat/threads/:id/messages?before=|after=`, `POST /chat/threads/:id/read`.
- [ ] Agreed terms: `POST /chat/threads/:id/agreed-terms { amountPaise, deliverables, startDate, endDate, dueDates?, notes }` (company) → system message card; `POST /agreed-terms/:id/confirm` (talent) **[CONFIRM]**; new version supersedes.
- [ ] Post link: `POST /chat/threads/:id/post-link { url }` (talent, after `SELECTED`; host allow-list instagram.com/youtube.com/youtu.be/facebook.com; not fetched).
- [ ] Presence: `presence:{memberId}` counter on connect/disconnect; used to decide offline notifications.
- [ ] Unread counters in Redis, rebuilt from `chat_read_state` on miss.
- [ ] Encrypt `body_original_enc` only when masking changed the text or a flag was raised.

**Tests:** company-first rule, masking corpus (≥ 200 cases), idempotent send with `clientMsgId`, ordering and resync after reconnect, two api instances deliver across processes (Redis adapter), suspended user socket disconnect, blocked user cannot send, unlock concurrency (50 parallel, balance 10 → 10 threads, no negative balance), notification fan-out and preferences.

Done when: real-time chat and notifications work across both api processes on staging with web and a test socket client.

---

## M7: Credits, billing and invoices

Payments are **not integrated**: production uses `PAYMENTS_PROVIDER=disabled` (purchases flag off, catalogue visible, admin grants credits manually); local/staging use `fake` to exercise the whole pipeline.

- [ ] Tables: `wallets` (`CHECK balance >= 0`), `credit_ledger` (partial unique on system reasons), `credit_packs`, `plans`, `subscriptions`, `orders`, `payments`, `payment_webhook_events`, `invoices`, `invoice_sequences`, `credit_notes`.
- [ ] `CreditsService` (the only writer of wallets/ledger): `grant`, `debitForUnlock(tx, …)`, `refundNoReply(threadId)`, `adminAdjust(…)`; every call writes ledger with `balance_after`.
- [ ] 72-hour refund: delayed job at `refund_due_at` + `refund.sweep` every 15 min; idempotent SQL from architecture §4.7; notify company; metric `credit_refunds_total`.
- [ ] Endpoints: `GET /credits/wallet`, `GET /credits/ledger?cursor=`, `GET /public/pricing` (active packs, plans and featured price for the landing pricing page; CDN-cacheable), `GET /billing/catalog` (packs, plans, featured price, GST-inclusive display), `POST /billing/orders { kind, itemId, billing }` (`@Idempotent`; `403 PURCHASES_DISABLED` when flag off), `GET /billing/orders`, `GET /billing/orders/:id`, `GET /billing/invoices/:id/pdf` (presigned), `POST /billing/subscriptions`, `DELETE /billing/subscriptions/current`.
- [ ] `PaymentProvider` interface: `createOrder`, `createSubscription`, `cancelSubscription`, `verifyWebhook(rawBody, headers)`, `parseEvent`, `refund`.
- [ ] `payments-fake` (non-production only): `createOrder` returns a checkout URL to `GET /api/v1/dev/fake-checkout/:orderId` with Pay/Fail buttons that post a **signed** webhook to `/api/v1/webhooks/payments` → same fulfilment code as a real gateway.
- [ ] Fulfilment (webhook-authoritative, one transaction): dedupe `payment_webhook_events.event_id` → order `PAID` → credits (`PURCHASE`) / subscription period (`PLAN_GRANT`) / `featured_until` → invoice number from `invoice_sequences` (FY `2026-27`, format `TC/2026-27/000001`) → outbox `invoice.generate`.
- [ ] GST: taxable value + 18%; CGST 9% + SGST 9% when buyer state = seller state (`36`), else IGST 18%; buyer GSTIN optional (B2C invoice without it); place of supply from billing state; amounts in paise with half-up rounding per line; credit notes for refunds.
- [ ] Invoice PDF (`pdfkit`, worker) → private B2 → email to company (Resend).
- [ ] Featured listings: `POST /listings/:id/feature { days }` creates a `FEATURED_LISTING` order (or consumes a plan perk).
- [ ] `payments.reconcile` schedule implemented against the provider interface (no-op for `disabled`).
- [ ] Store-billing channel field on orders (`WEB` only in Phase 1).

**Tests:** ledger invariants (sum of deltas = balance) property test, duplicate webhook, out-of-order webhooks, refund once only, invoice numbering gap-free under concurrency (20 parallel fulfilments), GST split cases (intra/inter-state, B2B/B2C), purchases disabled in production config.

Done when: on staging a company buys a pack through the fake checkout, receives credits and a GST invoice PDF by email, unlocks a chat, and gets a refund when the talent does not reply (time-travel test with a short window).

---

## M8: Safety, moderation and admin APIs

### M8.1 Safety

- [ ] Tables: `reports`, `blocks`, `moderation_actions`, `audit_logs` (append-only trigger), `banners`.
- [ ] `POST /reports { targetType, targetId, reason, details }` (one open report per reporter/target), `GET /reports/mine`.
- [ ] `POST /blocks { memberId }`, `DELETE /blocks/:memberId`, `GET /blocks`; block effects: hide in feeds/search/applicants, close threads (`BLOCKED`), reject new applications/messages both ways.

### M8.2 Admin APIs (`/api/v1/admin/*`)

| Area | Endpoints | Roles |
| --- | --- | --- |
| Me | `GET /admin/me/permissions` | Admin, Support |
| Dashboard | `GET /admin/dashboard` (pending verifications by type, listings under review, open reports by priority, flagged messages, SLA breaches, today's sign-ups/listings/applications/unlocks; cached 30 s) | Admin, Support |
| Verifications | from M4 | Admin, Support |
| Listings | from M5 + `POST /:id/feature` (comp) | Admin, Support (feature: Admin) |
| Reports & flags | `GET /admin/reports?status=&source=&priority=&cursor=`, `GET /admin/reports/:id` (target summary + ±10 messages decrypted for message/thread reports; access audited), `POST /:id/assign`, `POST /:id/start`, `POST /:id/resolve { action: DISMISS|WARN|SUSPEND|BLOCK|REMOVE_LISTING|REMOVE_MESSAGE, note, suspendDays? }` | Admin, Support |
| Users | `GET /admin/users?q=&type=&status=&cursor=`, `GET /admin/users/:id` (profile, sessions, applications, listings, threads, reports, ledger), `POST /:id/warn`, `/suspend { reason, days? }`, `/block { reason }`, `/reactivate`, `/revoke-sessions` | Admin, Support |
| Payments | `GET /admin/orders`, `GET /admin/payments`, `GET /admin/credits/ledger?companyId=`, `POST /admin/credits/adjust { companyId, delta, reason }`, `POST /admin/orders/:id/refund` | Admin |
| Pricing & plans | CRUD `/admin/credit-packs`, `/admin/plans`; `GET/PUT /admin/pricing-settings` | Admin |
| Banners | CRUD `/admin/banners` (+ image media) | Admin |
| Catalog | CRUD `/admin/catalog/:kind`, `/admin/disclosures` (new version, never edit old), `/admin/rate-benchmarks`, `/admin/offensive-terms` | Admin (offensive terms: Admin, Support) |
| App config | `GET/PUT /admin/app-config` (min versions, maintenance, feature flags) | Admin |
| Analytics | `GET /admin/analytics?metric=&from=&to=&groupBy=day` from `daily_metrics` | Admin |
| Team | `GET /admin/team`, invites (M2), `PATCH /admin/team/:id { role }`, `POST /:id/deactivate` | Admin |
| Audit | `GET /admin/audit-logs?entityType=&entityId=&actorId=&cursor=` | Admin |
| Queues | Bull Board mounted at `/api/v1/admin/queues` behind staff auth (Support read-only) | Admin, Support |

- [ ] Timed suspensions auto-lift (schedule) and notify.
- [ ] Every mutation: reason where a user is affected, audit row (before/after), outbox notification with the reason.
- [ ] `metrics.rollup` schedule (15 min partial + nightly full) filling `daily_metrics`: sign-ups by side, listings by status/type, applications, selections, unlocks, refunds, credits sold, revenue, reports opened/resolved, verification turnaround.
- [ ] Contact form: `POST /public/contact { name, email, topic, message }` (rate-limited, captcha adapter `noop`) → email to support via Resend.

**Tests:** route-enumeration test (every `/admin` route has role metadata; every mutating route has a rate-limit policy), Support blocked from Admin-only routes, audit row for every admin mutation, report context access audited, suspension expiry.

Done when: the full admin panel contract is available on staging with seeded data for Phase 2.

---

## M9: Account lifecycle and compliance

- [ ] `POST /me/deletion` (OTP/MFA re-confirmation) → `PENDING_DELETION`, sessions revoked, 7-day grace; `DELETE /me/deletion` cancels (sign-in allowed during grace).
- [ ] `deletion.execute` schedule: anonymise PII (names → "Deleted user", phone/email nulled, media deleted from B2, social accounts removed, chat originals purged, profile hidden), keep orders/invoices/ledger and audit rows (legal retention), status `DELETED`.
- [ ] `POST /me/export` → job builds a JSON + media-links archive in private B2 → email link (Resend), 7-day expiry.
- [ ] Consent history endpoint for the user; grievance contact in `app-config`.
- [ ] Retention jobs: notifications (90 d), deliveries (30 d), outbox (7 d), chat messages (2 years **[CONFIRM]**), sessions (existing purge), KYC images (M4).
- [ ] Minors: `minors.birthday` daily job; hand-over flow `POST /talent/me/adult-handover` (own KYC required).
- [ ] Analytics/feeds: no interest personalisation or analytics events for minor accounts (verify with tests).

Done when: deletion and export work end-to-end; a retention matrix is documented in `docs/runbooks/data-retention.md`.

---

## M10: Production hardening, deployment and handover

### M10.1 Infrastructure on Hostinger KVM 2

- [ ] Provisioning script `infra/provision.sh` (idempotent): Ubuntu LTS updates, `deploy` user, SSH hardening, UFW (80/443 from Cloudflare ranges only, SSH restricted), fail2ban, unattended-upgrades, Docker + compose plugin, 2 GB swap (`swappiness=10`), log rotation, time sync, directory layout `/opt/tc`.
- [ ] Cloudflare: proxied `api.` and `media.` records, SSL Full (strict), Origin CA cert, Authenticated Origin Pulls, WAF managed rules, rate rules on `/api/auth/otp/*` and `/api/v1/public/contact`, cache rule for `/api/v1/public/*`, WebSockets on.
- [ ] `docker-compose.prod.yml` + Nginx config + `postgresql.conf` + `redis-queue.conf` / `redis-cache.conf` exactly as in architecture §6–§8 (resource limits, internal network, only Nginx published).
- [ ] Production Dockerfile: Debian slim, prod dependencies only, non-root, `read_only`, `ffmpeg` only in the image used by the worker (single image is acceptable if size is fine).
- [ ] Staging VPS with the same scripts.

### M10.2 CI/CD

- [ ] Build and push image to GHCR (tag = git SHA), Trivy scan (fail on critical).
- [ ] Auto-deploy `main` to staging; manual approval to production; same image digest promoted.
- [ ] `/opt/tc/deploy.sh <digest>`: pull → migrate → rolling restart api-1, api-2 (wait `/readyz`), worker → smoke tests → release log; automatic rollback to previous digest on failed readiness.
- [ ] Restricted SSH key for the deploy user (forced command).

### M10.3 Backups and recovery

- [ ] pgBackRest to B2 (encrypted): weekly full, daily differential, continuous WAL (`archive_timeout=60s`).
- [ ] Nightly `pg_dump -Fc` encrypted with `age` → B2 bucket with Object Lock (30 d).
- [ ] redis-queue AOF + daily RDB copy.
- [ ] `backup.verify` schedule + alert; **monthly restore drill** script restoring to staging; record RTO.
- [ ] Runbooks: `deploy.md`, `rollback.md` (update existing), `restore.md`, `disaster-recovery.md`, `incident.md`, `rotate-secrets.md`, `b2-setup.md`, `data-retention.md`.

### M10.4 Observability in production

- [ ] Grafana Alloy agent shipping logs and metrics (+ `node_exporter`, `postgres_exporter`, `redis_exporter`) to Grafana Cloud free tier (or Better Stack); dashboards: API, DB, Redis, queues, sockets, business.
- [ ] Alerts from architecture §7.5 wired to the ops channel; synthetic alert test.
- [ ] External uptime checks on `/readyz` and a WebSocket handshake.

### M10.5 Performance and security verification

- [ ] k6 scenarios (architecture §6.5) on staging sized like production; fix top slow queries (`pg_stat_statements`), re-run until targets pass.
- [ ] Security review: OWASP API Top 10 checklist, dependency audit, secrets scan, external pen test booking before public launch.
- [ ] `EXPLAIN ANALYZE` review of feed, search, applicants, chat history, admin queues on a seeded dataset (100k talent, 20k listings, 1M applications, 5M messages).

### M10.6 Handover package

- [ ] `docs/API.md` complete; `openapi.json` published per release; Socket.io event catalogue `docs/REALTIME.md`; error-code catalogue `docs/ERRORS.md`.
- [ ] Staging with demo data (`db:seed:demo`): talents (adults + minors), companies (verified + unverified), listings in every status, applications in every status, chat threads, ledger history, reports; documented test accounts and OTP test numbers (in the team password manager, not in the repo).
- [ ] Postman/Bruno collection generated from OpenAPI.
- [ ] Integration-readiness notes per adapter (what a real SMS/push/WhatsApp/payment/KYC/social adapter must implement, env vars, webhook routes).

---

## 17. Testing strategy

| Level | Scope | Tooling | Gate |
| --- | --- | --- | --- |
| Unit | policies, transitions, masker, GST maths, GCRA script logic, validators | Jest | every PR |
| Integration | repositories and services against real Postgres + Redis | Jest + CI service containers | every PR |
| E2E (HTTP) | each endpoint: happy, validation, authz (BOLA/BFLA), conflicts | Fastify `inject` with real DB | every PR |
| E2E (realtime) | sockets across **two** app instances with the Redis adapter | `socket.io-client` | every PR |
| Concurrency | unlock, refund, apply, invoice numbering, transitions under parallel requests | Jest + `Promise.all` bursts | every PR |
| Contract | OpenAPI breaking-change diff | `oasdiff` | every PR |
| Migration | apply from zero; `migrate diff` clean | Prisma | every PR |
| Load | §M10.5 | k6 | before production launch and before major releases |
| Security | dependency + image scan; route-metadata test | osv-scanner, Trivy, Jest | every PR / release |

Coverage target: ≥ 80% lines on `modules/*/**/*.service.ts`, `*.policy.ts`, `*.transitions.ts`, `core/text/*`, `credits`, `billing`.

Test data: factories in `src/test/factories/*` (member, talent, company, listing, application, thread) with sensible defaults; each test runs in a transaction rolled back at the end, or a schema-per-worker for e2e.

---

## 18. Environment variables

New variables (add to `nestjs-backend/.env.example` with comments; production validation in `env.validation.ts`):

| Variable | Example / default | Notes |
| --- | --- | --- |
| `REDIS_CACHE_URL` | `redis://:pw@redis-cache:6379/0` | required |
| `REDIS_QUEUE_URL` | `redis://:pw@redis-queue:6379/0` | required |
| `WORKER_PORT` | `5010` | internal health/metrics |
| `TRUST_PROXY_CIDRS` | `172.18.0.0/16` | Docker network |
| `BFF_SHARED_SECRET` | 48+ random chars | shared with Vercel (Phase 2) |
| `ENCRYPTION_KEYS` | `v1:<base64 32 bytes>` | key ring, newest first |
| `HMAC_PEPPER` | 48+ random chars | OTP, ID hashes |
| `JWT_ACCESS_SECRET_PREVIOUS` | optional | rotation |
| `MOBILE_REFRESH_TTL` | `60d` | |
| `STAFF_REFRESH_TTL` | `12h` | |
| `STAFF_IDLE_TIMEOUT` | `30m` | |
| `EMAIL_SIGNUP_ENABLED` | `false` | |
| `OTP_PROVIDER` | `console` | production refuses `console` |
| `OTP_TEST_NUMBERS` / `OTP_TEST_CODE` | staging only | production refuses |
| `PUSH_PROVIDER` | `noop` | |
| `WHATSAPP_PROVIDER` | `noop` | |
| `PAYMENTS_PROVIDER` | `disabled` (prod), `fake` (staging) | production refuses `fake` |
| `PAYMENTS_WEBHOOK_SECRET` | random | used by `fake` now, real gateway later |
| `KYC_PROVIDER` | `manual` | |
| `SOCIAL_PROVIDER` | `manual` | |
| `CAPTCHA_PROVIDER` | `noop` | |
| `B2_KEY_ID`, `B2_APPLICATION_KEY` | | least-privilege key for the two buckets |
| `B2_ENDPOINT`, `B2_REGION` | `https://s3.<region>.backblazeb2.com` | |
| `B2_BUCKET_PUBLIC`, `B2_BUCKET_PRIVATE` | | |
| `MEDIA_PUBLIC_BASE_URL` | `https://media.truecasting.in` | Cloudflare in front of the public bucket |
| `SELLER_GSTIN`, `SELLER_LEGAL_NAME`, `SELLER_ADDRESS`, `SELLER_STATE_CODE` | | invoices **[CONFIRM]** |
| `SUPPORT_EMAIL` | from `project.ts` | contact form recipient |
| `SENTRY_DSN` | optional | |
| `UV_THREADPOOL_SIZE` | `8` | |
| `NODE_OPTIONS` | `--max-old-space-size=512` (api), `640` (worker) | |
| `DB_POOL_MAX` | `12` (api) / `10` (worker) | existing variable |

---

## 19. Migration sequence

Each line is one migration folder (names are indicative). Large `CREATE INDEX CONCURRENTLY` statements go into their own migration files.

1. `extensions` (pg_trgm, citext, btree_gin, pg_stat_statements)
2. `member_expand_phone_status_accounttype` (M2.2, trigger for `is_active`, constraint `NOT VALID`)
3. `sessions_client_fields`
4. `member_validate_constraints` (after backfill)
5. `outbox_idempotency_app_config`
6. `catalog_tables` + `pricing_settings`
7. `consents_devices_notification_prefs`
8. `media_assets`
9. `talent_profiles_creator_casting_media_social`
10. `company_profiles_wallets`
11. `verification_kyc_guardian` + `credit_ledger_base`
12. `listings_roles_media` + raw-SQL partial/GIN indexes
13. `applications_events_negotiations_auditions` + unique `NULLS NOT DISTINCT`
14. `shortlists`
15. `notifications_deliveries`
16. `chat_threads_messages_read_state_agreed_terms_offensive_terms`
17. `billing_packs_plans_subscriptions_orders_payments_webhooks_invoices`
18. `reports_blocks_moderation_audit_banners` + audit append-only trigger
19. `staff_invites_mfa`
20. `daily_metrics`
21. `account_deletion_requests_retention`
22. later: `chat_messages_partitioning` (only when volume requires)

Every migration begins with `SET lock_timeout = '5s';` and follows expand → migrate → contract.

---

## 20. Phase 1 exit criteria and handover to Phases 2 and 3

Phase 1 is complete when **all** of the following are true:

- [ ] Every PRD requirement row in `BACKEND_ARCHITECTURE.md` §1 has a working endpoint, job or rule on staging (traceability checklist ticked in `docs/plans/phase-1-traceability.md`).
- [ ] All milestone tests pass in CI; coverage targets met.
- [ ] Load targets (§M10.5) met on staging; no query in the top 20 by total time without an index plan review.
- [ ] Production stack deployed on KVM 2 (phone login and purchases flags off), backups running, restore drill passed, alerts verified.
- [ ] Handover package (§M10.6) delivered: API docs, OpenAPI, realtime + error catalogues, seeded staging, test accounts, Postman/Bruno collection.
- [ ] Known limitations documented: no SMS/push/WhatsApp/payments/KYC/social providers; adapters and env names ready for the integration track.

**What Phase 2 (web) receives:** stable `/api/v1` and `/api/v1/admin` contracts, BFF trust headers specification, Socket.io namespace and events, OTP test numbers, staff accounts with MFA, staging data.

**What Phase 3 (React Native) receives:** mobile auth contract (`X-Client: mobile`, body refresh tokens, device registration), media upload contract (multipart with resume), Socket.io contract, OpenAPI for client generation, `app-config` for forced updates and maintenance mode.
