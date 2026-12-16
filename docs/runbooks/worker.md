# Background worker deployment

Notifications, emails, SMS, media processing, the metrics rollup, the no-reply refund sweep, listing auto-close, the verification SLA and every other schedule run in the **worker** (`WorkerModule`: BullMQ consumers, job schedulers, outbox relay, heartbeat). If Admin → System health shows the **Background worker** card as **Not running**, no worker is running for that environment.

## Default: one process (single VPS, single backend)

In production the API runs the worker **inside its own process**. `npm run start:prod` checks the migration status, then starts HTTP + Socket.io and then boots `WorkerModule` as a second Nest context in the same Node process. There is nothing extra to deploy.

- Controlled by `RUN_WORKER_IN_API`: default `true` when `NODE_ENV=production`, `false` in development and test. Setting it explicitly always wins.
- The worker's own `/health` and `/metrics` server on `WORKER_PORT` is off when embedded (`WORKER_HTTP_ENABLED` defaults to `true` only for `PROCESS_ROLE=worker`); the API's `/health` and `/metrics` cover the process.
- The default `DB_POOL_MAX` rises from 12 to 22 when embedded, because job concurrency shares the API's pool. Override it if needed.
- Connections and logs are named `tc-api+worker` (`pg_stat_activity.application_name`, Redis `CLIENT LIST`, log `service`).
- Shutdown (SIGTERM/SIGINT): the worker closes first (relay stops, consumers finish in-flight jobs), then HTTP, then the process exits.
- If the worker fails to boot (for example a job without a handler), the process exits with an error so Coolify restarts it rather than serving without jobs.

### Coolify (single application)

1. Base directory `nestjs-backend`. `nestjs-backend/nixpacks.toml` installs `ffmpeg` (video uploads are processed in-process) and sets the start command `npm run start:prod`.
2. Environment: `NODE_ENV=production`, plus `RESEND_API_KEY` and `EMAIL_FROM_ADDRESS` so queued email can be delivered. Do not set `RUN_WORKER_IN_API` (or set it to `true`).
3. VPS size: image resizing (sharp) and video processing (ffmpeg) share the API's CPU and memory. On 2 GB or less keep `media` concurrency at 2 and watch memory after uploads.

## Optional: separate worker process

To split the worker out again (heavier media load, independent scaling):

1. Set `RUN_WORKER_IN_API=false` on the API.
2. Add a second application from the same repository, base directory `nestjs-backend`, use the same Nixpacks build, and set the start command to `npm run start:worker` (sets `PROCESS_ROLE=worker`; Nixpacks sets `NODE_ENV=production`). Apply the candidate migrations before starting either application.
3. Copy the API's variables. It must use the **same** `DATABASE_URL` and `REDIS_*`.
4. No public domain is needed. Health/metrics listen on `WORKER_PORT` (5010) inside the container.

Running more than one worker (or API replicas with the embedded worker) is safe: the outbox relay uses `FOR UPDATE SKIP LOCKED`, schedules use `upsertJobScheduler` and job ids are deterministic.

## Check it

- Within a minute the worker writes `worker:heartbeat` in Redis and queues a `metrics.rollup`; the System health card turns to **Running** and the notification backlog starts draining.
- Queued emails/notifications that waited are delivered on start, so expect a burst for that environment. Clear stale QA messages first if they should not go out (a database action: ask before running it).
- A test upload should reach `READY`.

## Do not

- Never start a worker against the shared remote dev database from a laptop: it runs retention, purge and deletion jobs against that data (see `context/guardrails.md`). This is why `RUN_WORKER_IN_API` is off outside production; do not set it to `true` locally while `.env` points at that database.
