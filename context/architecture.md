---
last_updated: 2026-12-20
status: stable
---
# Architecture

One NestJS **modular monolith** (`nestjs-backend/`) serves three clients: the Next.js web app (marketing site, talent area, company portal, admin panel) and the Expo mobile app. The same code has two roles: **api** (HTTP + Socket.io, `src/main.ts`) and **worker** (BullMQ consumers, schedules, outbox relay, `WorkerModule`). In production both run in one process: `main.ts` boots `WorkerModule` as a second Nest context when `RUN_WORKER_IN_API` (default on with `NODE_ENV=production`). `src/worker.ts` still runs it as a separate process (`RUN_WORKER_IN_API=false` on the api).

```mermaid
flowchart LR
  Browser -->|"/api/auth, /api/v1 (same-origin)"| BFF["Next.js BFF route handlers"]
  BFF -->|"BACKEND_URL + signed X-TC-* headers"| API["api process (Fastify)"]
  Browser -.->|"Socket.io /chat (wss)"| API
  Mobile["Expo app"] -->|"Bearer JWT"| API
  Mobile -.->|"Socket.io /chat"| API
  Browser -.->|"presigned PUT"| B2[(Backblaze B2)]
  Mobile -.->|"presigned PUT"| B2
  API --> PG[(PostgreSQL 16)]
  API --> RC[(Redis cache)]
  API --> RQ[(Redis queue)]
  Worker["worker (BullMQ; in the api process by default)"] --> PG
  Worker --> RQ
  Worker -->|"redis-emitter"| RC
  API -->|"outbox rows"| PG
  Worker -->|"outbox relay"| RQ
```

## Request lifecycle (API)

Global guards run in this order (`app.module.ts`): `TrustedOriginGuard` (origin check for cookie-bearing mutations) → `RateLimitGuard` (IP / IP+identifier policies) → `JwtAuthGuard` (default for every route unless `@Public()`; verifies signature + session snapshot) → `RolesGuard` (`@Roles`) → `AccessGuard` (status, maintenance, staff 2FA via `staffMfaState` and the `security_policy`, `@RequireReauth`, `@AccountType`, `@RequireVerifiedCompany`, `@RequireOnboarded`, permissions) → `MemberRateLimitGuard`. Then `ZBody/ZQuery/ZParam` zod validation, the handler, the `IdempotencyInterceptor` (for `@Idempotent` routes, keys stored in `idempotency_keys`) and `AllExceptionsFilter` (error envelope with stable `code`s, see `docs/ERRORS.md`).

- Controllers are thin; services own logic; `DomainError(code, details?)` carries the catalogue status and code for expected failures. Validation uses `VALIDATION_ERROR` with field details. HTTP and socket errors localize catalogue messages for Hindi and Telugu.
- Staff permissions: `Admin` = everything; `Support` and custom staff roles get permissions from the sections they hold (`common/auth/permissions.ts`, `SECTION_PERMISSIONS`). `team.manage` is never delegated.
- Rate-limit policies are a catalogue in `core/rate-limit/policies.ts`; routes pick one with `@RateLimit('<policy>')`.
- Two route prefixes: `api/v1/*` for everything and `api/auth/*` as a BFF-friendly alias of auth.

## Auth model

- Access token: short-lived JWT (15 min; staff 10 min) with a session snapshot checked per request (Redis-cached under `sess:v3:`, `sessionVersion` bump revokes; revocation leaves a 60 s tombstone so a late stale write is never cached).
- Refresh token: opaque, hashed at rest, rotated on every use with reuse detection (replay revokes the whole family). Web: HttpOnly cookie via BFF; mobile: body + secure store (`X-Client: mobile`).
- Talent and companies sign in with **phone OTP** (or email/password where enabled); staff use email + password + TOTP (`STAFF_MFA_REQUIRED` in production), staff idle timeout 30 min.
- Passwords: Argon2id, lockout after 5 failures / 15 min, anti-enumeration responses.
- Web token lives only in memory (`src/lib/bff-api-client.ts`), refreshed under a Web Lock and broadcast across tabs. Never store tokens in `localStorage`/`sessionStorage`.

## Web (Next.js 16)

- No root `src/app/layout.tsx`; each group owns `<html>`: `(landing)` (marketing, own layout) and `(app)` (auth + signed-in surfaces; `force-dynamic` so the per-request CSP nonce from `src/proxy.ts` reaches scripts; `data-surface="app"`).
- `src/proxy.ts`: host routing (`admin.<domain>` serves `/admin`; `/admin` on the main host is 404 unless `ADMIN_ON_MAIN_HOST=true`), CSP with nonce, security headers, noindex on private surfaces.
- BFF (`src/app/api/auth/[...path]`, `src/app/api/v1/[...path]` → `src/lib/server/backend-proxy.ts`): rejects cookie-bearing mutations from foreign origins (`CSRF_ORIGIN_BLOCKED`), signs client IP (`X-TC-Client-IP`, `X-TC-Ts`, `X-TC-Sig` with `BFF_SHARED_SECRET`), adds `X-Client: web`, 20 s timeout, passes API error bodies through.
- Data layer: `src/lib/api/*` typed client + TanStack Query hooks + `keys.ts`; UI error copy from `src/lib/api/errors.ts` (switch on `code`, never on message).
- Layout guards by account type/role live in the `layout.tsx` of `(talent)/member`, `(company)/company`, `(admin)/admin`.

## Background jobs

BullMQ queues (`core/queue/queues.ts`): `notify`, `email`, `sms`, `match`, `media`, `moderation`, `credits`, `billing`, `maintenance`. Every job name in `JOBS` must have a handler (worker refuses to boot otherwise); handlers must be idempotent. Schedules (`SCHEDULES`, tz Asia/Kolkata) include refund sweep, listing auto-close, featured expiry, verification SLA, stale auditions, orphan media, auth purge, minors' birthday, metrics rollup, retention jobs, deletion execution, suspension lift, applicant digest, subscription grants, payment reconcile, idempotency cleanup. Producers write to the transactional **outbox** (`outbox_events`); the worker's relay publishes to queues. After five failed delivery attempts an event remains unpublished and appears as an `OUTBOX_PARKED` incident in Admin → System → Errors. Details: [features/realtime-and-jobs.md](features/realtime-and-jobs.md).

## Realtime

Socket.io namespace `/chat` on the API origin, Redis adapter in every api process, worker emits via `@socket.io/redis-emitter`. Rooms `member:{id}` and `thread:{id}`. REST stays the source of truth (refetch on reconnect). Events in `docs/REALTIME.md`.

## Media

Clients upload directly to Backblaze B2 with presigned single PUT (≤ 8 MB) or multipart (`/media/uploads`, `/parts`, `/complete`). The worker validates (sharp/ffprobe), strips EXIF, makes variants and moves the asset `PENDING_UPLOAD → UPLOADED → PROCESSING → READY|FAILED`. Buckets: `PUBLIC_MEDIA`, `PRIVATE_DOCS`, `PRIVATE_MEDIA`; KYC/verification docs are private and viewed by staff via short-lived URLs.

## Money and trust rules (enforced in DB + services)

- Credits live only on company wallets; `credit_ledger` is append-only and `Wallet.balance` is CHECK-constrained non-negative.
- Chat unlock debits `unlockCost` credits (default 1) once per (company, talent, listing); unreplied threads auto-refund after `refundWindowHours` (default 72) via the `credits` queue.
- Orders carry GST split (CGST/SGST/IGST) by place of supply; invoices use gap-free numbers (`invoice_sequences`) and PDFs (pdfkit); refunds issue credit notes.
- Chat bodies are masked server-side (phone/email/links) until contacts are revealed; originals are encrypted at rest for moderation.
- Every talent and company account is approved by hand after document review; until approved members can browse, but applying, publishing listings and unlocking chats are refused.

## Encryption and secrets

`ENCRYPTION_KEYS` (versioned keys) encrypt chat originals, social tokens and MFA secrets; `HMAC_PEPPER` is derived; production boot fails on placeholder secrets and on unsafe adapters (console OTP, fake payments, memory storage).

## Deployment shapes

1. Local: `npm run dev` (web), `npm run dev` in `nestjs-backend/` (+ `worker:dev`), Postgres + Redis.
2. Production: web on Vercel (`vercel.json`) or Nixpacks (Coolify); API with the embedded worker as one Coolify app (`nestjs-backend/nixpacks.toml`, `npm run start:prod`, see `docs/runbooks/worker.md`). `start:prod` runs `prisma migrate deploy` before opening the HTTP port, so each release applies its own migrations (a Coolify pre-deploy hook would run the previous image's migrations). See [deployment](../docs/runbooks/deploy.md) and [rollback](../docs/runbooks/rollback.md).
