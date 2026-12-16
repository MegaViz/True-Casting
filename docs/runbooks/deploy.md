# Deploy the backend on Coolify

The backend is a Nixpacks application with base directory `nestjs-backend`.
The build uses Node 24 and includes development dependencies for Prisma client
generation and compilation. The final build phase prunes them. Run seed and
staff maintenance scripts from a development checkout or build environment.

## Configure the release gate

Configure the proxy health check to use `GET /readyz` and keep runtime
`DATABASE_URL` in Coolify. Do **not** rely on a Coolify pre-deployment
`prisma migrate deploy` hook: Coolify runs it inside the *currently running*
container, which only holds the previous release's migration files. That is
how the QA 08–09 Dec 2026 failures happened (B_021 approve 42P10, B_027 system
health, B_029 missing `outbox_events.attempts`): the migrations were committed
but never reached the database.

The candidate image applies its own migrations: `npm run start:prod` runs
`prisma migrate deploy` before `node dist/main.js`, so the HTTP port never
opens on a schema older than the code. Prisma holds an advisory lock, so two
starting containers cannot apply the same migration twice. If a migration
fails, the new container exits and Coolify keeps the old one running.
[Coolify deployment commands](https://coolify.io/docs/applications/builds/dockerfile#deployment-commands)

1. Build and verify the candidate against a disposable or staging database.
   Use additive migrations that the running image can tolerate.
2. Deploy the candidate. Require `/readyz` to return 200 and confirm the
   worker heartbeat in Admin → System. If it fails to start, read the
   container log for the `prisma migrate deploy` output.

## If a release fails

- If `prisma migrate deploy` fails at startup, keep the running image in
  place. Inspect the migration logs and the Prisma migration history, then
  follow [the rollback runbook](rollback.md) for a forward fix.
- If a migration succeeded and the new application is unhealthy, roll back
  the application. Prisma status treats later migrations as diverged history.
  When redeploying an older image with the startup check, use a rescue image
  built from the previous application code and the current migration history.
  Keep the database schema in place.
- If `outbox_parked_total` increases, open Admin → System → Errors and inspect
  the `OUTBOX_PARKED` entry. The incident identifies the outbox row without
  exposing its payload. Resolving the incident only records acknowledgement.
