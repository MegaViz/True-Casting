---
last_updated: 2026-12-07
status: stable
---
# Backend audit (`nestjs-backend/`)

Phase 2 of the backend review. Read-only: nothing in the code was changed. Baseline on branch `chore/frontend-hardening` at `dc9ac3c`:

| Check | Result |
| --- | --- |
| `npm run typecheck` | pass |
| `npm run lint` | **fail**: 3 errors, 4 warnings (see H1) |
| `npm run format:check` | pass (319 files) |
| `npm run test:unit` | pass: 26 suites, 458 tests |
| `npm run test:e2e` | not run (needs embedded Postgres + Redis 6.2+) |
| `npm audit --omit=dev` | 1 critical, 3 high (see M1) |

Overall: the codebase is in good shape. Most of the checklist areas have no findings (listed at the end so nobody re-audits them). The real risks are in delivery: CI, lint, migrations and the runtime image, not in the request path.

Severity: **Critical** = can ship a broken or unsafe build to production now. **High** = likely to cause an outage or a security gap. **Medium** = correctness, maintainability or ops debt with a real cost. **Low** = hygiene.

## Remediation on `chore/backend-hardening`

| Finding | Resolution |
| --- | --- |
| C1 | Restored backend CI, coverage, and a critical runtime audit gate (`2f51c2a`, `a79f6cf`). Local integration runs exposed stale OTP/social fixtures and a clock-boundary flake. The fixes are in `2f51c2a` and `c5865f1`. |
| H1 | Scoped React-only lint rules to frontend code and cleared backend warnings (`6b8efcb`, `44add15`). |
| H2 | Added a startup migration check and a [Coolify deployment runbook](runbooks/deploy.md) (`334e6f6`). The owner chose local verification. The hosted hook and candidate release job remain rollout work. |
| M1 | Moved Prisma to production dependencies, pruned development tools, and resolved `cross-spawn` to 7.1.2 (`334e6f6`). The production audit found zero critical advisories and three high-severity entries from one `effect` advisory through Prisma. |
| M2 | Consolidated business and validation errors in `DomainError` and preserved HTTP statuses and codes (`2a78fbe`). |
| M3 | Persisted failed outbox attempts and exposed parked entries via the existing System → Errors panel and Prometheus (`62ce0da`). |
| M4 | Added guard and session regression tests and enforced scoped coverage in CI (`a79f6cf`). |
| M5 | Split the two chat paths identified by Biome (`44add15`). The broader service splits are outside this plan. |
| L1–L4 | Moved the controller data access into services, centralized runtime config reads, enabled `noImplicitReturns`, removed the dead alias, and corrected the fake checkout comment (`ea14810`). |
| L5 | Added the concurrent signed-capture regression for one grant and one ledger row (`d023ccc`). |
| L6 | Updated repository context, deployment documentation, and the [backend standards](../nestjs-backend/BACKEND_STANDARDS.md). |

Local Node 24 verification passed lint, formatting, typecheck, build,
500 unit tests with coverage, and 265 end-to-end tests. The clean pruned
production boot returned `/readyz` 200 and recorded a worker heartbeat.
Prisma drift, invalid and missing migration failures, the outbox down
migration, and generation of 275 OpenAPI paths passed on disposable
infrastructure. Hosted GitHub Actions and Coolify verification were outside
this local verification run.

The findings below record the audit baseline.

## Critical

### C1. The backend has no CI
- **Where:** `.github/workflows/ci-backend.yml`, deleted in `3c2047a` (2026-11-30). The commit message is "feat(validation): implement useFieldErrors hook", so the deletion looks accidental. Only `ci-web.yml` is left.
- **Problem:** nothing checks API changes before merge: no lint, format, type-check, unit tests, e2e tests (migrations applied from zero), schema-drift check, build, OpenAPI generation or OSV dependency audit. H1 already shows the result: lint has been red since `dc9ac3c` and nothing caught it. `context/folder-structure.md` and `docs/BACKEND_ARCHITECTURE.md:841` still describe the old pipeline as if it ran.
- **Fix:** restore the workflow from `3c2047a^` (Postgres 16 + Redis 7 services, the same steps). Fix H1 first so the first run is green. Keep path filters so web-only changes don't run it.

## High

### H1. Backend lint fails because of the web's React hook rules
- **Where:** root `biome.json` (changed in `dc9ac3c`). `nestjs-backend/` has no Biome config of its own, so it inherits the root one.
- **Problem:** `useHookAtTopLevel` became an error. The rule treats any call named `use*` as a React hook:
  - `src/bootstrap/http-app.ts:207`: `app.useWebSocketAdapter(...)`
  - `src/modules/billing/billing.service.ts:376` and `:396`: `this.useFeaturedSlot(...)`

  Also warnings: `chat.service.ts:674` and `:829` (cognitive complexity), an unused suppression at `e2ee.service.ts:359`, and `noConsole` at `scripts/render-emails.ts:65`.
- **Fix:** add an `overrides` entry in the root `biome.json` for `nestjs-backend/**` that turns off the React rules (`useHookAtTopLevel`, `useExhaustiveDependencies`, `useJsxKeyInIterable`). Keep `noExplicitAny: error` for the backend too: it has 0 violations outside the one documented exception. Don't rename `useFeaturedSlot` just to satisfy a React rule.

### H2. Production deploys may not run migrations
- **Where:** `nestjs-backend/package.json` (`start:prod` is just `node dist/main.js`), `nestjs-backend/nixpacks.toml` (no release step), `docs/BACKEND_ARCHITECTURE.md:839`.
- **Problem:** the architecture doc describes a one-shot migrate container that runs `prisma migrate deploy` before the restart. The real deployment is one Nixpacks app on Coolify, and nothing in the repo runs migrations. If it's done by hand or in the Coolify UI, it can be skipped. New code against the old schema means 500s, and the rollback runbook forbids schema rollback.
- **Fix:** run migrations as an explicit, failing step before the new container takes traffic. Use a Coolify pre-deploy command `npx prisma migrate deploy`, or, if Coolify can't do that, a `start:prod` that runs `prisma migrate deploy && node dist/main.js` (single replica only; with several replicas use the pre-deploy step). Write it in `docs/runbooks/` and correct `BACKEND_ARCHITECTURE.md`. **Needs owner input:** how migrations are run today.

## Medium

### M1. Dev dependencies ship in the production runtime, and two advisories come with them
- **Where:** `nestjs-backend/nixpacks.toml` (`NPM_CONFIG_PRODUCTION = "false"`), `package.json`.
- **Problem:** the flag exists so `nest build` and `prisma generate` work, but it also installs every dev tool in the running image (ts-node, embedded-postgres, the Nest CLI, Jest). `start:prod` also *depends* on that: `cross-env` and the `prisma` CLI are dev dependencies. `npm audit --omit=dev` reports `cross-spawn` 7.0.6 as critical (via `cross-env` and `prisma` → `@prisma/dev` → `foreground-child`) and `effect` 3.20 as high (via `@prisma/config`). All three `cross-spawn` advisories are Windows-only command injection, and the server runs Linux, so the real exploit risk is low. That's why this is Medium, not Critical.
- **Fix:** `start:prod` → `NODE_ENV=production node dist/main.js` (Nixpacks sets env, so cross-env isn't needed). Move `prisma` to `dependencies` (the runtime needs it for `migrate deploy`, see H2). Add `npm prune --omit=dev` after the build in `nixpacks.toml`. Run `npm audit fix` for `cross-spawn` (non-breaking). `effect` comes from Prisma: track Prisma releases, don't force it.

### M2. Two error systems; some auth and socket errors skip the catalogue and translation
- **Where:** `src/shared/utils/errors.util.ts` (legacy `AppError`, `BadRequestError`, `UnauthorizedError`, `ForbiddenError`, `ConflictError`) next to `DomainError` (`core/errors`, 53 files). Legacy throws:
  - `modules/auth/auth.service.ts:194, 220, 287, 300, 306, 388, 470, 492, 600, 683, 694, 804, 919`
  - `modules/chat/chat.gateway.ts:110, 382, 435, 490`
  - `common/pagination/cursor.ts:26`, `modules/admin/system.service.ts:328`, `common/pipes/zod-validation.pipe.ts:20`
- **Problem:** these use inline English messages. Codes such as `INVALID_CREDENTIALS` and `INVALID_TOKEN` are not in `core/errors/codes.ts`, so they skip the i18n catalogue (te/hi users get English on sign-in failures) and the "one error type" rule in `context/architecture.md`.
- **Fix:** add the missing codes to `codes.ts` with the **same status and code**, so the contract in `docs/ERRORS.md`, `lib/api/errors.ts` and mobile is unchanged. Switch the throw sites to `DomainError`. Once nothing else uses them, delete the legacy subclasses. Keep `ValidationError` if it carries field details the filter needs. Test: sign-in failure returns the same `code`/status, with a translated message for `Accept-Language: hi`.

### M3. Outbox poison rows are dropped silently
- **Where:** `src/core/events/outbox.relay.ts:29-31` (already marked as a `shortcut:`).
- **Problem:** relay failures are counted in memory. A row that fails 5 times is skipped until the process restarts, then retried again. Nothing alerts on it or shows it to staff, so a stuck notification or credit refund job is invisible.
- **Fix:** add `attempts` and `last_error` columns to `outbox_events` (reversible migration). Skip rows above the limit in the claim query, count them in a metric, and list them in the admin System → Errors panel that already exists. Add a test that a failing handler parks the row after N attempts.

### M4. Guards and session logic have no unit tests, and coverage isn't measured
- **Where:** `common/guards/access.guard.ts`, `rate-limit.guard.ts`, `core/session/session.service.ts`. `jest.config.js` has no coverage settings.
- **Problem:** the most security-critical decision code is covered only indirectly by e2e suites, which also aren't running (C1). The route inventory test in `test/admin-platform.e2e.test.ts` is good, and it should stay.
- **Fix:** add a table-driven unit test for `AccessGuard` (status × MFA × account type × verified company × permission) and for session revocation (version bump, 60 s tombstone). Turn on `--coverage` in CI with a floor on `src/common/**` and `src/core/session/**` only, not the whole repo.

### M5. Seven service files are over 1,000 lines
- **Where:** `admin.service.ts` (1,529), `chat.service.ts` (1,432; two functions over the complexity limit, H1 warnings), `billing.service.ts` (1,406), `talent.service.ts` (1,370), `applications.service.ts` (1,211), `listings.service.ts` (1,129), `auth.service.ts` (1,029).
- **Problem:** harder to review and test, and a merge-conflict hotspot. It isn't hurting correctness today.
- **Fix:** split along seams that already exist, not a new layer: `admin.service` → staff team/roles, audit/metrics, user moderation; `chat.service` → move the two complex functions (line 674, line 829) into smaller private steps. Do it one file per PR with no behaviour change, and only for files you're about to change anyway. **No repository layer:** Prisma already is the data layer, and adding a pass-through repository on top would be pure churn.

## Low

### L1. Controllers reach into the data layer
`modules/billing/billing.controller.ts:44` imports `runInTransaction`, and `modules/feed/feed.controller.ts:29` injects `PrismaService`. Move that work into the matching service so "controllers are thin" holds.

### L2. Config read outside the validated env
`process.env.NODE_ENV` in `common/guards/trusted-origin.guard.ts:45`, `config/cors.config.ts:34,54` and `common/filters/all-exceptions.filter.ts:235,262`; `JWT_ISSUER`/`JWT_AUDIENCE` in `shared/utils/auth-token.util.ts:16-17`; `API_VERSION` in `config/api.config.ts:2`. Values that aren't validated can drift from `envConfig` (for example, a typo in `JWT_AUDIENCE` silently falls back). Read them through `envConfig`.

### L3. TypeScript config leftovers
`tsconfig.json`: `noImplicitReturns: false`, `moduleResolution: "node"` (deprecated; that's why `ignoreDeprecations: "6.0"` is set) and a dead `@infra/*` path (0 users). Remove the alias. Turn on `noImplicitReturns` if it type-checks cleanly. Moving to `node16` module resolution is a separate change.

### L4. Fake checkout controller is registered in every environment
`modules/billing/billing.controller.ts:274`: the comment says "Never mounted in production", but it *is* mounted, and `assertAvailable()` refuses at runtime. Env validation also refuses fake payments in production, so this is defence in depth, not a hole. Either register it conditionally or fix the comment.

### L5. Concurrent duplicate webhooks
`modules/billing/billing.service.ts:660-679`: two simultaneous deliveries of the same unprocessed event both run `process()`. This is safe because fulfilment and refunds are conditional updates. Add an e2e test that fires the same signed event twice in parallel and asserts one credit grant, so the property stays tested.

### L6. Docs drift
`context/folder-structure.md` lists `ci-backend.yml` and is missing the `handles`, `e2ee`, `invitations`, `matching`, `profiles` and `support` modules. `docs/BACKEND_ARCHITECTURE.md:839-841` describes a deploy and CI that don't exist (H2, C1). Fix each as part of the related change.

## Checked, no findings

So these areas don't get re-audited or "improved" for nothing:

- **Injection:** no `$queryRawUnsafe` or `$executeRawUnsafe`. Raw SQL uses tagged templates. `ffprobe` runs via `execFile` with an argument array.
- **AuthN:** HS256 pinned on both sign and verify, issuer and audience checked, `kid` rotation with the previous secret. The session snapshot is checked on every request, and `sessionVersion` revokes. Refresh tokens are opaque, hashed and rotated, and reuse revokes the whole family. Argon2id with lockout.
- **AuthZ / IDOR:** every member lookup checked is scoped by owner, company or membership (media `ownedPending` and `get`, invitations, listings `loadOwned`, applications). Admin routes use `@Roles` plus permissions. A route-inventory e2e test asserts auth, rate-limit and origin metadata on every route.
- **CSRF / CORS / headers:** origin gate on cookie-bearing mutations (184 routes). Strict CORS allow-list. Helmet with CSP `default-src 'none'`, HSTS in production, frame deny. BFF client IP is HMAC-signed with a skew window and a constant-time compare.
- **Rate limiting:** a named policy on every auth route (sign-in burst + sustained, OTP, reset, MFA, token redeem), plus per-member limits.
- **Webhooks:** raw-body HMAC with `timingSafeEqual`, event-id dedupe table, failed events re-processable.
- **Uploads:** MIME and size policy per kind, magic-byte sniff, sharp re-encode strips EXIF, video probed with ffprobe (fails closed in staging and production). Private buckets for KYC documents, short-lived signed URLs.
- **Secrets / config:** env validated at boot. Production refuses placeholder secrets, non-HTTPS URLs, console OTP, fake payments, memory storage, and exposed stack traces. `METRICS_TOKEN` is required in production and compared in constant time.
- **Logging:** key-based PII and secret redaction at any depth, request IDs from the edge to the logs, `X-Request-Id` on responses.
- **Validation:** Zod on every body, query and param (`ZBody`, `ZQuery`, `ZParam`). The one raw `@Param` (fake checkout `outcome`) is checked by hand.
- **Errors:** one global filter, stable codes, Prisma constraint names mapped to codes, internal messages hidden in production.
- **Database:** every list endpoint checked uses `take: limit + 1` cursor pagination. Unbounded `findMany` calls are only on small reference tables or per-member sets. The loops checked are batch jobs with conditional per-row updates (intentional). Transactions retry serialization errors with backoff. The pool sets `max`, `statement_timeout` and connect/idle timeouts.
- **Reliability:** `/livez` and `/readyz` are separate. Readiness tolerates a cache-Redis outage. Graceful shutdown orders API and worker. Server timeouts are above load-balancer idle. Outbox uses `FOR UPDATE SKIP LOCKED`. Every queue has attempts with exponential backoff, and the worker refuses to boot with a job that has no handler. Outbound HTTP has a 10 s timeout and no redirects.
- **API:** `/api/v1` versioning, idempotency keys on money routes (`Idempotent-Replayed` header), OpenAPI generated from route metadata.
- **TypeScript:** `strict` on. 3 explicit `any`, one a documented provider-JSON exception.
