---
last_updated: 2026-12-20
status: stable
---
# Folder structure

Monorepo-by-folders (no workspace tool): web app at the root (sources under `src/`), API in `nestjs-backend/`, mobile app in `my-expo-app/`. Each has its own `package.json` and `node_modules`.

```
True-Casting/
├─ src/
│  ├─ app/                      Next.js 16 App Router (web)
│  │  ├─ layout-less root: no src/app/layout.tsx; each route group owns its <html>
│  │  ├─ (landing)/             Public marketing site (own layout, static/ISR) + opengraph-image per page, colocated components/, content/, utils/
│  │  │  └─ l/[slug]/           Public share page of a live listing
│  │  ├─ (app)/                 Signed-in + auth surfaces (layout is force-dynamic for CSP nonce) + components/
│  │  │  ├─ auth/               sign-in, signup, forgot/reset password, verify-email, staff/{page,mfa-setup,accept}, colocated components/ & utils/
│  │  │  ├─ (talent)/home/      Talent area (/home): home feeds, opportunities, applications, chat, listing/[id], onboarding, profile, settings, support, colocated components/ & utils/
│  │  │  ├─ (company)/company/  Company portal: listings, applicants, talent search, shortlists, chat, wallet, notifications, settings, onboarding, colocated components/ & utils/
│  │  │  └─ (admin)/admin/      Admin panel: users, verifications, listings, reports, payments, pricing, analytics, team, account, system, colocated components/, hooks/ & utils/
│  │  ├─ api/auth/[...path]     BFF proxy to API auth routes
│  │  ├─ api/v1/[...path]       BFF proxy to API v1 routes
│  │  ├─ api/health             Web health check
│  │  ├─ .well-known/           apple-app-site-association, assetlinks.json (app links)
│  │  ├─ globals.css            Tailwind 4 entry: @source paths + imports of src/styles/*
│  │  └─ global-error.tsx, global-not-found.tsx, manifest.ts, robots.ts, sitemap.ts
│  ├─ components/               Used by 2+ surfaces only
│  │  ├─ ui/                    Design-system primitives (button, dialog, select, table, tabs, icons/, ...)
│  │  ├─ layout/                App shell (sidebar, header, mobile drawer, settings-layout); nav in shell-config.tsx
│  │  └─ common/                Cross-surface composites (auth/, chat/, cookie-consent/, onboarding/, support/, toast/, account screens, listing view, skeletons, ...)
│  ├─ services/                 Per-domain API modules + TanStack Query hooks (account, admin, applications, auth, billing, catalog, chat, company, invitations, listings, notifications, platform, safety, support, system-ops, talent, talent-me)
│  ├─ providers/                Root providers, theme, motion, cookie consent, web-vitals, realtime, offline, responsive layout
│  ├─ hooks/                    Shared hooks (use-debounce, use-draft-save, use-navigation-progress, use-offline-detection, use-theme-transition, use-url-state)
│  ├─ store/                    Zustand stores (toast-store.ts)
│  ├─ lib/                      Web logic (no JSX except a few helpers)
│  │  ├─ api/                   Typed API client, ApiError map, query keys, shared hooks, response types
│  │  ├─ auth/                  routes.ts (route constants), session-scope.ts
│  │  ├─ e2ee/                  MLS end-to-end encryption engine + self-test (plain node)
│  │  ├─ server/                BFF proxy, origin check + IP signing (bff-security), public API reads, public-profile
│  │  ├─ realtime/ upload/      Socket.io client; direct-to-storage uploader
│  │  ├─ seo/ toast/ validation/ Metadata generator, toast utilities, identity validation
│  │  └─ auth-context.tsx, bff-api-client.ts, format.ts, media.ts, password-strength.ts, root-layout.ts, site-config.ts, ...
│  ├─ config/                   project.ts (brand identity, colors, domains), features.ts (NEXT_PUBLIC_FEATURE_* flags), page-bottom-padding.ts
│  ├─ types/                    Shared web types
│  └─ proxy.ts                  Next 16 proxy: admin host routing, CSP nonce, security headers, noindex
├─ packages/ui-tokens/          Compact density CSS tokens (tokens.css)
├─ packages/validation/         Import-free field rules + form hook factory shared by web and mobile (@truecasting/validation)
├─ e2e/, playwright.config.ts   Playwright smoke suite (public pages, signed-out redirects, headers)
├─ test/, jest.setup.dom.ts     Jest helpers for the jsdom component-test project
├─ next.config.ts               Next config
├─ public/                      Static assets, brand marks, images, llms.txt/ai.txt/humans.txt
├─ scripts/                     sync-project-config.mjs (copies src/config/project.ts into the API), check-anti-slop.mjs, bundle-budget.mjs
├─ nixpacks.toml, vercel.json   Web deployment configs
├─ docs/                        Human docs: API.md, ERRORS.md, REALTIME.md, WEB.md, PROJECT_SPEC.md, adr/, plans/, runbooks/ (incl. production postgresql.conf), postman/
├─ figma-designs/               Figma exports (design reference)
├─ context/                     THIS folder: AI context system
│
├─ nestjs-backend/              The only API (NestJS 12 + Fastify 5 + Prisma 7)
│  ├─ prisma/                   schema.prisma + migrations/ (raw-SQL for partial/GIN/trigram indexes, CHECKs, triggers)
│  ├─ prisma.config.ts
│  ├─ src/
│  │  ├─ main.ts, worker.ts     Entrypoints (api / worker process)
│  │  ├─ app.module.ts          Global guards/filter/interceptor; import new modules HERE ONLY
│  │  ├─ worker.module.ts       BullMQ workers, schedulers, outbox relay, worker health/metrics server
│  │  ├─ processors.module.ts   Registers job processors
│  │  ├─ bootstrap/             http-app.ts Fastify factory (shared with e2e harness)
│  │  ├─ config/                env.validation.ts (validated env), project.ts (synced copy)
│  │  ├─ core/                  errors, crypto, prisma, redis, cache, rate-limit, queue+outbox, storage, adapters, i18n, session, audit, realtime, idempotency, openapi, observability, events, text
│  │  ├─ common/                decorators, guards, auth/permissions, dto, filters, http, pagination, pipes
│  │  ├─ modules/<domain>/      accounts, admin, applications, auth, billing, blocks, catalog, chat, company, content, credits, e2ee, email, feed, handles, health, invitations, listings, matching, media, members, notifications, platform, profiles, reports, safety, support, talent, talent-search, verification
│  │  ├─ integrations/          Provider adapters: email-resend, identity-local, kyc-manual, noop-channels, otp-console, payments-disabled, payments-fake, storage-b2, storage-memory
│  │  ├─ shared/                emails (React Email templates), integrations, lib, utils
│  │  └─ scripts/               seed-admin, seed-reference, seed-demo, generate-openapi, reference-data
│  └─ test/                     e2e suites + harness (embedded/real Postgres + Redis)
│
├─ my-expo-app/                 Expo (React Native) app for talent and companies
│  ├─ src/
│  │  ├─ app/                   expo-router thin route wrappers: (public), (system), (talent) tabs, company/(tabs), onboarding/{talent,company}, apply, application, chat, listing, l/[slug], settings, support, notifications, c/[handle], u/[handle]
│  │  ├─ features/              12 domain slices (auth, system, listings, applications, chat, talent-profile, onboarding, settings, support, notifications, profiles, company) with screens/, components/, hooks/, services/, utils/, index.ts
│  │  ├─ components/            ui/ (presentational), layout/ (chrome & frames), common/ (shared domain composites), icons.ts
│  │  └─ api, auth, navigation, e2ee, realtime, upload, i18n (te/hi), lib, hooks, store, theme, config, assets, __tests__
│  ├─ assets/                   app icons and splash referenced by app.config.ts
│  ├─ e2e/, android/            Maestro E2E flows; generated native project (gitignored)
│  └─ app.config.ts, eas.json   Expo + EAS build config
│
└─ .github/workflows/
   ├─ ci-web.yml                    Web lint, format, slop, project sync, tests, build and bundle budget
   └─ ci-backend.yml                API lint, format, typecheck, unit coverage, e2e, Prisma drift, build, OpenAPI and dependency audit
```

Notes
- Generated/ignored: `.next/`, `node_modules/`, `nestjs-backend/dist/`, `*.tsbuildinfo`.
- Large binaries at repo root (`True Casting.pdf`, `True_Casting_Project_Document_v1.0.pdf`) are the product documents; do not read them wholesale.
