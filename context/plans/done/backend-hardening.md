---
last_updated: 2026-12-07
status: done
---
# Backend hardening plan

Fixes for [docs/BACKEND_AUDIT.md](../../../docs/BACKEND_AUDIT.md), in order. Each step is one small PR-sized commit on a `chore/backend-hardening` branch cut from `main`. After every step: `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:unit` in `nestjs-backend/`, plus `npm run test:e2e` (embedded Postgres, WSL Redis on 6390) for any step that touches runtime code. No API contract changes. Any database change ships as a reversible migration. No changes to the remote dev database.

## Group 1: get the safety net back (Critical / High)

### Step 1. Fix backend lint (H1)
- Root `biome.json`: add an `overrides` entry for `nestjs-backend/**` that turns off `useHookAtTopLevel`, `useExhaustiveDependencies` and `useJsxKeyInIterable` (React-only rules). `noExplicitAny: error` stays.
- Remove the unused suppression at `e2ee.service.ts:359`. Replace `console` in `scripts/render-emails.ts:65` with the logger, or justify it with a `biome-ignore` (it's a CLI script).
- The chat complexity warnings stay warnings (handled in step 10).
- **Done when:** `npm run lint` exits 0 in `nestjs-backend/`, and root web lint still passes.
- **Tests:** none (config only).

### Step 2. Restore backend CI (C1)
- Restore `.github/workflows/ci-backend.yml` from `3c2047a^` unchanged in substance: Postgres 16 + Redis 7 services, ffmpeg, `npm ci`, lint, format check, type-check, unit, e2e, `prisma migrate diff --exit-code` drift check, build, OpenAPI generation, OSV audit.
- Add path filters (`nestjs-backend/**`, `biome.json`, the workflow itself) so web-only PRs skip it.
- **Done when:** the workflow runs green on the branch's PR.
- **Risk:** e2e may have rotted since 2026-11-30. Any failures get fixed in this step, each called out.

### Step 3. Make migrations a deploy step (H2)
The owner selected the Coolify pre-deploy command. Coolify runs it in the current container, so migrations introduced by a candidate release need a blocking one-shot command from that candidate first. The deploy runbook documents both steps. Candidate startup rejects a database with pending migrations. The hosted setting and rollout still need verification. Original options:
- **Coolify supports a pre-deploy command (preferred):** set it to `npx prisma migrate deploy`. In the repo: a new runbook `docs/runbooks/deploy.md` (order: migrate → start → health check; what to do on failure: forward-fix, per `rollback.md`).
- **No pre-deploy hook:** `start:prod` becomes `prisma migrate deploy && node dist/main.js`. Safe only while there is one replica; the runbook says so.
- Correct `docs/BACKEND_ARCHITECTURE.md:839-841` to describe what actually happens.
- **Done when:** a deploy with a pending migration applies it before traffic, and a failing migration stops the deploy.
- **Tests:** CI drift check (step 2) already proves migrations apply from zero.

## Group 2: production runtime and dependencies (Medium)

### Step 4. Slim the production install and clear the advisories (M1)
- `prisma` → `dependencies` (the runtime needs it for step 3).
- `start:prod` / `start:worker`: drop `cross-env` (Nixpacks sets `NODE_ENV`; Windows local dev keeps `cross-env` in the dev scripts).
- `nixpacks.toml`: keep dev dependencies for the build, then `npm prune --omit=dev` after `nest build`.
- `npm audit fix` (non-breaking) for `cross-spawn`. `effect` comes from Prisma: left alone and noted in the audit doc.
- **Done when:** `npm audit --omit=dev` has no critical advisories; a local `npm ci && npm run build && npm prune --omit=dev && node dist/main.js` boots and `/readyz` returns 200.
- **Breaking:** none for clients. Ops note: the image no longer contains ts-node, so `db:seed*` scripts must run from a dev checkout or a build image, which the runbook will state.

## Group 3: correctness and visibility (Medium)

### Step 5. One error type: move legacy errors to `DomainError` (M2)
- Add the missing codes (`INVALID_CREDENTIALS`, `INVALID_TOKEN` and any others the throw sites use) to `core/errors/codes.ts` with the **same HTTP status and code** as today, plus en/te/hi messages.
- Switch the throw sites in `auth.service.ts`, `chat.gateway.ts`, `cursor.ts` and `system.service.ts` to `DomainError`. Delete the legacy subclasses that nothing uses any more; keep `ValidationError` if the filter still needs its field details.
- **Contract:** codes and statuses unchanged, so `docs/ERRORS.md`, `lib/api/errors.ts` and mobile need no change. Message text gets localized, which is a visible but non-breaking change.
- **Tests:** unit test that each migrated code keeps its status. An e2e test that a wrong password returns `401 INVALID_CREDENTIALS` with a Hindi message for `Accept-Language: hi`.

### Step 6. Park poison outbox rows instead of skipping them silently (M3)
- Migration: `outbox_events` adds `attempts int not null default 0` and `last_error text null`, with a down migration that drops both.
- Relay: on failure, increment `attempts` and set `last_error`; the claim query skips rows with `attempts >= 5`. Replace the in-memory map, and remove the `shortcut:` comment.
- Expose parked rows: a counter metric plus an entry in the existing admin System → Errors panel (read-only, no new admin endpoints if the panel's query can include them; otherwise it's called out before building).
- **Tests:** e2e: an enqueue operation that always throws for one event parks the row after 5 attempts and the healthy rows behind it still publish.

### Step 7. Unit tests for guards and sessions, plus a coverage floor (M4)
- Table-driven `access.guard.test.ts`: account status × staff MFA state × `@AccountType` × `@RequireVerifiedCompany` × `@RequireOnboarded` × permission × maintenance mode.
- `session.service.test.ts`: version bump invalidates, the revocation tombstone stops a stale cache write, `revokeOthers` keeps the caller.
- `rate-limit.guard.test.ts`: policy pick, IP vs IP+identifier key, `Retry-After`.
- Jest coverage on `src/common/**` and `src/core/session/**`, with the floor set at what these tests reach (no repo-wide target). CI from step 2 enforces it.

## Group 4: hygiene (Low)

### Step 8. Small correctness and config cleanups (L1–L4)
- Move the transaction out of `billing.controller.ts` and the Prisma use out of `feed.controller.ts` into their services (L1).
- Read `NODE_ENV`, `JWT_ISSUER`, `JWT_AUDIENCE` and `API_VERSION` through `envConfig` (L2). Defaults stay identical.
- `tsconfig.json`: remove the dead `@infra/*` alias; turn on `noImplicitReturns` if it type-checks with only trivial fixes, otherwise leave it and say so (L3).
- Fake checkout: fix the inaccurate comment; runtime guard stays (L4).
- **Tests:** existing e2e suites cover the moved code; add an env-validation unit test for the JWT issuer/audience defaults.

### Step 9. Concurrent webhook test (L5)
- e2e: fire the same signed `payment.captured` event twice in parallel; assert one credit grant and one ledger row. Test only, unless it fails.

### Step 10. Split the two over-complex chat functions (M5, scoped down)
- `chat.service.ts:674` and `:829`: extract private steps until Biome's complexity warnings clear. No behaviour change; covered by `chat-billing` and `realtime` e2e suites.
- The other large services are **not** split in this plan. Splitting them is churn with no bug behind it; do it when a feature next touches them.

### Step 11. Docs and standards
- Fix `context/folder-structure.md` (CI file, missing modules), `context/architecture.md` (errors, deploy), and the `context/features/*` files touched by steps 5–6 (L6).
- Write `nestjs-backend/BACKEND_STANDARDS.md`: the conventions this codebase already follows and the ones these steps enforce (layering, `DomainError` only, Zod at every boundary, ownership-scoped queries, pagination, outbox + idempotent handlers, rate-limit policies, reversible migrations, test expectations, CI gates).
- Mark the audit findings as fixed with commit refs; move this plan to `plans/done/`.

## Out of scope (deliberate)
- A repository layer over Prisma, DI rework, or a framework change: nothing in the audit needs them.
- New endpoints or features (per the Figma-exact scope rule).
- Horizontal scaling work: the deploy is one VPS by design (`plans/done/embedded-worker.md`).

## Local verification completed

The owner scoped verification to the local environment. The repository work
and local checks are complete. GitHub Actions and Coolify verification remain
deployment activities.

- Node 24 passed backend lint, formatting, typecheck, build, 500 unit tests
  with coverage, and 265 end-to-end tests on disposable Postgres and Redis.
  Root web lint also passed.
- Verified the schema drift check, OpenAPI generation (275 paths), a pruned
  production boot with `/readyz` 200 and the embedded worker heartbeat,
  failure with a missing or broken migration, and the outbox down migration.
- The critical runtime advisory gate passed. Prisma's `effect` advisory
  remains open and is recorded in the audit.

## Definition of Done
- [ ] Hosted GitHub Actions run, including OSV (deferred for local-only verification)
- [x] `npm run lint` / `format:check` / `typecheck` / `test:unit` / `test:e2e` pass in `nestjs-backend/`
- [x] Candidate migration command, startup gate, and deployment runbook verified locally
- [ ] Configure and exercise the hosted candidate migration job and Coolify hook (deferred for local-only verification)
- [x] `npm audit --omit=dev`: no critical advisories
- [x] No legacy error classes left; all codes in the catalogue with te/hi copy
- [x] Parked outbox rows visible to staff and in metrics
- [x] Guard and session unit tests with an enforced coverage floor
- [x] `/context` files, `docs/BACKEND_AUDIT.md` and `BACKEND_STANDARDS.md` updated
