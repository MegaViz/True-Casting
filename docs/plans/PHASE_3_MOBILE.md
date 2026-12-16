# Phase 3: Mobile App Implementation Plan (React Native)

> **Phase goal:** one React Native app for Android and iOS with the **Talent** side and the **Company** side (role picked at sign-up), consuming only the Phase 1 backend, ready for store release.
> **Depends on:** [`PHASE_1_BACKEND.md`](PHASE_1_BACKEND.md) (mobile auth contract, OpenAPI, Socket.io events, media upload contract, `app-config`) and [`PHASE_2_WEB.md`](PHASE_2_WEB.md) (public listing pages and `/.well-known` app-link files).
> **Change from the PRD:** the PRD names Flutter; the client has chosen **React Native**. Everything else in the PRD applies unchanged.

---

## Contents

1. [Scope](#1-scope)
2. [Technology choices](#2-technology-choices)
3. [Architecture](#3-architecture)
4. [Project structure](#4-project-structure)
5. [Cross-cutting foundations](#5-cross-cutting-foundations)
6. [Screen inventory](#6-screen-inventory)
7. [Milestone plan overview](#7-milestone-plan-overview)
8. [R0: Foundations](#r0-foundations)
9. [R1: Authentication and talent onboarding](#r1-authentication-and-talent-onboarding)
10. [R2: Company onboarding and verification](#r2-company-onboarding-and-verification)
11. [R3: Talent discovery, apply and applications](#r3-talent-discovery-apply-and-applications)
12. [R4: Company listings, applicants, talent search](#r4-company-listings-applicants-talent-search)
13. [R5: Chat and notifications (real-time)](#r5-chat-and-notifications-real-time)
14. [R6: Wallet, settings, safety and account lifecycle](#r6-wallet-settings-safety-and-account-lifecycle)
15. [R7: Quality, performance and store release](#r7-quality-performance-and-store-release)
16. [Testing strategy](#16-testing-strategy)
17. [Configuration and environments](#17-configuration-and-environments)
18. [Exit criteria](#18-exit-criteria)

---

## 1. Scope

| Side | Covers (PRD) |
| --- | --- |
| **Talent** | sign-up (role, phone OTP), step-by-step profile (basic details, guardian path for minors, categories, interests, Creator tab, Casting tab, rates, ID KYC), opportunity feeds (Brand Collabs, Casting Calls) with search and filters, detail pages with disclosures, negotiate, apply (quote, pitch, audition video record/upload), My Applications with timeline, chat (reply after the company starts), notifications, report and block, settings |
| **Company** | sign-up (role, phone OTP), company profile, work email verification, business verification, post Brand Collabs and Casting Calls (3-step), review applicants, negotiation, unlock chat with credits, chat, agreed terms, select, talent search and shortlists, wallet, notifications, settings |
| **Both** | language choice (English, Telugu, Hindi), account deletion, data export, forced update and maintenance screens |

Not in this phase: live SMS, push notifications, WhatsApp, in-app payments, KYC provider, social-account OAuth (all are integration-track work; the app is built so each can be switched on with a flag, see §5.10).

---

## 2. Technology choices

Use the **current stable versions** at project start and pin them; check each library's compatibility with the chosen Expo SDK and React Native's New Architecture.

| Concern | Choice | Reason |
| --- | --- | --- |
| Framework | **Expo (managed workflow with development builds)**, React Native New Architecture, Hermes | fastest path to both stores, native modules via config plugins, OTA updates |
| Language | TypeScript strict | same rules as the web/API repositories |
| Navigation | **Expo Router** (file-based, typed routes) with role-based route groups and native stack/tabs | deep links come for free from the file structure |
| Server state | **TanStack Query** with persisted cache (MMKV persister) | same model as the web; offline reads |
| Client state | **Zustand** (session, UI preferences, upload queue) | small, no boilerplate |
| API client | `openapi-typescript` + `openapi-fetch` generated from the Phase 1 `openapi.json` | typed contract shared with the backend |
| Forms | react-hook-form + zod | same as web |
| Secure storage | `expo-secure-store` (refresh token) | Keychain / Keystore |
| Fast storage | `react-native-mmkv` (query cache, preferences; no secrets) | |
| Real-time | `socket.io-client` (WebSocket transport) | Phase 1 contract |
| i18n | `i18next` + `react-i18next` + `expo-localization` | en/te/hi |
| Lists | `@shopify/flash-list` | smooth feeds and chat on low-end Android |
| Images | `expo-image` (caching, placeholders) | |
| Media capture | `expo-image-picker`, `react-native-vision-camera` (audition recording with duration limit) | |
| Video playback | `expo-video` | reels, showreels, auditions |
| Compression | `react-native-compressor` (video to 720p H.264, images) | keeps uploads under the API's size caps on mobile data |
| Uploads | `expo-file-system` upload tasks per part (progress) | multipart to B2 with resume |
| Styling | NativeWind (Tailwind for RN) or a small styled primitives layer, using the brand tokens from `packages/ui-tokens` | same "Spotlight" palette as the web |
| Animations | `react-native-reanimated`, `react-native-gesture-handler` | |
| Builds and releases | **EAS Build / Submit / Update** (Expo's build service) | if the client prefers no external build service: bare React Native CLI + Fastlane on CI instead (same code) |
| Error tracking | `@sentry/react-native`, enabled only when a DSN is configured | optional, like web and API |
| Testing | Jest + React Native Testing Library, **Maestro** for end-to-end flows | |

---

## 3. Architecture

```
┌──────────────────────────── React Native app ────────────────────────────┐
│ Screens (Expo Router)  ──►  Feature hooks (TanStack Query / mutations)    │
│        │                          │                                      │
│        ▼                          ▼                                      │
│ UI kit (tokens, primitives)   API client (openapi-fetch, typed)          │
│                                   │  Authorization: Bearer <access>       │
│ Session store (Zustand) ◄──── Auth service (refresh mutex, secure store) │
│ Realtime service (socket.io) ──► query-cache updates, badges, toasts     │
│ Upload service (multipart, resume, queue persisted in MMKV)              │
└──────────────┬─────────────────────────┬──────────────────────┬──────────┘
               │ HTTPS /api/v1           │ WSS /socket.io        │ HTTPS presigned
               ▼                         ▼                       ▼
        api.truecasting.in  (Cloudflare → Nginx → NestJS)    Backblaze B2 / media CDN
```

Rules:

- The app talks **directly** to `api.truecasting.in` (no BFF), sending `X-Client: mobile`, `X-App-Version`, `X-Device-Id`, `Accept-Language`.
- Access token **in memory only**; refresh token in **secure store**; a single refresh mutex so parallel `401`s trigger one refresh.
- Every server-state read goes through TanStack Query; screens never call `fetch` directly.
- Every error is handled by `error.code` from the API envelope (never by message text).
- Role decides the tab set: `(talent)` or `(company)` route group, chosen from `accountType` in the session.

---

## 4. Project structure

Separate repository `true-casting-mobile` (the PRD keeps mobile separate from the web/API repository).

```
true-casting-mobile/
├─ app/                               # Expo Router
│  ├─ _layout.tsx                     # providers, fonts, i18n, app-config gate, auth gate
│  ├─ (public)/                       # welcome, language, role choice, phone, otp, legal
│  ├─ (onboarding)/talent/            # basic, guardian, categories, interests, creator, casting, media, rates, kyc
│  ├─ (onboarding)/company/           # profile, work-email, verification
│  ├─ (talent)/(tabs)/                # home (feeds), search, applications, chat, profile
│  ├─ (company)/(tabs)/               # dashboard, listings, talent-search, chat, wallet
│  ├─ listing/[id].tsx                # shared detail (deep-linkable via /l/[slug])
│  ├─ apply/[listingId]/              # apply flow steps
│  ├─ applications/[id].tsx
│  ├─ chat/[threadId].tsx
│  ├─ notifications.tsx
│  ├─ settings/                       # account, language, notifications, sessions, delete, export, legal
│  └─ (system)/                       # force-update, maintenance, suspended, offline
├─ src/
│  ├─ api/                            # schema.d.ts (generated), client.ts, keys.ts, errors.ts, <domain>.ts hooks
│  ├─ auth/                           # session store, token service, otp flow helpers
│  ├─ realtime/                       # socket service, event → cache map, app-state handling
│  ├─ upload/                         # uploader, compression, persisted queue
│  ├─ i18n/                           # en.json, te.json, hi.json, formatters (₹, IST dates)
│  ├─ ui/                             # tokens, primitives (Button, Input, Sheet, Chip, Badge, Stepper, MediaTile, StatusBadge)
│  ├─ features/<domain>/              # components shared by screens of one domain
│  ├─ lib/                            # analytics-off stub, feature flags, deep links, permissions
│  └─ config/                         # env (per build profile), constants
├─ assets/                            # fonts (Plus Jakarta Sans, Fraunces, Noto Sans Telugu/Devanagari), icons, splash
├─ e2e/                               # Maestro flows
├─ app.config.ts                      # Expo config per environment
└─ eas.json                           # build profiles: development, preview (staging), production
```

---

## 5. Cross-cutting foundations

### 5.1 Session and authentication

- Phone OTP: `POST /auth/otp/request` → code screen (6 boxes, paste support, resend timer from `resendAfter`; SMS autofill hooks prepared for when SMS is live) → `POST /auth/otp/verify` with `accountType` (new users) and `deviceId`.
- Store `refreshToken` in secure store; keep `accessToken` in memory; schedule a refresh 1 minute before expiry; on app start, refresh silently before showing private screens.
- `401` → one refresh attempt through the mutex → retry; `REFRESH_REUSED`/`REFRESH_EXPIRED` → sign out with a message.
- Device registration on every sign-in and app update: `PUT /me/devices/:deviceId` (platform, app version, locale; push token later).
- Staging uses the backend's OTP test numbers; production phone login follows the backend `phoneLogin` flag (SMS integration needed before public launch).

### 5.2 App-config gate

On launch and every foreground: `GET /public/app-config` → force-update screen if the app version is below the minimum, maintenance screen when enabled, feature flags into the store (phone login, purchases, featured listings).

### 5.3 Data layer

- Generated types from the pinned `openapi.json` (`npm run api:types`, CI checks freshness).
- Query keys per domain; `staleTime` per data type; persisted cache for feeds, profile, applications and threads so the app opens with content offline.
- Mutations with `Idempotency-Key` where the API requires it (apply, unlock, orders, REST message send).
- Error-code mapping to localised messages and actions (same catalogue as the web).

### 5.4 Real-time

- One socket per signed-in app session, connected while the app is in the foreground; disconnect after 30 s in background; reconnect on foreground.
- On reconnect: refetch unread counts, open thread messages `after=<lastId>`, notifications.
- Event → cache: `message.new`, `thread.updated`, `notification.new`, `unread.count`, `application.status`, `media.status`, `session.revoked` (sign out).
- **No push in this phase:** users are informed in-app and by email; the notification centre shows everything missed while the app was closed. Push is the first integration to add before public launch (§5.10).

### 5.5 Media capture and upload

- Pickers with permission flows and rationale text (camera, photos); Android 13+ photo picker.
- Audition recorder: front/back camera, countdown, max duration from `app-config`, preview, retake.
- Compression before upload: video to 720p H.264 (~2–4 Mbps), images resized to ≤ 2048 px JPEG/WebP; client-side size and duration checks mirror the API media policy.
- Uploader: `POST /media/uploads` → single PUT or multipart (8 MB parts, 2–3 in parallel) with per-part progress; retries per part; **resume** after app restart from a persisted queue (MMKV) by re-requesting URLs for missing parts; `complete`; wait for `media.status` READY/FAILED; Wi-Fi-only option for large uploads.
- Audition status shown exactly as the PRD: Uploading → Uploaded (Failed → Retry) → Submitted → Viewed.

### 5.6 Internationalisation

- `en`, `te`, `hi` dictionaries; language chosen on first launch and saved to `PATCH /me` (locale) after sign-in; server-rendered texts (notifications, emails) follow the same locale.
- Fonts with Telugu and Devanagari coverage; test text expansion in buttons and tabs; Indian number grouping and ₹ formatting; dates in IST.

### 5.7 Design system

- Tokens from `packages/ui-tokens` (shared with the web): Premiere Red primary, Spotlight Gold highlight, light (ivory) and dark (velvet night) themes.
- Primitives: Button, IconButton, Input, OTP input, Select sheet, Chip/MultiChip (categories, interests), Stepper, Card, ListItem, Avatar, Badge, StatusBadge (every PRD status), MediaTile, VideoPlayer, EmptyState, ErrorState, Skeleton, Toast, BottomSheet, ConfirmWithReason.
- Accessibility: minimum touch target 44 pt, dynamic type, screen-reader labels, sufficient contrast in both themes.

### 5.8 Deep links

- Scheme `truecasting://` and universal/app links for `https://truecasting.in/l/<slug>` (files served by Phase 2) → listing detail; notification deep links reuse the same routes.

### 5.9 Security on the device

- Secrets never in the bundle (no API keys needed in Phase 3).
- Refresh token only in secure store; clear all stores on sign-out and account deletion.
- Hide sensitive screens in the app switcher (KYC documents) and block screenshots on KYC upload screens on Android (`FLAG_SECURE`).
- TLS only; optional certificate pinning decided before launch **[CONFIRM]**.
- No analytics or tracking SDKs (DPDP; especially minors).

### 5.10 Integration readiness (built, switched off)

| Integration | What is built now | Turned on later by |
| --- | --- | --- |
| Push notifications | `expo-notifications` setup code behind a flag, permission prompt screen, token sent in `PUT /me/devices/:deviceId` when enabled, notification tap → deep link | FCM/APNs credentials + backend push adapter |
| SMS OTP autofill | Android SMS Retriever / iOS one-time-code field attributes | backend SMS adapter + DLT template with app hash |
| In-app purchases | wallet and catalog screens read-only; purchase buttons hidden on mobile **[CONFIRM store-billing decision, architecture risk R1]**; companies buy on the web portal | client decision (store billing or web-only) |
| Social OAuth | "Connect" buttons hidden; manual entry with "self-reported" badge | backend social adapters + Meta/Google app review |
| KYC provider flow | manual document upload screens | backend KYC adapter (web-view/SDK flow) |

---

## 6. Screen inventory

### 6.1 Shared

| Screen | API |
| --- | --- |
| Splash / app-config gate, force update, maintenance, suspended account | `GET /public/app-config`, `GET /me` |
| Welcome + language choice | local, then `PATCH /me` |
| Role choice (Cast or influencer / Company or casting agency) | local, sent with OTP verify |
| Phone number, OTP | `/auth/otp/request`, `/auth/otp/verify` |
| Terms and privacy consent | `POST /me/consents` |
| Notifications centre | `/notifications`, `/notifications/read` |
| Chat list, conversation, report, block | `/chat/*`, socket, `/reports`, `/blocks` |
| Settings: account, language, notification preferences, active devices, delete account, export data, legal, support | `/me`, `/me/notification-preferences`, `/me/sessions`, `/me/deletion`, `/me/export` |

### 6.2 Talent

| Screen | API |
| --- | --- |
| Basic details (name, stage name, gender, DOB, city, languages, photo) | `PUT /talent/me/basic`, media |
| Guardian details (under 18) | `PUT /talent/me/basic` (guardian fields), `POST /guardian-consent` |
| Categories (multi), interests (badges) | `PUT /talent/me/categories`, `PUT /talent/me/interests` |
| Creator tab: social accounts (manual), niche, 2 sample reels, rate card | `PUT /talent/me/social/:platform`, `PUT /talent/me/creator`, media slots |
| Casting tab: height, body type, screen age, 3 photos, showreel, scene comfort, day rate | `PUT /talent/me/casting`, media slots |
| Rates with suggested range | `GET /talent/me/rate-suggestions`, `PUT /talent/me/rates` |
| ID KYC (Aadhaar masked or PAN + selfie); minor: guardian ID, child ID, relationship proof, consent | `POST /kyc/submissions`, `POST /guardian-consent` |
| Home: Brand Collabs / Casting Calls tabs, banners, filters (pay type, city, language, role, age, gender, platform), search | `/feed/collabs`, `/feed/casting`, `/banners` |
| Listing detail (company + verified badge, budget, requirements, ASCI #ad, scene disclosures, child-role guardian notice) | `GET /listings/:id` |
| Apply flow: profile auto-attached preview → quote + pitch → optional negotiation (amount + reason) → audition (casting) → accept disclosures → submit | `POST /applications`, media |
| My Applications (status tabs) + detail + timeline + negotiation status + withdraw **[CONFIRM]** | `/applications/mine`, `/applications/:id/timeline` |
| KYC required prompt (when selection is blocked) | from notification / application detail |
| Post-link submission (collab, after selection) | `POST /chat/threads/:id/post-link` |
| My profile (view as companies see it, edit tabs, completeness) | `GET /talent/me` |

### 6.3 Company

| Screen | API |
| --- | --- |
| Company profile, work email code, business verification (GSTIN + documents), status and rejection reason | `/company/me`, `/company/me/work-email/*`, `/company/me/verification` |
| Dashboard: verification banner, credits, live listings, new applicants, unread chats | several queries |
| Post opportunity: type choice (Casting locked when unverified) → Basics → Requirements (collab fields / casting roles) → Budget and publish with disclosures → Preview → Submit | `/listings`, `/listings/:id`, `/listings/:id/roles`, `/listings/:id/submit` |
| My listings by status, edit after rejection, close, mark completed, share link | `/listings/mine`, `/listings/:id/close`, `/complete` |
| Applicants: status tabs with counts, filters, search | `/listings/:id/applicants` |
| Applicant detail: stats, rates, reels, photos, audition (marks viewed), quote, pitch, negotiation accept/decline, shortlist, decline, select (KYC gate), mark completed, unlock chat | `/applications/:id/*`, `/negotiations/:id/*`, `/chat/unlock` |
| Unlock chat: cost and balance; insufficient credits → wallet info (purchase on web, see §5.10) | `/chat/unlock`, `/credits/wallet` |
| Agreed terms form in chat | `/chat/threads/:id/agreed-terms` |
| Talent search with filters + profile + shortlists | `/talent-search`, `/talent/:id`, `/shortlists` |
| Wallet: balance, ledger, refunds, invoices (download) | `/credits/*`, `/billing/orders`, invoice PDF |

---

## 7. Milestone plan overview

| Milestone | Theme | Backend dependency | Indicative effort (2 RN developers) |
| --- | --- | --- | --- |
| R0 | Foundations | Phase 1 M2 | 1.5 weeks |
| R1 | Auth + talent onboarding | M3, M4 | 2.5 weeks |
| R2 | Company onboarding + verification | M3, M4 | 1 week (parallel with R1) |
| R3 | Talent discovery, apply, applications | M5 | 2.5 weeks |
| R4 | Company listings, applicants, talent search | M5 | 2.5 weeks (parallel with R3) |
| R5 | Chat and notifications | M6 | 2 weeks |
| R6 | Wallet, settings, safety, account lifecycle | M7, M8, M9 | 1.5 weeks |
| R7 | Quality, performance, store release | all | 2 weeks |
| | **Total** | | **≈ 11–12 weeks** with two developers |

---

## R0: Foundations

- [ ] Create the Expo project (TypeScript strict, New Architecture, Hermes), ESLint/Biome + Prettier rules aligned with the web repo, Husky + commitlint.
- [ ] `app.config.ts` with three variants (development, preview → staging API, production), bundle ids/package names, scheme, app-link domains.
- [ ] EAS build profiles; development client builds for Android and iOS; internal distribution to testers.
- [ ] CI: type check, lint, unit tests, `api:types` freshness, EAS build on tags.
- [ ] Providers: QueryClient with MMKV persister, i18n, theme, safe areas, gesture handler, error boundary, toast host.
- [ ] Design tokens and UI primitives (§5.7); fonts loaded at startup.
- [ ] API client + error mapping; session store; token service with refresh mutex and secure store; app-config gate; realtime service skeleton; uploader skeleton.
- [ ] Optional Sentry wiring (off without DSN).

Done when: a development build signs in to staging with a test number, keeps the session across restarts, and shows a placeholder home per role.

---

## R1: Authentication and talent onboarding

- [ ] Welcome, language, role choice, phone, OTP (paste, resend timer, error codes, rate-limit messages), consent.
- [ ] Onboarding router driven by `GET /me/onboarding` (resume where the user stopped; back navigation safe).
- [ ] Basic details with DOB → minor path (guardian details, explanation that the profile stays hidden until approval).
- [ ] Categories (multi-select chips), interests (badges).
- [ ] Creator tab (if influencer chosen): manual social accounts (handle, followers, average views) with "self-reported" badge, niche, 2 sample reels (upload with progress), rate card.
- [ ] Casting tab (if actor/crew chosen): height, body type, screen age range, 3 photos, showreel, scene comfort, day rate.
- [ ] Rates with suggested range.
- [ ] KYC: Aadhaar (masked copy upload + last 4) or PAN + selfie; minor: guardian ID, child ID, relationship proof, consent text; status screen (Pending / Approved / Rejected with reason → resubmit). KYC can be skipped until selection on paid work (PRD rule) with clear messaging.
- [ ] Profile screen with completeness and edit entry points.

Done when: a talent (adult and minor) completes onboarding on staging; uploads survive network drops and app restarts.

---

## R2: Company onboarding and verification

- [ ] Company profile form (name, representative, designation, work email, category, city, website, logo, about, billing state/address).
- [ ] Work email code verification.
- [ ] Business verification (GSTIN with format hint, document upload, submit), status card with 24-hour expectation, rejection reason and re-upload, skip with Casting-locked banner.
- [ ] Company dashboard first version.

Done when: a company reaches "verified" on staging (approved from the admin panel) and sees the free credits.

---

## R3: Talent discovery, apply and applications

- [ ] Home with two feeds (Brand Collabs | Casting Calls), banners, pull-to-refresh, infinite scroll (FlashList), skeletons, empty states.
- [ ] Filters sheet (pay type, city, language, role/category, age, gender, platform) persisted per feed; search.
- [ ] Listing detail: company with verified badge, compensation details by type, requirements, deliverables, dates, ASCI #ad disclosure, scene/content disclosures, child-role guardian notice, share.
- [ ] Apply flow: profile preview (auto-attached), quote, pitch, optional negotiation (amount + reason) when "not happy with the budget", audition record/upload for casting calls (required when the role says so), disclosures acceptance, submit (idempotent), success screen.
- [ ] Audition status chips and retry from the application screen.
- [ ] My Applications: status tabs (Applied, Shortlisted, Selected, Declined), detail with timeline, negotiation status, company messages entry point, KYC-required prompt.
- [ ] Deep link `truecasting.in/l/<slug>` → listing detail (signed-out users go through sign-in, then return).

Done when: a talent finds a casting call, records an audition on a real device, applies, and sees status changes made by a company in real time.

---

## R4: Company listings, applicants, talent search

- [ ] Post opportunity (3-step with autosave, version conflicts, preview, submit); Casting locked for unverified companies with a link to verification.
- [ ] My listings by status; rejected listing edit + resubmit; close; mark completed; share.
- [ ] Applicants per listing with status counts, filters, search; applicant detail with media, audition (marks viewed), quote, pitch, negotiation accept/decline, shortlist, decline, select (KYC gate message), mark completed.
- [ ] Unlock chat (1 credit, balance shown, insufficient-credits handling per §5.10), opens the thread.
- [ ] Talent search (filters, sort, infinite list), talent profile (Creator/Casting tabs, media), shortlists (create, add, remove, notes).

Done when: a company runs the full "post → approved → applicants → negotiate → unlock → select → complete" flow on a phone.

---

## R5: Chat and notifications (real-time)

- [ ] Thread list (role-aware: company sees all unlocked threads; talent sees threads the company started), unread badges, listing context.
- [ ] Conversation: inverted FlashList, history paging, optimistic send with `clientMsgId` (pending/sent/failed + retry), masked segments rendered as chips, typing indicator, read state, system and agreed-terms cards, talent "waiting for the company to start" state, refund-window hint for companies, contacts-revealed state after selection, post-link card for collabs.
- [ ] Agreed terms (company creates; talent confirms **[CONFIRM]**).
- [ ] Report message/thread, block.
- [ ] Notification centre with deep links; tab badges; in-app toasts for realtime events.
- [ ] Foreground/background socket lifecycle, reconnect resync, offline banner.

Done when: two devices chat in real time with masking applied, and every PRD notification event appears in the centre with the right deep link.

---

## R6: Wallet, settings, safety and account lifecycle

- [ ] Company wallet: balance, ledger with reasons (sign-up grant, unlock, refund, purchase, admin adjustment), invoices list and download (opens the presigned PDF), plan status (read-only); purchase behaviour per the store-billing decision.
- [ ] Settings: account, language (re-renders immediately and updates the server), notification preferences, active devices (sign out others), legal pages, support contact.
- [ ] Safety: report user/listing/message with reasons and details, block/unblock list.
- [ ] Account deletion (confirmation with OTP, 7-day grace explanation, cancel by signing in) and data export request: required by Apple and Google for apps with account creation.
- [ ] Suspended/blocked screens with reason and support contact.

Done when: store-policy items (deletion, privacy links) are complete and every settings action works on staging.

---

## R7: Quality, performance and store release

- [ ] **Performance on low-end Android** (2–3 GB RAM devices are common in the launch market): cold start < 3 s, feed scrolling at 60 fps on a mid-range device, image sizes from CDN variants, memory checks during video playback and upload; Hermes profiling.
- [ ] **Offline and poor network:** cached reads, clear error states, upload resume, request timeouts, retry buttons.
- [ ] **Accessibility:** screen-reader pass on key flows, dynamic type up to 200%, contrast in both themes.
- [ ] **Localization QA** in Telugu and Hindi by native speakers.
- [ ] **E2E (Maestro):** talent onboarding (adult, minor), apply with audition, company post + review + unlock + chat + select, language switch, account deletion; run on CI emulators and a small real-device matrix.
- [ ] **Store preparation:** app icons, splash, screenshots in three languages, descriptions, privacy policy URL, Google Play Data safety form, Apple privacy nutrition labels, content rating (user-generated content + chat: report/block present), demo accounts for reviewers (staging-like review environment or production test numbers **[CONFIRM]**), age rating considering minors' accounts run by guardians.
- [ ] **Release process:** internal testing → closed testing → staged production rollout (10% → 50% → 100%); EAS Update channels per environment with a runtime-version policy (OTA only for JS-only fixes; native changes require a store build); `min_version` bump only when necessary.
- [ ] Update `/.well-known/assetlinks.json` and `apple-app-site-association` (Phase 2 files) with the release signing fingerprints and team id; store URLs into the web env (`NEXT_PUBLIC_*_STORE_URL`).

---

## 16. Testing strategy

| Level | Scope | Tooling |
| --- | --- | --- |
| Unit | token service and refresh mutex, uploader state machine (resume, retry), error-code mapping, formatters, onboarding router logic, filter serialisation | Jest |
| Component | OTP input, stepper forms, chat message list (optimistic states), status badges, media tiles | React Native Testing Library |
| API mocking | screens against MSW handlers generated from OpenAPI examples | MSW (React Native) |
| Integration | real staging API with test numbers, nightly | Maestro |
| Manual device matrix | Android 9–15 (low/mid/high), iOS current and previous major, small and large screens | test plan checklist |
| Release checks | crash-free sessions ≥ 99.5% in closed testing (Sentry if enabled, else store consoles) | |

---

## 17. Configuration and environments

| Key | development | preview (staging) | production |
| --- | --- | --- | --- |
| `API_URL` | local API (LAN IP) | `https://api-staging.truecasting.in` | `https://api.truecasting.in` |
| `WS_URL` | local | staging WSS | `wss://api.truecasting.in` |
| `MEDIA_URL` | local/MinIO | staging media host | `https://media.truecasting.in` |
| `APP_LINK_DOMAIN` | — | staging web domain | `truecasting.in` |
| `SENTRY_DSN` | empty | optional | optional |
| `EAS_UPDATE_CHANNEL` | development | preview | production |

Config lives in `app.config.ts` per build profile; nothing secret is bundled.

---

## 18. Exit criteria

- [ ] Every talent and company flow in PRD §4.1–4.6 works on Android and iOS release builds against production (with phone login enabled once the SMS adapter is live, otherwise on staging).
- [ ] Every PRD status (§5) is visible to the right side with the right labels in en/te/hi.
- [ ] Business rules visible in the app: free for talent, 1 credit per chat with the 72-hour refund, company-first chat, masking, casting locked until verified, minors' rules, KYC before paid selection, #ad acceptance.
- [ ] Account deletion, privacy links, report/block present (store requirements).
- [ ] Maestro suite green; performance and accessibility targets met; closed-testing crash-free ≥ 99.5%.
- [ ] Apps submitted, approved and rolled out in stages; deep links verified on both platforms.
- [ ] Before **public** launch, the integration track has delivered at least: SMS OTP, push notifications and the store-billing decision (see `docs/plans/README.md`).
