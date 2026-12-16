# Backend standards

- Controllers own transport, Zod parsing, route metadata, and response envelopes.
  Services own business logic, Prisma operations, and transactions. Parse request
  bodies, query parameters, and path parameters at the HTTP boundary. Apply the
  equivalent validation before accepting socket events.
- Throw `DomainError` for expected failures and register stable status and code
  pairs in `src/core/errors/codes.ts`. Keep client-facing copies in English,
  Telugu, and Hindi. Preserve the error envelope and validation field details.
  Keep credentials, personal data, and provider diagnostics out of error details.
- Scope reads and writes to the signed-in member, company membership, or explicit
  staff permission. Use conditional updates for state transitions that can race.
  Audit staff mutations, and preserve append-only ledger and audit rows.
- Use deterministic keyset ordering with a tiebreaker and read `limit + 1` rows
  for paginated endpoints. Validate decoded cursor values before query use.
- Commit state changes and outbox events together. Use deterministic job IDs and
  make each handler idempotent. The relay parks events that fail five delivery
  attempts and records a staff-visible incident. BullMQ handles retries after
  successful enqueue.
- Reuse named rate-limit policies with the appropriate IP, identifier, or
  member key. Keep retry headers and fail-closed behavior for sensitive routes.
- Add forward Prisma migrations and document how to reverse them on a disposable
  database. Keep applied migrations immutable and production releases compatible
  with the previous application during rollout. Follow the
  [deployment runbook](../docs/runbooks/deploy.md).
- Tests cover permission decisions, session revocation, state transitions,
  payment idempotency, and endpoint behavior with real PostgreSQL and Redis.
  Backend CI runs lint, format, typecheck, unit coverage floors for
  `src/common/**` and `src/core/session/**`, end-to-end tests, schema drift,
  build, and OpenAPI generation. The runtime dependency audit gates critical
  advisories, and OSV reports additional findings.
