<div align="center">

# ⚙️ True Casting API

**REST + Socket.io API and background worker behind the True Casting web and mobile apps.**

[![NestJS](https://img.shields.io/badge/NestJS-12-E0234E?logo=nestjs&logoColor=white)](https://nestjs.com/)
[![Fastify](https://img.shields.io/badge/Fastify-5-000000?logo=fastify&logoColor=white)](https://fastify.dev/)
[![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?logo=prisma&logoColor=white)](https://www.prisma.io/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Redis](https://img.shields.io/badge/Redis-BullMQ-DC382D?logo=redis&logoColor=white)](https://redis.io/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-24-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Status](https://img.shields.io/badge/status-active_development-F59E0B)](#)
[![License: ISC](https://img.shields.io/badge/License-ISC-F2A93B)](../LICENSE)

</div>

## 📑 Table of Contents

- [About](#-about)
- [Key Features](#-key-features)
- [Tech Stack](#-tech-stack)
- [Folder Structure](#️-folder-structure)
- [Prerequisites](#-prerequisites)
- [Getting Started](#-getting-started)
- [Environment Variables](#-environment-variables)
- [Third-Party Services](#-third-party-services)
- [Available Scripts](#️-available-scripts)
- [API Overview](#-api-overview)
- [Deployment](#-deployment)
- [How It Connects](#-how-it-connects)

## 📖 About

The only backend for True Casting. One codebase runs as two processes:

- **API** (port `5003`): REST under `/api/v1` plus the Socket.io `/chat` namespace, used by the [web app](../README.md) (through its BFF) and the [mobile app](../my-expo-app/README.md).
- **Worker** (health on `5010`): BullMQ consumers, scheduled jobs and the transactional outbox relay. In production it runs embedded in the API process by default (`RUN_WORKER_IN_API`).

## ✨ Key Features

- 🔐 **Auth**: phone OTP, email/username + password, Google, rotating refresh tokens with reuse detection, 2FA (TOTP or email code), re-auth, staff idle timeout.
- 🎭 **Marketplace**: talent and company profiles, listings with review, applications and negotiation, talent search and shortlists, invitations.
- 💬 **Chat**: credit-gated conversations, agreed terms, receipts and presence, opt-in end-to-end encryption (MLS key directory).
- 💳 **Billing**: credit packs, plans, featured/promoted listings, GST invoices (PDF), pluggable payment adapters.
- 🛡️ **Trust & safety**: company/KYC/guardian verification, reports, blocks, offensive-term filter, audit log.
- 🧭 **Admin**: role- and permission-based staff panel API, insights, queues, system health.
- 🧱 **Platform**: zod-validated DTOs, GCRA rate limits, idempotency keys, field-level AES-256-GCM encryption, localised errors (`en`, `te`, `hi`), Prometheus metrics.

## 🧱 Tech Stack

| Technology | Purpose |
| --- | --- |
| NestJS 12 on Fastify 5 (+ helmet, cookie) | HTTP framework |
| Zod 4 | DTO and env validation |
| PostgreSQL 16 + Prisma 7 (`@prisma/adapter-pg`) | Database, ORM, raw-SQL migrations |
| Redis (ioredis) + BullMQ | Cache, rate limits, idempotency, job queues |
| Socket.io + Redis adapter/emitter | Realtime chat and notifications across processes |
| AWS SDK S3 client, sharp, ffmpeg | Backblaze B2 storage, image processing, video probing |
| Resend + React Email | Transactional email |
| argon2, jsonwebtoken, otplib | Password hashing, JWT, TOTP 2FA |
| pdfkit | GST invoice PDFs |
| pino, prom-client | Logging, Prometheus metrics |
| Jest 30 + embedded-postgres | Unit and e2e tests |

## 🗂️ Folder Structure

```text
nestjs-backend/
├─ src/
│  ├─ main.ts, worker.ts      API and worker entry points
│  ├─ app.module.ts           Global guards, filter, interceptor; registers every module
│  ├─ worker.module.ts        BullMQ consumers, schedules, outbox relay
│  ├─ bootstrap/              Fastify app factory
│  ├─ config/                 Env validation (env.validation.ts), DB pool, CORS, project identity
│  ├─ core/                   Errors, crypto, Prisma, Redis, cache, rate limits, queues, storage,
│  │                          i18n, sessions, audit, realtime, idempotency, OpenAPI, metrics
│  ├─ common/                 Decorators, guards, permissions, pipes, pagination
│  ├─ integrations/           Provider adapters (B2, Resend, Razorpay, FCM/APNs, WhatsApp, Google, Meta, YouTube…)
│  ├─ modules/<domain>/       auth, accounts, talent, company, listings, applications, chat, e2ee,
│  │                          billing, credits, media, notifications, verification, safety, support,
│  │                          catalog, content, admin, health…
│  ├─ shared/                 Email templates, utilities
│  └─ scripts/                Seeds, admin MFA reset, OpenAPI generator, email renderer
├─ prisma/                    schema.prisma (87 models) and migrations
├─ test/                      E2E suites and harness
└─ nixpacks.toml              Coolify build
```

## ✅ Prerequisites

| Tool | Version |
| --- | --- |
| Node.js | `>=24.0.0 <26.0.0` |
| PostgreSQL | 16 |
| Redis | 6.2+ (one instance is enough locally; two in production) |
| ffmpeg / ffprobe | on `PATH` (video uploads) |

## 🚀 Getting Started

1. **Install** (also runs `prisma generate`)
   ```bash
   cd nestjs-backend
   npm install
   ```
2. **Configure env**
   ```bash
   cp .env.example .env
   ```
   Set at least `DATABASE_URL`, `REDIS_CACHE_URL`, `REDIS_QUEUE_URL`, `JWT_ACCESS_SECRET` and `CORS_ALLOWED_ORIGINS`. For local work use `STORAGE_PROVIDER=memory`, `PAYMENTS_PROVIDER=fake` and `OTP_PROVIDER=console` (codes appear in the logs).
3. **Prepare the database**
   ```bash
   npm run db:migrate:deploy     # apply migrations
   npm run db:seed:reference     # catalog, disclosures, packs, plans, app config
   npm run db:seed               # first Super Admin from SEED_ADMIN_*
   ```
4. **Run in development**
   ```bash
   npm run dev                   # API on http://localhost:5003
   npm run worker:dev            # worker, in a second terminal
   ```
   Check it: `curl http://localhost:5003/health`. Outside production the OpenAPI document is at `http://localhost:5003/api/v1/openapi.json`.
5. **Build and run for production**
   ```bash
   npm run build
   npm run start:prod            # prisma migrate deploy, then node dist/main.js
   ```

## 🔑 Environment Variables

Validated at boot in [`src/config/env.validation.ts`](./src/config/env.validation.ts). Production refuses placeholder secrets, non-https URLs, missing Redis and unsafe adapters (console OTP with phone login on, fake payments, memory storage). Every variable is in [`.env.example`](./.env.example).

**Core**

| Variable | Description | Required | Example |
| --- | --- | --- | --- |
| `PORT` | API port | Optional | `5003` |
| `NODE_ENV` | Runtime mode | Required | `development` |
| `DEPLOY_ENV` | `development` \| `test` \| `staging` \| `production`; unsafe adapters refused only in production | Optional | `staging` |
| `LOG_LEVEL` / `LOG_FORMAT` | pino level / `json` outside production | Optional | `info` / `json` |
| `SERVICE_NAME` | Name in log lines | Optional | `true-casting-api` |
| `API_VERSION` | Route prefix `/api/<version>` | Optional | `v1` |
| `EXPOSE_STACK_TRACES` | Stack traces in error responses (refused in production) | Optional | `false` |
| `RUN_WORKER_IN_API` | Run jobs inside the API process (default `true` in production) | Optional | `false` |
| `PROCESS_ROLE` | `api` or `worker`; set by the worker scripts | Optional | `worker` |
| `WORKER_PORT` / `WORKER_HTTP_ENABLED` | Standalone worker `/health` and `/metrics` | Optional | `5010` / `true` |
| `METRICS_TOKEN` | Bearer for `/metrics` | Required in prod | `<random>` |
| `MAINTENANCE_MODE` | Default for the `maintenance` feature flag | Optional | `false` |

**Database & Redis**

| Variable | Description | Required | Example |
| --- | --- | --- | --- |
| `DATABASE_URL` | PostgreSQL connection string | Required | `postgresql://user:password@localhost:5432/true_casting` |
| `DIRECT_URL` | Direct (non-pooled) connection | Optional | `postgresql://…` |
| `DB_POOL_MAX` / `DB_STATEMENT_TIMEOUT_MS` | Pool size / statement timeout | Optional | `12` / `15000` |
| `REDIS_CACHE_URL` | Cache instance (allkeys-lru) | Required in prod | `redis://127.0.0.1:6379/0` |
| `REDIS_QUEUE_URL` | Queue instance (noeviction, AOF) | Required in prod | `redis://127.0.0.1:6380/0` |
| `REDIS_URL` | Fallback for either Redis URL | Optional | `redis://127.0.0.1:6379/0` |

**URLs, CORS, proxies**

| Variable | Description | Required | Example |
| --- | --- | --- | --- |
| `FRONTEND_URL` | Web origin (links in emails, redirects) | Required | `http://localhost:3000` |
| `BACKEND_URL` | Public API origin | Required | `http://localhost:5003` |
| `ADMIN_URL` | Admin panel origin for staff emails (falls back to `FRONTEND_URL`) | Optional | `https://admin.example.com` |
| `CORS_ALLOWED_ORIGINS` | Comma-separated allowed origins | Required | `http://localhost:3000` |
| `TRUST_PROXY_CIDRS` | Reverse-proxy network to trust | Optional | `172.18.0.0/16` |
| `BFF_SHARED_SECRET` | Shared with the web BFF to sign client IPs | Required in prod | `<48+ random chars>` |

**Secrets & sessions**

| Variable | Description | Required | Example |
| --- | --- | --- | --- |
| `JWT_ACCESS_SECRET` | Access-token signing key (32+ chars) | Required | `<random hex>` |
| `JWT_ACCESS_SECRET_PREVIOUS` | Verify-only key during rotation | Optional | `<random hex>` |
| `JWT_ISSUER` / `JWT_AUDIENCE` | Token claims | Optional | `true-casting-api` / `true-casting-app` |
| `ENCRYPTION_KEYS` | Field-encryption key ring, newest first | Required in prod | `v1:<base64 32 bytes>` |
| `HMAC_PEPPER` | OTP and ID-number hashing pepper | Required in prod | `<random>` |
| `JWT_ACCESS_EXPIRES_IN` / `STAFF_ACCESS_EXPIRES_IN` | Access-token TTLs | Optional | `15m` / `10m` |
| `REFRESH_TOKEN_EXPIRES_IN` / `MOBILE_REFRESH_TTL` / `STAFF_REFRESH_TTL` | Refresh TTLs (web / mobile / staff) | Optional | `7d` / `60d` / `12h` |
| `STAFF_IDLE_TIMEOUT` / `STAFF_MFA_REQUIRED` | Staff session idle timeout / enforce 2FA | Optional | `30m` / `true` |
| `COOKIE_SAMESITE` / `COOKIE_DOMAIN` / `FORCE_HTTPS` | Refresh-cookie attributes | Optional | `lax` / `.example.com` / `false` |
| `MAX_SIGNIN_ATTEMPTS` | Lockout threshold | Optional | `5` |

**Email**

| Variable | Description | Required | Example |
| --- | --- | --- | --- |
| `RESEND_API_KEY` | Resend API key; without it emails are not sent | Optional (prod: yes) | `re_xxxxxxxx` |
| `EMAIL_FROM_ADDRESS` / `COMPANY_NAME` | Sender address / display name | Optional | `"True Casting <no-reply@example.com>"` |
| `SUPPORT_EMAIL` | Support address in emails | Optional | `support@example.com` |
| `EMAIL_SIGNUP_ENABLED` / `EMAIL_VERIFICATION_REQUIRED` | Public email sign-up / verification gate | Optional | `false` / `true` |

**Adapters & providers**

| Variable | Description | Required | Example |
| --- | --- | --- | --- |
| `OTP_PROVIDER` | `console` only today | Optional | `console` |
| `OTP_TEST_NUMBERS` / `OTP_TEST_CODE` | Fixed OTP for test numbers (refused in production) | Optional | `+919000000001` / `123456` |
| `PUSH_PROVIDER` | `noop` \| `fcm` | Optional | `noop` |
| `FCM_PROJECT_ID` / `FCM_CLIENT_EMAIL` / `FCM_PRIVATE_KEY` | Firebase service account | When `fcm` | `my-project` / `…@….iam.gserviceaccount.com` / `-----BEGIN…` |
| `APNS_KEY_ID` / `APNS_TEAM_ID` / `APNS_PRIVATE_KEY` / `APNS_BUNDLE_ID` / `APNS_PRODUCTION` | Apple push | When `fcm` on iOS | `ABC123` / `TEAM123` / `-----BEGIN…` / `in.truecasting.app` / `true` |
| `WHATSAPP_PROVIDER` | `noop` \| `cloud` | Optional | `noop` |
| `WHATSAPP_PHONE_NUMBER_ID` / `WHATSAPP_ACCESS_TOKEN` | WhatsApp Cloud API | When `cloud` | `1234567890` / `<token>` |
| `PAYMENTS_PROVIDER` | `fake` \| `disabled` \| `razorpay` (fake refused in production) | Optional | `fake` |
| `PAYMENTS_WEBHOOK_SECRET` | HMAC secret for the payments webhook (fake provider signature) | Required in prod | `<random>` |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` / `RAZORPAY_WEBHOOK_SECRET` | Razorpay (key must be `rzp_live_` in production) | When `razorpay` | `rzp_test_xxx` / `<secret>` / `<secret>` |
| `KYC_PROVIDER` / `CAPTCHA_PROVIDER` | `manual` / `noop` only today | Optional | `manual` / `noop` |
| `SOCIAL_PROVIDER` | `manual` \| `oauth` (social account linking) | Optional | `manual` |
| `YOUTUBE_CLIENT_ID` / `YOUTUBE_CLIENT_SECRET` | Google OAuth app for YouTube stats | When `oauth` | `<id>` / `<secret>` |
| `META_APP_ID` / `META_APP_SECRET` / `META_GRAPH_VERSION` | Meta app for Instagram stats | When `oauth` | `<id>` / `<secret>` / `v23.0` |
| `STORAGE_PROVIDER` | `b2` \| `memory` (b2 required in production) | Optional | `memory` |
| `B2_KEY_ID` / `B2_APPLICATION_KEY` | Backblaze B2 application key | When `b2` | `<key id>` / `<key>` |
| `B2_ENDPOINT` / `B2_REGION` | B2 S3 endpoint and region | When `b2` | `https://s3.eu-central-003.backblazeb2.com` / `eu-central-003` |
| `B2_BUCKET_PUBLIC` / `B2_BUCKET_PRIVATE` | Bucket names | When `b2` | `tc-public` / `tc-private` |
| `MEDIA_PUBLIC_BASE_URL` | CDN origin for public media | When `b2` | `https://media.example.com` |

**Feature flags** (runtime overrides live in `app_config.feature_flags`)

| Variable | Description | Required | Example |
| --- | --- | --- | --- |
| `FEATURE_PHONE_LOGIN` | Phone OTP sign-in (default off in production) | Optional | `true` |
| `FEATURE_GOOGLE_LOGIN` / `GOOGLE_CLIENT_IDS` | Google sign-in / web, Android, iOS client IDs | Optional | `true` / `id1,id2,id3` |
| `FEATURE_MEMBER_MFA` | 2FA for members | Optional | `false` |
| `FEATURE_FEATURED_LISTINGS` / `FEATURE_EMAIL_NOTIFICATIONS` | Featured listings / email notifications | Optional | `true` |
| `FEATURE_CHAT_RECEIPTS` / `FEATURE_CHAT_PRESENCE` / `FEATURE_E2EE_CHAT` | Chat receipts, presence, E2EE | Optional | `true` / `true` / `false` |

**Invoices, seeds, tests**

| Variable | Description | Required | Example |
| --- | --- | --- | --- |
| `SELLER_GSTIN` / `SELLER_LEGAL_NAME` / `SELLER_ADDRESS` / `SELLER_STATE_CODE` | Seller details on GST invoices | Optional | `36ABCDE1234F1Z5` / … / … / `36` |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_USERNAME` / `SEED_ADMIN_PASSWORD` | First Super Admin (`npm run db:seed`) | For seeding | `admin@example.com` / `admin` / `<12+ chars>` |
| `SEED_ADMIN_FIRST_NAME` / `SEED_ADMIN_LAST_NAME` | Super Admin name | Optional | `Admin` |
| `JOBS_INLINE` / `E2E_REDIS_URL` | Tests: run jobs synchronously / Redis for e2e | Optional | `true` / `redis://127.0.0.1:6379/15` |

Generate secrets with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.

## 🔌 Third-Party Services

| Service | Website | Used for (feature) | Keys from |
| --- | --- | --- | --- |
| PostgreSQL 16 | [postgresql.org](https://www.postgresql.org/) | All persistent data | Your database host |
| Redis | [redis.io](https://redis.io/) | Cache, rate limits, BullMQ jobs, Socket.io fan-out | Your Redis host |
| Backblaze B2 | [backblaze.com/cloud-storage](https://www.backblaze.com/cloud-storage) | Media uploads (presigned URLs), private documents | B2 → Application Keys ([runbook](../docs/runbooks/b2-setup.md)) |
| Resend | [resend.com](https://resend.com/) | Verification, reset, invite and notification emails | Resend → API Keys |
| Razorpay | [razorpay.com](https://razorpay.com/) | Credit packs, plans, featured listings | Dashboard → API Keys / Webhooks ([runbook](../docs/runbooks/razorpay.md)) |
| Firebase Cloud Messaging | [firebase.google.com/docs/cloud-messaging](https://firebase.google.com/docs/cloud-messaging) | Android push notifications | Firebase → Service accounts |
| Apple Push Notification service | [developer.apple.com](https://developer.apple.com/documentation/usernotifications) | iOS push notifications | Apple Developer → Keys |
| WhatsApp Cloud API (Meta) | [developers.facebook.com/docs/whatsapp](https://developers.facebook.com/docs/whatsapp/cloud-api) | WhatsApp notifications ([templates](../docs/runbooks/whatsapp-templates.md)) | Meta app → WhatsApp → API setup |
| Google Identity | [developers.google.com/identity](https://developers.google.com/identity) | Verifying Google sign-in ID tokens | Google Cloud → Credentials (OAuth client IDs) |
| YouTube Data API | [developers.google.com/youtube](https://developers.google.com/youtube/v3) | Linking talent YouTube channels and stats | Google Cloud → Credentials |
| Meta Graph API | [developers.facebook.com/docs/graph-api](https://developers.facebook.com/docs/graph-api) | Linking talent Instagram accounts and stats | Meta for Developers → App settings |
| Prometheus | [prometheus.io](https://prometheus.io/) | Scrapes `/metrics` | `METRICS_TOKEN` you generate |

## 🛠️ Available Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` / `npm run worker:dev` | API / worker in watch mode |
| `npm run start:debug` | API with the debugger attached |
| `npm run build` | Compile to `dist/` |
| `npm run start:prod` / `npm run start:worker` | Run the compiled API (migrates first) / worker |
| `npm run lint` / `npm run format` / `npm run format:check` | Biome |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Unit then e2e tests |
| `npm run test:unit` | Unit tests (no services needed) |
| `npm run test:e2e` | E2E: migrations from zero on embedded PostgreSQL 16, Redis at `E2E_REDIS_URL` |
| `npm run db:generate` / `db:studio` | Prisma client / Prisma Studio |
| `npm run db:migrate` / `db:migrate:deploy` | Create / apply migrations |
| `npm run db:seed` / `db:seed:reference` / `db:seed:demo` | Super Admin / reference data / demo data |
| `npm run admin:reset-mfa` | Reset 2FA for a sole Super Admin |
| `npm run openapi:generate -- openapi.json` | Write the OpenAPI document |
| `npm run emails:render` | Render email templates to `email-previews/` |

## 🔌 API Overview

All routes are under `/api/v1` (auth also under the legacy `/api/auth`). Responses use one envelope:

```json
{ "success": true, "data": {} }
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "…", "requestId": "…", "details": {} } }
```

- **Auth**: `Authorization: Bearer <accessToken>`. Web keeps the refresh token in an HttpOnly cookie; mobile and API clients send `X-Client: mobile` and get it in the body.
- **Pagination**: `?limit=&cursor=`, responses return `{ items, nextCursor }`.
- **Idempotency**: payment-like routes require `Idempotency-Key: <uuid>`.

| Module | Base paths | Access |
| --- | --- | --- |
| Auth & sessions | `/auth`, `/me/sessions` | Public / member |
| Accounts | `/me` | Member |
| Talent | `/talent`, `/social` | Talent |
| Company & team | `/company` | Company |
| Listings | `/listings`, `/public/listings` | Company / public |
| Applications | `/applications`, `/negotiations` | Talent / company |
| Talent search | `/talent-search`, `/shortlists` | Company |
| Invitations | `/invitations` | Talent / company |
| Chat & E2EE | `/chat`, `/agreed-terms`, `/e2ee` | Member |
| Billing & credits | `/billing`, `/credits`, `/webhooks` | Company / provider |
| Media | `/media` | Member |
| Notifications | `/notifications`, `/me/notification-preferences` | Member |
| Feed | `/feed` | Member |
| Verification | `/kyc`, `/guardian-consent`, `/company/me/verification` | Member |
| Safety & support | `/reports`, `/blocks`, `/support` | Member |
| Catalog & content | `/public/*`, `/banners` | Public |
| Admin | `/admin/*` | Staff (role + permission) |
| Health | `/health`, `/readyz`, `/livez`, `/metrics` | Public / token |

Full contract: [`docs/API.md`](../docs/API.md) · error codes: [`docs/ERRORS.md`](../docs/ERRORS.md) · socket events: [`docs/REALTIME.md`](../docs/REALTIME.md) · Postman: [`docs/postman/`](../docs/postman/).

## ☁️ Deployment

- **Coolify (Nixpacks)**, base directory `nestjs-backend`: `nixpacks.toml` installs ffmpeg, runs `npm run build` then prunes dev dependencies, and starts with `npm run start:prod`.
- `start:prod` runs `prisma migrate deploy` before opening the port, so a failed migration keeps the old container running. Do not use a pre-deploy migrate hook.
- Point the health check at `GET /readyz`. Production runs one process with the embedded worker (`RUN_WORKER_IN_API=true`); `npm run start:worker` runs a standalone worker instead.
- Full steps: [deploy](../docs/runbooks/deploy.md) · [rollback](../docs/runbooks/rollback.md) · [worker](../docs/runbooks/worker.md).

## 🔗 How It Connects

```text
Web app (Next.js BFF) ──▶ /api/v1, /api/auth   (cookie refresh token, X-TC-Client-IP signed with BFF_SHARED_SECRET)
Browser ───────────────▶ Socket.io /chat
Mobile app ────────────▶ /api/v1 + Socket.io   (X-Client: mobile, refresh token in body)
API ───────────────────▶ PostgreSQL, Redis, B2, Resend, Razorpay, FCM/APNs, WhatsApp
```

- `FRONTEND_URL`, `ADMIN_URL` and `CORS_ALLOWED_ORIGINS` must list the [web app](../README.md)'s origins.
- `BFF_SHARED_SECRET` equals the web app's value; `GOOGLE_CLIENT_IDS` holds the web, Android and iOS client IDs used by the web and [mobile](../my-expo-app/README.md) apps.
- `src/config/project.ts` is synced from the web app with `npm run sync:project` (run at the repo root).

## 📄 License

[ISC](../LICENSE)
