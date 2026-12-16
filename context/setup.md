---
last_updated: 2026-12-07
status: stable
---
# Setup and safe commands

Windows + PowerShell (also works in Git Bash). Node `>=24 <26`. Dangerous commands: [guardrails.md](guardrails.md).

## Install

```powershell
npm ci                         # web (repo root)
cd nestjs-backend; npm ci      # API (postinstall runs prisma generate)
cd ..\my-expo-app; npm ci      # mobile
```

Env: copy `.env.example` to `.env.local` (web) and use `nestjs-backend/.env` (API; see `src/config/env.validation.ts` for the full list; required: `DATABASE_URL`, `REDIS_*`, `JWT_ACCESS_SECRET`, `FRONTEND_URL`, `BACKEND_URL`, `CORS_ALLOWED_ORIGINS`; optional `ADMIN_URL` for staff emails; `RESEND_API_KEY` is required in live production; `FEATURE_MEMBER_MFA` switches on member 2FA enrolment). Never commit real values.

## Run (development)

| What | Command | Port |
| --- | --- | --- |
| Web | `npm run dev` (root) | 3000 |
| API | `cd nestjs-backend; npm run dev` | 5003 |
| Worker | `cd nestjs-backend; npm run worker:dev` (only against a local DB; production runs it inside the api) | 5010 (health/metrics) |
| Mobile | `cd my-expo-app; $env:EXPO_PUBLIC_API_URL="http://<LAN-IP>:5003"; npx expo run:android` | dev build (MMKV needs a native build) |

Locally the web can serve admin on the main host with `ADMIN_ON_MAIN_HOST=true`. Dev OTP: set `OTP_TEST_NUMBERS` + `OTP_TEST_CODE` in the API env and `NEXT_PUBLIC_DEV_OTP_CODE` for the web auto-submit.

## Checks (run before finishing a task)

```powershell
# web (repo root)
npm run type-check; npm run lint; npm run format:check; npm test; npm run build; npm run bundle:budget; npm run check:project
npm run test:e2e   # Playwright smoke suite; starts or reuses the dev server on :3000, uses installed Chrome
# API (nestjs-backend)
npx tsc --noEmit; npm run lint; npm run format:check; npm run test:unit; npm run test:e2e; npm run build
# mobile (my-expo-app)
npm run typecheck; npm run lint; npm test
```

- `npm run format` (web) / `npm run format` (API) apply Biome formatting.
- `npm test` in the API = unit + e2e. `test:e2e` starts embedded PostgreSQL 16 (or uses `E2E_DATABASE_URL`), needs local Redis 6.2 or later (`GETDEL`; `E2E_REDIS_URL`, default `redis://127.0.0.1:6379/15`; the Windows Redis 5 port fails the social-connect tests) and `ffmpeg` on PATH (video tests). Jest runs with `--experimental-vm-modules --runInBand --forceExit`.
- Web jest has two projects: `unit` (`lib/**` and `packages/**` `*.test.ts`, node) and `dom` (`*.test.tsx` beside components, jsdom + React Testing Library).
- Web `test:e2e` (`e2e/*.spec.ts`) covers public pages, the signed-out redirect and auth-page headers only. It never signs in: the dev API's `.env` points at the shared remote dev database. Sign-in flows need a local database first.
- Web CI: `.github/workflows/ci-web.yml` (type-check, lint, format:check, check:slop, check:project, unit + dom tests, build, bundle:budget). The e2e suite is not in CI yet.
- Backend CI runs from `.github/workflows/ci-backend.yml`. The unit coverage gate runs with `npm run test:unit -- --coverage --runInBand`. Verify Prisma drift against a disposable migrated database with: `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code`.

## Database (dev, local DB only)

```powershell
cd nestjs-backend
npm run db:generate             # prisma generate
npm run db:migrate              # prisma migrate dev  (LOCAL database only; see guardrails)
npm run db:seed:reference       # catalog/reference data
npm run db:seed:demo            # demo content
npm run db:seed                 # seed-admin (creates a super admin)
npm run db:studio               # Prisma Studio
npm run openapi:generate -- openapi.json
```

After any schema change: add a migration, update [schema.md](schema.md), and keep `prisma migrate diff` empty.

## Brand config sync

`config/project.ts` is the source of brand identity; run `npm run sync:project` after editing it and `npm run check:project` to verify the API copy.

## Docs

`docs/API.md` (contract), `docs/ERRORS.md` (codes), `docs/REALTIME.md` (socket events), `docs/runbooks/` (b2-setup, data-retention, rollback).

## Baseline before the auth-security work (2026-11-29)

Before any code of the auth-security plan changed, with WSL Redis 8 on 6390: API unit 360 passed, API e2e 194 passed (see the backend-test notes above). After the work: API unit 375, API e2e 194 + 31 new; web jest 117; mobile jest 58.
