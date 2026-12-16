---
last_updated: 2026-12-16
status: stable
---
## Purpose
The asynchronous backbone: a transactional outbox relayed into BullMQ queues (handled by the worker, plus scheduled maintenance jobs; in production the worker runs inside the api process) and a Socket.io `/chat` namespace that pushes chat, notifications, unread counts, media status and session revocations to clients.

## User Flow
**Jobs:** a service writes domain rows and an outbox event in one DB transaction (`OutboxWriter`, `core/events/domain-events.ts` maps event types → jobs). The worker's `OutboxRelay` polls every 500 ms with `FOR UPDATE SKIP LOCKED`, enqueues jobs with deterministic ids and marks rows published (at-least-once; every handler must be idempotent). Per-queue workers (`worker.module.ts`) run handlers registered through `JobRegistry` by processor classes in `processors.module.ts`; the worker refuses to boot if any job in `JOBS` lacks a handler. Failed jobs retry with exponential backoff (`attempts` per queue) and stay 14 days; staff inspect/retry through `/admin/queues`.

**Queues** (`core/queue/queues.ts`, concurrency/attempts): `notify` 6/5, `email` 4/5, `sms` 4/2, `match` 1/3, `media` 2/3, `moderation` 4/3, `credits` 4/5, `billing` 2/8, `maintenance` 1/3.

**Schedules** (Asia/Kolkata): every 15 min `refund.sweep`, `listings.autoclose`, `featured.expire`, `metrics.rollup`, `suspensions.lift`; every 30 min `verification.sla`; hourly `audition.stale`, `auth.purge`, `deletion.execute`, `applicants.digest`, `subscriptions.grant`; every 10 min `media.sanitize-legacy`; daily `media.orphans` 03:00, `e2ee.cleanup` 03:00, `minors.birthday` 01:00, `notifications.retention` 02:30, `outbox.cleanup` 02:45, `kyc.retention` 03:15, `payments.reconcile` 04:00, `idempotency.cleanup` 05:00.

**Realtime:** clients connect to `NEXT_PUBLIC_API_WS_URL/chat` (`transports: ["websocket"]`, `auth.token` = access JWT). The handshake validates exactly like the REST guard; sessions are re-validated every 15 min; sign-out/suspension/block/password reset/admin revoke emits `session.revoked` and disconnects. Rooms: `member:{id}` (auto-joined), `company:{companyId}` (auto-joined for company users), `staff:support`, `staff:queues` (staff with verification/report permissions), `device:{id}`, and `thread:{id}` (join after participant check). Client events: `thread.join|leave`, `message.send`, `typing`, `read`, `delivered`, `presence.query` (all acked `{ok,...}` / `{ok:false,error}`). Server events: `message.new`, `message.updated`, `thread.updated`, `typing`, `receipt.updated`, `presence.updated`, `unread.count`, `notification.new`, `media.status`, `support.*`, `company.activity`, `admin.queue`, `e2ee.handshake|devices.changed|keypackages.low`, `session.revoked`, `workspace.changed`. Handshake rejections carry `AUTH_REQUIRED | SESSION_INVALID | ACCOUNT_BLOCKED | TOO_MANY_CONNECTIONS` (full contract: `docs/REALTIME.md`). Any process (API or worker) emits through `@socket.io/redis-emitter` (`RealtimeService`). REST remains the source of truth; on reconnect refetch messages `?after=<lastId>` and unread counts.

## API Endpoints Touched
Socket.io `/chat` namespace (`docs/REALTIME.md`); `GET /admin/queues`, `GET /admin/queues/:queue/failed`, `POST /admin/queues/:queue/jobs/:jobId/retry`; standalone worker `GET :5010/health` and metrics (off when embedded); API `/metrics`, `/readyz`, `/livez`.

## DB Models/Tables Touched
`OutboxEvent`, `IdempotencyKey`, `DailyMetric`, plus whatever each job handles. Redis queue instance (BullMQ, noeviction + AOF) and cache instance (Socket.io adapter, presence, rate limits).

## Plan/Tier Gating Logic (if applicable)
None. Chat sends honor the chat rules and `chatSend` rate limit ([chat](chat.md)).

## Related File Paths
- API: `nestjs-backend/src/worker.ts`, `src/worker.module.ts`, `src/bootstrap/embedded-worker.ts` + `src/main.ts` (`RUN_WORKER_IN_API`), `nixpacks.toml` (ffmpeg), `src/processors.module.ts`, `src/core/queue/{queues,queue.service,job-registry}.ts`, `src/core/events/{outbox.writer,outbox.relay,domain-events}.ts`, `src/core/realtime/{realtime.service,redis-io.adapter}.ts`, `src/modules/chat/chat.gateway.ts`, every `*.processor.ts` under `src/modules/**`, `src/core/observability/metrics.ts`.
- Web: `lib/realtime/socket.ts`, `components/realtime/realtime-provider.tsx`.
- Mobile: `my-expo-app/src/realtime/socket.ts`.
- Docs: `docs/REALTIME.md`, `docs/adr/0003-redis-and-bullmq.md`, `docs/adr/0004-realtime-socket-io.md`.
- Tests: `nestjs-backend/test/realtime.e2e.test.ts` (jobs run inline in the harness).

## Known Issues / Edge Cases
- The relay parks unpublished rows after five failed attempts. Attempts and a safe failure summary persist in Postgres. `outbox_parked_total` counts newly parked rows, and Admin → System → Errors lists the incident. BullMQ retries only jobs that reached the queue.
- Starting a worker against a shared DB runs retention/purge/deletion jobs on that data: never do so against the remote dev DB. `RUN_WORKER_IN_API` therefore defaults to off outside `NODE_ENV=production`; never set it to `true` locally.
- Embedded mode (`RUN_WORKER_IN_API`): one process, worker HTTP server off, `DB_POOL_MAX` default 22, connections named `tc-api+worker`; SIGTERM closes the worker (drains jobs) before HTTP; a failed worker boot exits the process. A hard crash in a job (out of memory) takes the API down with it; heavy video processing shares API CPU.
- Nginx/edge must pass `Upgrade`/`Connection` for `/socket.io/` and keep `proxy_read_timeout` above the ping interval; use websocket-only transport from mobile (no sticky sessions).
- Adding a job: add it to `JOBS` (and `SCHEDULES` if recurring), register a handler, make it idempotent, and add a test.
- `push`/`whatsapp` queues do not exist yet (adapters are `noop`); `sms` queue exists for OTP delivery.

## Figma gap implementation

`workspace.changed` refreshes the company principal when seat or owner status changes. A removed member receives `session.revoked`. Scheduled jobs process invitation expiry, social stats refresh, staff summaries, and payment reconciliation. The outbox publishes team invitation emails with encrypted links.

## Redis failure modes and key catalog (2026-11-29)

The cache client fails fast (no offline queue, 500 ms command timeout) and every caller falls back to Postgres; `/readyz` reports `status: "degraded"`, `degraded: ["cache"]` but stays 200 when only the cache instance is down (queue or Postgres down: 503). Duplicated pub/sub clients (`RedisService.subscriber()`) attach an `"error"` listener logging `pubsub` errors to `metrics.redisErrors`. Outside live `production`, `REDIS_CACHE_URL` and `REDIS_QUEUE_URL` fall back to `REDIS_URL` (and to each other with a boot warning when `NODE_ENV=production`, `RUN_WORKER_IN_API=true`, or the peer is non-local, throwing in `NODE_ENV=production` if no Redis URL is configured). `QueueService`, `IdempotencyInterceptor`, and `WorkerRuntime` wait bounded via `RedisService.waitForQueueReady` instead of hanging indefinitely on a disconnected queue Redis, and BullMQ `Queue`/`Worker` instances attach `"error"` listeners so connection errors log cleanly. Fail-closed rate limits fall back to a per-process GCRA with the same limits. Presence v2 replaces the counter that leaked on crashes. Metrics: `cache_requests_total`, `redis_command_errors_total`, `rate_limit_fallback_total`, `presence_entries`, `socket_connect_errors_total`, `socket_events_total`, `message_delivery_latency_seconds`, `receipts_total`, `push_sent_total`, `email_sent_total`, `email_render_seconds`, `e2ee_commit_conflicts_total`, `e2ee_decrypt_failures_total`.

All keys are prefixed `tc:{env}:`.

| Key | Instance | TTL | Invalidation / notes |
| --- | --- | --- | --- |
| `sess:v3:{sid}` | cache | snapshot TTL | revocation + 60 s tombstone |
| `presence:v2:{memberId}` (zset `{socketId}`, `{platform}`) | cache | entries 60 s, key 120 s | gateway add/remove, 25 s heartbeat; evicted = offline (push sent) |
| `presence:v2:thread:{threadId}` (zset `{memberId}`, `{socketId}`) | cache | same | thread join/leave, heartbeat |
| `sio` (adapter channels) | cache (pub/sub) | n/a | Socket.io Redis adapter + emitter |
| `rl:{policy}:{window}:{key}` | cache | window | GCRA; per-process fallback for fail-closed policies |
| `catalog:{locale}`, `catalog:codes` | cache | 3600 s / 300 s | admin catalog writes |
| `appcfg`, `appcfg:flags` | cache | 60 s | pub/sub `app-config.changed` |
| `pricing:catalog:{locale}:{state}`, pricing settings | cache | 600 s | admin pricing writes |
| `banners:{placement}:{locale}:{audience}` | cache | 300 s | content writes |
| listing detail / feed | cache | 120 s / feed TTL | listing writes |
| public talent profile | cache | 300 s | profile writes |
| application counts per listing | cache | 30 s | application writes |
| company dashboard, entitlements (tag `company:{id}`) | cache | short | billing / application writes |
| blocked peers per member | cache | 300 s | block / unblock |
| `unread:notifications:{memberId}` | cache | 600 s | read / new notification |
| admin dashboard, system health, insights | cache | 30 s / per insight | admin writes |
| `chatnotify:{threadId}:{memberId}` | cache | 600 s | offline-notify gate |
| OTP, email-code, reauth, Google replay keys | cache | per flow | consumed on use |
| `lock:{key}` | cache | 3 s | read-through stampede lock |
| `tag:{tag}` (sets) | cache | 2x TTL, min 1 h | `CacheService.delByTag` |
| `worker:heartbeat` | cache | 120 s | worker startup & 30 s refresh for `/admin/system/health`; `metrics.rollup` also runs on worker boot (deploying the worker: `docs/runbooks/worker.md`) |
| BullMQ queues, idempotency keys | queue | per job / 24 h | worker; `idempotency.cleanup` |

The two optional caches in the plan (thread participation, company member ids) were not added: nothing measured shows a need yet (Q-R4).
