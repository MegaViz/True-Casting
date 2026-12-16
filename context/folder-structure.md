---
last_updated: 2026-12-07
status: stable
---
# Folder structure

Monorepo-by-folders (no workspace tool): web app at the root, API in `nestjs-backend/`, mobile app in `my-expo-app/`. Each has its own `package.json` and `node_modules`.

```
True-Casting/
├─ app/                         Next.js 16 App Router (web)
│  ├─ layout-less root: no app/layout.tsx; each route group owns its <html>
│  ├─ (landing)/                Public marketing site (own layout, static/ISR) + opengraph-image per page
│  │  └─ l/[slug]/              Public share page of a live listing
│  ├─ (app)/                    Signed-in + auth surfaces (layout is force-dynamic for CSP nonce)
│  │  ├─ auth/                  sign-in, signup, forgot/reset password, verify-email, staff/{page,mfa-setup,accept}
│  │  ├─ (talent)/home/         Talent area (/home): home feeds, opportunities, applications, chat, listing/[id], onboarding, profile, settings, support
│  │  ├─ (company)/company/     Company portal: listings, applicants, talent search, shortlists, chat, wallet, notifications, settings, onboarding
│  │  └─ (admin)/admin/         Admin panel: users, verifications, listings, reports, payments, pricing, analytics, team, account
│  ├─ api/auth/[...path]        BFF proxy to API auth routes
│  ├─ api/v1/[...path]          BFF proxy to API v1 routes
│  ├─ api/health                Web health check
│  ├─ .well-known/              apple-app-site-association, assetlinks.json (app links)
│  ├─ globals.css               Tailwind 4 entry + design tokens (@theme inline)
│  └─ global-error.tsx, global-not-found.tsx, manifest.ts, robots.ts, sitemap.ts
├─ components/                  React components
│  ├─ ui/                       Design-system primitives (button, dialog, select, table, tabs, ...)
│  ├─ layout/                   App shell (sidebar, header, mobile drawer); nav in shell-config.tsx
│  ├─ shared/                   Cross-surface pieces (listing view, report dialog, account settings, notifications view)
│  ├─ admin/ company/ talent/   Surface-specific components (company/chat = chat workspace)
│  ├─ landing/                  Marketing sections, navbar, footer, media provider
│  ├─ auth/ features/auth/      Auth layout, OTP input, password input/strength
│  ├─ providers/ realtime/      Theme, cookie consent, root providers; Socket.io provider
│  ├─ toast/ seo/ faq/          Toasts, JSON-LD/breadcrumbs, FAQ
│  └─ cookie-consent-banner.tsx, cookie-preferences-dialog.tsx
├─ lib/                         Web logic (no JSX except a few providers)
│  ├─ api/                      Typed API client, ApiError map, query keys, per-domain hooks, response types
│  ├─ auth/                     routes.ts (route constants), phone-otp.ts
│  ├─ server/                   BFF proxy, origin check + IP signing (bff-security), public API reads
│  ├─ realtime/ upload/         Socket.io client; direct-to-storage uploader
│  ├─ landing/ seo/ shared/     Landing media helpers, OG images, hooks/stores/toast/utils
│  ├─ validation/ moderation/   Identity validation; offensive-term helpers
│  └─ auth-context.tsx, bff-api-client.ts, permissions.ts, phone.ts, format.ts, media.ts, root-layout.ts, site-config.ts
├─ config/                      project.ts (brand identity, colors, domains), features.ts (NEXT_PUBLIC_FEATURE_* flags)
├─ packages/ui-tokens/          Compact density CSS tokens (tokens.css)
├─ packages/validation/         Import-free field rules + form hook factory shared by web and mobile (@truecasting/validation)
├─ proxy.ts                     Next 16 proxy: admin host routing, CSP nonce, security headers, noindex
├─ e2e/, playwright.config.ts   Playwright smoke suite (public pages, signed-out redirects, headers)
├─ test/, jest.setup.dom.ts     Jest helpers for the jsdom component-test project
├─ next.config.ts               Next config
├─ public/                      Static assets, brand marks, images, llms.txt/ai.txt/humans.txt
├─ seed/demo/                   Marketing FAQ/content seed data used by the web app
├─ scripts/                     sync-project-config.mjs (copies config/project.ts into the API)
├─ types/                       Shared web types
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
│  ├─ app/                      expo-router routes: (public), (system), (talent) tabs, company/(tabs), onboarding/{talent,company}, apply, application, chat, listing, l/[slug], settings, notifications
│  ├─ src/                      api, auth, components, config, features, i18n (te/hi), lib, navigation, realtime, state, theme, upload
│  ├─ e2e/, android/            E2E tests; native project
│  └─ app.config.ts, eas.json   Expo + EAS build config
│
└─ .github/workflows/
   ├─ ci-web.yml                    Web lint, format, slop, project sync, tests, build and bundle budget
   └─ ci-backend.yml                API lint, format, typecheck, unit coverage, e2e, Prisma drift, build, OpenAPI and dependency audit
```

Notes
- Working tree note (2026-11-28): the `app/(app)/` wrapper and `app/(landing)/page.tsx` are new and uncommitted; old paths `app/(admin|company|talent)/` are deleted in the working tree.
- Generated/ignored: `.next/`, `node_modules/`, `nestjs-backend/dist/`, `*.tsbuildinfo`.
- Large binaries at repo root (`True Casting.pdf`, `True_Casting_Project_Document_v1.0.pdf`) are the product documents; do not read them wholesale.
