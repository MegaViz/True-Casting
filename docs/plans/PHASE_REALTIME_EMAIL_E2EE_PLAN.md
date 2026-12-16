---
last_updated: 2026-11-29
status: done
---

# Plan: Redis, Socket.io realtime, email templates and chat E2EE

> **Implemented 2026-11-29 (Phase 2).** Every open question was answered with the recommendation in
> section 13. E2EE ships behind the `e2eeChat` flag, **off**: switching it on still needs the owner
> gates in [ADR 0008](../adr/0008-chat-e2ee.md) (legal review, external security review, device QA,
> minimum app version). Records: [ADR 0008](../adr/0008-chat-e2ee.md) (E2EE),
> [ADR 0009](../adr/0009-email-templates.md) (email), [ADR 0003](../adr/0003-redis-and-bullmq.md)
> update (Redis), [REALTIME.md](../REALTIME.md).
>
> Deviations from the plan: presence v2 does not dual-read the old counter during a rolling deploy
> (old-instance sockets read as offline for a few minutes, so push is sent: the safe direction); the
> two optional caches were not added (Q-R4, nothing measured needs them); the E2EE ciphersuite is
> ML-KEM-512 + ChaCha20 (id 78) because ts-mls's X25519 KEM needs WebCrypto, which Hermes lacks.
> Not done in code (owner or ops steps): FCM/APNs credentials and `EXPO_PUBLIC_PUSH_ENABLED` (Q-S7),
> real-inbox email client checks and SPF/DKIM/DMARC (Q-E6, Q-E10), k6 socket run against staging.

Phase 1 of 2: analysis and plan only. No application code, packages, branches or schema were changed to write this. Implementation (Phase 2) starts only after the owner approves this plan and answers the questions in the [Open Questions and Decisions Needed](#13-open-questions-and-decisions-needed) section.

## How to read this

| Section | What it covers |
| --- | --- |
| [1. Summary](#1-summary) | The short version: what already exists, what is new, where the risk is |
| [2. Current state (Step 0 analysis)](#2-current-state-step-0-analysis) | Stack, architecture, auth, deployment, realtime, caching, queues, chat, notifications, email, as they are in the code today |
| [3. Change 1: Redis](#3-change-1-redis-caching-and-realtime-infrastructure) | Gaps to close in caching, presence, rate limiting, failure handling |
| [4. Change 2: Socket.io](#4-change-2-socketio-realtime-communication) | Event catalog, receipts, presence, authorization, client work per platform |
| [5. Change 3: Email templates](#5-change-3-email-templates-redesign) | Template system, inventory, new Welcome/OTP/Forgot Password, sending |
| [6. Change 4: Chat E2EE](#6-change-4-end-to-end-encryption-for-user-to-user-chat) | Protocol, libraries, keys, multi-device, migration, conflicts with current business rules |
| [7–11](#7-phased-rollout) | Rollout order, rollback, observability, performance, testing |
| [12. Housekeeping](#12-docs-and-rules-housekeeping-for-phase-2) | Docs and `/context` files Phase 2 must update |
| [13. Open questions](#13-open-questions-and-decisions-needed) | Every decision I need from you |

File paths are relative to the repository root. `api/` below is shorthand for `nestjs-backend/src/`.

---

## 1. Summary

**Most of changes 1 and 2 already exist.** The backend already runs two Redis instances (cache and queue), a read-through cache with stampede protection and tag invalidation, a Redis GCRA rate limiter, BullMQ queues fed by a transactional outbox, and a Socket.io `/chat` namespace with the Redis adapter, JWT handshake, rooms, typing, read state, presence and push fallback. The web dashboard, admin panel and mobile app are all connected to it. Changes 1 and 2 are therefore **gap-closing and hardening**, not new builds:

- Redis: graceful degradation is incomplete (readiness probe fails when the cache instance is down; sign-in rate limits fail closed; cache commands can wait on a dead connection), the presence counter can leak, and there are no cache hit/miss metrics.
- Socket.io: the handshake error codes the server sends do not match what both clients check for (token refresh after `connect_error` never fires), there are no delivery receipts, read receipts are not sent to the other person, presence is not visible to peers, and sockets stay in a thread room after a block or close.

**Change 3 (email)** already has React Email + Resend, a base layout and three templates, but almost every email goes through one generic `NoticeEmail`. There is no Welcome email. The plan keeps React Email, redesigns the layout and adds purpose-built templates for every existing type plus Welcome.

**Change 4 (E2EE) is the big one, and it conflicts with core business rules.** Today the server masks phone numbers, emails and links in every chat message until the talent is selected (this protects the paid chat-unlock model), scans messages for offensive terms, auto-flags contact sharing, shows message text to staff in reports, sends message previews in notifications and exports chat in data exports. With E2EE the server can do none of these. Also, company chat is a group conversation (every active teammate in the workspace reads the thread), and every member can have several devices. The plan proposes a standard group protocol (MLS, RFC 9420, or Matrix Olm/Megolm as the alternative), chosen after a short spike, and lists the product decisions you must make before any E2EE code is written.

```mermaid
flowchart LR
  subgraph Exists["Already in the code"]
    R1[Redis cache + queue instances]
    R2[CacheService getOrSet, locks, tags]
    R3[GCRA rate limiter]
    Q1[BullMQ + outbox]
    S1[Socket.io /chat + Redis adapter]
    S2[Typing, read state, presence counter]
    E1[React Email + Resend]
    P1[FCM / APNs push adapter, off by default]
  end
  subgraph Gaps["Gaps this plan closes"]
    G1[Redis-down degradation]
    G2[Presence that survives crashes]
    G3[Handshake error codes]
    G4[Delivery and read receipts to peers]
    G5[Peer presence]
    G6[Room cleanup on block / close]
    G7[Email template system + Welcome]
  end
  subgraph New["New build"]
    N1[E2EE for company-talent chat]
  end
  Exists --> Gaps --> New
```

---

## 2. Current state (Step 0 analysis)

### 2.1 Stack

| Layer | Technology (versions from package files) |
| --- | --- |
| API | NestJS ^12.6 on Fastify ^5.12, Prisma ^7.10 on PostgreSQL 16, ioredis 6.1, BullMQ 6.7, Socket.io 4.8.4 with `@socket.io/redis-adapter` 8.3 and `@socket.io/redis-emitter` 5.1, zod 4, argon2, jsonwebtoken, otplib, Resend ^6.40 + React Email (`@react-email/components` ^1.0.12, `@react-email/render` ^2.3.1), pino, prom-client |
| Web (dashboard + admin + marketing) | Next.js 16.4 App Router, React 19.3, Tailwind 4, TanStack Query 5, socket.io-client 4.8.4, Biome |
| Mobile | Expo SDK ~58.1, React Native 0.88 (New Architecture, Hermes), expo-router, TanStack Query (persisted), zustand, expo-secure-store, expo-notifications, socket.io-client ^4.8.4, i18next (en/te/hi) |
| Infra | Redis 7 ×2 (compose), Postgres 16, Backblaze B2, Resend; web on Vercel (`bom1`) or Docker; API + worker as Docker processes (Hostinger VPS per `docs/BACKEND_ARCHITECTURE.md`) |

### 2.2 Architecture and folder structure

One NestJS modular monolith, two processes from the same image:

- **api** (`api/main.ts`): HTTP + Socket.io.
- **worker** (`api/worker.ts`): BullMQ consumers, job schedulers, outbox relay. The API never runs jobs.

```mermaid
flowchart LR
  Browser -->|"/api/auth, /api/v1 same-origin"| BFF["Next.js BFF route handlers"]
  BFF -->|"BACKEND_URL + signed X-TC-* headers"| API["api process"]
  Browser -.->|"Socket.io /chat, direct wss to API origin"| API
  Mobile["Expo app"] -->|"Bearer JWT"| API
  Mobile -.->|"Socket.io /chat"| API
  API --> PG[(PostgreSQL)]
  API --> RC[("Redis cache: LRU, no persistence")]
  API --> RQ[("Redis queue: noeviction, AOF")]
  API -->|"outbox rows in same tx"| PG
  Worker["worker process"] -->|"relay: FOR UPDATE SKIP LOCKED"| PG
  Worker --> RQ
  Worker -->|"redis-emitter"| RC
  Worker --> Resend[(Resend)]
  Worker --> FCM[(FCM / APNs)]
```

| Folder | Holds |
| --- | --- |
| `nestjs-backend/src/core/` | Cross-cutting services: `redis/`, `cache/`, `rate-limit/`, `realtime/`, `queue/`, `events/` (outbox), `session/`, `crypto/`, `i18n/`, `observability/` |
| `nestjs-backend/src/modules/` | Feature modules: `chat/`, `support/`, `notifications/`, `email/`, `auth/`, `admin/`, … |
| `nestjs-backend/src/shared/emails/` | React Email layout, components, templates |
| `nestjs-backend/src/integrations/` | Provider adapters: `email-resend/`, `push-fcm-apns/`, `whatsapp-cloud/`, `noop-channels/`, … |
| `app/`, `components/`, `lib/` | Next.js web: talent (`app/(app)/(talent)/member`), company (`app/(app)/(company)/company`), admin (`app/(app)/(admin)/admin`), BFF (`app/api/*`) |
| `my-expo-app/` | Expo app: `app/` routes, `src/realtime/socket.ts`, `src/api/`, `src/auth/`, `src/lib/push.ts` |

### 2.3 Auth and session flow

- Access token: JWT, 15 min (staff 10 min), carries `sid` (session family) and `sv` (session version). Every request loads a session snapshot (`api/core/session/session.service.ts`) cached in Redis under `sess:v3:{sid}`, with a 60 s tombstone after revocation; on cache miss it rebuilds from Postgres.
- Refresh token: opaque, hashed, rotated on every use with reuse detection. Web keeps it in an HttpOnly cookie through the BFF; mobile keeps it in `expo-secure-store` (`X-Client: mobile`).
- Web access token lives in memory only (`lib/bff-api-client.ts`), refreshed under a Web Lock and shared across tabs. Project rule: never `localStorage`/`sessionStorage` for tokens.
- Talent and companies sign in with phone OTP (email/password where enabled; Google sign-in exists). Staff use email + password + TOTP or email codes. Many members have **no email address** (`Member.email` is nullable).
- Revocation (sign-out, suspension, block, password reset, admin revoke, teammate removal) publishes on the Redis channel `tc:{env}:session.revoked`; the socket gateway disconnects matching sockets.

### 2.4 Deployment

- Local: `npm run dev` (web), `npm run dev` + `worker:dev` in `nestjs-backend/`, Postgres + Redis. Backend e2e tests use embedded Postgres and need a real Redis 6.2+.
- `docker-compose.yml`: `postgres:16`, `redis-cache` (`redis:7`, 384 MB, `allkeys-lru`, no persistence), `redis-queue` (`redis:7`, `noeviction`, AOF), one-shot `migrate`, `api`, `worker`, `web`. All ports on 127.0.0.1. Compose is dev-only (no Redis AUTH/TLS).
- Production: web on Vercel or Docker; API and worker as separate containers; managed Redis with ACL users and `rediss://` URLs is the documented target. Vercel functions cannot hold WebSockets, so browsers connect straight to the API origin (`NEXT_PUBLIC_API_WS_URL`). Nginx must pass `Upgrade`/`Connection` for `/socket.io/`.
- Health: `/livez`, `/readyz` (Postgres + both Redis instances), `/metrics` (token-protected in production). Worker health on `:5010`.

### 2.5 Real-time code today

| Piece | File | What it does |
| --- | --- | --- |
| Socket server | `api/core/realtime/redis-io.adapter.ts` | Socket.io with Redis adapter on the cache instance, key `tc:{env}:sio`; websocket transport only, 16 KB max frame, 25 s ping; browser `Origin` must be on the CORS allow-list, native clients send none |
| Emitter | `api/core/realtime/realtime.service.ts` | `emitToMember`, `emitToThread`, `emitToRoom` from any process through `@socket.io/redis-emitter`; `isOnline(memberId)` reads `presence:{memberId}` |
| Gateway | `api/modules/chat/chat.gateway.ts` | Namespace `/chat`. Handshake verifies JWT + session snapshot + status; max 10 sockets per member; joins `member:{id}`; staff with `support.manage` and completed 2FA join `staff:support`; revalidates the session every 15 min; handles `thread.join` (participant check, `chatJoin` rate limit), `thread.leave`, `message.send`, `typing` (2 s server throttle, must be in room), `read` |
| Presence | same gateway | `INCRBY presence:{memberId} ±1` on connect/disconnect, 24 h expiry |
| Offline notification | `api/modules/chat/chat.processor.ts` | After moderation, for each recipient not online, sends a `chat.message` notification (gated once per 5 min per thread/recipient by `chatnotify:{threadId}:{memberId}`), which goes to in-app + push if configured |
| Web client | `lib/realtime/socket.ts`, `components/realtime/realtime-provider.tsx`, `components/company/chat/conversation.tsx` | One socket per tab; events patch or invalidate TanStack Query caches; open conversation rejoins and fetches `?after=lastId` on every `connect`; typing indicator; REST fallback for send. Mounted in talent, company and admin layouts |
| Mobile client | `my-expo-app/src/realtime/socket.ts` | One socket per app session; disconnects 30 s after backgrounding; on reconnect rejoins threads and fetches `?after=`; typing state; debounced invalidation; push is built but behind `EXPO_PUBLIC_PUSH_ENABLED` |
| Polling that remains | `lib/api/admin.ts`, `lib/api/platform.ts`, `lib/api/company.ts`, `lib/api/support.ts`, `lib/api/billing.ts` | 30–60 s `refetchInterval` for admin dashboard, system health, system errors, queues, company dashboard, staff support inbox, payment status |

Server-emitted events found in code: `message.new`, `message.updated`, `thread.updated`, `typing`, `unread.count`, `notification.new`, `media.status`, `support.message`, `support.updated`, `session.revoked`, `workspace.changed`. The web provider also listens for `application.status`, which **no server code emits** (dead listener).

### 2.6 Caching, rate limiting, queues

**Redis clients** (`api/core/redis/redis.service.ts`): `cache` (auto-pipelining, `maxRetriesPerRequest: 3`), `queue` (`maxRetriesPerRequest: null` for BullMQ), lazily duplicated `pub`/`sub`. Every key is prefixed `tc:{DEPLOY_ENV}:`. Env vars: `REDIS_CACHE_URL`, `REDIS_QUEUE_URL` (both required in live production; dev defaults to `redis://127.0.0.1:6379/0` and `/1`).

**Read-through cache** (`api/core/cache/cache.service.ts`): `getOrSet` with a 3 s `SET NX PX` stampede lock and waiters, ±10 % TTL jitter, tag sets for group invalidation, `getMany`/`setMany`. Every failure is logged and falls back to the loader. Current cached data:

| Key | TTL | Invalidation |
| --- | --- | --- |
| `sess:v3:{sid}` | snapshot TTL | revocation + tombstone |
| `catalog:{locale}`, `catalog:codes` | 3600 s / 300 s | admin catalog writes |
| `app-config` (+ `:flags`) | 60 s | pub/sub `app-config.changed` |
| `pricing:catalog:{locale}:{state}`, pricing settings | 600 s | admin pricing writes |
| `banners:{placement}:{locale}:{audience}` | 300 s | content writes |
| listing detail, listing feed | 120 s / feed TTL | listing writes |
| public talent profile | 300 s | profile writes |
| application counts per listing | 30 s | application writes |
| company dashboard, entitlements | short TTLs | billing / application writes, tag `company:{id}` |
| blocked peers per member | 300 s | block/unblock |
| notification unread count | 600 s | read / new notification |
| admin dashboard, system health, insights | 30 s and per-insight | admin writes |

**Rate limiting** (`api/core/rate-limit/`): atomic GCRA Lua script on the cache instance; ~40 named policies (`global`, `signIn`, `otpRequestPhone`, `chatSend`, `chatJoin`, `supportSend`, …). Policies marked `failClosed` (sign-in, OTP, password reset, MFA, reauth, invites) **deny the request when Redis is unreachable**.

**Other Redis uses**: OTP and email-code state, reauth markers, Google sign-in replay guard, idempotency keys (queue instance), billing locks, listing view dedupe, chat offline-notify gate, pub/sub channels (`session.revoked`, `offensive-terms.changed`, `app-config.changed`).

**Queues** (`api/core/queue/queues.ts`): `notify` 6/5 (concurrency/attempts), `email` 4/5, `auth` 4/3 (login codes and reset requests, isolated from notification bursts), `sms` 4/2, `match`, `media`, `moderation`, `credits`, `billing`, `maintenance`. Producers write `outbox_events` in the same transaction; the worker relays them with deterministic job ids. Some producers (auth emails) call `queues.add` directly. Every handler must be idempotent; failed jobs are kept 14 days and retried from `/admin/queues`. No `push` or `whatsapp` queue exists; push is sent inline from `notify.dispatch`.

### 2.7 How chats, support messages and notifications are stored

```mermaid
erDiagram
  ChatThread ||--o{ ChatMessage : has
  ChatThread ||--o{ ChatReadState : "per member"
  ChatThread ||--o{ AgreedTerms : has
  SupportThread ||--o{ SupportMessage : has
  Notification ||--o{ NotificationDelivery : "per channel"
  Member ||--o{ Device : has
  Member ||--o{ NotificationPreference : has
```

| Table | Content storage | Notes |
| --- | --- | --- |
| `chat_threads` | `last_message_preview` (masked, 140 chars, plaintext) | One per (company, talent, listing). `companyMemberId` (unlock actor), `talentMemberId`, refund state, `contactsRevealedAt`, `maskHitsTotal`, `contactFlaggedAt`, status OPEN/CLOSED/BLOCKED |
| `chat_messages` | `body_masked` VARCHAR(2000) **plaintext**; `body_original_enc` AES-256-GCM (server key, `ENCRYPTION_KEYS`) only when masking changed the text or moderation flagged it | bigint id, `kind` TEXT / SYSTEM / AGREED_TERMS / POST_LINK, `moderation` CLEAN/FLAGGED/REVIEWED, `client_msg_id` unique per sender |
| `chat_read_state` | none | per (thread, member): `last_read_message_id`, `unread_count`, `muted`, `archived` |
| `support_threads` / `support_messages` | `body_enc` AES-256-GCM (server key) | Member ↔ staff; staff with `support.manage` |
| `notifications` | `type` + `params` JSON (chat notifications include an 80-char masked preview) | `dedupe_key` unique; retention job deletes old rows |
| `notification_deliveries` | none | per (notification, channel): status, provider id, attempts |
| `devices` | push token | per (member, deviceId), platform, locale, revokedAt |

Who is a chat participant: the talent's member, and **every active member of the company workspace** (`directory.activeMemberIds(companyId)`), each with independent unread counts. Only the company sends first; the talent's first reply cancels the no-reply refund.

Server-side uses of chat plaintext (each one is affected by E2EE):

| Use | File |
| --- | --- |
| Contact masking before storage, until contacts are revealed | `api/core/text/contact-masker.ts`, `api/modules/chat/chat.service.ts` `send()` |
| Offensive-term scan + auto-flag report; contact-sharing threshold flag | `api/modules/chat/chat.processor.ts` `moderate()` |
| Staff report review shows message text and decrypted original | `api/modules/chat/chat.service.ts` `moderationContext()`, `api/modules/safety/report-queue.service.ts` |
| Moderator removal of a message | `chat.service.ts` `removeMessage()` |
| Offline notification preview (in-app, push) | `chat.processor.ts` `notifyIfOffline()` |
| Thread list preview | `chat_threads.last_message_preview` |
| Member data export | `chat.service.ts` `exportMessages()` |
| Purge of originals on deletion | `chat.service.ts` `purgeOriginals()` |
| Admin insight "masked messages" | `api/modules/admin/insights.service.ts` |
| Agreed-terms deliverables/notes masked | `chat.service.ts` `proposeTerms()` |
| Post-link URL validation | `chat.service.ts` `postLink()` |

### 2.8 Notifications

`notify(memberId, type, params, deepLink)` → `notify.dispatch` job → stores `Notification`, emits `notification.new` + `unread.count`, then fans out to channels by type flags and member preferences: in-app always, push (FCM/APNs adapter in `api/integrations/push-fcm-apns/`, `PUSH_PROVIDER=noop|fcm`, default `noop`), WhatsApp (Cloud adapter, off by default), email (types flagged `email: true`, behind `FEATURE_EMAIL_NOTIFICATIONS`, default on). Mobile push registration needs `EXPO_PUBLIC_PUSH_ENABLED=true`; the token is the native FCM/APNs token sent with `PUT /me/devices/:deviceId`.

### 2.9 Email today

- **Provider**: Resend only, behind `api/shared/lib/email-transport.ts` (`RESEND_API_KEY`, `EMAIL_FROM_ADDRESS`). `api/modules/email/email.service.tsx` is the single send choke point (10 s timeout, never logs recipients or content).
- **Templates** (`api/shared/emails/`): `BaseLayout`, `Button`, `Footer`, `theme.ts`; templates `NoticeEmail` (generic: heading, paragraphs, optional code, CTA, footnote), `VerifyEmailEmail`, `PasswordResetEmail`.
- **Sending path**: almost all mail goes through queue jobs `email.send` (queue `email`) or `auth.email` (queue `auth`) carrying already-localised copy (`EmailJob`: subject, heading, paragraphs, encrypted code, encrypted CTA link, attachment media id, `notAfter` expiry for codes). The worker renders `NoticeEmail` and builds the plain-text part by joining strings by hand. Copy lives in `api/core/i18n/{en,hi,te}.json` under `emails.*`.

**Every email type found:**

| # | Type | Trigger (file) | Queue | Template today | Copy source |
| --- | --- | --- | --- | --- | --- |
| 1 | Verify email | sign-up / resend (`modules/auth/auth.service.ts` `sendVerification`) | **none: sent synchronously in the request** | `VerifyEmailEmail` | hard-coded English |
| 2 | Password reset (forgot password) | `auth.service.ts` reset request | `auth` | `NoticeEmail` | `emails.password_reset` |
| 3 | Sign-in code (email OTP / 2FA) | `modules/auth/mfa/email-code.service.ts` | `auth` | `NoticeEmail` + code | `emails.login_code` |
| 4 | Confirmation code (step-up) | same | `auth` | `NoticeEmail` + code | `emails.confirm_code` |
| 5 | Work email code (company) | `modules/company/company.service.ts` | `email` | `NoticeEmail` + code | `emails.work_email_code` |
| 6 | Staff new-email code | `modules/auth/email-change/email-change.service.ts` | `auth` | `NoticeEmail` + code | `emails.staff_email_code` |
| 7 | Password changed | `auth.service.ts` `sendNotice` | `auth` | `NoticeEmail` | `emails.password_changed` |
| 8 | 2FA changed | same | `auth` | `NoticeEmail` | `emails.mfa_changed` |
| 9 | 2FA locked after wrong codes | `modules/auth/mfa/mfa.service.ts` | `auth` | `NoticeEmail` | `emails.mfa_locked` |
| 10 | 2FA reset by admin (to the user) | `modules/admin/admin-security.service.ts` | `auth` | `NoticeEmail` | `emails.mfa_reset` |
| 11 | 2FA reset on a staff account (to admins) | same | `auth` | `NoticeEmail` | `emails.mfa_reset_admin` |
| 12 | Security policy changed | same | `auth` | `NoticeEmail` | `emails.security_policy` |
| 13 | Account email changed | `email-change.service.ts` | `auth` | `NoticeEmail` | `emails.email_changed` |
| 14 | Staff sign-in email changed | same | `auth` | `NoticeEmail` | `emails.staff_email_changed` |
| 15 | Staff invite | `modules/auth/staff-invites/staff-invites.service.ts` | `email` | `NoticeEmail` + CTA | `emails.staff_invite` |
| 16 | Company team invite | `modules/company/company-team.service.ts` (outbox `company.team_invited`) | `email` | `NoticeEmail` + CTA | **hard-coded English** |
| 17 | Invoice (with PDF attachment) | `modules/billing/billing.processor.ts` | `email` | `NoticeEmail` + attachment | `emails.invoice` |
| 18 | Data export ready | `modules/accounts/lifecycle.processor.ts` | `email` | `NoticeEmail` | `emails.export_ready` |
| 19 | Contact form (to the team inbox) | `modules/content/content.service.ts` | `email` | `NoticeEmail` | `emails.contact` |
| 20 | Staff daily summary | `modules/admin/admin.processor.ts` | `email` | `NoticeEmail` | **hard-coded English** |
| 21 | Notification emails | `modules/notifications/notifications.service.ts` fan-out, types with `email: true`: `company.verified`, `company.rejected`, `invoice.ready`, `account.warned`, `account.suspended`, `account.blocked`, `account.reactivated`, `account.deletion_scheduled`, `account.export_ready`, `support.reply`, and staff alerts `admin.verification_sla`, `admin.company_verification`, `admin.kyc_submitted`, `admin.minor_submitted`, `admin.listing_submitted`, `admin.report_high_priority`, `admin.payment_failed`, `admin.large_purchase`, `admin.appeal_received` | `email` | `NoticeEmail` | notification title/body |

**There is no Welcome email.**

Issues found in the current templates:

- `PasswordResetEmail` and `sendPasswordResetEmail()` are dead code; the reset flow uses `NoticeEmail`.
- Verify email is sent inside the HTTP request, not through the `auth` queue (no retries, adds latency).
- `BaseLayout` imports **DM Sans** from Google Fonts while `theme.ts` declares **Plus Jakarta Sans** (the brand body font). Neither Bricolage Grotesque (brand display font) nor Telugu/Devanagari fallbacks are declared.
- `Footer` hot-links social icons from `img.icons8.com` (third-party request on every open) and includes a GitHub link.
- `<Html lang="en">` is fixed although copy is localised to te/hi.
- `unsubscribeUrl` is never passed, so no notification email carries an unsubscribe link or `List-Unsubscribe` header. The transport interface has no `headers` field.
- Dark mode uses only `prefers-color-scheme` (works in Apple Mail and some others; Outlook.com and the Gmail apps use their own colour inversion).
- Plain-text versions are hand-built and differ from the HTML.

### 2.10 Pre-existing defects found during analysis

These are real bugs in the code today, independent of the four changes. Fixing them is part of the plan (marked in the task lists).

| # | Defect | Where | Effect |
| --- | --- | --- | --- |
| D1 | Handshake failure always sends `connect_error` with message `UNAUTHORIZED`, but the web client checks `/AUTH_REQUIRED\|SESSION_INVALID\|jwt/` and mobile checks `AUTH_REQUIRED` / `SESSION_INVALID`. `docs/REALTIME.md` documents the codes the server never sends | `api/modules/chat/chat.gateway.ts` `afterInit`, `lib/realtime/socket.ts`, `my-expo-app/src/realtime/socket.ts` | After an access token expires (laptop sleep, phone background), the socket reconnect loop never refreshes the token. Web recovers only when some REST call refreshes it; mobile can stay disconnected |
| D2 | Presence is one `INCRBY` counter per member. A crashed or killed API process never decrements, so the member looks online for up to 24 h. The key also lives on the LRU instance and can be evicted | `chat.gateway.ts` `presence()` | Missed offline notifications/push for that member; the 10-socket cap can lock a member out after repeated crashes |
| D3 | `/readyz` reports unready when the cache Redis is down | `api/modules/health/health.controller.ts` | A cache outage takes every API instance out of the load balancer, although most requests can be served from Postgres |
| D4 | Sockets stay in `thread:{id}` after the thread is blocked or closed until they leave or reconnect | `chat.service.ts` `closeThreadsBetween`, block flow | A blocked member keeps receiving typing and `message.updated` events for that thread until the next revalidation |
| D5 | Web provider listens for `application.status`, which nothing emits | `components/realtime/realtime-provider.tsx` | Dead code; application changes reach web only through `notification.new` |

---

## 3. Change 1: Redis (caching and realtime infrastructure)

### 3.1 Current state

See [2.6](#26-caching-rate-limiting-queues). The infrastructure, key naming (`tc:{env}:<domain>:<id>`), stampede protection, tag invalidation, Socket.io adapter, GCRA rate limits and BullMQ are in place. Nothing needs to be installed.

### 3.2 Target design

Keep the two-instance design (ADR 0003). Close four gaps: fail fast and degrade when the cache instance is down, presence that survives crashes, rate limits that do not lock everyone out during an outage, and visibility (metrics).

```mermaid
flowchart TD
  Req[Request] --> RL{Rate limiter}
  RL -->|Redis OK| GCRA[Redis GCRA]
  RL -->|Redis down, policy failClosed| Local["In-process fallback limiter (decision Q-R2)"]
  RL -->|Redis down, other policy| Allow[Allow, log, count]
  Req --> Cache{CacheService}
  Cache -->|hit| Return
  Cache -->|miss or Redis down within timeout| DB[(Postgres)]
  Req --> Ready{"/readyz"}
  Ready -->|cache down| Degraded["200 with degraded: cache (decision Q-R1)"]
  Ready -->|Postgres down| NotReady[503]
```

**Failure behaviour per Redis use when the cache instance is down:**

| Use | Today | Target |
| --- | --- | --- |
| Read-through cache | falls back to loader, but each command can wait for up to 3 reconnect attempts | fail within a bounded command timeout, fall back to loader |
| Session snapshot | falls back to Postgres build | unchanged |
| Rate limits | `failClosed` policies deny (sign-in, OTP, reset, MFA) | decision Q-R2: keep fail-closed, or fall back to a per-process limiter |
| OTP / email-code state | sign-in by OTP fails | unchanged: cannot be safely moved elsewhere without a new store; documented as a known outage mode |
| Socket.io adapter | cross-instance delivery stops; local sockets still work | unchanged, plus a metric and log |
| Presence | reads fail → treated as offline → push sent | unchanged (safe direction) |
| Pub/sub revocation | revocations not broadcast; sockets still revalidated every 15 min | unchanged; documented |
| `/readyz` | unready | decision Q-R1 |

When the **queue** instance is down: BullMQ producers fail, so direct `queues.add` callers (login codes, reset emails) fail; outbox producers are safe (rows wait in Postgres); idempotency interceptor fails. The plan keeps `/readyz` unready in that case unless you decide otherwise (Q-R1).

**Presence v2** (fixes D2):

- Key `tc:{env}:presence:v2:{memberId}`: a sorted set of `{socketId}|{platform}` members scored by expiry time (now + 60 s).
- Gateway adds on connect, removes on disconnect, and refreshes all its local sockets every 25 s in one pipeline (piggybacks the ping interval).
- `isOnline(memberId, platform?)` = `ZCOUNT key now +inf > 0` (optionally filtered by platform for the push rule, decision Q-S4). Expired members are trimmed with `ZREMRANGEBYSCORE` on write.
- The 10-socket cap uses the live count instead of the raw counter.
- Stored on the cache instance; eviction makes a member look offline (push gets sent), which is the safe direction.

**Key naming and catalog.** Keep `tc:{env}:<domain>[:v<n>]:<id>[:<sub>]`. Add a version segment when the cached value's shape changes (as `sess:v3` already does). Phase 2 adds a "Redis key catalog" table to `context/features/realtime-and-jobs.md` listing every key, instance, TTL and invalidation trigger (the table in 2.6 is the starting point).

**What else to cache.** No new caches without a measured need. Candidates to measure first with the new hit/miss metrics and the existing load script:

| Candidate | Why | Key / TTL | Invalidation |
| --- | --- | --- | --- |
| Thread participation check (`participantThread`) | runs a DB read on every `thread.join` and `message.send` | `chat:participant:{threadId}` 60 s | thread close/block, workspace membership change (`workspace.changed`) |
| Company active member ids (`activeMemberIds`) | read on every message send and offline notify | `company:{id}:members` 300 s, tag `company:{id}` | membership changes (tag already used by entitlements) |

### 3.3 Files to change

| File | Change |
| --- | --- |
| `api/core/redis/redis.service.ts` | Cache client: `enableOfflineQueue: false` and a `commandTimeout` (value decided in implementation, ~500 ms) so calls fail fast; queue client unchanged (BullMQ needs blocking commands). Check that `pub`/`sub` duplicates keep the adapter's resubscribe behaviour |
| `api/core/cache/cache.service.ts` | Hit/miss/error counters |
| `api/core/rate-limit/rate-limiter.service.ts` | Fallback per Q-R2; error counter |
| `api/core/realtime/realtime.service.ts` | `isOnline` on presence v2 |
| `api/modules/chat/chat.gateway.ts` | Presence v2 add/remove/heartbeat; socket cap on live count |
| `api/modules/health/health.controller.ts` | Readiness per Q-R1, with `degraded` details |
| `api/core/observability/metrics.ts` | New metrics (see [9](#9-observability)) |
| `api/modules/chat/chat.service.ts`, company directory service | Only if measurement justifies the two caches above |
| `context/features/realtime-and-jobs.md`, `docs/adr/0003-redis-and-bullmq.md` | Key catalog, failure modes |

No new environment variables unless you want the command timeout configurable (Q-R3).

### 3.4 Tasks in order

1. Add cache/rate-limiter/Redis error metrics (no behaviour change; gives a baseline).
2. Cache client fail-fast options + unit test that a dead Redis returns loader results within the timeout.
3. Presence v2 in gateway and `RealtimeService`, keeping a one-release read of the old counter key so a rolling deploy does not mark everyone offline; then remove the old key.
4. Readiness change (after Q-R1).
5. Rate-limit fallback (after Q-R2).
6. Measure, then add the two optional caches only if the numbers justify them.
7. Update docs and key catalog.

### 3.5 Local, dev and prod setup

| Env | Setup |
| --- | --- |
| Local | `docker compose up redis-cache redis-queue` (Redis 7) or one local Redis with db 0 and 1 (defaults). Backend e2e tests need Redis 6.2+ (a WSL Redis 8 on port 6390 works); tests never touch the remote dev database |
| Dev / staging | Two managed Redis instances (or two logical DBs only if eviction policies can differ; they cannot within one instance, so two instances), `rediss://` with ACL users |
| Production | Two managed instances: cache (`allkeys-lru`, no persistence, sized for sessions + cache + presence + adapter traffic) and queue (`noeviction`, AOF). Alerts on memory, evictions, connected clients, replication. Redis version 7.x recommended (sharded pub/sub available if a cluster is ever needed) |

### 3.6 Risks

- `enableOfflineQueue: false` makes every in-flight command fail at the moment of a reconnect; callers already catch errors, but each call site must be checked (`redis.cache.*` direct uses listed in 2.6).
- Presence migration during a rolling deploy (handled by the dual-read step).
- A per-process fallback limiter is weaker (limits multiply by instance count); this is why it is a decision.

### 3.7 Testing

- Unit: `CacheService` with a stopped Redis returns loader values within the timeout; presence add/heartbeat/expiry math; limiter fallback.
- E2E (embedded Postgres + real Redis): stop the cache Redis mid-test and assert that cached reads, sign-in (per Q-R2) and `/readyz` behave as designed; kill a gateway without disconnect and assert the member goes offline within 60 s.

---

## 4. Change 2: Socket.io real-time communication

### 4.1 Current state

See [2.5](#25-real-time-code-today). One namespace `/chat`, JWT handshake that reuses the REST session snapshot, rooms `member:{id}`, `thread:{id}`, `staff:support`, acked client events, server events for chat, notifications, unread counts, media, support, revocation and workspace changes; web, admin and mobile clients connected with offline resync. Push fallback exists but is switched off by default.

### 4.2 Target design

**Keep the namespace name `/chat`.** Renaming it (for example to `/realtime`) would break every installed mobile build. It already carries notifications, support and media events.

**Rooms:**

| Room | Joined by | Purpose |
| --- | --- | --- |
| `member:{id}` | server, on connect | everything personal (notifications, unread counts, thread list updates, revocation) |
| `thread:{id}` | client `thread.join`, after participant check | messages, typing, receipts, presence for an open conversation |
| `staff:support` | server, staff with `support.manage` and completed 2FA, re-checked every 15 min | support inbox events |
| `device:{e2eeDeviceId}` | server, on connect, only if E2EE ships | E2EE handshake messages addressed to one device (see [6](#6-change-4-end-to-end-encryption-for-user-to-user-chat)) |

**Event catalog (target).** New items are marked **new**; payloads use string ids for bigint message ids, as today.

Client → server (all acked `{ ok: true, ... }` or `{ ok: false, error: { code, message } }`):

| Event | Payload | Authorization | Status |
| --- | --- | --- | --- |
| `thread.join` | `{ threadId }` | participant check + `chatJoin` limit | exists |
| `thread.leave` | `{ threadId }` | none needed | exists |
| `message.send` | `{ threadId, clientMsgId, text }` (E2EE variant: `{ threadId, clientMsgId, ciphertext, epoch }`) | participant, thread OPEN, block check, chat rules, `chatSend` limit | exists (E2EE variant new) |
| `typing` | `{ threadId }` | must be in the room; 2 s throttle | exists |
| `read` | `{ threadId, lastReadMessageId }` | participant | exists; now also emits a receipt to the room (**new**) |
| `delivered` | `{ threadId, lastDeliveredMessageId }` | participant; monotonic | **new**, only if Q-S1 = yes |
| `presence.query` | `{ threadId }` → ack `{ peers: [{ memberId, online, lastSeenAt? }] }` | participant | **new**, only if Q-S2 = yes |

Server → client:

| Event | Room | Payload | Status |
| --- | --- | --- | --- |
| `message.new` | thread | message DTO | exists |
| `message.updated` | thread | `{ id, threadId, ... }` | exists |
| `thread.updated` | thread / member | thread state changes | exists |
| `typing` | thread (not the sender) | `{ threadId, memberId }` | exists |
| `receipt.updated` | thread | `{ threadId, memberId, lastDeliveredMessageId?, lastReadMessageId? }` | **new** (Q-S1) |
| `presence.updated` | thread rooms the member's peers have joined | `{ memberId, online, lastSeenAt? }` | **new** (Q-S2) |
| `unread.count` | member | `{ notifications, chat }` | exists |
| `notification.new` | member | notification DTO | exists |
| `media.status` | member | `{ id, status }` | exists |
| `support.message`, `support.updated` | member + `staff:support` | support DTO / `{ threadId }` | exists |
| `session.revoked`, `workspace.changed` | socket | `{}` | exists |
| `e2ee.handshake`, `e2ee.devices.changed`, `e2ee.keypackages.low` | device / member | see [6.9](#69-api-and-realtime-additions-for-e2ee) | **new**, only with E2EE |

Handshake errors (fixes D1): `connect_error` with `err.message` set to a stable code and `err.data = { code }`: `AUTH_REQUIRED` (no token), `SESSION_INVALID` (bad/expired token, revoked session, wrong version), `ACCOUNT_BLOCKED`, `TOO_MANY_CONNECTIONS`. Clients refresh on `AUTH_REQUIRED`/`SESSION_INVALID`, stop on `ACCOUNT_BLOCKED`, back off on `TOO_MANY_CONNECTIONS`.

**Receipts** (Q-S1). Store `last_delivered_message_id` next to `last_read_message_id` in `chat_read_state` (one additive column). Clients send `delivered` when a `message.new` (or an `after=` resync page) arrives for a thread, coalesced to one emit per second per thread. The server keeps the pointer monotonic (`GREATEST`) and emits `receipt.updated` to the thread room. For company threads with several teammates, the rule for what the talent sees ("delivered/read by anyone in the company" vs per teammate) is a decision (Q-S1b).

**Presence to peers** (Q-S2). Only between people who share an open thread, only while one of them has the conversation open (thread room joined), never broadcast globally. Optional `lastSeenAt`. Minors are on the platform, so a per-member privacy switch may be needed (Q-S2b).

**Authorization hardening** (fixes D4). When a thread is blocked or closed, or a teammate loses workspace access, the server removes the affected members' sockets from the thread room: `emitter.in(memberRoom(id)).socketsLeave(threadRoom(threadId))` (supported by the Redis emitter, so it works from the worker too). Every client event keeps its own server-side check; room membership alone is never trusted for writes.

**Offline sync** (exists, kept): REST is the source of truth; on `connect` both clients rejoin open threads and fetch `?after=lastId`, then invalidate lists and counts. With receipts, the resync also sends one `delivered` per thread.

**Push fallback for offline users**: exists. Enabling it needs FCM/APNs credentials on the API (`PUSH_PROVIDER=fcm`, `FCM_*`, `APNS_*`) and `EXPO_PUBLIC_PUSH_ENABLED=true` in a mobile build. Two decisions: whether an open web tab should suppress mobile push (today any socket counts as online, Q-S4), and whether to add browser (Web Push) notifications for the web dashboard (Q-S5; not built today).

**Admin panel**: the support inbox is already live. Admin dashboard, system health, queues and errors poll every 30–60 s against 30 s server caches; the plan keeps polling there (cheap and correct) unless you want them live (Q-S6).

```mermaid
sequenceDiagram
  participant A as Sender client
  participant API as api (gateway)
  participant DB as Postgres
  participant R as Redis adapter
  participant B as Recipient client
  participant W as worker
  A->>API: message.send {threadId, clientMsgId, text}
  API->>DB: insert message + outbox (one tx)
  API-->>A: ack {ok, message}
  API->>R: message.new to thread room
  R-->>B: message.new
  B->>API: delivered {threadId, lastDeliveredMessageId}
  API->>DB: update chat_read_state (monotonic)
  API->>R: receipt.updated
  R-->>A: receipt.updated
  W->>DB: outbox → chat.moderation job
  W->>R: isOnline(recipient)? (presence v2)
  alt recipient offline
    W->>W: notify.dispatch → in-app + push (FCM/APNs)
  end
```

### 4.3 Files to change

| Area | File | Change |
| --- | --- | --- |
| API | `api/modules/chat/chat.gateway.ts` | Error codes (D1), presence v2, `delivered`, `presence.query`, receipts on `read` |
| API | `api/modules/chat/chat.service.ts` | `markDelivered`, receipt emit in `markRead`, `socketsLeave` on block/close/workspace removal |
| API | `api/modules/chat/dto/chat.dto.ts` | zod schemas for new events |
| API | `api/core/realtime/realtime.service.ts` | `leaveRoom(memberId, room)` helper over the emitter |
| API | `nestjs-backend/prisma/schema.prisma` + migration | `chat_read_state.last_delivered_message_id BIGINT NOT NULL DEFAULT 0` (only with Q-S1) |
| API | `api/modules/notifications/notifications.service.ts` | Push suppression rule (Q-S4) |
| Web | `lib/realtime/socket.ts` | Handshake codes; refresh on `AUTH_REQUIRED`/`SESSION_INVALID` |
| Web | `components/realtime/realtime-provider.tsx` | `receipt.updated`, `presence.updated`; remove dead `application.status` listener (D5) |
| Web | `components/company/chat/conversation.tsx`, `lib/api/chat.ts`, `lib/api/types.ts` | Delivered emit, tick UI, presence badge (UI follows current design, no new screens) |
| Mobile | `my-expo-app/src/realtime/socket.ts` | Same handshake fix, receipts, presence |
| Mobile | `my-expo-app/app/chat/[threadId].tsx`, `src/features/chat/MessageBubble.tsx`, `src/api/types.ts` | Ticks, presence |
| Mobile | `my-expo-app/src/lib/push.ts`, `app.config.ts` | Turn on push once credentials exist (build-time flag) |
| Docs | `docs/REALTIME.md`, `docs/ERRORS.md`, `context/features/realtime-and-jobs.md`, `context/features/chat.md`, `context/api-routes.md`, `context/schema.md` | Contract updates |

### 4.4 Tasks in order

1. D1 handshake error codes on the server, then both clients. No compatibility step is needed: old clients never matched the old `UNAUTHORIZED` text anyway.
2. D4 room cleanup on block/close/workspace removal.
3. D5 remove the dead listener.
4. Presence v2 (shared with Change 1).
5. Receipts (after Q-S1): migration, server, web, mobile.
6. Peer presence (after Q-S2).
7. Push enablement (after credentials and Q-S4).
8. Load test socket scenario.

### 4.5 Client integration per platform

| Platform | Connect | Auth refresh | Background | New work |
| --- | --- | --- | --- | --- |
| Web talent + company dashboard | one socket per tab, `auth` callback reads the in-memory token on every attempt | refresh via `refreshAccessToken()` (Web Lock) on `AUTH_REQUIRED`/`SESSION_INVALID` | browser keeps it; resync on reconnect | receipts, presence, error codes |
| Admin panel | same provider, `notificationsPath="/admin"`; staff join `staff:support` server-side | same | same | error codes only (unless Q-S6) |
| Mobile | one socket per session, foreground only (disconnect after 30 s background) | `refreshSession()` then reconnect with new `auth.token` | push covers background | receipts, presence, error codes, push enablement |

### 4.6 Risks

- Receipts multiply socket writes (one `delivered` per message per recipient device); coalescing and the monotonic update keep it bounded.
- Presence fan-out cost grows with open conversations; limited to thread rooms.
- Showing "read" or "online" to companies may create pressure on talents (and minors); hence the decisions.

### 4.7 Testing

- Extend `nestjs-backend/test/realtime.e2e.test.ts`: handshake error codes; receipts monotonic and authorized; non-participant cannot `delivered`/`presence.query`; blocked member removed from the room; presence expiry after a simulated crash.
- Two API instances on one Redis in a test: an event emitted on instance A reaches a socket on instance B; `socketsLeave` from the worker emitter works.
- Web Jest for the provider's event handling; mobile Jest for `socket.ts`; Maestro flow for chat with ticks.
- Load: add a socket scenario to `nestjs-backend/test/load/flows.js` (connect, join, send, receive latency p95).

---

## 5. Change 3: Email templates redesign

### 5.1 Current state

See [2.9](#29-email-today).

### 5.2 Template engine: keep React Email

| Option | Verdict |
| --- | --- |
| **React Email** (installed: `@react-email/components`, `@react-email/render`) | **Recommended.** Already in the codebase and used by every email; TypeScript props per template; outputs table-based HTML with inline styles that works in Outlook (including `mso` padding for buttons); `render(element, { plainText: true })` produces the plain-text part from the same tree; templates are React components the team already knows |
| MJML | Mature and very Outlook-safe, but adds a second templating language and a build step; no typed props; would replace working code |
| Handlebars/HTML strings | Easiest to hand to designers, but every client quirk becomes manual; no type safety |

No new runtime dependency. An optional dev dependency (`react-email` CLI for a live preview server) is a decision (Q-E6); the plan works without it using a render script.

### 5.3 Design system for email

Brand values come from `nestjs-backend/src/config/project.ts` and `context/design.md` (no new hex values outside `theme.ts`):

| Token | Light | Dark (where the client honours it) |
| --- | --- | --- |
| Canvas | `#FBF8F4` warm ivory | `#0B0910` |
| Card | `#FFFFFF` | `#14111A` |
| Raised / code well | `#F7F3EE` | `#1A1621` |
| Border | `#E9E2D9` | `#2A2433` |
| Ink / body / muted | `#16121C` / `#3A3341` / `#6F6878` | `#F7F3EF` / `#C5C7CF` / `#9D95A6` |
| Accent (CTA only) | Premiere Red `#D7263D`, hover `#B81B31` | `#FF5C70` |
| Fonts | Plus Jakarta Sans (body), Bricolage Grotesque (headings) as web fonts where supported, falling back to `'Segoe UI', Arial, sans-serif`, plus Noto Sans Telugu / Noto Sans Devanagari for te/hi | same |

Layout rules: single column, 600 px max, 24–32 px padding, one primary CTA per email, logo wordmark at top (PNG at 2× with a dark-mode variant and a transparent-padded version that survives Gmail's forced inversion), short footer (legal name, why you got this email, privacy link, unsubscribe where required). No hot-linked third-party images. `lang` and `dir` set from the member's locale. Total HTML under ~100 KB so Gmail does not clip it.

Dark mode: keep `prefers-color-scheme` rules, add Outlook.com `[data-ogsc]` / `[data-ogsb]` selectors, design colours that stay legible under Gmail/Outlook app inversion (no text inside images, no pure-black-on-transparent logos).

Accessibility: real text (no image-only content), 14–16 px body, AA contrast (the white-on-`#D7263D` button must be checked during build; fall back to `#B81B31` if it fails), meaningful `alt`, a `<Preview>` text per email.

### 5.4 Components and templates

Shared components (`api/shared/emails/components/`):

| Component | Use |
| --- | --- |
| `BaseLayout` (rework) | head, dark-mode CSS, preview text, header logo, card, footer, locale `lang`/`dir` |
| `Heading`, `Paragraph` | typography tokens |
| `Button` (rework) | bulletproof CTA, accent colour, no arrow glyph |
| `CodeBlock` (new) | OTP digits, monospace, spaced, with expiry line |
| `DetailList` (new) | key/value rows (invoice number, amount, time of change) |
| `Notice` (new) | "If this wasn't you…" security footnote with support link |
| `Footer` (rework) | legal name, reason line, privacy, unsubscribe; socials only if Q-E4 says so, from self-hosted icons |

Templates (`api/shared/emails/templates/`), covering every type in [2.9](#29-email-today):

| Template | Covers types (#) | Notes |
| --- | --- | --- |
| `WelcomeEmail` (**new**) | — | Trigger, audience and content are decisions (Q-E1). Only members with an email address can receive it |
| `OtpEmail` (**new**, replaces code use of `NoticeEmail`) | 3, 4, 5, 6 (sign-in code, confirmation code, work-email code, staff new-email code) | Code, purpose line, expiry, "never share this code", no CTA. Keeps `notAfter` so a late retry is dropped |
| `PasswordResetEmail` (rework existing, wire it in) | 2 | CTA link with token in the URL fragment (as today), 15-minute expiry, "didn't ask? ignore" |
| `VerifyEmailEmail` (rework) | 1 | Moves to the `auth` queue; localised |
| `SecurityAlertEmail` (**new**) | 7–14 | One template, variant per event; shows what changed and when; device/IP only if Q-E3 allows |
| `InvitationEmail` (**new**) | 15, 16 | Staff invite and company team invite; team invite copy moves into i18n (fixes hard-coded English) |
| `InvoiceEmail` (**new**) | 17, `invoice.ready` | Invoice number, amount, PDF attached (existing attachment path) |
| `AccountStatusEmail` (**new**) | `account.*` notification types, 18 | Warned, suspended, blocked, reactivated, deletion scheduled, export ready; mandatory, no unsubscribe |
| `NotificationEmail` (rework of `NoticeEmail`) | `company.verified`, `company.rejected`, `support.reply`, other future types | Generic title/body/CTA from the notification; unsubscribe link (Q-E5) |
| `StaffAlertEmail` (rework of `NoticeEmail`) | `admin.*` alerts, 11, 12, 20 (daily summary) | Internal; plain styling; daily summary may stay English (Q-E2) |
| `ContactFormEmail` | 19 | Internal; plain styling; reply-to set to the sender if Q-E7 allows |

`NoticeEmail` stays as a fallback during the migration and is deleted when no producer uses it.

### 5.5 How templates are sent

Today producers put rendered copy into the job. Target: producers send a **template name + props + locale**, and the worker renders.

```mermaid
flowchart LR
  P[Producer service] -->|"outbox or queues.add: {template, to, locale, props, notAfter?}"| Q[(BullMQ email / auth)]
  Q --> W[worker: email.send / auth.email]
  W --> I[i18n: subject + strings for locale]
  I --> R["React Email render: html + plainText"]
  R --> T["Resend transport (+ List-Unsubscribe header when applicable)"]
  T -->|ok| D[record NotificationDelivery SENT]
  T -->|fail| X[throw → BullMQ retry with backoff]
```

- Queues stay as they are: `auth` (codes, resets, security alerts; 3 attempts; isolated from bursts) and `email` (everything else; 5 attempts). Login codes keep `notAfter`.
- The worker accepts **both** the old job shape and the new one for at least one release, because jobs already in Redis keep the old shape during a rolling deploy.
- Secrets in jobs stay encrypted (`codeEnc`, `ctaEnc`) as today.
- `api/shared/lib/email-transport.ts` gains an optional `headers` field for `List-Unsubscribe` (Resend supports custom headers).
- Verify email moves from the HTTP request to the `auth` queue.

### 5.6 Files to add or change

| File | Change |
| --- | --- |
| `api/shared/emails/components/*` | Rework `BaseLayout`, `Button`, `Footer`, `theme.ts`; add `CodeBlock`, `DetailList`, `Notice`, `Heading`, `Paragraph` |
| `api/shared/emails/templates/*` | Add the templates in 5.4 |
| `api/shared/emails/index.tsx` | Template registry: `renderEmail(name, props, locale) → { subject, html, text }` |
| `api/modules/email/email.service.tsx` | Use the registry; drop hand-built text |
| `api/modules/notifications/notifications.processor.ts` | `EmailJob` union (old + new shape) |
| Producers listed in 2.9 table | Send template name + props instead of rendered strings |
| `api/core/i18n/{en,hi,te}.json` | New strings (welcome, team invite, security variants); te/hi translations needed (Q-E2) |
| `api/shared/lib/email-transport.ts`, `api/integrations/email-resend/index.ts` | Optional headers |
| `nestjs-backend/scripts/render-emails.ts` (new, dev only) | Renders every template × locale × light/dark fixture to a git-ignored folder for review |
| Welcome trigger (file depends on Q-E1) | e.g. onboarding completion or account approval |
| `public/brand/` (web) | Self-hosted email logo variants (and social icons if kept) at the `project.logos.email*` URLs |

### 5.7 Tasks in order

1. Design sign-off on one rendered mock of `BaseLayout` + `OtpEmail` (light, dark, mobile) before building the rest (Q-E8).
2. Rework base components and theme; render script; snapshot tests.
3. Template registry + worker dual-shape support.
4. `OtpEmail`, `PasswordResetEmail`, `VerifyEmailEmail` (move to queue), `SecurityAlertEmail`.
5. `InvitationEmail` (+ i18n for team invite), `InvoiceEmail`, `AccountStatusEmail`, `NotificationEmail`, `StaffAlertEmail`, `ContactFormEmail`.
6. `WelcomeEmail` and its trigger (after Q-E1).
7. Unsubscribe link/header (after Q-E5).
8. Switch producers one by one; remove `NoticeEmail` and dead `sendPasswordResetEmail` when unused.
9. Client test pass (5.9).

### 5.8 Risks

- Rolling deploy with jobs in the old shape (handled by dual-shape worker).
- Web fonts are ignored by Outlook and Gmail; the fallback stack must look right on its own.
- Unsubscribe needs a working endpoint; an unsubscribe link that does nothing is worse than none.
- Translations for te/hi must exist before those locales get new templates, or they fall back to English (current behaviour).

### 5.9 Preview and testing

- Snapshot tests per template × locale (Jest, renders HTML and text, asserts code/CTA/links present, size under budget, no external hosts other than the brand domain).
- Render script output reviewed in a browser during development.
- Real-client check before release on: Outlook for Windows (classic desktop), new Outlook / Outlook.com, Gmail web, Gmail Android and iOS, Apple Mail macOS and iOS, each in light and dark mode. Manual sends to test inboxes from a non-production Resend key, or a paid rendering service (Litmus / Email on Acid) if you want screenshots across clients (Q-E6).
- Deliverability check of the sending domain (SPF, DKIM, DMARC) in the Resend dashboard before switching production.

---

## 6. Change 4: End-to-end encryption for user-to-user chat

### 6.1 Scope

- **In scope**: company ↔ talent chat (`chat_threads` / `chat_messages`, kind `TEXT`). This is the only member-to-member chat in the product.
- **Out of scope (stays server-readable, as you specified)**: support conversations and appeals (`support_*`), and staff access to them.
- **Needs your decision**: the other message kinds inside a company ↔ talent thread are business records the server creates or validates: `SYSTEM` (unlock, refund, reveal notices), `AGREED_TERMS` (amount, deliverables, dates; versioned, confirmed by the talent) and `POST_LINK` (server checks the URL is an allowed social post). The plan keeps them server-readable (Q-X3).

### 6.2 Conflicts with current business rules (decide these first)

E2EE means the server only ever holds ciphertext for message text. Every server feature that reads that text stops working or must move to the clients:

| Current behaviour | What happens with E2EE | Options |
| --- | --- | --- |
| **Contact masking** until the talent is selected (protects the paid unlock; "masking is deliberately aggressive") | The server cannot mask. Masking moves into the clients, and a modified client or a web console can skip it | (a) client-side masking, accepting bypass by modified clients; (b) keep E2EE threads unmasked and rely on reports; (c) E2EE only after contacts are revealed (selected talent), masked plaintext before. See Q-X1 |
| **Offensive-term scan** and auto-flag report | Impossible on the server | client-side warning before send (advisory only); user reports (below) |
| **Contact-sharing auto-flag** (mask-hit threshold) | Server never sees hits | client reports a hit count (untrustworthy) or drop the flag |
| **Staff review of reported messages** | Staff cannot read stored messages | The reporter's client decrypts and submits the reported messages with the report. Optionally "message franking" (a published technique that lets the server verify a reported message was really sent) — Q-X4 |
| **Moderator removes a message** | Server can delete the ciphertext row and tell clients to hide it; cannot see what it removes without a report | keep removal by id |
| **Offline notification preview** (push, in-app, email) | Server has no text | generic "New message from {name}" (name is metadata the server has), or mobile decrypts in a notification extension (more native work) — Q-X6 |
| **Thread list preview** (`last_message_preview`) | Server has no text | clients compute it from their local decrypted copy |
| **Data export** (`exportMessages`) | Server can only export ciphertext and metadata | client-side export from the device, or export metadata only — Q-X8 |
| **Admin insight "masked messages"** | Metric disappears for E2EE threads | drop or replace with metadata counts |
| **Company teammates** all read every company thread | Each teammate's devices must be members of the encrypted group; new teammates cannot read older messages unless history is shared to them; removed teammates must be cut off | group protocol required (6.3); history policy Q-X5 |
| **Refund on no reply, first-sender rule, rate limits, blocks** | Work unchanged: they use metadata (who sent, when) | none |

### 6.3 Protocol

Requirement from you: a standard, vetted protocol and library; no custom cryptography.

What this product needs from a protocol: group conversations (talent + every active teammate), several devices per member, members joining and leaving (seat changes, teammate removal), forward secrecy (old messages safe if a key leaks later), post-compromise security (a stolen device's access ends once removed), web + iOS + Android.

| Protocol | Fit | Comments |
| --- | --- | --- |
| **MLS — Messaging Layer Security (IETF RFC 9420)** | Best fit for groups + multi-device | Each device is a group member; adds/removes cost O(log n); forward secrecy and post-compromise security built in; a published standard rather than one vendor's design. The server acts as the "Delivery Service" (orders commits, stores key packages) and never sees keys |
| **Matrix Olm + Megolm** (via `vodozemac`) | Good fit, mature | Olm (Double Ratchet) between devices, Megolm for group messages; widely deployed; weaker post-compromise security for groups than MLS (sessions must be rotated on membership change) |
| **Signal protocol** (X3DH/PQXDH + Double Ratchet, Sender Keys for groups) | Strong for 1:1, more work for groups and multi-device | Official `libsignal` is AGPL-3.0 and has no official browser or React Native binding |
| libsodium "sealed box per device" | Not recommended | Vetted primitives, but you would be composing your own protocol (no ratchet, no forward secrecy), which conflicts with the no-custom-crypto rule |

**Recommendation: MLS (RFC 9420)**, with Matrix Olm/Megolm as the fallback, decided by a time-boxed spike (Phase E0) against the acceptance criteria below. The deciding factor is library availability on Expo/Hermes and in the browser, not the protocol itself.

### 6.4 Library candidates per platform (spike E0 verifies each)

| Candidate | Language / licence | Web | iOS / Android (Expo) | Things to verify in the spike |
| --- | --- | --- | --- | --- |
| **OpenMLS** | Rust, MIT | compile to WebAssembly | native module (Rust → Swift/Kotlin via bindings, wrapped as an Expo module) | binding effort; independent audit status; ciphersuite support; bundle size |
| **ts-mls** | TypeScript, pure JS | yes, no WASM | runs on Hermes without native code if its crypto dependencies work there | maturity; audit status; RFC 9420 conformance; performance on low-end Android |
| **vodozemac** (Olm/Megolm) | Rust, Apache-2.0 | WASM | native module as above | binding effort outside the Matrix SDKs; audit status of the current version |
| `@signalapp/libsignal-client` | Rust core, AGPL-3.0 | no official browser build | no official RN binding | licence obligations; binding effort |

Do not use `libolm` (deprecated by its maintainers in favour of vodozemac).

Spike acceptance criteria (E0, about 2 weeks, outcome written up as an ADR):

1. Two devices on different platforms (web + Android) create a group, exchange messages, add a third device, remove one, and the removed device cannot decrypt later messages.
2. Runs on Hermes in an Expo SDK 58 development build on a low-end Android phone with acceptable latency (target: encrypt/decrypt a message under 20 ms, add-member commit under 200 ms; final numbers set in the spike).
3. Works in the production web CSP. Today's production CSP is `script-src 'self' 'nonce-…' 'strict-dynamic'`; WebAssembly needs `'wasm-unsafe-eval'` added (`proxy.ts`). A pure-JS library avoids that.
4. Licence acceptable to you (Q-X10).
5. Public audit or a plan to commission one (Q-X11).

### 6.5 Keys, devices and storage

| Item | Design |
| --- | --- |
| Device identity | Each app install / browser profile creates an E2EE device: a signature key pair generated on the device. The private key never leaves the device. The server stores the public key, bound to `memberId` + device id, as the MLS credential |
| Key packages | Each device uploads a pool of one-time key packages (MLS) so others can add it to groups while it is offline; the server hands each out once and asks the device to refill (`e2ee.keypackages.low`) |
| Mobile storage | Private keys in `expo-secure-store` (iOS Keychain / Android Keystore). Group state (larger than secure-store limits allow) stored in app files encrypted with a key held in secure store. Storage choice (files vs SQLite) settled in E0 |
| Web storage | Options: (a) a non-extractable WebCrypto key in IndexedDB that encrypts the group state in IndexedDB (persists; XSS on our origin could use but not export the key); (b) memory only, so every page load is a new device with no history; (c) web is not E2EE-capable and E2EE threads are read on mobile only. The project rule "tokens only in memory" covers auth tokens; E2EE keys need their own rule (Q-X7) |
| Public key distribution | Server endpoint returns a member's active devices and key packages. The server is trusted to return the right devices unless users verify each other (safety numbers / QR). Whether to offer verification is Q-X9 |
| Multi-device | Every device of every participant is a member of the thread's group. A new device is added by one of the member's existing devices (if online) or by a teammate's/peer's device on next send; until then it cannot read |
| Sign-out / revocation | Session revocation (already broadcast) also revokes the E2EE device; remaining participants remove it from their groups on next send. Teammate removal removes all their devices |
| Rotation | MLS advances the group key on every commit. Each device also sends a periodic self-update (e.g. weekly or every N messages; value set in E0). Device keys rotate on reinstall (new device) |
| Backup / recovery | Options: (a) none — a lost phone loses history; (b) user-held recovery key or passphrase that encrypts a history backup stored on the server (the server cannot read it; a forgotten key means lost history); (c) server-held backup (not end-to-end). Q-X2 |
| New teammates and history | MLS gives new members no access to earlier messages by default. Sharing history to a new teammate means an existing device re-encrypts it to them. Q-X5 |

### 6.6 What the server stores

| Data | Stored | Server can read |
| --- | --- | --- |
| Message text | MLS ciphertext (`chat_messages.ciphertext`) | No |
| Thread id, sender member id, sender device id, timestamps, client message id, epoch, ciphertext size | Yes | Yes (needed for ordering, rate limits, refund rule, first-sender rule, unread counts) |
| Agreed terms, system messages, post links | Plaintext, as today (if Q-X3 confirms) | Yes |
| Device public keys, key packages, group commits/welcomes waiting for offline devices | Yes | Public material only |
| Private keys, group secrets | Never | — |

Message lengths can reveal content; padding ciphertext to size buckets is an option (Q-X12).

### 6.7 Attachments, search, notifications

- **Attachments**: chat is text-only today, so nothing to migrate. If attachments are added later: encrypt each file on the device with a random key, upload ciphertext through the existing presigned B2 flow to `PRIVATE_MEDIA`, put the key and hash inside the encrypted message. The server can then no longer strip EXIF, scan or make thumbnails; the client must strip metadata before encrypting (Q-X13).
- **Search**: the API has no chat search today. With E2EE only on-device search over the local copy is possible.
- **Notification previews**: see 6.2 and Q-X6.

### 6.8 Migration of existing plaintext chats

```mermaid
stateDiagram-v2
  [*] --> Legacy: thread created before cutover
  Legacy --> Upgrading: all participants have E2EE-capable devices
  Upgrading --> E2EE: group created, first encrypted message
  [*] --> E2EE: new thread after cutover (participants capable)
  E2EE --> E2EE: membership / device changes (commits)
  Legacy --> Legacy: a participant on an old app version
```

- Existing messages stay as they are (masked plaintext + server-encrypted originals); they were never end-to-end encrypted and the UI should say so ("messages before {date} are not end-to-end encrypted").
- New threads start encrypted once every participant has at least one E2EE-capable device; otherwise they start in legacy mode and upgrade later.
- Old mobile builds cannot read encrypted messages. The existing minimum-version setting (`min_version_android`, `min_version_ios` in app config) forces the update before E2EE turns on for a member.
- Whether and when to purge legacy plaintext from the server is Q-X14 (it interacts with reports, disputes about agreed terms, and data-retention runbooks).

### 6.9 API and realtime additions for E2EE

Planned, behind a feature flag (`FeatureFlagsService`, flag name e.g. `e2ee_chat`, default off):

| Endpoint / event | Purpose |
| --- | --- |
| `PUT /e2ee/devices/:deviceId` | register device credential (public key) |
| `DELETE /e2ee/devices/:deviceId` | revoke a device |
| `POST /e2ee/devices/:deviceId/key-packages` | upload key packages |
| `POST /e2ee/key-packages/claim` | claim one key package per target device (rate-limited) |
| `GET /e2ee/threads/:id/devices` | current device list of a thread's participants |
| `POST /e2ee/threads/:id/commits` | submit a group commit; the server accepts only the next epoch (first writer wins, in a transaction) and fans out |
| `GET /e2ee/inbox?after=` / `POST /e2ee/inbox/ack` | handshake messages (welcomes, commits) waiting for this device |
| `message.send` with `{ ciphertext, epoch }` | encrypted message; same chat rules except masking |
| `e2ee.handshake` (room `device:{id}`) | live delivery of welcomes/commits |
| `e2ee.devices.changed` (room `member:{id}` of peers) | a participant added or removed a device |
| `e2ee.keypackages.low` (room `device:{id}`) | refill request |

Planned schema (additive migrations only):

| Model | Fields |
| --- | --- |
| `E2eeDevice` | id, memberId, deviceId (links to `Device` on mobile; web devices need an id scheme, decided with Q-X7), publicKey / credential, createdAt, revokedAt |
| `E2eeKeyPackage` | id, e2eeDeviceId, keyPackage (bytes), createdAt, claimedAt |
| `E2eeHandshake` | id, targetDeviceId, threadId, kind (welcome/commit), payload (bytes), epoch, createdAt, ackedAt |
| `ChatThread` | `encryption` enum (`NONE`, `MLS`), `e2eeGroupId`, `e2eeEpoch` |
| `ChatMessage` | `ciphertext` bytes nullable, `epoch` nullable, `senderDeviceId` nullable; `body_masked` becomes nullable for encrypted rows (the column is `NOT NULL VARCHAR(2000)` today) |
| `E2eeBackup` (only if Q-X2 = b) | memberId, version, encrypted blob, createdAt |

### 6.10 Files to add or change

| Area | Files |
| --- | --- |
| API | new `api/modules/e2ee/` (controller, service, DTOs, processor for cleanup of claimed key packages and acked handshakes); `api/modules/chat/chat.service.ts` (encrypted send path, skip masking/moderation for encrypted rows, generic notification preview, export behaviour); `chat.processor.ts`; `chat.gateway.ts` (device room, E2EE events); `api/modules/safety/report-queue.service.ts` (reporter-supplied plaintext); `api/core/rate-limit/policies.ts` (key-package claim, commit policies); `prisma/schema.prisma` + migrations |
| Web | new `lib/e2ee/` (library wrapper, IndexedDB store, device bootstrap); `components/company/chat/conversation.tsx` and talent chat pages (decrypt/encrypt, "not encrypted before" notice, verification UI if Q-X9); `components/realtime/realtime-provider.tsx`; `proxy.ts` CSP (`'wasm-unsafe-eval'` if WASM) |
| Mobile | new `my-expo-app/src/e2ee/` (library wrapper, secure store + encrypted state), possibly a native Expo module (if OpenMLS/vodozemac); `app/chat/[threadId].tsx`, `src/features/chat/*`, `src/realtime/socket.ts`, `src/api/chat.ts`; `app.config.ts` (native module config); notification extension only if Q-X6 = rich previews |
| Docs | new ADR `docs/adr/0008-chat-e2ee.md`; `docs/REALTIME.md`; `context/features/chat.md`; `context/schema.md`; `context/api-routes.md`; privacy policy page `app/(landing)/privacy/page.tsx` copy (what is and is not encrypted) |

### 6.11 Tasks in order

1. **Decisions** Q-X1 … Q-X14 and legal review (Q-X15).
2. **E0 spike** and ADR choosing protocol + libraries.
3. Schema + device registry + key-package endpoints, flag off.
4. Web and mobile device bootstrap (create device, upload key packages), flag off, shipped to stores ahead of the switch.
5. Encrypted send/receive for new threads between internal test accounts.
6. Commits for membership changes (teammate add/remove, device add/remove, sign-out).
7. Reports with reporter-submitted plaintext (and franking if chosen).
8. Notification preview rule, thread list preview, export behaviour.
9. Backup/recovery (if chosen) and history sharing to new teammates (if chosen).
10. Minimum app version bump; staged enablement (internal → percentage of new threads → all new threads → upgrade legacy threads).
11. External security review before general availability (Q-X11).

### 6.12 What E2EE protects and what it does not

Protects: message text against a database leak, a Redis or log leak, a compromised API or worker process at rest, staff browsing, and lawful requests for stored content (the server holds ciphertext only).

Does not protect:

- **Metadata**: who talks to whom, when, how often, message sizes, thread/listing context, IP addresses.
- **Endpoints**: a compromised or stolen unlocked phone or browser, screenshots, copy-paste, the other party sharing messages.
- **Company teammates**: everyone in the workspace is an intended recipient by design.
- **Web clients**: the server delivers the web app's JavaScript; a compromised server or build can ship code that leaks keys. Web E2EE is weaker than mobile E2EE for this reason.
- **The device directory**: unless users verify each other (Q-X9), a compromised server could add its own device to a conversation.
- **Business rules that relied on reading text**: masking, moderation and contact-sharing detection become client-side or report-based (6.2).
- **Backups** if a server-held backup is chosen.

### 6.13 Risks

- Breaking the paid-unlock model if masking can be bypassed (biggest product risk).
- Safety: the platform has minors and guardian consent flows; losing server-side abuse detection in their chats is a safety and legal question.
- Key loss = history loss for users without backup; support load.
- Multi-device and group state bugs cause undecryptable messages; needs strong telemetry (counts only) and a recovery path (re-add device).
- Native module maintenance across Expo SDK upgrades.
- Legal: Indian intermediary rules may require originator identification for some messaging services; applicability to this platform needs counsel (Q-X15).

---

## 7. Phased rollout

```mermaid
gantt
  dateFormat  YYYY-MM-DD
  axisFormat  %b %d
  section Decisions
  Answer open questions          :d1, 2026-12-01, 7d
  section Redis (Change 1)
  Metrics + fail-fast + presence v2 :r1, after d1, 7d
  Readiness + limiter fallback   :r2, after r1, 4d
  section Socket.io (Change 2)
  D1/D4/D5 fixes                 :s1, after d1, 4d
  Receipts + presence            :s2, after r1, 8d
  Push enablement                :s3, after s2, 4d
  section Email (Change 3)
  Design sign-off                :e1, after d1, 4d
  Components + templates         :e2, after e1, 10d
  Producer switch + client tests :e3, after e2, 5d
  section E2EE (Change 4)
  E0 spike + ADR                 :x0, after d1, 10d
  Foundations (flag off)         :x1, after x0, 15d
  Clients + internal dogfood     :x2, after x1, 15d
  Staged enablement              :x3, after x2, 10d
```

Dates are indicative only; they depend on your answers and team size. Order and dependencies:

| Phase | Contents | Depends on | Ships behind |
| --- | --- | --- | --- |
| P0 | Decisions; E2EE spike; email design sign-off | — | — |
| P1 | Redis metrics, fail-fast, presence v2, readiness, limiter fallback | Q-R1, Q-R2 | none needed (internal) |
| P2a | Socket defect fixes D1, D4, D5 | — | none (bug fixes) |
| P2b | Receipts, peer presence, push | P1 presence v2; Q-S1, Q-S2, Q-S4; push credentials | feature flags per feature |
| P3 | Email templates, Welcome, unsubscribe | Q-E1 … Q-E8 | per-template switch in the registry (producer keeps old path until switched) |
| P4 | E2EE foundations → clients → staged enablement | P0 decisions and spike; P2a; mobile min-version | `e2ee_chat` flag; per-thread `encryption` mode |

P1, P2a and P3 are independent of each other and can run in parallel.

---

## 8. Rollback strategy

General rule from `docs/runbooks/rollback.md`: never roll the schema back; forward-fix. All migrations in this plan are additive.

| Change | Rollback |
| --- | --- |
| Redis fail-fast / presence v2 / readiness / limiter | Redeploy the previous image. Presence v2 keeps reading the old counter for one release, so either direction works during the overlap |
| Socket error codes | Old clients already ignore the message text; redeploy is safe |
| Receipts / presence | Turn the flag off; clients ignore missing events; the extra column is harmless |
| Push | `PUSH_PROVIDER=noop` |
| Email templates | Switch the producer back to the old template in the registry (or redeploy); the worker accepts both job shapes |
| E2EE | **One-way for message content**: messages already encrypted can never be made server-readable. Rollback means turning the flag off so new threads and new messages go back to legacy mode, while every client keeps the code to read existing encrypted messages. Removing E2EE reading code from clients is never part of a rollback |

---

## 9. Observability

Never log or emit as metric labels: message text, ciphertext, keys, key packages, email addresses, phone numbers, OTP codes, links with tokens. The email service already avoids logging recipients and content; keep that rule for every new path.

| Area | Metrics (prom-client, `api/core/observability/metrics.ts`) | Logs |
| --- | --- | --- |
| Redis | `cache_requests_total{result=hit\|miss\|error}`, `redis_command_errors_total{instance}`, `rate_limit_fallback_total{policy}`, `presence_entries` gauge | outage start/end, fallback activations (policy name only) |
| Socket.io | existing `sockets` gauge; `socket_connect_errors_total{code}`, `socket_events_total{event,result}`, `message_delivery_latency_seconds` (send → recipient `delivered`), `receipts_total` | handshake failures by code, member id hashed |
| Push | `push_sent_total{platform,result}`, invalid-token cleanups | provider error codes |
| Email | `email_sent_total{template,result}`, `email_render_seconds{template}`, queue depth and retries (already visible in `/admin/queues`) | provider error name only |
| E2EE | `e2ee_devices_active`, `e2ee_keypackages_available` (pool level buckets), `e2ee_commit_conflicts_total`, `e2ee_handshake_pending`, client-reported `e2ee_decrypt_failures_total{reason_code}` (counts and coded reasons only, sent through a dedicated endpoint) | thread id and epoch only |

Dashboards and alerts: Redis memory/evictions, cache error rate, socket connect error rate, delivery latency p95, email failure rate per template, E2EE decrypt failure rate.

---

## 10. Performance and scalability

- **Socket fan-out**: the Redis adapter publishes every emit to every API instance. Fine at current scale; if instance count grows large or Redis Cluster is adopted, move to the sharded adapter (Redis 7 sharded pub/sub). Websocket-only transport means no sticky sessions.
- **Connections**: each socket costs memory on the API instance; the 10-socket-per-member cap stays. Size API instances by peak concurrent sockets measured in the load test.
- **Presence v2**: one pipelined `ZADD` per instance every 25 s for its local sockets; reads are O(log n).
- **Receipts**: coalesced to at most one `delivered` per thread per second per device; DB update is a single-row monotonic write.
- **Cache**: new caches only where measured; stampede lock and jitter already exist.
- **Email**: rendering happens in the worker (React render per email, milliseconds); concurrency 4 per queue; check the Resend plan's send-rate limit and set a BullMQ limiter on the `email` queue if bursts (digests, fan-out) could exceed it.
- **E2EE**: MLS commits are O(log n) in group size (groups here are small: one talent + a company team, each with a few devices); key-package pool per device (size set in E0); ciphertext adds a fixed overhead per message; low-end Android performance is a spike acceptance criterion.

---

## 11. Testing strategy (all changes)

| Level | Tooling | What |
| --- | --- | --- |
| Unit | Jest (API, web), jest-expo (mobile) | cache fallback, presence math, limiter fallback, receipt monotonicity, template rendering, E2EE wrapper round-trips with library test vectors |
| API e2e | `nestjs-backend/test/*.e2e.test.ts` with embedded Postgres + real Redis 6.2+ | Redis outage behaviour, socket contract (`realtime.e2e.test.ts`), two-instance adapter delivery, email job dual shape, E2EE endpoints (epoch ordering, key-package single claim, authorization), assertion that encrypted rows never contain plaintext |
| Web | Jest; manual browser checks in the dev server | provider events, conversation receipts, E2EE IndexedDB store |
| Mobile | Jest + RNTL; Maestro flows in `my-expo-app/e2e/` | chat with ticks and presence; E2EE send/receive between two devices; push tap opens the thread |
| Interop | scripted web ↔ mobile ↔ second mobile | E2EE groups across platforms, add/remove device and teammate |
| Load | `nestjs-backend/test/load/flows.js` + new socket scenario | concurrent sockets, message latency p95, Redis CPU |
| Chaos | stop Redis cache / queue during e2e and staging | degradation matches section 3.2 |
| Email clients | render script + real inboxes (or Litmus/Email on Acid) | matrix in 5.9 |
| Security | external review | E2EE implementation before GA (Q-X11); socket authorization review |

Backend checks from `context/setup.md` run for every package touched. Never run migrations or workers against the remote dev database.

---

## 12. Docs and rules housekeeping for Phase 2

- This plan lives at `docs/plans/PHASE_REALTIME_EMAIL_E2EE_PLAN.md` because you asked for that path. `AGENTS.md` says new plans go in `context/plans/[name].md` and are listed in `context/context.md`. I created only the file you asked for; in Phase 2 I can add a one-line pointer in `context/plans/` and `context/context.md` if you want (Q-G1).
- Phase 2 must update: `context/features/realtime-and-jobs.md`, `context/features/chat.md`, `context/features/notifications.md`, `context/features/support-and-appeals.md` (only if support events change), `context/schema.md`, `context/api-routes.md`, `docs/REALTIME.md` (also fix the documented handshake codes), `docs/ERRORS.md`, `docs/adr/0003-redis-and-bullmq.md`, new ADRs for E2EE and the email template system, and the privacy page copy if E2EE ships.

---

## 13. Open Questions and Decisions Needed

Recommendations are mine; every item needs your answer before the related Phase 2 work starts.

### General

| ID | Question | My recommendation |
| --- | --- | --- |
| Q-G1 | Keep this plan only in `docs/plans/`, or also register it under `context/plans/` and `context/context.md` as `AGENTS.md` requires for plans? | Add a short pointer in `context/` in Phase 2 |
| Q-G2 | Which order do you want: P1/P2a/P3 in parallel and E2EE after decisions (section 7), or something else? Is there a launch date any of these must meet? | Parallel order in section 7 |
| Q-G3 | What is the production hosting for API + Redis right now (Hostinger VPS per docs, managed Redis provider, how many API instances)? The docs describe a target, not what is live | — (needed to size Redis and sockets) |

### Redis (Change 1)

| ID | Question | My recommendation |
| --- | --- | --- |
| Q-R1 | When the **cache** Redis is down, should `/readyz` stay ready (degraded) so instances keep serving? And when the **queue** Redis is down? | Cache down → ready (degraded); queue down → unready |
| Q-R2 | During a Redis outage, sign-in/OTP/reset rate limits today deny every request. Keep that (safe, but sign-in is down), or fall back to a per-process limiter (sign-in keeps working, limits become per instance)? | Per-process fallback with the same limits |
| Q-R3 | Should the cache command timeout be configurable by environment variable, or a fixed constant? | Fixed constant |
| Q-R4 | Add the two optional caches (thread participation, company member ids) only after measurement shows a need? | Yes, measure first |

### Socket.io (Change 2)

| ID | Question | My recommendation |
| --- | --- | --- |
| Q-S1 | Do you want **delivery receipts** ("delivered" ticks) in chat? | Yes |
| Q-S1b | For company threads with several teammates: does the talent see "read" when any teammate read it? Does the company see per-teammate state? | "Read by the company" when any teammate reads; teammates see who read internally only if you want it |
| Q-S1c | Can members turn read receipts off (privacy setting)? | Yes for talents |
| Q-S2 | Do you want **online status / last seen** visible between company and talent? | Online only while both have the thread open; no last seen |
| Q-S2b | Should minors' presence and read receipts be hidden by default? | Yes |
| Q-S3 | Typing indicators already exist. Keep them as they are? | Yes |
| Q-S4 | Should an open web tab stop push to the member's phone? (Today any socket counts as online.) | No: push to mobile unless a mobile socket is connected |
| Q-S5 | Do you want browser (Web Push) notifications for the web dashboard? Not built today | Not now |
| Q-S6 | Should admin dashboard, queues and system health become live over sockets, or keep 30–60 s polling? | Keep polling |
| Q-S7 | Do FCM and APNs credentials exist (Firebase project, Apple key) so push can be turned on? Who owns them? | — |

### Email (Change 3)

| ID | Question | My recommendation |
| --- | --- | --- |
| Q-E1 | **Welcome email**: sent when? (after sign-up, after onboarding completion, or after the account is approved by staff). For which audiences (talent, company, staff, invited teammates)? Same email for all or per audience? Many phone-OTP members have no email: is in-app welcome enough for them? | After staff approval, one variant per account type; members without email get nothing extra |
| Q-E2 | Must every new template ship in Telugu and Hindi on day one? Who provides translations? Can internal staff emails (daily summary, alerts) stay English? | te/hi for member-facing emails; English for staff-only |
| Q-E3 | Should security alert emails show device, browser, approximate location or IP of the change? (We would need to confirm that data is recorded and that showing it fits the privacy policy) | Time and device type only |
| Q-E4 | Keep social links in the footer? If yes, which networks (the current footer includes GitHub)? | Remove socials, or X and LinkedIn with self-hosted icons |
| Q-E5 | Add unsubscribe for non-mandatory notification emails (link + `List-Unsubscribe` header)? This needs a new unsubscribe endpoint that updates notification preferences | Yes |
| Q-E6 | Email client testing: manual test inboxes only, or a paid service (Litmus / Email on Acid)? Add the `react-email` preview CLI as a dev dependency, or use the render script only? | Manual inboxes + render script |
| Q-E7 | Contact-form email: set reply-to to the person who submitted the form? | Yes |
| Q-E8 | Who signs off the email design (one mock before the rest is built)? Is there a Figma frame for emails? | — |
| Q-E9 | Any email types I should add beyond the inventory (e.g. application status or new message digests by email)? Today those go to in-app/push only | No additions beyond Welcome |
| Q-E10 | Sending domain and from address for production (`no-reply@truecasting.in` is the default in code): confirmed, and are SPF/DKIM/DMARC set up in Resend? | — |

### E2EE (Change 4)

| ID | Question | My recommendation |
| --- | --- | --- |
| Q-X1 | **Contact masking**: E2EE stops the server from masking phone numbers, emails and links before the talent is selected. Choose: (a) client-side masking, accepting that modified clients can bypass it; (b) no masking in encrypted threads; (c) encrypt only after contacts are revealed (selected talent), keep masked server-readable chat before that | (c), or (a) if full E2EE from the first message is required |
| Q-X2 | **Key backup / recovery**: (a) none, history lost with the device; (b) user-held recovery key or passphrase with an encrypted server backup; (c) server-held backup (not end-to-end) | (b) |
| Q-X3 | Keep agreed terms, system messages and post links server-readable (they drive billing, disputes and validation)? | Yes |
| Q-X4 | **Reports**: reporter's app submits the decrypted messages with the report. Do you also want message franking (cryptographic proof the reported message was really sent)? | Reporter-submitted plaintext; franking only if the chosen library supports it |
| Q-X5 | **New teammates**: should a teammate who joins later see earlier messages of the company's threads (needs history sharing by an existing device), or only messages after joining? | Only after joining |
| Q-X6 | **Notification previews**: generic "New message from {name}" for encrypted chats, or rich previews decrypted on the phone (extra native work, iOS notification extension)? Email notifications for chat do not exist today | Generic |
| Q-X7 | **Web dashboard**: (a) persistent E2EE device in IndexedDB; (b) new device per page load, no history on web; (c) web cannot open encrypted chats | (a), with a clear "this browser" device entry users can revoke |
| Q-X8 | **Data export**: export encrypted chats from the device (client-side), or export metadata only from the server? | Metadata from server, full text from the device |
| Q-X9 | Offer **safety-number / QR verification** between company and talent? | Not in the first release |
| Q-X10 | Licence constraints: is AGPL-3.0 (Signal's library) acceptable for the apps and server? MIT/Apache are fine? | Prefer MIT/Apache |
| Q-X11 | Budget and timing for an **external security review** of the E2EE implementation before general availability? | Required before GA |
| Q-X12 | Pad ciphertext sizes to hide message length? | Yes, small fixed buckets |
| Q-X13 | Are **chat attachments** (images, files) planned? If yes, in the same release as E2EE? | Not in the first E2EE release |
| Q-X14 | **Legacy plaintext**: keep pre-E2EE messages on the server as they are, or delete them after a period once a thread is encrypted? | Keep, governed by the existing retention runbook |
| Q-X15 | **Legal**: has counsel reviewed E2EE for this platform, given minors and guardian consent, Indian intermediary rules on originator identification, and law-enforcement request handling? | Get this review before P4 starts |
| Q-X16 | **Moderation trade-off**: are you comfortable losing automatic offensive-term and contact-sharing detection in encrypted chats, relying on user reports and client-side warnings? | Needs your explicit yes |
| Q-X17 | Should talents (and minors in particular) be in encrypted chats at all, or should E2EE be limited to adults / verified accounts? | Discuss with counsel (Q-X15) |
| Q-X18 | After the spike, do you want to approve the protocol/library ADR before foundations start? | Yes |
