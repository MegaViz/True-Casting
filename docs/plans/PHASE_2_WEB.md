# Phase 2: Web Implementation Plan (Landing, Company Portal, Admin Panel)

> **Phase goal:** finish the public website and build the **company web portal** and the **admin panel** (Super Admin and Moderator views) on the existing Next.js app, deployed on Vercel, consuming only the Phase 1 backend.
> **Depends on:** [`PHASE_1_BACKEND.md`](PHASE_1_BACKEND.md) (staging API, OpenAPI, Socket.io contract, seeded data).
> **Repository rules:** [`AI_CONTEXT.md`](../../AI_CONTEXT.md) and [`AGENTS.md`](../../AGENTS.md). Before writing Next.js code, read the relevant guide in `node_modules/next/dist/docs/`: this is Next.js 16, and its APIs differ from older versions (for example `proxy.ts` replaces `middleware.ts`).

---

## Contents

1. [Scope](#1-scope)
2. [Current state of the web app](#2-current-state-of-the-web-app)
3. [Architecture decisions](#3-architecture-decisions)
4. [Target structure](#4-target-structure)
5. [Cross-cutting foundations](#5-cross-cutting-foundations)
6. [Milestone plan overview](#6-milestone-plan-overview)
7. [W0: Foundations](#w0-foundations)
8. [W1: Landing site completion](#w1-landing-site-completion)
9. [W2: Company onboarding, profile and verification](#w2-company-onboarding-profile-and-verification)
10. [W3: Listings management](#w3-listings-management)
11. [W4: Applicants, hiring, talent search and shortlists](#w4-applicants-hiring-talent-search-and-shortlists)
12. [W5: Chat and notifications (real-time)](#w5-chat-and-notifications-real-time)
13. [W6: Wallet, credits and billing](#w6-wallet-credits-and-billing)
14. [W7: Admin panel part 1 (moderation)](#w7-admin-panel-part-1-moderation)
15. [W8: Admin panel part 2 (Super Admin)](#w8-admin-panel-part-2-super-admin)
16. [W9: Quality, security and launch](#w9-quality-security-and-launch)
17. [Testing strategy](#17-testing-strategy)
18. [Environment variables](#18-environment-variables)
19. [Exit criteria](#19-exit-criteria)

---

## 1. Scope

| Surface | Users | What it does |
| --- | --- | --- |
| **Landing site** (`truecasting.in`) | public, talent (to download the app), companies | marketing pages, pricing, safety, guardians, FAQ, legal, contact form, public listing share pages, app download, SEO in en/te/hi |
| **Company web portal** (`truecasting.in/company`) | companies (brands, agencies, production houses, OTT teams, casting directors) | everything the company side of the app does: onboarding and verification, post Brand Collabs and Casting Calls, review applicants, talent search and shortlists, chat, notifications, wallet and billing, settings |
| **Admin panel** (`admin.truecasting.in`) | **Super Admin** (`Admin` role) and **Trust & Safety Moderator** (`Support` role) | dashboard, verifications, listing approvals, reports and flags, users, payments, pricing and plans, banners, catalog, app config, analytics, admin team, audit log, queues |

"Admin panel" and "Super Admin panel" are **one application with role-scoped navigation and permissions** (Super Admin sees everything; Moderator sees moderation sections only). The API enforces the same rules, so hiding a menu item is never the only protection.

Out of scope: talent features on the web (talent use the mobile app; the site sends them to the stores), live integrations (SMS, push, WhatsApp, payments, KYC, social APIs, captcha, product analytics).

---

## 2. Current state of the web app

Already in the repository (keep and build on it):

| Area | Exists |
| --- | --- |
| Framework | Next.js 16 App Router, React 19, TypeScript strict, Tailwind CSS 4, Radix primitives (`components/ui`), TanStack Query, react-hook-form + zod, Biome, Jest |
| Landing | `app/(landing)`: home, about, brand-collabs, casting-calls, companies, talent, guardians, pricing, safety, download, community-guidelines, contact, faq, features, privacy, terms, cookies; OG images; sitemap, robots, JSON-LD; cookie consent |
| Auth | `app/auth`: sign-in, sign-up, forgot/reset password, verify email (email/password kit flows) |
| BFF | `app/api/auth/[...path]` and `app/api/v1/[...path]` proxy to the API (`lib/server/backend-proxy.ts`), first-party refresh cookie, in-memory access token (`lib/bff-api-client.ts`, `lib/auth-context.tsx`) |
| Shell | `app/(dashboard)` with app shell (sidebar, header, bottom dock, mobile drawer), placeholder inbox and profile |
| Security | `proxy.ts` sets CSP and security headers; `vercel.json` headers |
| Brand | "Spotlight" tokens in `app/globals.css`, values from `config/project.ts`, `packages/ui-tokens` |

Gaps to close in this phase: kit email/password sign-up is not the product's login (companies use phone OTP, staff use email + password + TOTP); the BFF fabricates `Origin` and does not sign client IPs (backend gaps G6/G7); `vercel.json` region is `iad1`; contact form endpoint missing (provided by Phase 1); no product pages yet.

---

## 3. Architecture decisions

| Decision | Choice | Reason |
| --- | --- | --- |
| One app or several | **One Next.js app, three route groups** (`(landing)`, `(company)`, `(admin)`) and **host-based routing** in `proxy.ts`: requests to `admin.truecasting.in` are rewritten to `/admin/*`; `/admin` on the main domain returns 404 | one design system and one deploy pipeline; admin gets its own host, so its session cookie is isolated from the company session |
| Data access | Browser → **BFF** (`/api/auth`, `/api/v1`) → API. The BFF keeps the refresh cookie first-party and signs the client IP | existing pattern, required by backend fixes G6/G7 |
| Real-time | Browser → **Socket.io directly to `api.truecasting.in`** with the in-memory access token in the handshake | Vercel Functions cannot hold WebSockets |
| Media upload | Browser → **B2 directly** via presigned (multipart) URLs from the API | media never passes through Vercel or the API |
| Typed API | `openapi-typescript` types + `openapi-fetch` client generated from the Phase 1 `openapi.json`; wrapped by TanStack Query hooks per domain | compile-time contract with the backend; one place to update after API changes |
| Server vs client components | Landing: server components, static/ISR. Portal and admin: authenticated client data via TanStack Query (the access token lives only in browser memory) inside server-rendered shells | matches the existing auth model (no tokens on the server, no tokens in storage) |
| Forms | react-hook-form + zod; reuse the zod rules mirrored from OpenAPI schemas where possible | existing stack |
| Tables | TanStack Table on top of `components/ui/table.tsx` | sorting, column visibility, server pagination |
| Charts | one small chart library (for example Recharts) for admin analytics only, loaded with `next/dynamic` | keep landing bundles small |
| i18n | landing: locale prefixes `/te/...`, `/hi/...` (English at the root) with `hreflang`; company portal: member's `locale` with client dictionaries; admin: English | SEO for Telugu/Hindi landing pages; product UI follows the user's choice |
| Region | Vercel `bom1` (Mumbai) | the API is in India; each BFF call stays in-region |

---

## 4. Target structure

```
app/
├─ (landing)/                    # EXISTING public site (+ [locale] variants, see W1)
│  └─ l/[slug]/page.tsx          # NEW public listing share page (OG image, app deep link)
├─ auth/                         # REWORKED
│  ├─ company/                   # phone → OTP → onboarding redirect
│  └─ staff/                     # email + password → TOTP / email code → invite acceptance
├─ (company)/company/            # NEW company portal (role-guarded layout)
│  ├─ onboarding/                # profile, work email, verification
│  ├─ dashboard/
│  ├─ listings/                  # list, new (3-step), [id] (overview, edit, preview), [id]/applicants
│  ├─ applications/[id]/
│  ├─ talent/                    # search, [id] profile
│  ├─ shortlists/
│  ├─ chat/                      # thread list + [threadId]
│  ├─ notifications/
│  ├─ wallet/                    # balance, ledger, buy, orders, invoices
│  └─ settings/                  # account, language, notifications, sessions, delete account, export
├─ (admin)/admin/                # NEW admin panel (served on admin.truecasting.in)
│  ├─ page.tsx                   # dashboard
│  ├─ verifications/{companies,kyc,minors}/
│  ├─ listings/
│  ├─ reports/
│  ├─ users/
│  ├─ payments/
│  ├─ pricing/
│  ├─ banners/
│  ├─ catalog/
│  ├─ app-config/
│  ├─ analytics/
│  ├─ team/
│  ├─ audit/
│  └─ queues/
├─ api/                          # EXISTING BFF (auth, v1, health) – hardened in W0
lib/
├─ api/                          # NEW generated client + per-domain query hooks
│  ├─ schema.d.ts                # generated from openapi.json (do not edit)
│  ├─ client.ts                  # openapi-fetch instance using the BFF base URL + auth header
│  ├─ keys.ts                    # query-key factory
│  ├─ errors.ts                  # error-code → message/i18n mapping
│  └─ <domain>.ts                # useListings(), useApplicants(), useApprove...()
├─ realtime/                     # socket client, event → cache invalidation map
├─ upload/                       # multipart uploader (progress, retry, resume)
├─ i18n/                         # dictionaries en/te/hi, formatters (₹, dates in IST)
└─ permissions.ts                # EXISTING, extended with admin permissions from the API
components/
├─ company/  admin/              # NEW feature components
└─ ui/                           # EXISTING primitives (+ data-table, stepper, file-upload, media-viewer, status-badge)
```

---

## 5. Cross-cutting foundations

### 5.1 Authentication flows on the web

| User | Flow | Notes |
| --- | --- | --- |
| Company | phone → `POST /api/auth/otp/request` → code → `POST /api/auth/otp/verify` (`accountType=COMPANY`) → onboarding or dashboard | staging uses OTP test numbers; **production phone login stays disabled until an SMS adapter exists** (integration track). Decide before public launch whether companies wait for SMS or get a temporary email-code login **[CONFIRM]** |
| Staff | email + password → `{ mfaRequired, mfaToken }` → TOTP (or email code) → session; first login forces TOTP enrolment (QR code from `otpauth` URI) | admin host only |
| Staff invite | invite email link → `/auth/staff/accept?token=` → set password → enrol TOTP | |
| Session | in-memory access token, refresh via BFF cookie (existing `bff-api-client.ts` refresh lock/broadcast), proactive refresh before expiry | no tokens in `localStorage`/`sessionStorage` (repository rule) |
| Guards | route-group layouts check `useAuth()`: company layout requires `accountType=COMPANY`; admin layout requires `Admin` or `Support`; redirects to the right login | API enforcement is the real control |
| Idle timeout | admin: sign out after 30 min without activity (matches the API's staff idle timeout) | |
| Kit pages | email/password sign-up hidden in production (`EMAIL_SIGNUP_ENABLED=false` on the API); keep forgot/reset password for staff only | |

### 5.2 BFF hardening (backend gaps G6/G7)

- [ ] Stop inventing an `Origin` header. For cookie-bearing mutating requests, **the BFF validates `Origin`** against the site's own origins and rejects otherwise (`403`).
- [ ] Add signed client-IP headers to every proxied request: `X-TC-Client-IP` (from `x-vercel-forwarded-for`), `X-TC-Ts`, `X-TC-Sig = HMAC-SHA256(BFF_SHARED_SECRET, ip|ts)`.
- [ ] Add `X-Client: web` and forward `Accept-Language`, `X-Request-Id`, `Idempotency-Key`.
- [ ] Timeouts: 20 s for API calls; stream responses (existing behaviour for `/api/v1`).
- [ ] Unit tests for header building and origin rejection.

### 5.3 API client, caching and errors

- [ ] Script `npm run api:types` downloads the pinned `openapi.json` (from the Phase 1 CI artifact or staging in development) and generates `lib/api/schema.d.ts`; CI fails if generated types are stale.
- [ ] `lib/api/client.ts`: base URL `/api/v1` (BFF), attaches the in-memory token, retries once after a refresh on `401`, adds `Idempotency-Key` for mutations flagged as idempotent.
- [ ] Query-key factory (`keys.listings.detail(id)`, …) and default options: `staleTime` 30 s for lists, 5 min for catalog, `refetchOnWindowFocus` on for queues and chat.
- [ ] Error handling by `error.code` (never by message): map codes to localised messages and actions (e.g. `INSUFFICIENT_CREDITS` → open buy-credits dialog; `COMPANY_NOT_VERIFIED` → verification banner; `KYC_REQUIRED` → explanatory dialog; `VERSION_CONFLICT` → reload prompt; `RATE_LIMITED` → retry-after toast).
- [ ] Global error boundary per route group + `error.tsx` files (existing pattern).

### 5.4 Real-time client

- [ ] `lib/realtime/socket.ts`: one Socket.io connection per signed-in tab (`transports: ['websocket']`), token from memory, reconnect with backoff, re-auth on token refresh.
- [ ] Event → cache map: `notification.new` → prepend to notifications + toast; `unread.count` → badge; `message.new` → append to thread cache (dedupe by id/`clientMsgId`); `thread.updated`, `application.status`, `media.status` → invalidate the related queries; `session.revoked` → sign out.
- [ ] After reconnect: refetch open thread messages with `after=<lastId>` and unread counts.
- [ ] One active socket across tabs is not required; each tab connects (the API supports it).

### 5.5 Upload component

- [ ] `lib/upload/uploader.ts`: `POST /media/uploads` → single PUT or multipart; 3 parallel parts, per-part progress, retry each part 3 times, resume by re-requesting URLs for missing parts, `complete`, then wait for `media.status` (`READY`/`FAILED`).
- [ ] `components/ui/file-upload.tsx`: drag-and-drop, client-side type/size checks mirroring the API's media policy, progress bar, cancel, error states.
- [ ] Image preview; PDF preview for documents; video player (`<video>` with poster) for reels/auditions.

### 5.6 Design system additions (reuse `components/ui`; no new component library)

- [ ] `data-table` (TanStack Table: server pagination by cursor, sorting, column toggles, row actions, empty/loading/error states).
- [ ] `stepper` (3-step listing form, onboarding).
- [ ] `status-badge` (one mapping for every status enum in PRD §5).
- [ ] `money` / `date` formatters (₹ with Indian digit grouping, IST).
- [ ] `media-viewer` (image gallery, video, PDF in a dialog; signed URL refresh on expiry).
- [ ] `confirm-with-reason` dialog (rejections and moderation actions require a reason).
- [ ] `filters-bar` (URL-synced filters via search params, so views are shareable and back-button safe).

### 5.7 i18n

- [ ] Dictionaries `lib/i18n/{en,te,hi}.json`; keys only in components; plural and number formatting via `Intl`.
- [ ] Fonts: existing Noto Sans Telugu / Devanagari fallbacks; check line heights for Telugu script in buttons and inputs.
- [ ] Landing locale routing per the Next.js 16 internationalization guide (in `node_modules/next/dist/docs/`), with `hreflang` alternates and localized metadata.
- [ ] Translation workflow: English source; Telugu/Hindi supplied and reviewed by the client; missing keys fall back to English and are reported in development.

### 5.8 Security headers and CSP (`proxy.ts`)

- [ ] `connect-src`: self, `wss://api.truecasting.in`, `https://api.truecasting.in`, the B2 S3 endpoint (uploads).
- [ ] `img-src` / `media-src`: self, `https://media.truecasting.in`, B2 presigned host, `data:`, `blob:`.
- [ ] Admin host: `X-Robots-Tag: noindex, nofollow`, stricter CSP (no third-party scripts), `frame-ancestors 'none'`.
- [ ] Keep existing HSTS, nosniff, referrer and permissions policies.

---

## 6. Milestone plan overview

| Milestone | Theme | Backend dependency (Phase 1) | Indicative effort (1 senior frontend dev) |
| --- | --- | --- | --- |
| W0 | Foundations: auth flows, BFF hardening, API client, realtime client, uploader, shells, i18n | M2 | 2 weeks |
| W1 | Landing site completion | M3 (catalog), M5 (public listings), M7 (public pricing), M8 (contact) | 1.5 weeks |
| W2 | Company onboarding, profile, verification | M3, M4 | 1 week |
| W3 | Listings management | M5 | 1.5 weeks |
| W4 | Applicants, hiring, talent search, shortlists | M5 | 2 weeks |
| W5 | Chat and notifications | M6 | 1.5 weeks |
| W6 | Wallet, credits, billing | M7 | 1 week |
| W7 | Admin part 1: dashboard, verifications, listings, reports, users | M4, M5, M8 | 2 weeks |
| W8 | Admin part 2: payments, pricing, banners, catalog, config, analytics, team, audit, queues | M7, M8 | 1.5 weeks |
| W9 | Quality, accessibility, performance, security, launch | all | 1 week |
| | **Total** | | **≈ 15 weeks** for one developer; ≈ 8–9 weeks with two (company portal and admin panel in parallel after W0) |

W0–W2 can start as soon as Phase 1 reaches M3 on staging.

---

## W0: Foundations

- [ ] Read the Next.js 16 docs for routing, proxy, caching, metadata and i18n in `node_modules/next/dist/docs/`; note decisions in `docs/adr/0007-web-architecture.md`.
- [ ] Route groups `(company)` and `(admin)` with layouts, guards, and the existing app shell (sidebar, header, mobile drawer) configured per group (navigation items from a config file, filtered by permissions).
- [ ] Host routing in `proxy.ts`: `admin.` host → `/admin/*`; main host → `/admin` 404; preview deployments use `/admin` directly behind a flag.
- [ ] Auth screens: company phone/OTP, staff password + MFA, TOTP enrolment, staff invite acceptance; hide kit sign-up; keep forgot/reset for staff.
- [ ] `useAuth()` extended with `accountType`, `status`, `onboardingStep`, `companyVerified`, permissions (`GET /admin/me/permissions` for staff).
- [ ] Suspended-account screen (reason, support contact, sign out); maintenance banner from `GET /public/app-config`.
- [ ] BFF hardening (§5.2), API client and query layer (§5.3), realtime client (§5.4), uploader (§5.5), design-system additions (§5.6), i18n infrastructure (§5.7), CSP (§5.8).
- [ ] `vercel.json`: region `bom1`; remove headers duplicated by `proxy.ts` if they conflict.
- [ ] Remove the placeholder dashboard pages (`inbox`, `profile`) once replaced (no dead code).

Done when: a company test number signs in on staging and lands on onboarding; a staff user signs in with TOTP on the admin host; a file uploads to B2 with progress; socket connects and receives a test notification.

---

## W1: Landing site completion

| Page | Work |
| --- | --- |
| Home, features, brand-collabs, casting-calls, talent, companies, guardians, safety, about, community-guidelines, faq | content review against PRD rules (free for talent, 1 credit per chat, 72-hour refund, verified-only casting calls, contact masking, minors via guardians); no invented testimonials, logos or numbers (repository rule) |
| Pricing | data from `GET /public/pricing` (ISR, revalidate 5 min); GST note; "buy on the company portal" CTA |
| Download | store badges + QR codes (links become live in Phase 3); platform detection |
| Contact | wire the form to `POST /api/v1/public/contact`; success/failure states; rate-limit message |
| Public listing `l/[slug]` | server-rendered preview from `GET /public/listings/:slug` (title, company + verified badge, type, city, dates; no budget for anonymous viewers **[CONFIRM]**), dynamic OG image, "Open in app" / store links, `JobPosting`-style JSON-LD only if the client agrees **[CONFIRM]**; 404 for non-live listings |
| Deep-link files | `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` for app links to `l/[slug]` (values filled in Phase 3) |
| Legal | privacy, terms, cookies: keep template, legal review flagged; add DPDP sections (grievance officer, children's data, retention) |
| i18n | Telugu and Hindi versions of all landing pages with `hreflang`; language switcher |
| SEO | sitemap includes locales and live public listings (paged), canonical URLs, metadata per locale |
| Analytics | no third-party analytics; cookie consent stays |
| Performance | Lighthouse ≥ 90 performance, 100 SEO, ≥ 95 accessibility on mobile for home, pricing and a listing page |

Done when: all pages render in three languages, pricing and public listings come from the API, the contact form sends email through the backend.

---

## W2: Company onboarding, profile and verification

Screens (each step saves independently and resumes from `GET /me/onboarding`):

- [ ] **Company profile:** name, representative, designation, work email, category, city, website, logo upload, about, billing address and state (for GST invoices).
- [ ] **Work email verification:** send code, enter code, resend timer, free-mail warning.
- [ ] **Business verification:** GSTIN (client-side format + checksum hint), document upload (multiple), submit; status card (`NOT_SUBMITTED`, `UNDER_REVIEW` with "within 24 hours", `VERIFIED` badge, `REJECTED` with reason and re-upload); "skip for now" with a persistent banner explaining that Casting Calls stay locked.
- [ ] **Dashboard (first version):** verification status, credits balance (sign-up credits after verification), quick actions (post a collab / casting call), recent applicants, unread messages.
- [ ] **Settings:** account names, language, notification preferences, active sessions (sign out a device), delete account (with grace-period messaging), data export request.

Done when: a company can go from first login to verified on staging (admin approval through the API or W7 screens) and sees its free credits.

---

## W3: Listings management

- [ ] **Listings list:** tabs by status (Draft, Under review, Live, Closed/Completed, Rejected), search, type filter, counts; actions per status (edit, submit, close, complete, feature).
- [ ] **Create (3-step form)** per PRD flow 4.4:
  1. *Basics:* type (Collab / Casting; Casting disabled with explanation if unverified), title, description, categories, languages, cities / remote.
  2. *Requirements:* Collab: platforms, niches, follower minimum, gender, age, deliverables. Casting: roles editor (title, gender, age range, child role, pay, openings, audition required + instructions), scene/content disclosure checklist + text.
  3. *Budget and publish:* Collab compensation type (Paid / Barter / Affiliate / Reimbursement) with type-specific fields; Casting pay; apply-by date, shoot dates, location; disclosure preview (ASCI #ad for collabs, scene disclosures, on-set guardian notice for child roles).
- [ ] Autosave each step (`PATCH` with `version`; conflict dialog on `VERSION_CONFLICT`), leave-page guard.
- [ ] **Preview** exactly as talent will see it, then **Submit** → "Under review" state.
- [ ] **Rejected:** reason banner, edit, resubmit.
- [ ] **Live listing overview:** stats (views if available, applicants per status), share link (`/l/[slug]`), close / mark completed, feature (creates order; disabled when purchases are off).

Done when: a company can create, preview, submit, edit after rejection, close and complete both listing types.

---

## W4: Applicants, hiring, talent search and shortlists

- [ ] **Applicants view per listing:** status tabs with counts, search, filters (role, city, gender, age, followers, negotiation pending, audition present), table and card layouts, bulk "decline remaining".
- [ ] **Application detail drawer/page:** profile snapshot + live profile (stats, rates, reels, photos, showreel), quote and pitch, audition player (marks `VIEWED`), negotiation card (accept/decline), timeline, actions: shortlist, decline (optional reason), select (KYC gate message on `KYC_REQUIRED`), mark completed, unlock chat / open chat.
- [ ] **Unlock chat flow:** shows cost (1 credit) and balance; `INSUFFICIENT_CREDITS` → buy-credits dialog (W6); idempotent request; success opens the thread.
- [ ] **Talent search:** filter panel (categories, city, languages, gender, age, height, body type, screen age, platform, followers, niche, rate range, KYC verified, has showreel), text search, sort, infinite list with cursor; minors appear only for verified companies (API-enforced; UI explains when filtered).
- [ ] **Talent profile page** (company view): tabs Creator / Casting, media galleries, add to shortlist, invite/unlock for one of my live listings **[CONFIRM: unlock from search]**.
- [ ] **Shortlists:** create/rename/delete lists, add/remove talent, notes, open profile.
- [ ] Report and block actions on profiles and applications.

Done when: the full "review → negotiate → unlock → select → complete" flow works for a company on the web.

---

## W5: Chat and notifications (real-time)

- [ ] **Thread list:** unread badges, last message preview (masked), listing context, talent name/photo, search; realtime updates.
- [ ] **Conversation:** history with infinite scroll up, optimistic send with `clientMsgId` (pending → sent → failed/retry), masked segments rendered as chips (`[number hidden]`), typing indicator, read state, system messages, "talent can reply after you message" hint, contacts-revealed state after selection, 2,000-char limit, rate-limit feedback.
- [ ] **Agreed terms card:** form (amount, deliverables, dates, notes), versions, talent confirmation state.
- [ ] **Post link card** (collabs) rendered as a link preview without fetching third-party content.
- [ ] Report message / thread, block talent (closes thread).
- [ ] **72-hour refund visibility:** "refund if no reply by <date>" on new threads; refunded state.
- [ ] **Notifications:** header bell with unread count, dropdown, full page with filters, mark read / mark all read, deep links to the related screen; toasts for realtime events; preferences in settings.
- [ ] Reconnect handling and offline indicator (existing `offline-indicator.tsx`).

Done when: two browsers (company web + test talent client) exchange messages in real time across both API processes, and notifications arrive without refresh.

---

## W6: Wallet, credits and billing

- [ ] **Wallet:** balance, ledger with reasons (sign-up grant, purchase, unlock, refund, admin adjustment), filters, export CSV (client-side).
- [ ] **Buy credits / plans:** catalog with GST breakdown, billing details (name, GSTIN optional, address, state), order creation with `Idempotency-Key`; on staging the **fake checkout** page completes the payment; in production the purchase buttons are disabled with a message while `purchases` is off.
- [ ] **Subscription:** current plan, period, credits per period, cancel at period end.
- [ ] **Orders and invoices:** list, status, download invoice PDF (presigned), credit notes.
- [ ] Featured listing purchase entry point from W3.

Done when: on staging a company buys a pack, sees the credits and downloads a GST invoice; production config shows purchases as unavailable.

---

## W7: Admin panel part 1 (moderation)

Available to **Admin and Support**.

- [ ] **Shell:** admin host, role-aware navigation from `GET /admin/me/permissions`, global search (users, companies, listings by id/name), idle timeout, environment badge (staging/production).
- [ ] **Dashboard:** "needs attention" cards (pending company verifications with oldest age and SLA colour, KYC pending, minors pending, listings under review, open reports by priority, flagged messages), today's activity counts, quick links.
- [ ] **Verifications** (tabs Companies, Talent KYC, Minors): queue oldest-first with SLA timers; detail with document viewer (60-second signed URLs refreshed on demand; every view audited server-side), GSTIN/PAN format hints, history of previous submissions; Approve / Reject with required reason.
- [ ] **Listings:** under-review queue, detail as talent sees it + company info + disclosure checks, Approve / Reject (reason) / Remove live listing (reason); filters by type, city, company.
- [ ] **Reports & flags:** queue by priority (minor safety first) and source (auto-flag, chat, profile, listing), assign to me, start review, detail with the reported content and **±10 messages of context** (decrypted, audited), reporter and target history, resolve with action (dismiss, warn, suspend N days, block, remove listing, remove message) + note.
- [ ] **Users:** search (phone masked, name, company, status, type), detail (profile, verification/KYC status, listings, applications, threads, reports, ledger, sessions), actions: warn, suspend (days), block, reactivate, revoke sessions; all with reason.

Done when: a moderator can clear every queue on staging using only the admin UI, and each action appears in the audit log.

---

## W8: Admin panel part 2 (Super Admin)

Available to **Admin only** (Moderator sees these items hidden; the API returns `403` regardless).

- [ ] **Payments:** orders and payments tables, filters (status, date, company), order detail, refund (when a provider exists), **manual credit adjustment** (company, ± credits, reason), company ledger view.
- [ ] **Pricing & plans:** credit packs CRUD (credits, price, active, sort, validity), plans CRUD (price, interval, credits per period, perks), pricing settings (unlock cost, refund window hours, sign-up free credits, featured price per day, GST rate) with change confirmation and audit note.
- [ ] **Banners:** create/edit with image upload, placement, audience, locales, schedule, order (drag to reorder), preview.
- [ ] **Catalog:** categories, interests, niches, languages, cities, scene comfort options, body types, rate benchmarks; labels in en/te/hi; disclosure texts (create new version, never edit published versions).
- [ ] **Offensive terms** (Admin + Support): list, add, bulk import (CSV), severity, language, test box that shows what a sample message would flag/mask.
- [ ] **App config:** minimum app versions (iOS/Android), maintenance mode and message, feature flags (phone login, purchases, featured listings, email notifications).
- [ ] **Analytics:** date range, charts from `daily_metrics` (sign-ups by side, listings by status/type, applications, selections, unlocks, refunds, credits sold, revenue, reports, verification turnaround); CSV export.
- [ ] **Admin team:** list staff, invite (email + role), change role, deactivate, MFA status.
- [ ] **Audit log:** filter by actor, entity, action, date; before/after diff view.
- [ ] **Queues:** link/embed to Bull Board (read-only for Support) with failed-job counts on the dashboard.

Done when: a Super Admin can manage pricing, plans, banners, catalog, config and staff from the UI; every change is audited.

---

## W9: Quality, security and launch

- [ ] **Accessibility:** WCAG 2.2 AA: keyboard navigation for tables, dialogs and the 3-step form; focus management; colour contrast with brand tokens in both themes; `axe` checks in e2e.
- [ ] **Performance:** route-level code splitting, `next/dynamic` for charts, media viewer and chat; image optimisation for CDN images; landing budgets (LCP < 2.5 s on 4G mid-range Android, JS < 150 KB gzip for landing routes).
- [ ] **Security review:** no tokens in storage, CSP verified, BFF origin and signature tests, admin host isolation (company cookie not sent to admin host and vice versa), XSS review of user-generated content (render text only; `safe-markdown.tsx` only for trusted content), dependency audit.
- [ ] **Error monitoring:** Sentry for Next.js only if `SENTRY_DSN` is set (optional, same as backend).
- [ ] **Vercel:** production and preview environments, env vars, region `bom1`, custom domains (`truecasting.in`, `www`, `admin.`), preview deployments pointing to the staging API.
- [ ] **Docs:** `docs/WEB.md` (structure, data layer, realtime, upload, i18n workflow), update `AI_CONTEXT.md` folder map.

---

## 17. Testing strategy

| Level | Scope | Tooling |
| --- | --- | --- |
| Unit | formatters, permission helpers, error-code mapping, BFF header signing/origin checks, uploader state machine, form schemas | Jest (existing) |
| Component | forms (3-step listing, onboarding), data tables, chat message list, status badges | React Testing Library |
| API mocking | component and page tests against handlers generated from OpenAPI examples | MSW |
| End-to-end | critical journeys against **staging** with seeded data: company OTP sign-in → onboarding → verification; create listing → admin approves; review applicants → unlock → chat → select; buy credits (fake checkout) → invoice; moderator resolves a flagged message; Super Admin changes pricing | Playwright (two browser contexts for chat) |
| Accessibility | axe on each e2e page | `@axe-core/playwright` |
| Performance | Lighthouse CI on landing pages | Lighthouse CI |
| Visual | key screens in light/dark and en/te/hi | Playwright screenshots (optional) |

CI (`ci-web.yml`): Biome, `tsc --noEmit`, unit + component tests, `api:types` freshness check, `npm run build`, `npm run check:project`; Playwright on preview deployments against staging.

---

## 18. Environment variables

| Variable | Notes |
| --- | --- |
| `NEXT_PUBLIC_FRONTEND_URL`, `FRONTEND_URL` | existing |
| `NEXT_PUBLIC_ADMIN_URL` | `https://admin.truecasting.in` |
| `BACKEND_URL` | API origin for the BFF (server only) |
| `NEXT_PUBLIC_API_WS_URL` | `wss://api.truecasting.in` (Socket.io) |
| `NEXT_PUBLIC_MEDIA_URL` | `https://media.truecasting.in` |
| `BFF_SHARED_SECRET` | same value as the API (server only) |
| `CORS_ALLOWED_ORIGINS` | existing (CSP connect-src extras) |
| `NEXT_PUBLIC_FEATURE_MARKETING_SITE` | existing |
| `NEXT_PUBLIC_IOS_STORE_URL`, `NEXT_PUBLIC_ANDROID_STORE_URL` | filled in Phase 3 |
| `SENTRY_DSN` | optional |

---

## 19. Exit criteria

- [ ] Every company-side PRD flow (4.3, 4.4, 4.5, chat parts of 4.6) works on the web against staging.
- [ ] Every admin flow (4.7 and module 15: dashboard, verifications, listings, reports and flags, users, payments, pricing and plans, banners, analytics, admin team) works for the right role, and Moderator cannot reach Super Admin screens.
- [ ] Landing site complete in en/te/hi with API-driven pricing, public listing pages and the contact form.
- [ ] Playwright journeys green on staging; accessibility and performance budgets met.
- [ ] Production deployed on Vercel (`bom1`) against the production API; admin panel usable in production; company login and purchases follow the backend feature flags.
- [ ] `/.well-known` app-link files in place for Phase 3.
