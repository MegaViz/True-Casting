---
last_updated: 2026-12-20
status: stable
---
# Tech stack

Versions are from `package.json` files (root, `nestjs-backend/`, `my-expo-app/`). Node `>=24 <26` everywhere.

## Web (`/package.json`)

| Tech | Version | Purpose |
| --- | --- | --- |
| Next.js (App Router) | 16.4.6 | Web framework; `src/proxy.ts` replaces middleware |
| React / React DOM | 19.3.1 | UI; React Compiler enabled via `babel-plugin-react-compiler` |
| TypeScript | 6.0.3 | Strict typing |
| Tailwind CSS (+ `@tailwindcss/postcss`) | ^4.3.1 | Styling; tokens in `src/styles/theme.css` `@theme inline` |
| Radix UI (dialog, dropdown, label, popover, select, slot, switch, toast, tooltip) | ^1.x–2.x | Accessible primitives under `src/components/ui` |
| class-variance-authority, clsx, tailwind-merge | ^0.7 / ^2 / 3.7 | Variant + class composition |
| TanStack Query / Table | 5.108.4 / 8.21.3 | Server state, data tables |
| react-hook-form + @hookform/resolvers + zod | 7.92 / 7.0.9 / ^4.4 | Forms and validation |
| socket.io-client | 4.8.4 | Realtime (chat, notifications) |
| framer-motion | 14.14 | Animation (landing + UI) |
| next-themes | ^0.4.6 | Light/dark theme |
| zustand | ^5.1 | Small client stores (toast) |
| libphonenumber-js | 1.13.17 | Phone parsing/validation |
| @animateicons/react | 0.13.0 | Primary animated SVG icons (subpath imports via `src/components/ui/icons`) |
| lucide-react | 1.81.0 | Fallback icons (`FolderKanban`, `IdCard`, `Library`, `Settings2`) |
| date-fns | 4.4.0 | Dates |
| qrcode, zxcvbn, nprogress | 1.5.4 / 4.4.2 / 0.2 | MFA QR, password strength, route progress |
| Biome | 2.6.9 | Lint + format (web; no ESLint/Prettier) |
| Jest + ts-jest | 30.5.2 / 29.4.15 | Unit tests (`*.test.ts` beside code) |

## API (`/nestjs-backend/package.json`)

| Tech | Version | Purpose |
| --- | --- | --- |
| NestJS (common/core/platform-fastify/websockets/platform-socket.io) | ^12.6.3 | Framework (modular monolith) |
| Fastify, @fastify/helmet, @fastify/cookie | ^5.12.8 / ^13 / ^11 | HTTP server, headers, cookies |
| Prisma + @prisma/adapter-pg | ^7.10.1 / 7.10.1 | ORM on PostgreSQL 16 via `pg` ^8.23 |
| PostgreSQL | 16 | System of record; extensions (citext, pg_trgm) set up in migrations |
| Redis (ioredis 6.1.0) | 7 | Two instances: cache (LRU, no persistence) and queue (noeviction, AOF) |
| BullMQ | 6.7.10 | Queues + job schedulers (worker) |
| Socket.io + @socket.io/redis-adapter + redis-emitter | 4.8.4 / 8.3.0 / 5.1.0 | Realtime `/chat` namespace across processes |
| argon2 | ^0.45.2 | Password hashing (Argon2id) |
| jsonwebtoken | ^9.0.3 | Access tokens |
| otplib | 13.6.0 | Staff TOTP MFA |
| zod | ^4.4.3 | DTO validation (`ZBody/ZQuery/ZParam`) |
| Resend + React Email (`@react-email/components`, `render`) | ^6.40.1 / ^1.0.12 / ^2.3.1 | Transactional email |
| @aws-sdk/client-s3 + s3-request-presigner | 3.1178.0 | Backblaze B2 (S3 API), presigned/multipart uploads |
| sharp | 0.35.5 | Image processing (ffprobe/ffmpeg used for video probing) |
| pdfkit | 0.21.0 | GST invoice PDFs |
| libphonenumber-js | 1.13.17 | E.164 phone normalization |
| pino, prom-client | 10.4.0 / 15.1.3 | Logs, Prometheus metrics (`/metrics`) |
| Jest + ts-jest, embedded-postgres | ^30 / 16.15.0-beta.19 | Unit + e2e (embedded Postgres 16 locally) |
| Biome | ^2.6.9 | Lint + format |

## Mobile (`/my-expo-app/package.json`)

| Tech | Version | Purpose |
| --- | --- | --- |
| Expo SDK / React Native / React | ~58.1.0 / 0.88.1 / 19.3.0 | App runtime (New Architecture, Hermes) |
| expo-router | ~58.0.33 | File-based routing |
| TanStack Query (+ persist client) | ^5.108.4 | Server state, offline persistence |
| zustand, react-hook-form, zod | ^5.1 / ^7.92 / ^4.6 | State, forms |
| expo-secure-store | ~58.0.3 | Token storage (not AsyncStorage) |
| expo-notifications | ~58.1.10 | Push (flag-gated; backend push adapter is `noop`) |
| socket.io-client | ^4.8.4 | Realtime |
| i18next + react-i18next | ^27.2 / ^18.0 | en / te / hi |
| @shopify/flash-list | ~2.3.2 | Lists |
| Jest (jest-expo) + RNTL, Maestro | ^30 / ~58 | Tests (`e2e/*.yaml` = Maestro flows) |
| ESLint + Prettier | — | Mobile lint/format (differs from web/API Biome) |
| EAS | — | Builds; profiles development / preview / production |

## Services and infrastructure

| Concern | Service | Notes |
| --- | --- | --- |
| Database | PostgreSQL 16 | ICU/C.UTF-8 locale; production tuning in `docs/runbooks/postgresql.conf` |
| Cache / sessions / rate limits / OTP state | Redis 7 (`REDIS_CACHE_URL`) | LRU (`allkeys-lru`), no persistence |
| Queue / idempotency | Redis 7 (`REDIS_QUEUE_URL`) | noeviction + AOF |
| Auth | In-house JWT + refresh rotation; phone OTP; staff TOTP | `OTP_PROVIDER` default `console` (no SMS provider wired yet) |
| Email | Resend (`RESEND_API_KEY`, `EMAIL_FROM_ADDRESS`) | Only email transport |
| Object storage | Backblaze B2 (S3 API); `memory` adapter for dev/tests | `STORAGE_PROVIDER`; Cloudflare CDN planned via `MEDIA_PUBLIC_BASE_URL` |
| Payments | `disabled` (prod default) / `fake` (dev checkout) adapter | No real gateway yet (ADR 0006); webhook route exists |
| KYC / social stats / captcha / push / WhatsApp | `manual` / `manual` / `noop` / `noop` / `noop` | Providers are interfaces with local adapters |
| Web hosting | Vercel (`vercel.json`, region `bom1`) or Nixpacks (Coolify) | |
| API hosting | Node process on a VPS (Hostinger plan in `docs/BACKEND_ARCHITECTURE.md`); worker runs in the api process by default (`RUN_WORKER_IN_API`), or as a second process | |
| CI | GitHub Actions `ci-backend.yml` (backend only) | No web or mobile CI workflow exists |
| Observability | pino logs, Prometheus `/metrics` (token-protected in prod); no Sentry SDK yet | |

Ports: web 3000, API 5003, standalone worker health/metrics 5010, Postgres 5432, Redis cache 6379, Redis queue 6380 (compose, bound to 127.0.0.1).
