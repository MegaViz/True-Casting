# Context router

> **Rule:** Agents should only open the specific feature file(s) relevant to the current task — do not read the entire `/context` folder on every task. Pick 1-3 files from the tables below.

Frontmatter (`last_updated`, `status`) on every file tells you whether to trust it. If a file disagrees with the code, the code wins: fix the file as part of your task.

## Core files

| File | Purpose |
| --- | --- |
| [folder-structure.md](folder-structure.md) | Real directory tree with a one-line note per top-level folder. Read to find where code lives. |
| [tech-stack.md](tech-stack.md) | Every language, framework, library and service with version and purpose. |
| [architecture.md](architecture.md) | Process roles, request lifecycle, guards, jobs, realtime, auth, media, money rules. |
| [schema.md](schema.md) | Every Prisma model/enum, key fields, relations, which feature uses it. |
| [api-routes.md](api-routes.md) | Every existing HTTP endpoint (method, path, auth, feature). Check before adding one. |
| [guardrails.md](guardrails.md) | Commands never to run unprompted, do-not-touch zones, cost-sensitive operations. |
| [setup.md](setup.md) | Commands that are safe to run: install, dev, test, lint, build, dev migrate, seed. |
| [design.md](design.md) | "Spotlight" design system: colors, type, spacing, components, theming. |
| [code-quality.md](code-quality.md) | Naming, patterns, lint rules, commit format, testing expectations. |

## Features (`/context/features/`)

| Feature | Description | File | Status |
| --- | --- | --- | --- |
| Auth & sessions | Phone OTP, email/password, staff MFA, refresh rotation, sessions | [features/auth-and-sessions.md](features/auth-and-sessions.md) | stable |
| Accounts & onboarding | `/me`, onboarding steps, devices, consents, export, deletion | [features/accounts-and-onboarding.md](features/accounts-and-onboarding.md) | stable |
| Talent profile | Basic/creator/casting profile, social, media slots, rates | [features/talent-profile.md](features/talent-profile.md) | stable |
| Company profile & teams | Company details, work email, wallet bootstrap, seats, invites and activity | [features/company-profile.md](features/company-profile.md) | stable |
| Verification & KYC | Talent KYC, guardian consent, company business proof, admin review | [features/verification-and-kyc.md](features/verification-and-kyc.md) | stable |
| Media & uploads | Presigned/multipart B2 uploads, processing, visibility | [features/media-uploads.md](features/media-uploads.md) | stable |
| Listings | Brand collab and casting-call listings, roles, review, featured | [features/listings.md](features/listings.md) | stable |
| Feed & search | Talent feeds, listing detail, company talent search, shortlists | [features/feed-and-search.md](features/feed-and-search.md) | stable |
| Applications & negotiation | Apply, pipeline, negotiation, audition video, timeline | [features/applications-and-negotiation.md](features/applications-and-negotiation.md) | stable |
| Chat | Paid unlock, masked text chat, agreed terms, refund window | [features/chat.md](features/chat.md) | stable |
| Credits & billing | Wallet ledger, packs, plans, GST invoices, featured purchase | [features/credits-and-billing.md](features/credits-and-billing.md) | stable |
| Notifications | In-app/socket/email notifications, preferences | [features/notifications.md](features/notifications.md) | stable |
| Safety, moderation & support | Reports, blocks, offensive terms, suspensions, support chat and appeals | [features/safety-and-moderation.md](features/safety-and-moderation.md) | stable |
| Admin panel | Staff roles/permissions, users, reviews, analytics, queues, audit | [features/admin-panel.md](features/admin-panel.md) | stable |
| Catalog & config | Reference data, pricing settings, rate benchmarks, banners, app config | [features/catalog-and-config.md](features/catalog-and-config.md) | stable |
| Realtime & jobs | Socket.io `/chat`, BullMQ queues/schedules, outbox | [features/realtime-and-jobs.md](features/realtime-and-jobs.md) | stable |
| Public profiles | `/@handle` and `/c/handle` pages, handle rules, changes and redirects | [features/public-profiles.md](features/public-profiles.md) | stable |
| Marketing site | Public landing pages, share pages, SEO, contact form | [features/marketing-site.md](features/marketing-site.md) | stable |
| Web app shell | Next.js BFF, proxy.ts, talent/company/admin surfaces, API client | [features/web-app-shell.md](features/web-app-shell.md) | stable |
| Mobile app | Expo React Native app for talent and companies | [features/mobile-app.md](features/mobile-app.md) | stable |
| Forms & errors | Shared live validation, required-field marks, plain-language errors (web, mobile, API) | [features/forms-and-errors.md](features/forms-and-errors.md) | stable |

## Other human docs (not part of `/context`)

`README.md`, `SECURITY.md`, `nestjs-backend/README.md`, `my-expo-app/README.md`, `my-expo-app/e2e/README.md`, `docs/API.md`, `docs/ERRORS.md`, `docs/REALTIME.md`, `docs/adr/`, `docs/runbooks/`, `docs/postman/`. Prefer `/context` for AI task lookup.
