---
last_updated: 2026-12-20
status: in-progress
---
# True Casting: implementation plan to close the Figma gaps

This file is complete on its own. Every decision in it is final: **implement it as written, do not redesign it.** Baseline commit: `a257847`, branch `main`.

Scope: 117 gaps were found between Figma and the code. **109 are in scope**, and 8 are excluded (section 3). Ids: `MI` mobile influencer, `MC` mobile company, `WC` web company, `WT` web talent, `AD` admin, `LP` landing. A gap is done when every task that lists it passes verification, including tasks split across phases.

The implementation and local verification record is in [the gap report](../../docs/FIGMA_GAP_REPORT.md). The plan remains in progress while the missing frames and production acceptance checks are outstanding. The owner requested local database verification only.

## Contents

1. Rules for whoever implements this
2. Decisions
3. Not built
4. Traps: read before coding
5. Phases 0 to 11
6. Error codes, notification types and environment variables
7. Gap index
8. Final acceptance

---

## 1. Rules for whoever implements this

### 1.1 Project

| Part | Folder | Stack | Run |
| --- | --- | --- | --- |
| Web (landing, company, talent, admin) | repo root: `src/app/`, `src/components/`, `src/lib/` | Next.js 16, React 19, TanStack Query, zod, Tailwind | `npm run dev` (3000) |
| API | `nestjs-backend/` | NestJS on Fastify, Prisma 7, PostgreSQL, Redis, BullMQ, Socket.io | `npm run dev` (5003), `npm run worker:dev` (5010) |
| Mobile (both roles) | `my-expo-app/` | Expo 58, expo-router, TanStack Query, i18next | `npx expo run:android` |

Read `AGENTS.md`, `context/guardrails.md`, `context/code-quality.md` and the feature file of the area you are changing. Read `node_modules/next/dist/docs/` before changing routing, `src/proxy.ts` or caching.

### 1.2 Working rules

1. Do phases in order. Inside a phase do tasks in order. One task at a time.
2. Work only on `main`. Create no branch. Do not commit or push unless the owner asks.
3. Keep the current design. Use the existing components: web `src/components/ui`, `src/components/shared`, `src/components/layout`; mobile `src/components/ui`. Do not copy Figma styling. Never edit `figma-designs/`.
4. Do not remove, rename or change anything that works, except where a task says so.
5. No mock data, no placeholder buttons, no "coming soon".
6. Every new screen or section has loading, empty and error states, labels on every control, keyboard access and visible focus.
7. If a task cannot be done as written, stop and report it. Do not invent an alternative.

### 1.3 API rules

- Module layout `modules/<domain>/<domain>.{module,controller,service}.ts`, zod DTOs in `dto/`, pure rules in their own file with a unit test.
- Every route: zod DTO through `ZBody`, `ZQuery`, `ZParam` with `.strict()`. Mutations add `@RequireTrustedOrigin()`, `@RateLimit("<policy>")` and `@HttpCode(200)` (201 on create). Money routes add `@Idempotent()`.
- Access: `@AccountType("TALENT" | "COMPANY")`, or `@Roles("Admin","Support")` with `@Permission("...")`.
- Success is `{ success: true, data }`. Failure is `throw new DomainError("CODE", details?)`. New codes go in `core/errors/codes.ts`, `docs/ERRORS.md`, `src/lib/api/errors.ts` and `my-expo-app/src/api/errors.ts`.
- Lists use keyset cursors (`decodeCursor`, `toPage`, `cursorQuery`). Never use offset except where the code already does.
- Multi-step writes use `runInTransaction`. Side effects go through `OutboxWriter`, notifications through `notify(...)`. Never call a provider inside a request, except creating a checkout.
- Staff reads of personal data and all staff writes use `AuditWriter`.
- Text a member types that another member will see goes through `maskContacts` / `maskOptional`.
- Money is integer paise (`BigInt` in Prisma, number in JSON).
- Only `CreditsService.move` may write wallets or the ledger.

### 1.4 Database rules

- One migration per phase that needs one: `prisma/migrations/<timestamp>_<name>/migration.sql`, timestamp after `20261128001400`. Update `schema.prisma` and `context/schema.md` with it.
- Forward-only and additive. Never edit an applied migration. Never run `prisma migrate reset` or `migrate dev` against the database in `nestjs-backend/.env`.
- `CREATE INDEX CONCURRENTLY` must be alone in its own migration file.
- `ALTER TYPE ... ADD VALUE` must be in an earlier migration than any statement that uses the value.
- Test on embedded PostgreSQL first (`npm run test:e2e` does this). After the phase gate passes: `pg_dump`, then `npm run db:migrate:deploy`.
- The remote database holds 2 admin accounts and 1 talent account. They must keep working. Never start the worker against it.

### 1.5 Client rules

- Types: `src/lib/api/types.ts` and `my-expo-app/src/api/types.ts`. Keys: `src/lib/api/keys.ts`, `my-expo-app/src/api/keys.ts`. Hooks: the existing `src/lib/api/<domain>.ts` and `my-expo-app/src/api/<domain>.ts`.
- Mobile text is always `t('English text')`; add Telugu and Hindi to `src/i18n/te.json` and `hi.json`.
- No tokens or personal data in `localStorage`, `sessionStorage` or AsyncStorage.
- Web pages use `PageTitle`, `PageHeaderActions`, `Section`, `StatCard`, `DataTable`, `QueryState`, `ConfirmDialog`, `OptionSelect`, `Combobox`, `TabBar`. Mobile screens use `Screen`, `Header`, `ScrollBody`, `Card`, `BottomSheet`, `QueryView`, `Button`, `SelectChip`.

### 1.6 Gate at the end of every phase

```powershell
# API
cd nestjs-backend; npx tsc --noEmit; npm run lint; npm run format:check; npm run test:unit; npm run test:e2e; npm run build
# Web
cd ..; npm run type-check; npm run lint; npm test; npm run build; npm run check:project
# Mobile
cd my-expo-app; npm run typecheck; npm run lint; npm test; npx expo run:android
```

E2E needs Redis on `127.0.0.1:6379` (it flushes db 15) and `ffmpeg`. No new lint warnings. `prisma migrate diff` must be empty. Then run by hand, per role: sign in, edit profile, post, apply, shortlist, select, unlock, chat, report, admin review. Then update `context/features/*`, `context/api-routes.md`, `context/schema.md`, `docs/API.md`, `docs/REALTIME.md`.

---

## 2. Decisions

| # | Decision |
| --- | --- |
| 1 | Current UI stays. Figma supplies features and flows only |
| 2 | Interests: add Figma's eight options, keep the existing 16 |
| 3 | Scene comfort catalog: unchanged |
| 4 | Company types: exactly four. Brand, Agency, Production house, Casting director |
| 5 | Social handles, profile links and portfolio links are hidden from a company until it unlocks that talent with credits. Enforced by the API. Sample reel links stay visible |
| 6 | Company website accepts a URL or `@handle`. A handle is shown as plain text, never as a link |
| 7 | Applicant unlock: 1 credit. Direct outreach: 2 credits up to and including 100,000 followers, 3 above. All three numbers are editable by admin |
| 8 | Match percentage is rule-based: category 40, city 20, language 20, fit 20. No AI. Never computed for minors |
| 9 | Editing a live post takes it offline until an admin approves it again. Applicants and chats are kept |
| 10 | Promotion is sold as fixed products: Featured 7 days ₹1,499, Top of search 3 days ₹799. Prices editable by admin |
| 11 | Plan features that are enforced: team seats, featured slots, exports, verified client badge, priority support. Saved lists and filters stay free |
| 12 | Team seats: Owner and Member. Members cannot manage billing, team or company settings. Pay as you go has 1 seat. When a plan ends, extra members lose access and data is kept. One person belongs to one company |
| 13 | Support chat: talent and companies write to the platform's staff. Text only. Suspended accounts may use it. This is also how appeals work |
| 14 | Google sign-in on mobile and web. Staff can never use it |
| 15 | Payments: **Razorpay**, on the web only. The mobile app opens the website to buy (store rules) |
| 16 | Company bottom navigation stays Home, Posts, Talent, Chat, Profile |
| 17 | Product name is always "True Casting", never Figma's "HypeKyte" |

## 3. Not built

| Item | Reason |
| --- | --- |
| MI-19 scene comfort options, MC-31 navigation, AD-31 Admin Team permission for roles | Decided: keep the current behavior |
| LP-1 live board, LP-2 languages band, LP-3 SlideShow Media, LP-4 "active now", LP-5 header links | Decided: landing stays as redesigned |
| Part of AD-21: face match, name and birth-date match | Needs a KYC provider. Show nothing in their place |
| Part of WC-21: "Portfolio verified" badge | No process verifies a portfolio. Never show the badge |
| Company screens whose Figma frames are missing | Phase 11, when the frames arrive |

---

## 4. Traps: read before coding

| # | Trap | What to do |
| --- | --- | --- |
| T1 | `ListingsService.putRoles` deletes every role row and recreates it. Applications cascade on role delete. Once live posts are editable, **saving roles would delete applicants** | Rewrite as upsert by id in phase 4, before enabling live edits. Both clients currently strip role ids: send them |
| T2 | `TalentService.viewAsCompany` and `viewManyAsCompany` cache one profile for all companies | Redact per company **after** the cache read, on a copy. Never mutate or cache the redacted object |
| T3 | `ListingsService.approve` resets `publishedAt` and `slug` and emits `listing.published`, which runs `match.fanout` | On re-approval keep both and do not emit `listing.published` |
| T4 | `BillingService.process` throws `ORDER_NOT_FOUND` for unknown provider orders. Razorpay sends `payment.captured` for subscription charges too | Unknown order: store the event, log it, return success |
| T5 | `BillingService.subscribe` creates an order **and** a provider subscription. With Razorpay that would charge twice | Phase 5 task 5.6 replaces the flow |
| T6 | `BillingService.reconcile` only logs orders that are paid at the provider | Fulfil them (task 5.6) |
| T7 | `chat_threads.company_member_id` is the person who unlocked, and access checks compare it to the signed-in member | Phase 9 replaces each check. Section 5, phase 9 lists every line |
| T8 | Web saves the Facebook rate as `FB_POST`, mobile as `FB_REEL`; each form drops codes it does not show | Task 1.1 |
| T9 | The relevance sort in talent search must match `talent_search_relevance_idx` exactly or the index is unused | Change the SQL and the index together (tasks 2.4, 2.1) |
| T10 | `Cross-Origin-Opener-Policy: same-origin` (`src/proxy.ts:204`, `next.config.ts:131`) breaks Google and Razorpay pop-ups | Use `same-origin-allow-popups` on `/auth/*` and `/company/wallet/*` only |
| T11 | `expo-notifications` returns an FCM token on Android and an **APNs** token on iOS. FCM cannot send to an APNs token | Send by platform (task 10.2) |
| T12 | `.env.production` on this machine sets `OTP_TEST_NUMBERS`, which production boot refuses, and it leaks into two unit tests | Task 0.1. Tell the owner to remove it before deploying |
| T13 | Minors: never profile, match or market. `MATCHES` and `MARKETING` notifications are dropped for them | No `matchPercent` for minors. Invitations use category `APPLICATION_STATUS` |
| T14 | `seedReferenceData` upserts do not change existing labels | Change labels in the migration **and** in `reference-data.ts` |
| T15 | E2E truncates the tables listed in `test/harness.ts` | Add every new table that does not cascade from `"Member"` or `company_profiles` |

---

## 5. Phases

### Phase 0. Baseline

**0.1 Fix the two failing API unit tests.** File: `nestjs-backend/src/config/env.validation.test.ts`. Cause: the child process loads the developer's `.env.production` through dotenv, which fills variables the test omits. Fix in the test only: in `boot()`, start from `{ OTP_TEST_NUMBERS: "", OTP_TEST_CODE: "" }`, and for an override of `undefined` set the variable to `""` instead of leaving it out (dotenv never overwrites a variable that exists, and `optional()` treats an empty string as missing). Do not touch `env.validation.ts`. Done when 310 of 310 unit tests pass.

**0.2 Run everything once** (section 1.6) and record the results. Fix nothing else here; report failures.

**0.3 Apply the 12 pending migrations.** `pg_dump` to a file outside the repo, then `npm run db:migrate:deploy`. Done when `npx prisma migrate status` is up to date and both admins can sign in.

---

### Phase 1. Client work on the existing API (no migration)

#### 1.1 Facebook rate is lost between apps (MI-7, WT-5)

Files: `src/app/(app)/(talent)/home/components/setup-steps.tsx` (`RatesStep`, `CARD`), `my-expo-app/app/onboarding/talent/rates.tsx`; new `src/lib/rate-card.ts` + `src/lib/rate-card.test.ts`; new `my-expo-app/src/lib/rateCard.ts` + test with the same cases.

- Code for "Facebook reel or post" is `FB_REEL` in both apps. The form shows `FB_REEL`, or `FB_POST` when only that exists.
- `mergeRateCard(existing, form)`: start from `existing`, drop the four form codes and `FB_POST`, then add the form's non-empty values. Codes the form does not show (for example `IG_POST`) survive.
- On web, `minRatePaise` is the minimum of the **merged** card.

Tests: web value seen on mobile and back; hidden codes kept; cleared field removed. Done when a rate saved in either app is unchanged after saving in the other.

#### 1.2 Broken notification link (WT-1)

New `src/app/(app)/(talent)/member/notifications/page.tsx` rendering `<NotificationsView area="member" />`, like `company/notifications/page.tsx`. Show "View all" in `src/components/company/notification-bell.tsx` for both areas. Add a "Notifications" item to the talent sidebar.

#### 1.3 Attachment text is not true (MI-6)

New `my-expo-app/src/features/talent/attachments.ts`: `castingAttachment(profile)` and `creatorAttachment(profile)` return the real counts: "3 photos and showreel", "3 photos", "Stats, rates and 2 sample reels". Use it in `src/app/application/[id].tsx`, `src/app/apply/[listingId].tsx` and `src/app/listing/[id].tsx`. Count sample reels as `sampleReelUrls.length + media.sampleReels.length`. Unit test the plurals.

#### 1.4 Admin "User reports" shows the wrong list (AD-9)

File: `src/app/(app)/(admin)/admin/reports/page.tsx`. With no `source` in the URL, set `source=AUTO_FLAG` so the highlighted tab matches the list. Add a "N high priority" pill in `PageTitle meta`, from `useAdminDashboard().openReportsByPriority` (P0 + P1). All user sources at once comes in 6.4.

#### 1.5 Mobile influencer

| Gap | Where | Build |
| --- | --- | --- |
| MI-1 | `src/features/chat/ChatList.tsx` | For talent, find the application by `thread.listing.id` in `useMyApplications()` and add chips: status, "₹28,000 quote", "Negotiation pending/accepted/declined", "Audition viewed". The date chip comes in 3.6 |
| MI-2, part of MC-12 | `src/app/chat/[threadId].tsx`, `src/features/chat/MessageBubble.tsx` | Day separators: Today, Yesterday, or the date, in IST. The list is inverted: place the separator on the oldest message of a day. Pure helper with a unit test |
| MI-3 | `src/app/settings/index.tsx` | Badge "2 profiles" or "1 profile" on Creator & casting profiles, from `tracksFor` |
| MI-4 | same | Hint = the first missing of: profile photo, bio, sample reels (creator), intro video (casting), ID verification. Otherwise "Looking great" |
| MI-5 | `TalentProfileView.tsx`, `src/app/application/[id].tsx`, `src/app/company/application/[id].tsx` | "Showreel · 1:24" and "Audition take · 0:42" from `MediaView.durationMs`. Hide the label when null |

#### 1.6 Mobile company

| Gap | Where | Build |
| --- | --- | --- |
| MC-1 | `src/app/company/listing/[id]/applicants.tsx` | On each card: Shortlist (status APPLIED) and Decline (APPLIED or SHORTLISTED), using `useApplicationDecision` and `useDeclineApplication`. Decline asks for confirmation. Label "Audition submitted" when `hasAudition`. Disable while pending. Invalidate the list and counts |
| MC-2 | `src/app/company/application/[id].tsx` | Show Select for APPLIED **and** SHORTLISTED, beside Shortlist. Keep the `KYC_REQUIRED` handling |
| MC-3 | same | Button text "Unlock · 1 credit" from `useBillingCatalog().unlockCost`; "Open chat" when a thread exists. 5.2 makes the price exact |
| MC-4 | `src/app/company/talent/[id].tsx` | "Message" opens a sheet listing `useMyListings('LIVE')`, then the existing `UnlockSheet`. Empty state links to Post opportunity. Unverified company: link to verification. Remove the note that says to open an application |
| MC-5 | `src/app/company/listing/[id]/index.tsx` | Button "View N applicants" (sum of `useApplicants(id, {}).firstPage.counts`, without WITHDRAWN) |
| MC-6 | `src/app/company/(tabs)/dashboard.tsx`, `CompanyTopBar.tsx` | Live card: "Closes in N days" from `applyBy`, line "category · city · budget" from `useOwnListing`, Review applicants opens `/applicants`. Search icon in the top bar of Home opens Talent. Bookmark on recommended cards opens `ShortlistSheet` |
| MC-7 | `src/app/company/(tabs)/talent.tsx` | Result count from the API's `total` ("1000+" when `totalCapped`). Add both fields to the page type |
| MC-9 | new `src/app/company/listing/[id]/submitted.tsx` | Title "Your post is on its way.", body "It goes live once approved. We'll notify you when the review is complete.", button "View My Posts". `edit.tsx` replaces to it after submit |
| MC-10, WC-13 | `edit.tsx`; web `src/app/(app)/(company)/company/listings/[id]/edit/components/listing-editor.tsx` and `listings/[id]/preview/page.tsx` | Collab only: checkbox "I confirm this brief follows ASCI disclosure guidelines." Required to submit. Client state only. Web also shows the submitted message after submit |
| MC-11 | `ChatList.tsx` | Company role shows `CompanyTopBar` above the list; keep search |
| MC-12 | `src/app/chat/[threadId].tsx` | Post title under the name. For the company while `!contactsRevealed`: "Phone, email and handles stay hidden until booking." above the composer. Tag "Recorded in chat" on the terms card. Company placeholder "Write a message..." |
| MC-13 | `src/app/notifications.tsx` | Company: hero with unread count; tiles New applicants (sum of `params.count` of `applicants.new_digest`), Negotiation (`negotiation.requested`), Post updates (`listing.*`), over loaded unread items. Icon by type prefix. Action text: "Review applicants", "Review request", "Open chat", "Open wallet". Same icons for talent, no tiles |
| MC-14 | `src/app/company/wallet.tsx`, `src/lib/links.ts` | Packs become pressable. Packs and plans open the website path `company/wallet/buy` (extend `WebPage`). Plan card lists the lines of `perks.features` when it is a string, one per line, plus the existing lines |
| MC-15 | `src/app/company/(tabs)/profile.tsx` | Subtitle from preferences: "Push and email enabled", "Push enabled", "Email enabled" or "Off" |

#### 1.7 Web company

| Gap | Where | Build |
| --- | --- | --- |
| WC-1 | `company/layout.tsx` | `headerExtras`: "Post opportunity" menu with Brand Collab and Casting Call (Casting disabled when unverified, same tooltip as `CreateListingButton`). Not during onboarding. Remove the duplicate buttons from the dashboard header |
| WC-2 | new `src/components/layout/language-menu.tsx` | Header menu English, తెలుగు, हिन्दी using `useUpdateMe({ locale })`. Company and talent |
| WC-3 | `shell-config.tsx`, `desktop-sidebar.tsx`, `mobile-sidebar.tsx`, `company/layout.tsx` | New optional `ShellConfig.sidebarFooter`. Company passes a card: balance (`useWallet`), "Unlock a conversation only when you're ready.", link "View plans". Hidden when collapsed. Badge on Shortlists = total saved talent |
| WC-4 | `company/page.tsx` | Eyebrow: date in IST. Title: greeting + representative's first name. "Need help? Talk to us" links to `/contact` (7.4 points it to support). Bottom banner "Have another role or campaign in mind?" with the post menu |
| WC-5 | same | KPI cards New applicants (sum of APPLIED) and Shortlisted over LIVE posts, beside the existing ones. Use `useQueries` on at most 10 live posts. 4.5 replaces this with one endpoint |
| WC-6 | same | Section for the newest LIVE post: Applied, Shortlisted, Selected, days left, "View pipeline" and "Review now" to its applicants. 4.5 adds Reviewed |
| WC-7 | same | "Recent activity": latest 5 of `useNotifications()`, "View all" to notifications |
| WC-8 | same | "Recommended talent": 4 from `useTalentSearch({ sort: "relevance", kycApproved: "true" })` with View profile and `AddToShortlist`. Link "Explore all talent" |
| WC-9 | `company/talent/page.tsx` | Chips All, Creators, Actors, Models that set `categories` (`""`, `INFLUENCER`, `ACTOR`, `MODEL`). "N talent match your filters" from `firstPage.total` |
| WC-10 | new `src/app/(app)/(company)/company/components/talent-quick-view.tsx` | Dialog opened from a card: photo, name, badges, city, languages, bio, followers, engagement, rate card (`useTalentProfile`), Shortlist, Message, "Full profile". The card title still links to the page |
| WC-12 | `listings/[id]/applicants/page.tsx` | Row actions Shortlist and Decline, as MC-1. Stop row-click propagation |
| WC-14, WT-2 | new `src/components/common/blocked-accounts.tsx`, `src/services/safety.ts` | `useBlocks`, `useUnblockMember` on `GET /blocks`, `DELETE /blocks/:memberId`. Section in company and talent settings: "Blocked member · Since date", Unblock, empty state |
| WC-15 | `src/components/common/report-dialog.tsx` | Details become optional (`minLength: 0`); send `undefined` when empty. Reasons, same seven as mobile: Inappropriate or abusive language `ABUSIVE_LANGUAGE`, Harassment, Fake profile or scam `FAKE_PROFILE`, Asking for money or payment `SCAM`, Misleading or fake listing `SCAM`, Spam, Other. **Keep the existing extra reasons below them.** For the two SCAM choices prefix the label to the details, as mobile does |
| WC-16 | new `src/app/(app)/(company)/company/components/company-search.tsx` | Header search for talent: submit goes to `/company/talent?q=`. 3.5 extends it |

#### 1.8 Web talent

| Gap | Where | Build |
| --- | --- | --- |
| WT-3 | `member/applications/[id]/page.tsx` | Campaign or casting details (`useListingDetail`), attached profile card, audition playback (`GET /media/:id`) with steps Uploading, Uploaded or Failed, Submitted, Viewed; three-step timeline with "Waiting for update" |
| WT-4 | `member/listing/[id]/page.tsx` | Summary above Submit: Final amount (negotiated amount if set, else quote), tag "Negotiated quote" or "My quote", confirmed terms: deliverables, dates, attachments (port the helper of 1.3) |

#### 1.9 Admin

| Gap | Where | Build |
| --- | --- | --- |
| AD-1 | `admin/page.tsx` | "Download report": CSV of all dashboard figures. New `src/lib/csv.ts` `toCsv(rows)`: quotes every cell and prefixes `'` to a cell starting with `=`, `+`, `-`, `@`, tab or CR. Unit test. Move every existing CSV export onto it |
| AD-2 | same, new `src/app/(app)/(admin)/admin/components/line-chart.tsx` | Sign-ups: two lines (dimension TALENT, COMPANY) and totals. Revenue by period: 7 buckets over 30 days. "Growth signal": last bucket against the one before. "Best period": bucket with the largest share. SVG, no library, with a hidden table as `bar-chart.tsx` does |
| AD-3 | same | City in Latest signups |
| AD-4 | `admin/layout.tsx`, `src/services/notifications.ts` | Extend `PortalArea` with `"admin"`: `truecasting://admin/verifications/<kind>` → `/admin/verifications?type=<kind>`; other links → `/admin`. Bell with All and Unread tabs and Mark all as read. Wrap the admin shell in `RealtimeProvider`. More alert types come in 6.6 |
| AD-5 | `admin-header-tools.tsx` | Ctrl+K and ⌘K focus the search; show the hint |
| AD-6 | `admin/page.tsx` | "Needs attention" also lists the 3 oldest company verifications and 3 newest P0/P1 reports, each with Review; "View all". Only sections the role may open |
| AD-7 | `admin/verifications/page.tsx` | "N pending" pill. Column id `VRF-` + first 8 characters, uppercase. "24h timer" = time left, or "Overdue". Updates each minute |
| AD-8 | `admin/verifications/[type]/[id]/page.tsx` | "Review within HH:MM" banner while pending. Company city and category |
| AD-10 | `admin/users/page.tsx` | Export fetches every page (stop at 5,000 rows and say so) |
| AD-11 | `admin/users/[id]/page.tsx` | Section "Basic details" for talent: full name, display name, birth date, city, languages, roles |
| AD-12 | `admin/payments/page.tsx` | "Export finance report" (every page of the current filters). Company column shows `billing.name` |
| AD-13 | `admin/pricing/page.tsx` | Plan editor: "Features" textarea saved as `perks.features` (string, one per line); Seats `perks.seats`; switches `perks.exports`, `perks.verifiedClientBadge`, `perks.prioritySupport`. Preserve unknown keys |
| AD-14 | `admin/analytics/page.tsx` | Tab "Overview" (default) above the existing explorer: KPI cards Talent signups, Company signups, Campaigns created, Applications, Selected, Chat unlocks, Revenue, each with change against the previous equal period; sign-up growth; revenue by period; funnel Applications → Selected; campaigns against unlocks by week; "What changed" from the same numbers. Shortlisted comes in 4.6 |
| AD-15 | `admin/team/page.tsx` | Search, role filter, status filter, "Section access" ("All sections" or "N sections"). "Restore access" for a non-active member: `POST /admin/users/:id/reactivate` with a reason |
| AD-16 | `auth/staff/page.tsx` | Note "Admin accounts are created by Super Admin only." |

---

### Phase 2. Profiles, catalog and privacy

Gaps: MI-8, MI-9, MI-10, MI-13, MI-14, MI-15, MI-16, MI-18, MC-30, MC-32, MC-33.

#### 2.1 Migrations

`20261201000100_profile_enums`:

```sql
ALTER TYPE "KycDocType" ADD VALUE 'BIRTH_CERTIFICATE';
ALTER TYPE "KycDocType" ADD VALUE 'SCHOOL_ID';
CREATE TYPE "TalentLinkKind" AS ENUM ('PORTFOLIO', 'PAST_BRAND');
```

`20261201000200_profile_links_privacy`:

```sql
CREATE TABLE talent_links (
  id uuid PRIMARY KEY,
  talent_id uuid NOT NULL REFERENCES talent_profiles(id) ON DELETE CASCADE,
  kind "TalentLinkKind" NOT NULL,
  label varchar(80) NOT NULL,
  url varchar(500) NOT NULL CHECK (url ~* '^https://'),
  position smallint NOT NULL DEFAULT 0,
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (talent_id, kind, url)
);
ALTER TABLE talent_profiles ADD COLUMN open_to_opportunities boolean NOT NULL DEFAULT true;
ALTER TABLE talent_casting_details ADD COLUMN showreel_url varchar(500);
ALTER TABLE talent_creator_details ADD COLUMN sample_reel_titles text[] NOT NULL DEFAULT '{}';
ALTER TABLE kyc_submissions ALTER COLUMN id_last4 DROP NOT NULL;

INSERT INTO interests (code, labels, sort, active) VALUES
  ('PAID_COLLABS','{"en":"Paid Brand Collabs"}',-8,true),
  ('BARTER_DEALS','{"en":"Barter Deals"}',-7,true),
  ('FEATURE_FILMS','{"en":"Feature Films"}',-6,true),
  ('WEB_SERIES_OTT','{"en":"Web Series / OTT"}',-5,true),
  ('AD_COMMERCIALS','{"en":"Ad Commercials"}',-4,true),
  ('MODELING','{"en":"Modeling"}',-3,true),
  ('VOICE_OVER','{"en":"Voice-Over"}',-2,true),
  ('TECHNICAL_CREW','{"en":"Technical Crew"}',-1,true)
ON CONFLICT (code) DO NOTHING;

UPDATE categories SET labels = jsonb_set(labels, '{en}', '"Brand"')            WHERE code = 'D2C_BRAND';
UPDATE categories SET labels = jsonb_set(labels, '{en}', '"Agency"')           WHERE code = 'AD_AGENCY';
UPDATE categories SET labels = jsonb_set(labels, '{en}', '"Casting director"') WHERE code = 'CASTING_AGENCY';
UPDATE categories SET active = false                                           WHERE code = 'OTT_TEAM';
```

`20261201000300_talent_search_relevance_open_idx` (alone in its file):

```sql
CREATE INDEX CONCURRENTLY talent_search_relevance_open_idx ON talent_profiles
  (((completeness * 1e10 + followers_total + CASE WHEN open_to_opportunities THEN 5e11 ELSE 0 END)::double precision) DESC, id DESC)
  WHERE visibility = 'VISIBLE';
```

Keep the old index. The interest pickers of both apps read the catalog, so MI-18 needs no client code: confirm the eight options show first in both. In `scripts/reference-data.ts`: change the four company labels, remove `OTT_TEAM`, and add `OPPORTUNITY_INTERESTS: [code, label][]` seeded **separately**. Do not add them to `INTERESTS`, because `NICHES` is built from it.

#### 2.2 Links (MI-8, MI-9)

| Route | Access | Body | Result |
| --- | --- | --- | --- |
| `POST /talent/me/links` | TALENT, `memberWrite` | `{ kind, url, label? }`: https, at most 500 characters, label at most 80 | the link |
| `DELETE /talent/me/links/:id` | TALENT, `memberWrite` | | 200 |

- Links are part of `GET /talent/me` as `links: { id, kind, label, url, type }[]`.
- At most 10 per kind: `LINK_LIMIT_REACHED`. A duplicate returns `DUPLICATE_KEY`.
- `label` defaults to "YouTube portfolio" for YouTube hosts, else "Portfolio link". `PAST_BRAND` requires a label. Labels are masked.
- `type`: `PDF` when the path ends in `.pdf`; `SHOWREEL` for youtube.com, youtu.be, vimeo.com; else `PORTFOLIO`.
- The URL must parse, be `https:`, have no credentials, and its host must not be an IP address or `localhost`. The server never fetches it.
- Clear `publicTalentCacheKey` on every change. Include links in `anonymise` and the data export.

Clients: My Profile on mobile (`TalentProfileView` footer area, owner only) and web `member/profile`: card "Portfolio links" with an input, Add, list and remove with confirmation; card "Past brand links" on the creator tab, with a label and URL. Company view: "Portfolio links" with type, label and an open button. Links open only through `openUrl` on mobile and `safe-href` with `rel="noopener noreferrer"` on web.

#### 2.3 Hidden until unlocked (MC-30, decision 5)

In `TalentService`:

```ts
/** Talents this company has an unlocked, not refunded, conversation with. */
private async unlockedTalents(companyId: string, talentIds: string[]): Promise<Set<string>>
// chat_threads WHERE company_id = $1 AND talent_id = ANY($2) AND refund_status <> 'REFUNDED'

private redact(dto: CompanyTalentDto, unlocked: boolean): CompanyTalentDto
// unlocked:  { ...dto, socialLocked: false }
// otherwise: { ...dto, socialLocked: true,
//   social: dto.social.map(s => ({ ...s, handle: null, profileUrl: null })),
//   links:  dto.links.map(l => ({ ...l, url: null })) }
```

Call it at the end of `viewAsCompany` and `viewManyAsCompany`, after the cache (T2). Add `links`, `showreelUrl`, `sampleReelTitles` to `baseDto`. `handle`, `profileUrl` and link `url` become nullable in both clients' types.

- Followers, engagement and badge stay visible.
- Masked bio, pitch and chat rules are unchanged. Handles in chat text stay masked until selection.
- The profile locks again if the credit is refunded.
- When `profileUrl` is null and the handle is visible, clients build the link: `https://www.instagram.com/<handle>`, `https://www.youtube.com/@<handle>`, `https://www.facebook.com/<handle>`.

Clients: "Social profiles" card in the mobile `TalentProfileView` (company view only) and the web one. Locked: platform, followers, engagement, a lock and "Unlock a chat to see handles and links", with the unlock action where a post is known. Unlocked: handle and open button.

Tests (e2e, `marketplace.e2e.test.ts`): a company without a thread gets null handles from `GET /talent/:id`, `GET /applications/:id` and `GET /shortlists/:id`; after `POST /chat/unlock` it gets them; a second company still does not; after a no-reply refund they are null again; the owner always sees their own.

#### 2.4 Open to opportunities (MI-10)

`PUT /talent/me/availability { openToOpportunities }`. Add the field to the own profile. Relevance score without `q` becomes exactly the expression of the new index (T9). Toggle on mobile settings ("Open to opportunities", "Appear higher in relevant searches") and web talent settings.

#### 2.5 Showreel link, reel titles (MI-13, MI-15)

- `castingSchema`: `showreelUrl` nullish, must pass `isSocialPostUrl`. Field "Or paste a link" under the showreel upload, both apps. Shown as a link tile when there is no uploaded showreel.
- `creatorSchema`: `sampleReelTitles: z.array(z.string().trim().max(40)).max(2).default([])`, masked. Optional title under each reel URL, both apps. Used as the tile label.

#### 2.6 Child documents (MI-14)

- `kycSubmissionSchema`: `docType` adds `BIRTH_CERTIFICATE`, `SCHOOL_ID`, valid **only** for subject `CHILD`. For these two `idLast4` must be absent, `idNumber` is rejected, and no hash is stored. Aadhaar and PAN rules are unchanged, including for CHILD.
- `idLast4` becomes `string | null` in responses; clients hide the dots when null.
- Update `KycCheckInput.docType`, both clients' types, and the label maps in admin.
- Clients: the child block offers Birth certificate, School ID, Aadhaar, PAN. Mobile title "Child's birth certificate or school ID".

Tests: each document and subject combination, accepted and refused; guardian consent still needs both approvals.

#### 2.7 Feed total, company types, handle (MI-16, MC-32, MC-33)

- Feed response adds `total: ids.length` and `totalCapped: ids.length === 500`. Both apps show "24 results" or "500+ results".
- Company type pickers need no code; they read the catalog.
- `updateCompanySchema.website`: `z.union([httpUrl, z.string().regex(/^@[A-Za-z0-9._]{2,50}$/)]).nullish()`. Clients stop prefixing `https://` when the value starts with `@`, and render such a value as text. Update the form on mobile onboarding, web sign-up step 2 and company settings. Check every place that links to `website`.

---

### Phase 3. Search, applicants and match

Gaps: MC-16, MC-17, MC-18, MC-19, MC-20, MC-8, MI-11, WC-19, WC-11, and the rest of MI-1 and WC-16.

Migration `20261202000100_search_indexes`: index on `social_accounts(talent_id, engagement_rate)`; GIN on `talent_casting_details(skills)`.

#### 3.1 Match function

New `modules/matching/match.ts` (pure, no imports from Nest) and `match.test.ts`.

```ts
export interface MatchListing { type: "COLLAB" | "CASTING"; categoryCodes: string[]; cityIds: number[]; isRemote: boolean;
  languageCodes: string[]; nicheCodes: string[]; followerMin: number | null; followerMax: number | null;
  roles: { gender: string | null; ageMin: number | null; ageMax: number | null }[] }
export interface MatchTalent { isMinor: boolean; categoryCodes: string[]; cityId: number | null; languageCodes: string[];
  nicheCodes: string[]; followersTotal: number; gender: string | null; screenAgeMin: number | null; screenAgeMax: number | null }
export function matchPercent(listing: MatchListing, talent: MatchTalent): number | null
```

| Criterion | Points | Counts only when | Met when |
| --- | --- | --- | --- |
| Category | 40 | post has categories | any overlap |
| City | 20 | remote, or post has cities | remote, or talent's city listed |
| Language | 20 | post has languages | any overlap |
| Collab: niche | 10 | post has niches | any overlap |
| Collab: followers | 10 | a minimum or maximum is set | inside the range |
| Casting: gender | 10 | some role sets a gender | matches a role, or a role takes any gender |
| Casting: screen age | 10 | some role sets an age | ranges overlap for a role |

Result: `Math.round(100 * earned / possible)`. Minor, or `possible === 0`: `null`. `followerMax` is null until phase 4. Tests: each criterion met, missed and skipped; minor; empty post; full match is 100.

#### 3.2 Where it appears

- Feed items (MI-11): `matchPercent`, for the viewing talent. Compute per page after the card cache. Mobile card tag "96% interest match", web pill.
- Applicants: for that post.
- `GET /talent-search?listingId=` and `GET /talent/:id?listingId=`: `matchPercent` for a post the company owns (otherwise `LISTING_NOT_FOUND`). Without it, the company's newest LIVE post; none: `null`.
- Hide the badge when null.

#### 3.3 Applicants (MC-16, MC-17, MC-18)

`applicantsQuery` adds `verified` (flag), `city`, `languages` (csv), `followersMin`, `followersMax`, `ageMin`, `ageMax`, `gender`, `rateMin`, `rateMax` (paise, on `COALESCE(min_rate_paise, day_rate_paise)`). Export `dobForAge` from the search service and reuse it. Counts ignore filters. Rows add `talent.stageName`, `cityId`, `categoryCodes`, `engagementRate` (primary platform, else first), `pendingNegotiationPaise`, `matchPercent`. Load in batches: no query per row.

Clients: filter sheet on mobile (same chip groups and buckets as `talent.tsx`: Yes for verified; followers 10K–50K, 50K–100K, 100K+; age 18–24, 25–34, 35+; rate Under ₹10K, ₹10K–₹25K, ₹25K+) and a filter panel on web, with Clear all and an active count. Cards show the new fields and "NEGOTIATION REQUEST ₹18,000".

#### 3.4 Talent search (MC-19, MC-20, WC-19)

- Query adds `engagementMin` (0–100), `willingToTravel`, `verifiedStats`, `screenAgeMin`, `screenAgeMax` (ranges overlap). Keep `screenAge`.
- `q` also matches category labels (en, te, hi), city labels, and casting skills (`ILIKE`). Resolve labels to codes from `CatalogService` first, then filter by code.
- Items add `engagementRate`, `nicheCodes`, `reelRatePaise` (rate card `IG_REEL`), `matchPercent`, `shortlistIds`.
- Mobile "Screen age" sends `screenAgeMin/Max`, not `ageMin/Max`. Add Engagement (2%+, 4%+, 6%+), Willing to travel, Verified stats only; show "₹18,000 / reel". Web panel gets the same filters and card fields.

#### 3.5 Company search (WC-16)

`GET /company/search?q=` (COMPANY, `search`, q of 2 to 80) returns `{ talent: {id,name}[], listings: {id,title,status}[], applications: {id,talentName,listingTitle,status}[] }`, at most 5 each, only the company's own posts and applications, talent through the normal visibility rules. The header search becomes a combobox with grouped results and "See all talent".

#### 3.6 Shortlist state and small additions (WC-11, MC-8, MI-1)

- `GET /shortlists` items add `preview: { talentId, name, photo }[]` (3 newest, visible only).
- Web cards and quick view show "Shortlisted" when `shortlistIds` is not empty. A bar appears at the bottom of discovery when something is shortlisted: photos, count, **Compare shortlist** → new page `/company/shortlists/[id]/compare`: up to 4 talent side by side: match, followers, engagement, rate card, day rate, city, languages, verified. With several lists, ask which.
- Mobile shortlisted bar shows up to two names.
- `/applications/mine` items add `listing.shootStart` and `listing.shootEnd`; chat chips show the dates.

Tests: e2e for every filter alone and combined with a cursor; minors never appear to unverified companies under any filter; search never returns another company's data; query count does not grow with page size.

---

### Phase 4. Posts

Gaps: MC-21, MC-25, MC-27, WC-17, WC-18, the rest of AD-14, AD-28.

#### 4.1 Migration `20261203000100_listing_details`

```sql
CREATE TYPE "ProjectType" AS ENUM ('FEATURE_FILM','WEB_SERIES','AD_TVC','MUSIC_VIDEO');
ALTER TABLE listings ADD COLUMN project_type "ProjectType";
ALTER TABLE listings ADD COLUMN follower_max bigint;
ALTER TABLE listings ADD COLUMN ad_disclosure_text varchar(500);
ALTER TABLE listings ADD CONSTRAINT listings_follower_range_chk
  CHECK (follower_min IS NULL OR follower_max IS NULL OR follower_min <= follower_max);
ALTER TABLE applications ADD COLUMN reviewed_at timestamptz(3);
CREATE TABLE listing_view_days (
  listing_id uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  day date NOT NULL, views int NOT NULL DEFAULT 0, PRIMARY KEY (listing_id, day));
```

#### 4.2 Roles without losing applicants (T1). Do this before 4.3

`roleSchema` gains `id: z.uuid().optional()`. `putRoles`, in one transaction with the existing version check:

1. Load current roles with application counts.
2. A submitted id that is not a role of this post: `VALIDATION_ERROR`.
3. Update submitted ids, create those without one, delete the missing ones.
4. Deleting a role with applications: `ROLE_HAS_APPLICANTS` (409), nothing changes.
5. Changing `isChildRole` on a role with applications: the same error.

Both editors send role ids (mobile `edit.tsx` currently strips them; web `listing-editor.tsx` likewise). Tests: applications survive a role edit; both refusals; concurrent edits give `VERSION_CONFLICT`.

#### 4.3 Edit a live post (MC-21)

- `LISTING_TRANSITIONS.revise: { from: ["LIVE"], to: "DRAFT" }`. Route `POST /listings/:id/revise` (COMPANY, `memberWrite`), sets `acceptingApplications: false`. Then the normal editor, submit and review.
- Owner and admin DTO add `previouslyPublished: publishedAt !== null`.
- `approve`: when `publishedAt` is already set, keep `publishedAt` and `slug`, emit `listing.decided` instead of `listing.published` (T3), still notify `listing.approved`.
- `ChatService.unlock` accepts a post that is LIVE, CLOSED, **or** previously published and in DRAFT, UNDER_REVIEW or REJECTED.
- Applying still needs LIVE. Talent who applied still see the post and chat. Admin review shows a "Previously live" pill.
- Clients: Edit on a live post asks "Editing takes this post offline until our team approves the changes. Your applicants and chats stay.", then opens the editor. Status text "Editing, not visible" for a previously published draft.

Tests: the full cycle keeps applications, threads and slug; no second fan-out; the feed and public page hide it meanwhile.

#### 4.4 New fields (MC-25, MC-27)

`patchListingSchema`: `projectType` (casting only, required to submit), `followerMax`, `adDisclosureText` (collab only, at most 500, masked). DTO: `projectType`, `requirements.followerMax`, `disclosures.adText`. Editors: project type chips (Feature Film, Web Series, Ad / TVC, Music Video), follower range from and to, #ad disclosure text. Detail pages and apply show them ("50K–250K", own #ad text above the ASCI text). Existing casting drafts without a type get a clear submit problem; live ones are untouched.

#### 4.5 Views, reviewed, dashboard (WC-17, WC-18)

- View: on `GET /listings/:id` by TALENT on a LIVE post, `SADD` the member to a Redis set per post and IST day (48 h expiry); only when new, upsert `listing_view_days`. Never fail the request because of it.
- Reviewed: `companyView` sets `reviewed_at` once. Applicants page adds `reviewed: number`. It is **not** a status.
- `GET /company/dashboard` (COMPANY): `{ newApplicants, newApplicantsThisWeek, shortlisted, shortlistedListings, activeConversations, unreadReplies, views7d, viewsPrev7d, liveListing: { id, title, cityIds, applyBy, applied, reviewed, shortlisted, selected, newSinceYesterday, recentPhotos } | null }`, cached 30 s per company.
- The web dashboard uses it (drop the per-post queries of WC-5); add Opportunity views with the weekly change, and Reviewed. Mobile home uses it too.

#### 4.6 Metrics (rest of AD-14, AD-28)

In `platform.processor.ts` add `shortlists`, `applications_by_city` and `selections_by_city` (dimension = city id of the talent), and split `unlocks` into dimensions `APPLICANT` and `DIRECT` (by `application_id`). Analytics overview: Shortlisted card and funnel stage, applicant and direct split, selection rate by city against the platform average. Add the names to `ANALYTICS_METRICS`.

---

### Phase 5. Credits, plans and promotion

Gaps: MC-22, MC-23, MC-26, WC-20, WC-21, AD-25, AD-26, AD-27, AD-32, and exports, badge and entitlements of MC-29.

#### 5.1 Migrations

`20261204000100_billing_enums`: `ALTER TYPE "OrderKind" ADD VALUE 'PROMOTION'; CREATE TYPE "InvitationStatus" AS ENUM ('PENDING','ACCEPTED','DECLINED','EXPIRED','CANCELLED'); CREATE TYPE "PromotionKind" AS ENUM ('FEATURED','BOOST');`

`20261204000200_promotions_invitations`:

```sql
CREATE TABLE promotion_products (
  code varchar(32) PRIMARY KEY, kind "PromotionKind" NOT NULL, labels jsonb NOT NULL CHECK (labels ? 'en'),
  days int NOT NULL CHECK (days BETWEEN 1 AND 90), price_paise bigint NOT NULL CHECK (price_paise >= 0),
  active boolean NOT NULL DEFAULT true, sort int NOT NULL DEFAULT 0);
INSERT INTO promotion_products (code, kind, labels, days, price_paise, sort) VALUES
  ('FEATURED_7D','FEATURED','{"en":"Featured for 7 days"}',7,149900,0),
  ('TOP_SEARCH_3D','BOOST','{"en":"Top of search for 3 days"}',3,79900,1);
ALTER TABLE listings ADD COLUMN boosted_until timestamptz(3);
ALTER TABLE listings ADD COLUMN promotion_choice varchar(32) REFERENCES promotion_products(code);
ALTER TABLE credit_packs ADD COLUMN is_popular boolean NOT NULL DEFAULT false;
ALTER TABLE plans ADD COLUMN provider_plan_amount_paise bigint;
ALTER TABLE talent_creator_details ADD COLUMN rate_card_updated_at timestamptz(3);
CREATE TABLE invitations (
  id uuid PRIMARY KEY,
  listing_id uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES company_profiles(id) ON DELETE CASCADE,
  talent_id uuid NOT NULL REFERENCES talent_profiles(id) ON DELETE CASCADE,
  invited_by uuid NOT NULL, message varchar(500),
  status "InvitationStatus" NOT NULL DEFAULT 'PENDING', thread_id uuid,
  expires_at timestamptz(3) NOT NULL, responded_at timestamptz(3),
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (listing_id, talent_id));
CREATE INDEX invitations_talent_idx ON invitations (talent_id, created_at DESC);
INSERT INTO credit_packs (id, code, labels, credits, price_paise, active, sort, is_popular, updated_at) VALUES
  (gen_random_uuid(),'MINI_10','{"en":"Mini pack"}',10,79900,true,0,false,now()),
  (gen_random_uuid(),'VALUE_25','{"en":"Value pack"}',25,179900,true,1,true,now()),
  (gen_random_uuid(),'BEST_50','{"en":"Best value"}',50,299900,true,2,false,now())
ON CONFLICT (code) DO NOTHING;
INSERT INTO plans (id, code, labels, price_paise, interval, credits_per_period, featured_listings_per_period, perks, active, sort, updated_at) VALUES
  (gen_random_uuid(),'STARTER','{"en":"Starter"}',299900,'MONTH',40,2,
   '{"seats":3,"exports":true,"verifiedClientBadge":true,"prioritySupport":true,"features":"3 team seats\nUnlimited listings · 2 featured slots\nSaved talent lists, applicant filters and exports\nVerified Client badge\nPriority support"}',true,0,now()),
  (gen_random_uuid(),'GROWTH','{"en":"Growth"}',999900,'MONTH',150,8,
   '{"seats":10,"exports":true,"verifiedClientBadge":true,"prioritySupport":true,"features":"10 team seats\nUnlimited listings · 8 featured slots\nSaved talent lists, applicant filters and exports\nVerified Client badge\nPriority support"}',true,1,now())
ON CONFLICT (code) DO NOTHING;
```

Prices are before GST, as everywhere else. The inserted plans and packs are the Figma ones; admin can edit them.

#### 5.2 Unlock price (MC-23)

- `PricingSettings` adds `outreachCostLow` 2, `outreachCostHigh` 3, `outreachFollowerThreshold` 100000 (keys `outreach_cost_low`, `outreach_cost_high`, `outreach_follower_threshold`) in `PRICING_DEFAULTS`, `PRICING_KEYS`, `reference-data.ts`, and the validation of `PUT /admin/pricing-settings`.
- Pure `unlockPrice({ hasApplication, hasAcceptedInvitation, followersTotal }, settings)` in `modules/credits/unlock-price.ts`, with unit tests at 100,000 and 100,001. `hasApplication` is true for any status except WITHDRAWN.
- `ChatService.unlock` charges it. The refund already returns the exact debit: do not change it.
- `GET /chat/unlock-quote?listingId&talentId` → `{ cost, kind: "APPLICANT" | "DIRECT", balance, threadId: string | null }`.
- `POST /chat/unlock` accepts optional `expectedCost`; a different price returns `UNLOCK_PRICE_CHANGED` (409) with the new cost, before charging. Both clients send it and show the quote. Text: "1 credit for applicants · 2–3 credits for direct outreach", built from settings.
- Update every text that promises "1 credit" in the app and `public/llms*.txt` pricing lines.

Tests: both prices; a withdrawn application pays outreach; the refund equals the charge; price change between quote and unlock charges nothing.

#### 5.3 Invitations (WC-20)

New module `modules/invitations`.

| Route | Access | Rule |
| --- | --- | --- |
| `POST /invitations` `{ listingId, talentId, message? }` | COMPANY, verified, `unlock` | LIVE own post; talent visible to this company; no application, thread or invitation for the pair (`ALREADY_INVITED`, `ALREADY_APPLIED`); adults only on non-child posts, minors only on posts with child roles. Expires in 14 days |
| `GET /invitations/sent?listingId` | COMPANY | cursor list |
| `GET /invitations/mine` | TALENT | cursor list with post card data |
| `POST /invitations/:id/accept`, `/decline` | TALENT, `memberWrite` | only PENDING and not expired, else `INVITATION_CLOSED` |
| `POST /invitations/:id/cancel` | COMPANY | only PENDING |

Accept, in one transaction: claim PENDING → ACCEPTED; post still LIVE, else `LISTING_NOT_LIVE`; lock the wallet; with enough balance charge `unlockCost` (reason `UNLOCK`, ref `THREAD`), create the thread with `refund_status = 'NOT_DUE'` (the talent has answered) and read states, set `thread_id`. Without balance: stay ACCEPTED with no thread and tell the company; its later unlock costs the applicant price. Blocks either way: `INVITATION_NOT_FOUND`. Job `invitations.expire` hourly.

Notifications: `invitation.received` (talent), `invitation.accepted`, `invitation.declined` (company), category `APPLICATION_STATUS`, push. Deep link `truecasting://invitations` → talent Applications.

Clients: company quick view and talent profile "Invite to opportunity" with post picker and message, plus "Messaging this talent uses 1 credit after they accept your invitation." Talent Applications (mobile and web): "Invitations" section with post, message, View, Accept, Decline.

Tests: double accept; two accepts with balance for one; expired; blocked; minors; low balance then later unlock.

#### 5.4 Promotion (MC-26, AD-27, AD-32)

- `catalog()` adds `promotions: { code, kind, label, days, pricePaise, gstPaise, totalPaise }[]`. Keep `featuredListing`, with `perDay` = featured price divided by its days, for older app builds.
- `POST /listings/:id/promote { productCode, billing? }` (COMPANY, `purchase`, `@Idempotent`): LIVE own post; FEATURED with a free plan slot uses the slot; otherwise an order of kind `PROMOTION`, `itemRef` = post id, product code and days in `billingSnapshot`. Fulfilment: FEATURED → `setFeatured(days)`, BOOST → the same logic on `boosted_until`.
- `POST /listings/:id/feature` stays for older clients but always means `FEATURED_7D` and ignores `days`. A plan slot is always 7 days.
- Feed score: +2000 while `boosted_until > now()`, above featured (+1000). `featured.expire` also clears expired boosts. Card tag "Top of search".
- Draft choice: `promotionCode` in `patchListingSchema` → `promotion_choice`. Editor step 3 "Listing type": Free, Featured, Top of search. On approval: FEATURED with a free slot is applied automatically; otherwise the owner page shows "Your post is live. Complete payment to feature it." No charge before approval.
- Web `feature-listing-dialog.tsx` becomes the product picker. Mobile shows the choice and opens the website to pay.
- Admin pricing: products table (price, days, active), `GET/PUT /admin/promotion-products/:code` (`pricing.manage`, audited). Remove the per-day and max-days fields from the page; keep the settings. Landing pricing page shows the two products.

#### 5.5 Plans and wallet (MC-22, MC-29)

- `modules/billing/entitlements.service.ts`: `forCompany(companyId)` → `{ seats, exports, verifiedClientBadge, prioritySupport }` from the ACTIVE subscription's `perks`, else `{ 1, false, false, false }`. Cached 60 s, cleared on subscription change.
- `GET /billing/subscriptions/current` → `{ subscription: { id, status, plan, currentPeriodEnd, cancelAtPeriodEnd, featuredRemaining } | null, entitlements }`.
- Wallet (web and mobile): "Current plan" card, "Pay as you go" when null; POPULAR tag; ledger rows add `subject: { talentName, listingTitle, amountPaise, description } | null`, resolved in batches (`THREAD`, `ORDER`).
- Verified client badge: company summary adds `clientBadge`; pill "Verified Client" on cards and post detail. Clear the summary cache with the entitlements.
- Exports: `GET /listings/:id/applicants/export` and `GET /shortlists/:id/export` → `{ fileName, csv }`. Without entitlement `PLAN_REQUIRED` (403). New policy `companyExport` 20 per day. At most 5,000 rows. Same formula protection as `src/lib/csv.ts`. **Never contains handles, links, phone or email.** The buttons show a plan hint when not entitled.
- WC-21: company talent view adds `responseMinutes` (median of the last 20 threads with a first reply, null below 3), `rateCardUpdatedAt` (column `rate_card_updated_at`, set only when the saved card differs from the stored one; null: hide the line), and an optional `note` (at most 60, masked) on each rate-card item in the DTO. Keep notes in `mergeRateCard` of task 1.1. Show "< 3h", "Updated 6 days ago", notes.

#### 5.6 Payment interface (T4, T5, T6). Needed by Razorpay

Change `core/adapters/adapters.ts`:

```ts
export type PaymentEvent =
  | { kind: "payment"; type: "payment.captured" | "payment.failed"; eventId: string; providerOrderId: string | null;
      providerPaymentId: string; amountPaise: bigint; method?: string; raw: Record<string, unknown> }
  | { kind: "refund"; type: "refund.processed"; eventId: string; providerOrderId: string | null;
      providerPaymentId: string; amountPaise: bigint; raw: Record<string, unknown> }
  | { kind: "subscription"; type: "subscription.charged" | "subscription.pending" | "subscription.halted" | "subscription.ended";
      eventId: string; providerSubscriptionId: string; providerPaymentId: string | null; amountPaise: bigint | null;
      raw: Record<string, unknown> }
  | { kind: "ignored"; type: string; eventId: string; raw: Record<string, unknown> };
// PaymentProvider
parseEvent(rawBody: Buffer, headers: Record<string, string | string[] | undefined>): PaymentEvent;
ensurePlan(input: { code: string; label: string; amountPaise: bigint; interval: "MONTH" | "QUARTER" | "YEAR" }): Promise<{ providerPlanId: string }>;
createSubscription(input: { subscriptionId: string; providerPlanId: string; interval: "MONTH" | "QUARTER" | "YEAR" }):
  Promise<{ providerSubscriptionId: string; checkout: Record<string, unknown> }>;
cancelSubscription(providerSubscriptionId: string, atPeriodEnd: boolean): Promise<void>;
fetchOrderPayment(providerOrderId: string): Promise<
  { status: "PAID"; providerPaymentId: string; amountPaise: bigint; method?: string } | { status: "FAILED" | "PENDING" } | null>;
```

- `subscribe`: create the subscription (CREATED) and the first `PLAN_PERIOD` order **without** calling `payments.createOrder`. `ensurePlan` for the GST-inclusive total when `providerPlanId` is null or `provider_plan_amount_paise` differs (existing subscribers keep their old price). Then `createSubscription`; return its checkout.
- `subscription.charged`: find the subscription. Already a payment with that id: done. First charge uses the waiting CREATED order; renewals create an order copied from the last order's billing snapshot. Then `fulfil`.
- `subscription.pending` → PAST_DUE. `halted` or `ended` → EXPIRED, `featuredRemaining` 0, clear entitlements.
- Unknown order or subscription, and `ignored`: store, log, succeed (T4).
- `reconcile`: PAID → `fulfil` with the fetched payment. Run `payments.reconcile` every 15 minutes instead of daily.
- `lapseSubscriptions`: an ACTIVE subscription past its end gets 3 days of PAST_DUE grace, then EXPIRED. PAST_DUE keeps entitlements.
- Update the fake adapter to the same interface, with a fake subscription checkout page that posts a signed `subscription.charged`. Update its tests.

Tests: duplicate and out-of-order events; first charge and renewal each grant once; amount mismatch refused; captured payment of an unknown order succeeds; lost webhook recovered by reconcile; cancel at period end.

#### 5.7 Admin billing (AD-25, AD-26)

- `GET /admin/billing/summary?from&to` → pack sales and count, subscription revenue and active plans, promotion revenue and count. Three cards.
- `GET /admin/orders` adds `q` (company name or invoice number), `from`, `to`; rows add `companyName`, `invoice: { id, invoiceNumber } | null`; `GET /admin/invoices/:id/pdf` (audited).
- `GET /admin/credits/ledger`: `companyId` optional; `q`, `movement` (IN, OUT), `reason`, `from`, `to`; rows add `companyName` and `subject`. Keyset on `id`.
- Page: Transactions and Credits log with search, filters and a date range. Adjust credits needs a chosen company, found by name.

---

### Phase 6. Admin data

Gaps: AD-17, AD-18, AD-19, AD-20, AD-21 (part), AD-22, AD-23, AD-24, AD-29, MC-24, MC-28.

#### 6.1 Migrations

`20261205000100_staff_enums`: add values to `"NotificationCategory"`: `STAFF_VERIFICATION`, `STAFF_LISTING`, `STAFF_REPORT`, `STAFF_PAYMENT`, `STAFF_SUMMARY`.

`20261205000200_admin_data`:

```sql
ALTER TABLE "Member" ADD COLUMN staff_phone varchar(16);
CREATE TABLE company_representative_ids (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES company_profiles(id) ON DELETE CASCADE,
  doc_type "KycDocType" NOT NULL CHECK (doc_type IN ('AADHAAR','PAN')),
  id_last4 varchar(4) NOT NULL, doc_media_id uuid NOT NULL,
  status "ReviewStatus" NOT NULL DEFAULT 'PENDING', reason text,
  submitted_at timestamptz(3) NOT NULL DEFAULT now(),
  reviewed_by uuid, reviewed_at timestamptz(3), documents_purged_at timestamptz(3),
  CHECK (status <> 'REJECTED' OR reason IS NOT NULL));
CREATE UNIQUE INDEX company_rep_ids_one_open ON company_representative_ids (company_id) WHERE status = 'PENDING';
```

Do not store staff phones in `phone_e164`: that column is unique and is the sign-in identity of members.

#### 6.2 Verification queues (AD-20)

`GET /admin/verifications/:type` adds `representatives` to the types, `status` optional (absent = all), `q` (name, GSTIN, or id with or without `VRF-`), `sort` = `oldest` (default, SLA ending soon) or `newest`. Rows add:

| Type | Fields |
| --- | --- |
| companies | `categoryCode`, `documentsCount` |
| kyc | `name`, `categoryCodes`, `hasSelfie` |
| minors | `childName`, `age`, `documentsCount`, `documentsRequired: 4` |
| representatives | `companyName`, `representativeName`, `docType` |

Page: search, "All statuses", sort, columns Name, Profile type, Submitted, Documents, Status, 24h timer.

#### 6.3 Verification detail (AD-21) and representative ID (MC-24)

- `documents` add `fileName`, `sizeBytes`, `readable` (status `READY`). KYC detail adds `talent: { fullName, displayName, dob, isMinor, cityId, categoryCodes }`. Minors add `guardian: { name, relationship, phone, email }`.
- `GET /admin/verifications/minors/:id/consent.pdf`: generated with `pdfkit` on request (child, guardian, relationship, consent text and version, time). `documents.view`, audited. Listed as the fourth document.
- Every staff view stays audited. No face or name match anywhere.
- Representative ID: `POST /company/me/representative-id { docType, idLast4, docMediaId }` and `GET` (COMPANY); media kind `KYC_DOC` becomes uploadable by COMPANY (`media.policy.ts`), still private. Approve and reject through the existing admin routes. Included in `kyc.retention` purge and account deletion. Notifications `company.rep_id_approved`, `company.rep_id_rejected`.
- Company profile (mobile and web settings): row "Representative ID" with status and upload. It does **not** block any feature.

#### 6.4 Reports (AD-22, rest of AD-9)

`adminReportsQuery`: `source` accepts a csv list, `q` (id, reason, name), `sort` = `priority` (default), `newest`, `oldest`, and `status` adds `ALL`. Rows add `reporterName`, `targetName`, `targetLabel` ("Vikram → Sana", "Campaign: …"), `excerpt` (masked text, at most 80 characters). Batched lookups. Page: search, sort, Case and Details columns. User reports sends `source=CHAT,PROFILE,LISTING`.

#### 6.5 Users (AD-23, AD-24)

- `GET /admin/users` adds `city`, `verified`. Rows add for talent `categoryCodes`, `cityId`, `badges` (ID, Stats, Guardian), `applicationsCount`; for companies `categoryCode`, `cityId`, `campaignsCount`, `credits`, `planLabel`; for suspended `statusReason`, `statusChangedAt`, `suspendedUntil`, `actionedBy`. Counts with grouped queries.
- `GET /admin/users/:id` adds `talentDetail` (`TalentService.ownView`): social with badge, niches, rate card, casting details, media counts. `companyDetail`: category, city, plan, listings count.
- Page: city and verification filters, columns per tab, Profile, Applications and Reports sections. Full CSV includes the new columns.

#### 6.6 Dashboard, search, alerts (AD-17, AD-18, AD-19)

- Dashboard adds `trends` (talent, companies, revenue against the previous month to date; campaigns created this week), `urgent` (verifications with under 4 h left, P0 and P1 reports, suspensions ending within 24 h), `revenueTargetPaise`. Target stored in `app_config.monthly_revenue_target_paise`, edited in Pricing settings. The revenue chart shows a target line when set.
- `GET /admin/search?q` → `{ users, reports, payments, listings }`, at most 5 each, **each group only if the caller holds that section's permission**.
- New types: `admin.company_verification`, `admin.kyc_submitted`, `admin.minor_submitted`, `admin.listing_submitted`, `admin.report_high_priority`, `admin.payment_failed`, `admin.large_purchase` (₹50,000 or more), `admin.appeal_received`. Recipients: new helper `modules/admin/staff-directory.ts`, `staffWithPermission(tx, permission)`: ACTIVE members with role Admin or Support whose staff role sections grant the permission (`SECTION_PERMISSIONS`). Use it in place of the direct lookup in `verification.processor.ts:51`, where it needs `verifications.review`. Deep links `truecasting://admin/<section>/<id>`, mapped in `webPathForDeepLink`. Add titles and bodies to `core/i18n/{en,te,hi}.json`.
- `GET/PUT /me/notification-preferences` returns the five staff categories (channel EMAIL) for staff and the existing seven for members. In-app alerts are always created; the preference controls email.
- Job `admin.daily_summary`, cron `0 9 * * *`: email to staff with `STAFF_SUMMARY` on: pending verifications, overdue, open P0 and P1 reports, posts under review, yesterday's sign-ups and revenue (revenue only to holders of `payments.manage`).
- Settings page: the five switches.

#### 6.7 Staff profile (AD-29)

- `PATCH /admin/me { phone }` (E.164 or null), stored in `staff_phone`.
- `POST /admin/me/email { newEmail, password, totpCode }` then `POST /admin/me/email/confirm { code }`: password and TOTP are required (TOTP when enrolled), 6-digit code to the **new** address (15 minutes, 5 attempts, hashed in Redis), notice to the old address, other sessions revoked, audited. Taken email: the same response, no code sent.

#### 6.8 Company chats (MC-28)

- Thread DTO adds `talent.photo` (batched, only for companies).
- `GET /chat/leads` (COMPANY): SHORTLISTED applications without a thread: `{ applicationId, talentId, name, photo, listing, cost }`. Shown as muted rows "Unlock (1 credit)" under the threads on mobile and web; pressing opens the unlock dialog.

Tests for phase 6: each route per permission, with 403 without it; search never leaks a section; email change needs both factors and cannot be brute forced; rep ID document not readable by another company; retention purges it.

---

### Phase 7. Support chat and appeals

Gaps: AD-30, AD-33, priority support of MC-29.

#### 7.1 Migration `20261206000100_support`

```sql
CREATE TYPE "SupportCategory" AS ENUM ('ACCOUNT','PAYMENT','VERIFICATION','TECHNICAL','APPEAL','OTHER');
CREATE TYPE "SupportStatus" AS ENUM ('OPEN','WAITING_USER','RESOLVED');
CREATE TABLE support_threads (
  id uuid PRIMARY KEY,
  member_id uuid NOT NULL REFERENCES "Member"(id) ON DELETE CASCADE,
  category "SupportCategory" NOT NULL, subject varchar(120) NOT NULL,
  status "SupportStatus" NOT NULL DEFAULT 'OPEN', priority boolean NOT NULL DEFAULT false,
  assigned_to uuid, unread_user int NOT NULL DEFAULT 0, unread_staff int NOT NULL DEFAULT 0,
  last_message_at timestamptz(3) NOT NULL DEFAULT now(), resolved_at timestamptz(3),
  created_at timestamptz(3) NOT NULL DEFAULT now(), updated_at timestamptz(3) NOT NULL DEFAULT now());
CREATE INDEX support_threads_member_idx ON support_threads (member_id, last_message_at DESC, id DESC);
CREATE INDEX support_threads_inbox_idx ON support_threads (status, priority DESC, last_message_at DESC, id DESC);
CREATE TABLE support_messages (
  id bigserial PRIMARY KEY,
  thread_id uuid NOT NULL REFERENCES support_threads(id) ON DELETE CASCADE,
  sender_member_id uuid, from_staff boolean NOT NULL, body_enc text NOT NULL, client_msg_id uuid,
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (sender_member_id, client_msg_id));
CREATE INDEX support_messages_thread_idx ON support_messages (thread_id, id DESC);
UPDATE staff_roles SET sections = array_append(sections, 'support')
  WHERE (is_system OR name IN ('Trust & Safety Lead','Support Moderator')) AND NOT 'support' = ANY(sections);
```

It is a separate module from marketplace chat: no credits, masking, refunds or agreed terms. Bodies are encrypted with `encryptField`.

#### 7.2 API: new module `modules/support`

Permission `support.manage` (Admin and Support) in `PERMISSIONS`; section `support: ["support.manage"]` in `SECTION_PERMISSIONS`; add to the web `Permission` and `AdminSection` types and to `SECTIONS` in the team page.

| Route | Access |
| --- | --- |
| `GET /support/threads`, `GET /support/threads/:id` | signed-in member (talent or company), `@AllowSuspended` |
| `POST /support/threads { category, subject, text, clientMsgId }` | same, policy `supportOpen` (5 per day). At most 5 unresolved: `SUPPORT_LIMIT_REACHED`. `APPEAL` (AD-30) only while suspended (`APPEAL_NOT_AVAILABLE`), one open at a time |
| `GET /support/threads/:id/messages?before&after&limit` | same |
| `POST /support/threads/:id/messages { text, clientMsgId }` | same, policy `supportSend` (20 per minute, 200 per day). Idempotent on `clientMsgId`. Writing to a RESOLVED thread reopens it |
| `POST /support/threads/:id/read` | same |
| `GET /admin/support/threads?status&category&priority&assigned&q` | staff, `support.manage` |
| `GET /admin/support/threads/:id` | staff; audited; includes a member summary and link |
| `POST /admin/support/threads/:id/{messages,assign,resolve,reopen,read}` | staff, `adminWrite`, audited |

- Text 1 to 4000 characters, stored exactly, rendered as plain text (never HTML or markdown).
- A thread that is not the member's: `THREAD_NOT_FOUND` (no existence leak). Staff cannot open support threads as a member.
- `priority` is copied at creation from `EntitlementsService.prioritySupport`.
- Staff reply sets WAITING_USER; a user reply sets OPEN.
- Notifications: `support.reply` to the member (category `ACCOUNT`, push, email; deep link `truecasting://support/<id>`), `admin.support_message` to staff holding the permission when the thread is new or unassigned, else to the assignee. `admin.appeal_received` for APPEAL.
- Account deletion deletes bodies; data export includes the member's messages.

#### 7.3 Realtime

`RealtimeService.emitToRoom(room, event, payload)`. Members receive `support.message` and `support.updated` in `member:{id}`. In `ChatGateway.onConnected`, a staff socket with `support.manage` joins `staff:support`; on the 15-minute revalidation leave it when the permission is gone. Staff receive the same events there. Suspended members may already connect. Document in `docs/REALTIME.md`.

#### 7.4 Clients

- Mobile: `src/app/support/index.tsx` (list, new conversation), `src/app/support/[id].tsx` (conversation: pending, failed and retry states as in marketplace chat). Entry: Settings → Help centre → "Chat with support" (both roles); company profile → "Report a problem". The guard must let a suspended account reach `/support`. Email support stays.
- Web: `src/app/(app)/(talent)/member/support` and `(company)/company/support`, shared component `src/components/support/`. Links: sidebar, brand menu, WC-4 "Talk to us". `SuspendedScreen` gains "Appeal this decision" (suspended only, not blocked), which opens an inline appeal form without the app shell. The portal layouts must render it for suspended users.
- Admin: `/admin/support` inbox (tabs Open, Waiting, Resolved; filters; priority first; unread badge in the sidebar), `/admin/support/[id]` conversation with a member panel, assign, resolve, and Reactivate for appeals (`users.moderate`). AD-33: sidebar card "Need admin support?" opens the inbox.
- Hooks: `src/services/support.ts`, `my-expo-app/src/api/support.ts`, keys `support.*`.

Tests: a member cannot read, write or list another's thread; a company cannot see a talent's; suspended can write, blocked cannot; staff without the section get 403 and no socket event; idempotent send; reopen; unread counts on both sides; limits; appeal rules; script tags are shown as text.

---

### Phase 8. Google sign-in and social connect

Gaps: MI-12, MI-17.

#### 8.1 Migration `20261207000100_identities`

```sql
CREATE TYPE "IdentityProvider" AS ENUM ('GOOGLE');
CREATE TABLE member_identities (
  id uuid PRIMARY KEY,
  member_id uuid NOT NULL REFERENCES "Member"(id) ON DELETE CASCADE,
  provider "IdentityProvider" NOT NULL, subject varchar(255) NOT NULL,
  email citext, created_at timestamptz(3) NOT NULL DEFAULT now(), last_used_at timestamptz(3),
  UNIQUE (provider, subject), UNIQUE (member_id, provider));
```

#### 8.2 API (MI-17)

`core/adapters` gains `GOOGLE_VERIFIER`; implementation `integrations/google-identity/`. No new dependency: fetch `https://www.googleapis.com/oauth2/v3/certs` (cache by `Cache-Control`, refetch once on an unknown `kid`), build the key with `crypto.createPublicKey({ key: jwk, format: "jwk" })`, then `jsonwebtoken.verify(token, key, { algorithms: ["RS256"], audience: GOOGLE_CLIENT_IDS, issuer: ["https://accounts.google.com", "accounts.google.com"], maxAge: "5m" })`, and require `email_verified === true`.

`POST /auth/google { idToken, deviceId?, accountType?, consents? }`, public, `@RequireTrustedOrigin`, policy `googleSignIn` (per IP, 30 per 15 minutes, fail closed). Same response as `otp/verify`. Order:

1. `FEATURE_GOOGLE_LOGIN` off: `GOOGLE_LOGIN_DISABLED`.
2. Verify the token: any failure is `GOOGLE_TOKEN_INVALID` (401), without detail.
3. Find the identity by subject; else a member with that email **whose `emailVerifiedAt` is set** and role `member` → link. A member with that email but unverified: `GOOGLE_EMAIL_CONFLICT` (409), never linked.
4. Staff: `FORBIDDEN`, always, even if linked.
5. New member without `accountType`: `NEW_MEMBER_ACCOUNT_TYPE_REQUIRED`; without `consents`: `CONSENT_REQUIRED`. **The token is not consumed here.**
6. Consume: Redis `SET NX` on the SHA-256 of the token for 10 minutes; already present: `GOOGLE_TOKEN_INVALID`.
7. Serializable transaction, as `OtpService.verify`: find or create, provision, consents, identity. New members get `email`, `emailVerifiedAt`, names from the token.
8. `assertCanSignIn`, `issueSession`. A different `accountType`: `ACCOUNT_TYPE_MISMATCH`.

Deletion (`deletion.controller.ts`): a member with neither phone nor password confirms with `googleIdToken`, verified the same way, whose subject must equal their identity. `GET /auth/config` adds `googleLogin` and the public web client id. Add `googleLogin` to the feature flags and app config.

#### 8.3 Clients (MI-17)

- Mobile: `@react-native-google-signin/google-signin` (config plugin, **new native build**), configured with the web client id. Button "Continue with Google" and "OR" on sign-in and sign-up when the flag is on. On sign-up the terms checkbox must be ticked first. A new account goes to the existing role screen, which repeats the call with `accountType` and consents; hold the token in memory only and ask again if it is older than 4 minutes. Welcome gains the outline button "Add an existing account" → `/sign-in`.
- Web: Google Identity Services on `/auth/sign-in` and `/auth/signup`. CSP on `/auth/*` only: `frame-src` and `connect-src` `https://accounts.google.com/gsi/`, `style-src` `https://accounts.google.com/gsi/style`, plus the script host in development (production uses the nonce and `strict-dynamic`). COOP per T10. Company sign-up step 1 still collects name and work email after Google.
- Account deletion on both apps offers Google confirmation when that is the only factor.

Known limit: someone who signed up by phone and later uses Google gets a separate account, because a phone account has no verified email to match.

Tests with a locally generated RSA key and JWKS: valid; wrong audience, issuer, algorithm (`none`, HS256), expired, unverified email, replay; unverified-email takeover refused; staff refused; two parallel first sign-ins create one member; the same token still works after an error of step 5.

#### 8.4 Social connect (MI-12)

- `SOCIAL_PROVIDER=oauth` with per-platform credentials; a platform without credentials keeps manual entry. Interface `SocialConnector { authorizeUrl(state), exchange(code), fetchStats(tokens), refresh(tokens), revoke(tokens) }` in `integrations/social-youtube`, `social-meta`.
- `POST /talent/me/social/:platform/connect` → `{ url }`. State: 32 random bytes, Redis, 10 minutes, bound to the member and platform, single use; PKCE for Google. `GET /social/callback/:platform` (public): validates state, exchanges, stores tokens with `encryptField`, sets `connection = OAUTH`, `verified = true`, `external_id`, then redirects to a fixed web or app path. Never redirect to a URL from the request.
- YouTube: scope `youtube.readonly`; channels (`statistics`) and the last 10 videos. Instagram (professional accounts) and Facebook Pages through Meta, version from `META_GRAPH_VERSION`. Engagement = average of (likes + comments) over views (YouTube) or followers (Meta), last 10 posts, two decimals.
- Job `social.refresh` daily: stats older than 24 h; a revoked token clears `verified` and falls back to self-reported. `DELETE /talent/me/social/:platform` also revokes. An external account already connected elsewhere: `SOCIAL_ACCOUNT_TAKEN`.
- Editing numbers by hand is refused while connected. Minors cannot connect.
- Clients: "Connect" on each platform when enabled, else the existing form. Badge "Verified stats".

---

### Phase 9. Company teams

Gaps: WC-22, team seats of MC-29.

#### 9.1 Migration `20261208000100_company_teams`

```sql
CREATE TYPE "CompanyMemberRole" AS ENUM ('OWNER','MEMBER');
CREATE TYPE "CompanyMemberStatus" AS ENUM ('ACTIVE','SEAT_LOCKED','REMOVED');
CREATE TABLE company_members (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES company_profiles(id) ON DELETE CASCADE,
  member_id uuid NOT NULL UNIQUE REFERENCES "Member"(id) ON DELETE CASCADE,
  role "CompanyMemberRole" NOT NULL, status "CompanyMemberStatus" NOT NULL DEFAULT 'ACTIVE',
  created_at timestamptz(3) NOT NULL DEFAULT now(), updated_at timestamptz(3) NOT NULL DEFAULT now());
CREATE UNIQUE INDEX company_members_one_owner ON company_members (company_id) WHERE role = 'OWNER';
CREATE TABLE company_invites (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES company_profiles(id) ON DELETE CASCADE,
  email citext NOT NULL, name varchar(120) NOT NULL, token_hash varchar(64) NOT NULL UNIQUE,
  invited_by uuid NOT NULL, expires_at timestamptz(3) NOT NULL,
  accepted_at timestamptz(3), revoked_at timestamptz(3), created_at timestamptz(3) NOT NULL DEFAULT now());
CREATE UNIQUE INDEX company_invites_one_open ON company_invites (company_id, email)
  WHERE accepted_at IS NULL AND revoked_at IS NULL;
INSERT INTO company_members (id, company_id, member_id, role)
  SELECT gen_random_uuid(), id, member_id, 'OWNER' FROM company_profiles;
```

`company_profiles.member_id` stays and always means the **owner**. Write ADR `docs/adr/0007-company-teams.md`. `CompanyService.createProfile` also inserts the OWNER row.

#### 9.2 Session and access

- `SessionService.build`: for COMPANY members take `companyId` from `company_members` (status ACTIVE) and `companyVerified` from that company. `AuthUser` adds `companyRole: "OWNER" | "MEMBER" | null` and `companySeatLocked: boolean`.
- Decorator `@CompanyOwner()` in `access.decorators.ts`, enforced by `AccessGuard` (`COMPANY_OWNER_REQUIRED`). Apply to: `PUT /company/me`, work-email routes, `POST /company/me/verification`, `POST /company/me/representative-id`, every billing mutation (`orders`, `subscriptions`, `promote`, `feature`), invoices, team mutations.
- Members of a company whose owner is not ACTIVE (suspended, blocked or deleted) are treated as seat-locked until the owner is restored. Suspending or restoring an owner refreshes the sessions of all members.
- A seat-locked member: every `@AccountType("COMPANY")` route returns `COMPANY_SEAT_LOCKED` (403), except support, `/me`, notifications and sessions.
- Members may post, review, shortlist, select, chat, unlock, invite talent and spend credits.

#### 9.3 Replace every single-owner assumption (T7)

New `modules/company/company-directory.service.ts`: `activeMemberIds(companyId)`, `isActiveMember(companyId, memberId)`, `ownerId(companyId)`.

| File | Lines at baseline | Change |
| --- | --- | --- |
| `chat/chat.service.ts` | 176, 212, 371, 508, 791 | Company side = `thread.companyId === user.companyId`; talent side unchanged. `participantThread` needs `companyId` in its user argument: update the gateway, reports and export callers |
| same | 252 | Inbox filter by `companyId` |
| same | 114, 137 | Keep `companyMemberId` as who unlocked; create read states for **all** active members |
| same | 375, 418 | Recipients: talent, or all active members. Read states and `thread.updated` for each except the sender |
| same | 603, 760 | Notify active members, resp. owner |
| same | 700, 873 | Blocks and deletion: by company. **Deleting a member's account must not close the company's threads**; deleting the owner does |
| `chat/chat.processor.ts` | 159–200 | Recipients as above; the sender's side decided by company membership, not by `companyMemberId` |
| `applications/applications.processor.ts` | 50 | Notify active members |
| `applications/applications.service.ts` | 251, 728, 858 | Notify active members |
| same | 141 | Block check against any active member |
| `feed/feed.controller.ts`, `listings/listings-feed.service.ts`, `talent/talent.service.ts`, `talent-search.service.ts` | block checks | A block between a talent and any active member hides the whole company. Add `BlocksService.blockedCompanies(memberId)` and `blockedPeersOfCompany(companyId)` |
| `listings/listings.service.ts` | 674–740 | Notify active members |
| `billing/billing.processor.ts`, `billing.service.ts` | 98, 112, 149, 646 | Owner |
| `verification/verification.service.ts` | 198, 209, 258, 265 | Owner; refresh the session of **all** members |
| `safety/safety.service.ts` | 101–102 | Reporting a company targets the owner; suspending the owner locks the company (9.2) |
| `company/company.service.ts` | 108 | Owner's onboarding step only |
| `admin/admin.service.ts` | 232, 265, 300, 359 | Show company membership for members; search both |
| `accounts/lifecycle.processor.ts` | 153 | Export company data for the owner only |
| `media` ownership | `assertUsable(user.id, …)` for LOGO, LISTING_REF, VERIFICATION_DOC | Accept media owned by any active member of the company |

Search the whole API for `companyProfile`, `company.memberId`, `companyMemberId` and `company_member_id` again before finishing; nothing may be left unexplained.

#### 9.4 Team routes

| Route | Access | Rule |
| --- | --- | --- |
| `GET /company/team` | COMPANY | members (name, role, status, last active), open invites, seats used and allowed |
| `POST /company/team/invites { email, name }` | owner, policy `companyInvite` (20 per day) | active members + open invites < seats, checked under a row lock on the company: `SEAT_LIMIT_REACHED`. Token 32 bytes, only its SHA-256 stored, 7 days, emailed link `/auth/company/accept?token=` |
| `DELETE /company/team/invites/:id` | owner | |
| `GET /auth/company-invites/:token` | public, `tokenRedeem` | company name, invitee name, expiry. Invalid: `INVITE_INVALID` |
| `POST /auth/company-invites/accept { token, phone, code, consents, deviceId }` | public, `tokenRedeem` | verifies the OTP; the phone must be new: `ALREADY_REGISTERED`; creates a COMPANY member **without** a company profile, `onboardingStep = DONE`, joins as MEMBER (seat limit checked again under the same lock), notifies the owner with `company.member_joined`, signs in |
| `DELETE /company/team/:memberId` | owner | status REMOVED, `sessionVersion + 1`, refresh tokens revoked, `sessions.revokeMember` (sockets drop), account blocked from company routes. Not the owner. A removed person cannot join or create another company with that account (`member_id` is unique) |
| `GET /company/activity` | COMPANY | last 20 from `application_events`, posts and unlocks with actor names |

- Seats: `EntitlementsService.seats`. On subscription change: over the limit, the newest members become SEAT_LOCKED; when seats return, unlock oldest first. Refresh their sessions.
- Ownership transfer is out of scope.
- Audit every team change.

#### 9.5 Clients

Company settings section "Team" (web) and a Team screen (mobile): members, seats, invite, revoke, remove. Accept page on web (phone, OTP, terms). WC-22: sidebar workspace card with company name, verified, "Company admin" or "Member". It is not a switcher, because one person belongs to one company (decision 12). Recent activity on the dashboard uses `/company/activity`. Billing and company-settings controls are hidden for members. Seat-locked screen with "Contact your company admin" and support. Both apps read `companyRole` from `/me`.

Tests: for **every** company route, a member of company A gets 404 or 403 on company B's ids; a member reads and writes the owner's threads; each has their own unread count; removal cuts HTTP and sockets at once; seat race with two parallel invites for one seat; seat lock and return; a block by a talent hides the company from all its members; single-owner companies behave exactly as before (the whole existing e2e suite must pass unchanged).

---

### Phase 10. Providers

Code and tests first; each is switched on by environment when the owner supplies accounts. No adapter adds a dependency. Every HTTP call has a 10 s timeout and never logs secrets, tokens, codes or full phone numbers.

#### 10.1 Razorpay (`integrations/payments-razorpay/`)

- `PAYMENTS_PROVIDER=razorpay`; `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`. Production boot: all three required, and the key id must start with `rzp_live_`. Basic auth, base `https://api.razorpay.com/v1`.
- Order: `POST /orders { amount, currency: "INR", receipt: order.id, notes: { orderId } }`. Checkout payload `{ provider: "razorpay", keyId, orderId, amount, currency, name, description }`.
- Plan: `POST /plans { period, interval, item: { name, amount, currency } }`: MONTH = monthly/1, QUARTER = monthly/3, YEAR = yearly/1. Subscription: `POST /subscriptions { plan_id, total_count, customer_notify: 1, notes: { subscriptionId } }`, count 120, 40, 10. Checkout `{ provider, keyId, subscriptionId, name, description }`. Cancel: `POST /subscriptions/:id/cancel { cancel_at_cycle_end: 1 | 0 }`.
- Webhook: `X-Razorpay-Signature` = hex HMAC-SHA256 of the **raw body** with the webhook secret, compared in constant time. Event id from `x-razorpay-event-id`; missing: refuse.

| Razorpay event | Mapped to |
| --- | --- |
| `payment.captured`, `payment.failed` | payment |
| `refund.processed` | refund |
| `subscription.charged` | subscription.charged |
| `subscription.pending` | subscription.pending |
| `subscription.halted` | subscription.halted |
| `subscription.cancelled`, `subscription.completed` | subscription.ended |
| anything else | ignored |

- Refund: `POST /payments/:id/refund { amount }`. `fetchOrderPayment`: `GET /orders/:id/payments`, the captured one.
- Entitlement is granted **only** by a verified webhook or by reconcile, never by the browser's success callback.
- Web: `src/app/(app)/(company)/company/components/razorpay-checkout.ts` loads `https://checkout.razorpay.com/v1/checkout.js` once, opens it, then polls the order as today; handles dismiss and failure. Extend `openCheckout`. CSP on `/company/wallet/*` and `/company/listings/*` only: `frame-src https://api.razorpay.com https://checkout.razorpay.com`, `connect-src https://api.razorpay.com https://lumberjack.razorpay.com`, `img-src https://cdn.razorpay.com`, and the script host in development. COOP per T10. Admin and landing CSP unchanged.
- Dashboard setup to document in `docs/runbooks/razorpay.md`: automatic capture on, Subscriptions enabled, webhook URL `<BACKEND_URL>/api/v1/webhooks/payments`, the events above, test then live keys, GST details.

Tests: signature good, bad and missing; every event mapping from recorded sample bodies; amount mismatch; HTTP failure and timeout leave the order retryable; production refuses test keys.

#### 10.2 Push (`integrations/push-fcm-apns/`)

- Change `PushSender.send(devices: { token: string; platform: "ANDROID" | "IOS" }[], message)` and let the result carry `invalidTokens: string[]`; `fanOut` selects `platform` and clears invalid tokens. Update the noop adapter.
- `PUSH_PROVIDER=fcm`. Android: FCM HTTP v1 `https://fcm.googleapis.com/v1/projects/<id>/messages:send`, token from a service-account JWT (RS256, `jsonwebtoken`, scope `firebase.messaging`), cached until 5 minutes before expiry. iOS: APNs over `node:http2`, ES256 JWT from the `.p8` key, topic = bundle id (T11). Payload: title, body, `data.deepLink`. `UNREGISTERED`, `410` and `BadDeviceToken` are invalid tokens.
- Env: `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL`, `FCM_PRIVATE_KEY`, `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_PRIVATE_KEY`, `APNS_BUNDLE_ID`, `APNS_PRODUCTION`. iOS is skipped when its variables are missing.
- Mobile: `google-services.json` in `app.config.ts`, `EXPO_PUBLIC_PUSH_ENABLED=true`, new build.

#### 10.3 WhatsApp (`integrations/whatsapp-cloud/`)

- Meta WhatsApp Cloud API. If the owner's account is with another provider, stop and ask: the adapter differs.
- `WHATSAPP_PROVIDER=cloud`; `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `META_GRAPH_VERSION`. Template name = notification type with `.` replaced by `_`, language `en`, `te` or `hi`, body parameters in a fixed order per type in `templates.ts`. Unknown template: SKIPPED.
- Sending already needs `WHATSAPP_OPT_IN` consent, but **no screen records it**. Turning on any WhatsApp preference must first `POST /me/consents` for `WHATSAPP_OPT_IN`, and turning the last one off must revoke it. Mobile settings "New opportunity alerts" and "Notification preferences", and web settings. Members without a phone: the toggle is disabled with a reason.
- Document the template texts to submit in `docs/runbooks/whatsapp-templates.md`.

#### 10.4 SMS for phone sign-in

Not requested, but **production phone sign-in does not work without it** (`OTP_PROVIDER` only has `console`). Report this to the owner. Do not build it until a provider is chosen.

---

### Phase 11. Missing Figma frames and final regression

1. When the owner exports these frames into `figma-designs/mobile-app/`, compare each with the app and add differences to this plan before building:
   - `user-company/onboarding`: welcome, splash-screen, verify-phone-number, choose-workspace, company-profile, business-verification, business-verification-document-uploaded, verification-submitted, business-verified, verification-document-rejected
   - `user-company/workspace`: company-home
   - `user-company/posts`: my-brand-collabs, my-casting-calls
   - `user-company/posting`: choose-opportunity-type, brand-collab/basics
   - `user-company/navigation`: home-dock, my-posts-dock, talent-dock, chats-dock, profile-dock
   - `user-influencer/navigation`: applications-dock, chats-dock, profile-dock
   - Figma node `34:5` ("Group 2610062"), not classified
2. Full pass of section 8.
3. Write the final report in `docs/FIGMA_GAP_REPORT.md`: gaps closed per platform and role, blocked items, remaining risks. Move this plan to `context/plans/done/`.

#### 11.1 Frame comparison (2026-11-29)

The Figma connector served all 24 frames. They are saved at the paths above, with node `34:5` at `figma-designs/unclassified/group-2610062.png`.

| Frame | Result |
| --- | --- |
| welcome, splash-screen, verify-phone-number | Match the shared screens (Get Started, Add an existing account, OTP with resend and safety note) |
| choose-workspace | Figma splits talent into Influencer and Actor or crew. Both are the talent account, and setup already chooses creator and casting tracks. No change |
| company-profile | Matches (name, representative, work email, category, city, website or handle, Continue to verification) |
| business-verification, document-uploaded | **MC-34**: GSTIN number field missing on mobile and web. The API already accepts an optional GSTIN. Built |
| verification-submitted, business-verified, verification-document-rejected | Covered by the status card on the verification step and the approval notice. The verified screen's "+3 credits" is sent in the verification notification; the step does not repeat the amount |
| company-home | Matches (type switch, live campaign with counts and days left, recommended talent with match and bookmark, quick actions) |
| my-brand-collabs, my-casting-calls | **MC-35**: type tabs on My listings. **MC-36**: "N new" tag per post. API: `GET /listings/mine` gains `type` and `newApplicantsCount`. Built |
| choose-opportunity-type, brand-collab/basics | Match (type choice; title, compensation type, platforms) |
| eight navigation docks | Match decision 16 and the talent tabs, with the unread chat badge |
| Group 2610062 | A two-colour swatch. No feature |

Tests: e2e `my posts` in `test/search-posts.e2e.test.ts`; unit `my-expo-app/src/lib/__tests__/gstin.test.ts`.

---

## 6. Error codes, notification types, environment

**Error codes** (status): `LINK_LIMIT_REACHED` 409, `ROLE_HAS_APPLICANTS` 409, `UNLOCK_PRICE_CHANGED` 409, `ALREADY_INVITED` 409, `INVITATION_NOT_FOUND` 404, `INVITATION_CLOSED` 409, `PLAN_REQUIRED` 403, `SUPPORT_LIMIT_REACHED` 409, `APPEAL_NOT_AVAILABLE` 409, `GOOGLE_LOGIN_DISABLED` 403, `GOOGLE_TOKEN_INVALID` 401, `GOOGLE_EMAIL_CONFLICT` 409, `SOCIAL_ACCOUNT_TAKEN` 409, `SOCIAL_CONNECT_FAILED` 400, `COMPANY_OWNER_REQUIRED` 403, `COMPANY_SEAT_LOCKED` 403, `SEAT_LIMIT_REACHED` 409, `ALREADY_REGISTERED` 409. `GOOGLE_TOKEN_INVALID` must be in the web client's `NON_REFRESHABLE` set and the mobile equivalent, so it never triggers a token refresh.

**Rate-limit policies:** `companyExport` 20/day, `supportOpen` 5/day, `supportSend` 20/minute and 200/day, `companyInvite` 20/day (member); `googleSignIn` 30 per 15 minutes (IP, fail closed).

**Notification types:** `invitation.received`, `invitation.accepted`, `invitation.declined`, `support.reply`, `company.rep_id_approved`, `company.rep_id_rejected`, `company.member_joined`, and the `admin.*` types of 6.6 and 7.2. Each needs a title and body in `core/i18n/en.json`, `te.json` and `hi.json`, and a route in `webPathForDeepLink` and mobile `deepLinks.ts`.

**Jobs:** `invitations.expire` (hourly), `social.refresh` (daily), `admin.daily_summary` (09:00 IST), `payments.reconcile` (now every 15 minutes).

**Environment** (add to `.env.example` files and `env.validation.ts`; never commit values):

| Feature | Variables | Owner supplies |
| --- | --- | --- |
| Google | `FEATURE_GOOGLE_LOGIN`, `GOOGLE_CLIENT_IDS` (csv: web, Android, iOS), `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` | yes |
| Social | `SOCIAL_PROVIDER`, `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET`, `META_APP_ID`, `META_APP_SECRET`, `META_GRAPH_VERSION` | yes |
| Razorpay | `PAYMENTS_PROVIDER`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | yes |
| Push | `PUSH_PROVIDER`, `FCM_*`, `APNS_*` | yes |
| WhatsApp | `WHATSAPP_PROVIDER`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN` | yes |

---

## 7. Gap index

| Phase | Gaps finished or worked on |
| --- | --- |
| 1 | MI-1, MI-2, MI-3, MI-4, MI-5, MI-6, MI-7; MC-1, MC-2, MC-3, MC-4, MC-5, MC-6, MC-7, MC-9, MC-10, MC-11, MC-12, MC-13, MC-14, MC-15; WC-1, WC-2, WC-3, WC-4, WC-5, WC-6, WC-7, WC-8, WC-9, WC-10, WC-12, WC-13, WC-14, WC-15, WC-16; WT-1, WT-2, WT-3, WT-4, WT-5; AD-1 to AD-16 |
| 2 | MI-8, MI-9, MI-10, MI-13, MI-14, MI-15, MI-16, MI-18, MC-30, MC-32, MC-33 |
| 3 | MC-8, MC-16, MC-17, MC-18, MC-19, MC-20, MI-11, WC-11, WC-19, rest of MI-1 and WC-16 |
| 4 | MC-21, MC-25, MC-27, WC-17, WC-18, AD-28, rest of AD-14 |
| 5 | MC-22, MC-23, MC-26, WC-20, WC-21, AD-25, AD-26, AD-27, AD-32, part of MC-29 |
| 6 | AD-17, AD-18, AD-19, AD-20, AD-21, AD-22, AD-23, AD-24, AD-29, MC-24, MC-28, rest of AD-4, AD-6, AD-9 |
| 7 | AD-30, AD-33, part of MC-29 (priority support) |
| 8 | MI-12, MI-17 |
| 9 | WC-22, rest of MC-29 |
| 11 | MC-34, MC-35, MC-36 |

## 8. Final acceptance

The work is done when all of these hold:

- [ ] Every gap in section 7 works against the real API, on each platform and role it names.
- [ ] All checks of section 1.6 pass. No test was skipped, deleted or weakened.
- [ ] `npx prisma migrate status` is up to date on the remote database; the 3 existing accounts still work.
- [ ] **Influencer** (mobile and web): sign up by phone and by Google, complete setup, add a portfolio link, apply to a collab and a casting call, negotiate, accept an invitation, chat, report, block and unblock, write to support, delete the account.
- [ ] **Minor**: guardian setup with a birth certificate, hidden until approved, child roles only, no match percentage.
- [ ] **Company** (mobile and web): sign up with `@handle`, verify, post both types, edit a live post and keep applicants, filter applicants, shortlist, select, unlock an applicant for 1 credit and a direct talent for 2 and 3, invite, see handles only after unlocking, buy a pack, subscribe, feature and boost, export, invite a teammate, remove them, write to support.
- [ ] **Suspended account**: can appeal, can do nothing else. **Blocked account**: cannot sign in.
- [ ] **Admin**: every section, each staff role sees only its sections, search respects permissions, alerts arrive, support inbox works.
- [ ] Security: no handle, link, phone or email reaches a company before it should; no company reads another's data; staff cannot use Google; webhooks with a bad signature change nothing; credits never go negative under parallel requests.
- [ ] Accessibility: keyboard only and a screen reader on every new screen.
- [ ] Nothing that worked before is broken, and nothing in section 3 was built.
