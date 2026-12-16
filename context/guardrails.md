---
last_updated: 2026-12-06
status: stable
---
# Guardrails

What agents must NOT do (or must confirm first). Safe commands live in [setup.md](setup.md).

## Dangerous commands: never run without explicit user confirmation

| Command / action | Why |
| --- | --- |
| `prisma migrate dev` / `npm run db:migrate` / `migrate deploy` / `migrate reset` against the database in `nestjs-backend/.env` | That `.env` points at a **shared remote dev database**; migrations were deliberately never run there. Use embedded Postgres (e2e) or a local DB and ask first. |
| Any `DROP`, `TRUNCATE`, bulk `DELETE`, or raw SQL against a non-local DB | Destroys shared data. |
| Editing an **existing** migration in `prisma/migrations/` | Already-applied migrations must not change. Add a forward migration (expand → migrate → contract; never roll the schema back, see `docs/runbooks/rollback.md`). |
| `npm run db:seed`, `db:seed:demo`, `db:seed:reference` against a non-local DB | Seeds admin/demo/reference rows; `seed-admin` creates a privileged account. |
| `git push --force`, `git reset --hard`, `git clean -fd`, `git checkout -- .` | The working tree has a large uncommitted refactor (`app/(app)/…` move, many deletions). Destructive git commands lose it. |
| Deploys (Vercel, Coolify/Nixpacks, EAS builds/submits) | Production-affecting. |
| Replaying or retrying queue jobs in a real environment (`POST /admin/queues/:queue/jobs/:jobId/retry`), `POST /admin/credits/adjust`, `POST /admin/orders/:id/refund` | Moves money/credits or re-sends notifications. |
| Setting `OTP_PROVIDER`, `PAYMENTS_PROVIDER`, `STORAGE_PROVIDER` or `MAINTENANCE_MODE` for production | Production boot refuses unsafe adapters on purpose; do not work around it. |
| `npm publish`, `npm audit fix --force`, major dependency upgrades | Stack is on bleeding-edge majors (Next 16, NestJS 12, Prisma 7, TS 6); upgrades need a plan. |

## Do-not-touch zones

| Path / area | Rule |
| --- | --- |
| `.env`, `.env.production`, `nestjs-backend/.env*` | Contain real configuration/secrets. Never print, commit, or copy values into docs, logs, or tests. Only `.env.example` is committed. |
| `nestjs-backend/prisma/migrations/*` (existing folders) | Immutable. |
| `nestjs-backend/src/config/project.ts` | **Generated copy** of `config/project.ts`. Edit `config/project.ts`, then run `npm run sync:project`; `npm run check:project` must pass. |
| `nestjs-backend/dist/`, `.next/`, `node_modules/`, `*.tsbuildinfo`, `my-expo-app/android/` build output | Generated. |
| Auth core (`modules/auth`, `core/session`, `core/crypto`, guards in `common/guards`) | Do not weaken: token hashing, refresh rotation + reuse detection, per-request session check, lockout, anti-enumeration responses. Changes are reviewed additions, not rewrites. |
| `credit_ledger`, `audit_logs`, `application_events` | Append-only by design; never add update/delete paths. |
| `invoice_sequences` / `Invoice` numbering | Gap-free; never renumber or delete invoices (issue a credit note instead). |
| `AGENTS.md` block between `<!-- BEGIN:nextjs-agent-rules -->` and `<!-- END:nextjs-agent-rules -->` | Written and re-added by `next dev`; keep it. |
| `figma-designs/`, `True Casting.pdf`, `True_Casting_Project_Document_v1.0.pdf` | Source design/product documents. Read-only; the 32 MB PDF should not be read whole. |
| `public/llms.txt`, `llms-full.txt`, `ai.txt`, `humans.txt`, marketing copy | No invented testimonials, logos or usage numbers. |
| Existing client behavior vs Figma | Match `figma-designs/` exactly; do not add screens, options or flows Figma does not show. Keep "True Casting" (not the Figma's stray "HypeKyte"). Approved exception: company onboarding (designation, GSTIN, work-email confirmation optional). |

## Sensitive data

- Never store tokens or personal data in `localStorage` / `sessionStorage` (web) or AsyncStorage (mobile uses `expo-secure-store`).
- KYC and verification documents are private-bucket media; never expose them via public URLs, logs, or fixtures. Only admin routes with `documents.view` may view them.
- Do not log OTPs, tokens, or full phone numbers. Chat originals are encrypted; the API only returns masked bodies to participants.
- Never send repository or user data to outside services (analytics, paste sites, external LLM APIs) without asking.

## Rate limits and cost-sensitive operations

| Area | Constraint |
| --- | --- |
| Phone OTP | `otpRequestPhone`: 1 per 30 s, 5/hour, 10/day per phone; `otpRequestIp` 20/hour; fail-closed. Each real SMS costs money (no SMS adapter is wired yet; the `console` adapter prints codes in dev only). Do not loop OTP requests in scripts. |
| Email (Resend) | Every `email.send` is a billable send; `FEATURE_EMAIL_NOTIFICATIONS` is on by default. Do not trigger bulk notification/digest jobs against real recipients. |
| Backblaze B2 | Presigned uploads write to a real bucket when `STORAGE_PROVIDER=b2`; use `memory` locally. Orphan/purge jobs delete objects. |
| Payments | Real gateway is not integrated; `disabled` in production, `fake` in dev. Do not point `PAYMENTS_PROVIDER` at anything else without a contract (ADR 0006). |
| Global API limits | 300 req/min/IP (1,200 for bearer IP), 600 req/min/member; sign-in 10 / 15 min per IP+identifier. Load tests must target a local stack only. |
| E2E tests | Need Redis db 15 (`E2E_REDIS_URL`, default `redis://127.0.0.1:6379/15`) which they flush; do not point it at a Redis holding real data. |
| Worker schedules | Run in Asia/Kolkata; starting a worker against a shared DB runs retention/purge/deletion jobs (`deletion.execute`, `kyc.retention`, `media.orphans`, `auth.purge`) against that data. Never start a worker against the shared remote DB, and never set `RUN_WORKER_IN_API=true` (or run `npm run start:prod`) locally while `.env` points at it: the api then runs the worker too. |
