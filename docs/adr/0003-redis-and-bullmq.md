# 0003 Redis, BullMQ and the transactional outbox

Status: Accepted (27 Nov 2026)

## Context
Phase 1 needs shared rate limits and session state across API instances, background work (media
processing, notifications, invoices, retention) and scheduled jobs, without losing events when a
process crashes between a database commit and a queue push.

## Decision
- Two Redis instances: **cache** (`allkeys-lru`, no persistence: cache, session snapshots, rate
  limits, OTP state, Socket.io pub/sub) and **queue** (`noeviction`, AOF: BullMQ, idempotency keys).
- Domain events are written to an `outbox` table in the same transaction as the change. A relay in
  the worker claims rows with `FOR UPDATE SKIP LOCKED` and enqueues BullMQ jobs with deterministic
  job ids, so a replay never runs a job twice.
- Every job handler is idempotent; schedules are BullMQ job schedulers in `Asia/Kolkata`.
- A separate `worker` process (same image, `dist/worker.js`) runs consumers, schedules and the relay;
  the API process never runs jobs. Tests run jobs inline (`JOBS_INLINE=true`).
- Amended 2026-12-06: for a single-VPS deploy the API boots the same `WorkerModule` in-process
  (`RUN_WORKER_IN_API`, default on with `NODE_ENV=production`); `worker.ts` remains for a split
  deployment. See `docs/runbooks/worker.md`.

## Consequences
At-least-once delivery with idempotent handlers. Losing the cache instance only costs warm caches
and forces sessions to re-validate; losing the queue instance means restoring from AOF.

## Update (29 Nov 2026): failure modes and presence
- The cache client fails fast (`enableOfflineQueue: false`, 500 ms command timeout); every cache
  caller falls back to Postgres. Pub/sub and adapter connections keep an offline queue.
- `/readyz` stays ready (200, `status: "degraded"`, `degraded: ["cache"]`) when only the cache
  instance is down; Postgres or the queue instance down is 503.
- Fail-closed rate-limit policies (sign-in, OTP, reset, MFA) fall back to an in-process GCRA with
  the same limits while Redis is unreachable (limits then apply per instance); other policies allow.
- Presence v2: sorted sets of `{socketId}|{platform}` scored by expiry (60 s), refreshed every 25 s,
  replace the `INCRBY` counter that leaked on crashes.
- Metrics: `cache_requests_total{result}`, `redis_command_errors_total{instance}`,
  `rate_limit_fallback_total{policy}`, `presence_entries`.
- Key catalog: `context/features/realtime-and-jobs.md`.

