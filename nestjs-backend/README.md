<div align="center">

# ⚙️ True Casting API

**REST + Socket.io API and background worker behind the True Casting web and mobile apps.**

[![NestJS](https://img.shields.io/badge/NestJS-12-E0234E?logo=nestjs&logoColor=white)](https://nestjs.com/)
[![Fastify](https://img.shields.io/badge/Fastify-5-000000?logo=fastify&logoColor=white)](https://fastify.dev/)
[![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?logo=prisma&logoColor=white)](https://www.prisma.io/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Redis](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)](https://redis.io/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-24-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![License: ISC](https://img.shields.io/badge/License-ISC-F2A93B)](../LICENSE)

</div>

## 📖 Overview

The only backend for True Casting. One codebase runs as two processes:

- **API** (port `5003`): REST under `/api/v1` plus the Socket.io `/chat` namespace, used by the [web app](../README.md) (through its BFF) and the [mobile app](../my-expo-app/README.md).
- **Worker** (health on `5010`): BullMQ consumers, scheduled jobs and the transactional outbox relay.

## ✨ Key Features

- 🔐 **Auth**: phone OTP, email/username + password, Google, rotating refresh tokens with reuse detection, 2FA (TOTP or email code), re-auth, staff idle timeout.
- 🎭 **Marketplace**: talent and company profiles, listings with review, applications and negotiation, talent search and shortlists, invitations.
- 💬 **Chat**: credit-gated conversations, agreed terms, receipts and presence, opt-in end-to-end encryption (MLS key directory).
- 💳 **Billing**: credit packs, plans, featured/promoted listings, GST invoices (PDF), pluggable payment adapters.
- 🛡️ **Trust & safety**: company/KYC/guardian verification, reports, blocks, offensive-term filter, audit log.
- 🧭 **Admin**: role- and permission-based staff panel API, insights, queues, system health.
- 🧱 **Platform**: zod-validated DTOs, GCRA rate limits, idempotency keys, field-level AES-256-GCM encryption, localised errors (`en`, `te`, `hi`), Prometheus metrics.

## 🧱 Tech Stack

| Area | Tools |
| --- | --- |
| HTTP | NestJS 12 on Fastify 5, helmet, zod 4 |
| Data | PostgreSQL 16, Prisma 7 (`@prisma/adapter-pg`), raw-SQL migrations |
| Cache / jobs | Redis (ioredis), BullMQ |
| Realtime | Socket.io with the Redis adapter |
| Media | Backblaze B2 (S3 API), sharp, ffmpeg |
| Email | Resend, React Email templates |
| Security | argon2id, JWT, otplib |
| Observability | pino, prom-client |
| Testing | Jest 30, embedded PostgreSQL for e2e |

## ✅ Prerequisites

- Node.js `>=24 <26`
- PostgreSQL 16
- Redis 6.2+ (one instance is enough locally)
- ffmpeg on `PATH` (video probing)

## 📦 Installation

```bash
cd nestjs-backend
npm install            # also runs prisma generate
cp .env.example .env
```

## 🔑 Environment Variables

Every variable is documented in [`.env.example`](./.env.example) and validated at boot in `src/config/env.validation.ts`. Production refuses placeholder secrets, non-https URLs, missing Redis and unsafe adapters. The minimum for local development:

```dotenv
PORT=5003
NODE_ENV=development
DATABASE_URL=postgresql://user:password@localhost:5432/true_casting
REDIS_CACHE_URL=redis://127.0.0.1:6379/0
REDIS_QUEUE_URL=redis://127.0.0.1:6379/1

FRONTEND_URL=http://localhost:3000
BACKEND_URL=http://localhost:5003
CORS_ALLOWED_ORIGINS=http://localhost:3000

# node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
JWT_ACCESS_SECRET=replace-with-a-random-secret-of-at-least-32-characters

OTP_PROVIDER=console          # OTP codes printed in the logs
PAYMENTS_PROVIDER=fake        # dev checkout
STORAGE_PROVIDER=memory       # b2 needs the B2_* values
RESEND_API_KEY=               # optional locally; without it emails are not sent

# First Super Admin (npm run db:seed)
SEED_ADMIN_EMAIL=admin@example.com
SEED_ADMIN_USERNAME=admin
SEED_ADMIN_PASSWORD=          # 12+ characters
```

## 🚀 Running Locally

```bash
npm run db:migrate:deploy     # apply migrations
npm run db:seed:reference     # catalog, disclosures, packs, plans, app config
npm run db:seed               # first Super Admin from SEED_ADMIN_*
npm run dev                   # API on http://localhost:5003
npm run worker:dev            # worker, in a second terminal
```

Check it: `curl http://localhost:5003/health`. Outside production the OpenAPI document is at `http://localhost:5003/api/v1/openapi.json`.

## 🛠️ Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` / `npm run worker:dev` | API / worker in watch mode |
| `npm run build` | Compile to `dist/` |
| `npm run start:prod` / `npm run start:worker` | Run the compiled API / worker |
| `npm run lint` / `npm run format` | Biome |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run test:unit` | Unit tests (no services needed) |
| `npm run test:e2e` | E2E: migrations from zero on embedded PostgreSQL 16, Redis at `E2E_REDIS_URL` |
| `npm run db:migrate` / `db:migrate:deploy` | Create / apply migrations |
| `npm run db:seed` / `db:seed:reference` / `db:seed:demo` | Super Admin / reference data / demo data |
| `npm run admin:reset-mfa` | Reset 2FA for a sole Super Admin |
| `npm run openapi:generate -- openapi.json` | Write the OpenAPI document |
| `npm run emails:render` | Render email templates to `email-previews/` |

## 🗂️ Project Structure

```text
src/
├─ main.ts, worker.ts      API and worker entry points
├─ app.module.ts           Global guards, filter, interceptor; registers every module
├─ worker.module.ts        BullMQ consumers, schedules, outbox relay
├─ bootstrap/              Fastify app factory
├─ config/                 Env validation, DB pool, project identity
├─ core/                   Errors, crypto, Prisma, Redis, cache, rate limits, queues, storage,
│                          i18n, sessions, audit, realtime, idempotency, OpenAPI, metrics
├─ common/                 Decorators, guards, permissions, pipes, pagination
├─ integrations/           Provider adapters (B2, Resend, OTP, payments, KYC…)
├─ modules/<domain>/       auth, accounts, talent, company, listings, applications, chat, e2ee,
│                          billing, credits, media, notifications, verification, safety, support,
│                          catalog, content, admin, health…
└─ scripts/                Seeds, OpenAPI generator, email renderer
prisma/                    schema.prisma and migrations
test/                      E2E suites and harness
```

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

## 📄 License

[ISC](../LICENSE)
