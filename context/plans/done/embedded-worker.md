---
last_updated: 2026-12-06
status: done
---
# Run the background worker inside the API process (single VPS, single backend)

## Goal

One Coolify app and one start command, `npm run start:prod`. When it boots it starts the HTTP API and Socket.io, as today, and in the **same process** also starts:

- every BullMQ consumer,
- the repeating schedules,
- the outbox relay,
- the worker heartbeat.

Admin → System health then shows all six cards green with no second deployment. `worker.ts` keeps working for anyone who later wants to split it out again.

## Approach

In `main.ts`, after `app.listen()`, boot the existing `WorkerModule` as a second Nest application context in the same Node process:

`NestFactory.createApplicationContext(WorkerModule)`

Why this way, and not merging the worker into `AppModule`:

- **Zero changes to app features.** The API module graph, guards and controllers are untouched. The worker runs exactly the code it runs today as a separate process.
- **Shared database pool.** `prisma`/`pgPool` in `config/db.config.ts` are module singletons, so both contexts share one connection pool. Redis adds a few connections for the BullMQ consumers.
- **Already safe to run more than once.** The outbox relay uses `FOR UPDATE SKIP LOCKED`, schedules use `upsertJobScheduler`, and job ids are deterministic. Scaling the API to 2 replicas later is therefore still safe.

## Switch and defaults

New env flag `RUN_WORKER_IN_API`:

| Environment | Default | Why |
| --- | --- | --- |
| `NODE_ENV=production` (your VPS) | `true` | Starts automatically, nothing to configure |
| development / laptops | `false` | Laptops point at the shared remote dev DB. Starting jobs there would run purge, retention and deletion against shared data (guardrails.md) |
| test | `false` | e2e uses `JOBS_INLINE` |

You can set it explicitly to override either default. If a separate `worker.ts` is ever deployed again, set `RUN_WORKER_IN_API=false` on the API.

## Steps and files

| # | Change | File |
| --- | --- | --- |
| 1 | Add `RUN_WORKER_IN_API` (bool, default `isLiveProduction`/`NODE_ENV==="production"`) and `WORKER_HTTP_ENABLED` (bool, default `true` for the standalone worker) | `nestjs-backend/src/config/env.validation.ts` |
| 2 | Skip the worker's own `/health` and `/metrics` server on `WORKER_PORT` when embedded: the API already serves `/health` and `/metrics`, and this avoids a second open port on the VPS | `nestjs-backend/src/worker.module.ts` |
| 3 | After `app.listen()`: if `RUN_WORKER_IN_API`, create the worker context and `enableShutdownHooks()`. On SIGTERM, close the worker first (stop the relay, drain consumers), then the HTTP app, so in-flight jobs finish. If the worker fails to boot (for example a job without a handler), log it as fatal and exit, so Coolify restarts the container instead of silently running without jobs | `nestjs-backend/src/main.ts` |
| 4 | Name the DB pool and Redis connections `tc-api+worker` when embedded, so logs and `pg_stat_activity` show the role | `nestjs-backend/src/config/db.config.ts`, `src/core/redis/redis.service.ts`, `src/shared/utils/logger.util.ts` |
| 5 | Raise the default `DB_POOL_MAX` when embedded (e.g. +10), because job concurrency (about 30 slots across queues) now shares the API's pool. Keep it overridable | `nestjs-backend/src/config/env.validation.ts` |
| 6 | Unit test for the flag defaults (production on, dev/test off, explicit override wins). Boot smoke test: API + embedded worker start, the heartbeat key appears, and shutdown is clean | `nestjs-backend/src/config/env.validation.spec.ts` (or the existing env spec), `nestjs-backend/test/embedded-worker.e2e.test.ts` |
| 7 | Make sure `ffmpeg` is installed in the backend image: video uploads are processed in-process now (`media.processor.ts`). Add `ffmpeg` to the backend's Nixpacks apt packages, or set it in Coolify | `nestjs-backend/nixpacks.toml` (new) or the Coolify build settings |
| 8 | Docs: single-process deployment in the runbook. Update the env example, the architecture/jobs pages and safe commands | `docs/runbooks/worker.md`, `nestjs-backend/.env.example`, `context/architecture.md`, `context/features/realtime-and-jobs.md`, `context/setup.md`, `context/guardrails.md` |

No database migration, no API route changes and no web or mobile changes. The System health page already reads the heartbeat the worker writes.

## Before the first production boot (your decisions)

1. **The 26 waiting notifications and emails** will be sent the moment the worker starts. They go to real addresses through Resend, and SMS through the configured provider. If they are stale QA messages, they can be cleared first. That is a one-off database action, which needs your OK.
2. **Make sure the VPS env has** `RESEND_API_KEY` and `EMAIL_FROM_ADDRESS` (already set locally), and leave `NODE_ENV=production`.
3. **VPS size:** image resizing (sharp) and video processing (ffmpeg) now share the API's CPU and memory. On a small VPS (2 GB or less), keep `media` concurrency at 2 (the current setting) and watch memory after uploads.

## Checks when done

- API: `npx tsc --noEmit`, `npm run lint`, `npm run test:unit`, and the new e2e test (local embedded Postgres and Redis only, never the shared DB).
- After deploying: within a minute, System health shows the Background worker as **Running**. The notification backlog drains to **All sent**, all six cards are green, and a test upload reaches READY.

## Risks

- A crash in a job handler can now take down the API process. Jobs already run inside BullMQ's try/catch, so only a hard crash such as out-of-memory would do this, and Coolify restarts the container.
- A heavy video upload can slow API responses briefly on a small VPS. If that shows up, splitting the worker out later is one env flag plus `npm run start:worker`.
