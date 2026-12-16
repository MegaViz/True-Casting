# Figma gap report

Date: 2026-11-29. Baseline commit: `a257847`. Status: **implementation and local verification recorded. Production acceptance remains open.**

## Implementation and verification

The historical gap inventory below describes the baseline. The implementation plan is [tracked separately](../context/plans/figma-gaps.md).

| Area | Implementation reviewed or completed |
| --- | --- |
| Mobile talent | Profile and attachment fixes, linked portfolio media, rate-card preservation, accurate feed totals and match badges, conversation date and application context, invitations, native Google sign-in and deletion confirmation, and social connections. |
| Mobile company | Applicant actions and filters, recommendation data, workspace dashboard metrics, credits and current plan, team settings, and company chat leads. The live-post editor preserves role IDs and applicant records. It exposes casting project types, follower limits, custom disclosures, and promotion choices. |
| Web company and talent | The workspace dashboard, search, shortlist comparison, application terms, blocked accounts, and notifications were cross-checked. Team invitations, seat-aware workspace access, activity, Google sign-in, support, and checkout connect to the API. |
| Admin and API | Local tests cover admin data and permissions, profile privacy, applicant and role changes, payments and credits, support, Google identity, and company team access. Provider adapters support Razorpay, FCM/APNs, and WhatsApp Cloud behind configuration. |
| Landing | The plan's intentional landing exclusions apply. Pricing continues to use the marketplace catalog and fixed promotion products. |
| Missing frames (phase 11) | All 24 frames are now exported and compared. Three new gaps were built: MC-34 GSTIN field on business verification (mobile and web), MC-35 Brand collabs / Casting calls tabs on My listings, MC-36 "N new" applicants tag per post (`GET /listings/mine` gains `type` and `newApplicantsCount`). The other frames match the code; see plan section 11.1. |

| Local gate | Result |
| --- | --- |
| API | 352 unit tests and 182 end-to-end tests passed (rerun after phase 11). Type-checking, lint, format check, and build passed. End-to-end needs Redis 6.2 or later (`GETDEL`); the machine's Windows Redis 5.0.14 fails the five social-connect tests, so the run used Redis 8 through `E2E_REDIS_URL`. |
| PostgreSQL | All 33 migrations applied to an isolated database. Prisma reported the schema up to date and no drift. The shared database was excluded at the owner's request. |
| Web | 112 tests passed. Type-checking, lint, the production build, and the project configuration check passed. Biome reports 115 advisory complexity warnings, none in files changed by phase 11. |
| Mobile | 51 tests passed. Type-checking, ESLint, Prettier, and an Android bundle export passed. The native build reached the Windows Reanimated CMake path limit, and the Android run found no connected device or configured emulator. |

Release gates still open:

- Google, Razorpay, Firebase/APNs, and WhatsApp need live configuration and staging verification. Local provider tests use simulated responses. Phone sign-in and team invitation acceptance in production require a selected SMS provider, which the plan leaves as an owner decision. Production must also be free of OTP test settings.
- The local execution policy rejected the browser smoke-test launch. Full browser and device walkthroughs, assistive-technology checks, and the shared-account sign-in check remain open.

Compares `figma-designs/` with the mobile app, web dashboard, admin panel, landing page and the NestJS API. Visual differences are ignored on purpose: the current UI stays. Anything in the code but not in Figma stays untouched and is not listed.

How each gap is marked:

- **READY**: the API already supports it. Only client work is needed.
- **PARTLY**: the API supports part of it. The rest is named in the row.
- **BACKEND**: no API support. Needs a decision before anyone builds it.
- **DECIDE**: Figma contradicts itself, the code, or a product rule.

Gap ids: `MI` mobile influencer, `MC` mobile company, `WC` web company, `WT` web talent, `AD` admin, `LP` landing.

## 1. What could not be compared

The Figma export stopped on a rate limit (HTTP 429). **24 of 118 frames had no image**, and `True Casting.pdf` only covers the influencer screens. Update, 2026-11-29: all 24 frames were exported through the Figma connector and compared (gaps MC-34 to MC-36 below).

| Area | Frames without an image |
| --- | --- |
| Company onboarding (10) | welcome, splash, verify phone number, choose workspace, company profile, business verification, document uploaded, verification submitted, business verified, document rejected |
| Company workspace and posts (3) | company home (company page version), my brand collabs, my casting calls |
| Company posting (2) | choose opportunity type, brand collab step 1 (basics) |
| Navigation docks (8) | three influencer docks, five company docks |
| Unclassified (1) | Group 2610062 |

Also absent from Figma altogether: any web screen for talent, the web sign-in, the web company screens other than sign-up, dashboard and talent discovery, the talent feed filter sheet, and the casting-call apply flow.

## 2. What already exists

| Platform, role | Complete against the exported frames |
| --- | --- |
| Mobile, shared | Splash, welcome, phone sign-in and sign-up with country code and terms, OTP with resend timer and safety note, account type choice |
| Mobile, influencer | All seven profile setup steps and their order, both feeds with search, filters and cards, listing detail, negotiate sheet, review and apply sheet, casting apply with audition upload, My Applications (summary, active, history, step tracker), both application details, chats with search, conversation with agreed terms, report (7 reasons) and block, portfolio profile with Creator and Casting tabs, settings, delete account |
| Mobile, company | Company profile and business verification steps, home (greeting, switch, live campaign, recommended talent, quick actions), find talent with creator and cast filters, posting editor, applicants with search and status counts, applicant profile with negotiation, select, decline and unlock, conversation, credits wallet with packs, plans and history, notifications, company profile with settings and logout |
| Web, company | Role choice, three-step sign-up, dashboard with KPIs, talent search with filters and sort, talent profile with message and shortlist, shortlists, listings, applicants, chat, wallet, plans, settings |
| Web, talent | The full talent flow exists, although Figma has no web talent frames |
| Admin | Sign-in, all nine sections, verification queues and review, reports, users (talent, companies, suspended), transactions and credits log, pricing, analytics, team accounts, roles and permissions, settings |
| Landing | Split hero, category marquee, field notes, difference, brief to booked with Brands and Producers tabs, talent section, safety list, pricing, FAQ, split closing CTA, footer |

## 3. Mobile app, influencer

| Id | Missing or incomplete | Status |
| --- | --- | --- |
| MI-1 | Chats list: per-conversation chips (application status, quote, negotiation, audition viewed). Data is already in `/applications/mine`. The shoot-date chip is not in that response | PARTLY |
| MI-2 | Conversation: day separators ("Today") | READY |
| MI-3 | Settings: "2 profiles" badge on Creator & casting profiles | READY |
| MI-4 | Settings: profile-strength hint that names the next thing to add | READY |
| MI-5 | Profile and application: duration labels on showreel and audition | READY |
| MI-6 | Application detail and apply: "3 photos and showreel" is fixed text and shows even when there is no showreel; Figma shows the real counts | READY |
| MI-7 | Rate card, "Facebook reel or post": mobile saves `FB_REEL`, web saves `FB_POST`, and each app drops the other's value on save. A talent using both **loses that rate** | READY |
| MI-8 | Portfolio links on My Profile: add, list, remove | BACKEND |
| MI-9 | Past brand links on the creator profile | BACKEND |
| MI-10 | "Open to opportunities" switch | BACKEND |
| MI-11 | "96% interest match" on feed cards | BACKEND |
| MI-12 | Connect Instagram, YouTube and Facebook for verified stats (today: typed in, shown as self-reported) | BACKEND |
| MI-13 | Showreel by pasted link (API accepts an uploaded file only) | BACKEND |
| MI-14 | Minor ID: "Child's birth certificate or school ID". The API accepts Aadhaar or PAN only. The web label already promises the certificate but then asks for Aadhaar or PAN | BACKEND |
| MI-15 | Titles on sample reels | BACKEND |
| MI-16 | Exact feed total ("24 results"); the feed API returns no total | BACKEND |
| MI-17 | Google sign-in and "Add an existing account". One Figma set shows both, the other shows neither | DECIDE |
| MI-18 | "What are you open to?" options. Figma: Paid Brand Collabs, Barter Deals, Feature Films, Web Series / OTT, Ad Commercials, Modeling, Voice-Over, Technical Crew. Catalog: Fashion, Beauty, Food and 13 more | DECIDE |
| MI-19 | Scene comfort options. Figma: Traditional / Ethnic, Western / Casual, Action / Stunts, No intimate scenes. Catalog: eight different options. Listings use the same catalog for scene disclosures | DECIDE |

## 4. Mobile app, company

| Id | Missing or incomplete | Status |
| --- | --- | --- |
| MC-1 | Applicants list: Shortlist and Decline on each card, and the "Audition submitted" label | READY |
| MC-2 | Applicant profile: Select is hidden until shortlisted. Figma, the API and the web allow it straight away | READY |
| MC-3 | Applicant profile: unlock button shows its credit cost (now "Message") | READY |
| MC-4 | Talent profile from search: start a conversation about a live post. The web has this; mobile says to open an application | READY |
| MC-5 | Post detail: "View N applicants" with the count | READY |
| MC-6 | Home: "Closes in N days", campaign line (city, budget), Review applicants opening the applicants, search shortcut, bookmark on recommended talent | READY |
| MC-7 | Find talent: exact total. The API returns it; the app counts loaded rows | READY |
| MC-8 | Find talent: names in the shortlisted bar | READY |
| MC-9 | Posting: "Submitted for review" screen with View My Posts | READY |
| MC-10 | Brand collab posting: ASCI confirmation checkbox | READY |
| MC-11 | Chats tab: credits and bell header | READY |
| MC-12 | Conversation: post title under the name, "contact details stay hidden" note, "Recorded in chat" tag | READY |
| MC-13 | Notifications: summary tiles, action label per item, icon per type | READY |
| MC-14 | Wallet: packs cannot be tapped (plans open the website); plan feature lines are not shown | READY |
| MC-15 | Company profile: notification status line ("Push and email enabled") | READY |
| MC-16 | Applicant filters: verified, city, language, followers, age, gender, rate. The API filters by status, role and name only | BACKEND |
| MC-17 | Applicant card: city, categories, engagement, negotiation amount | BACKEND |
| MC-18 | Match percentage on applicants and recommended talent | BACKEND |
| MC-19 | Talent filters: engagement, willing to travel, verified stats only, screen-age range. "Screen age" currently filters by **real age** | BACKEND |
| MC-20 | Talent search by skill or city (name only today); price per reel on cards | BACKEND |
| MC-21 | Edit a live post. The API refuses edits outside Draft and Rejected | BACKEND |
| MC-22 | Wallet: current plan card, POPULAR flag, talent names and amounts in history | BACKEND |
| MC-23 | Separate price for direct outreach (2–3 credits). The API has one unlock cost | BACKEND |
| MC-24 | Representative ID verification row | BACKEND |
| MC-25 | Casting call: project type (Feature Film, Web Series, Ad / TVC, Music Video) | BACKEND |
| MC-26 | Posting: Free or Featured choice. Featuring works only on a live post | BACKEND |
| MC-27 | Brand collab: upper follower limit, and the company's own #ad text | BACKEND |
| MC-28 | Chats list: talent photo, and locked rows with "Unlock (1 credit)" | BACKEND |
| MC-29 | Plan features shown in Figma with no function behind them: team seats, verified client badge by plan, priority support | BACKEND |
| MC-30 | Social profiles with handles and links that open before unlocking. The same Figma's chat says handles stay hidden until booking | DECIDE |
| MC-31 | Bottom navigation: Figma shows two sets. Code uses Home, Posts, Talent, Chat, Profile | DECIDE |
| MC-32 | Company type: Figma web shows Brand, Agency, Production house, Casting director. Catalog has five others | DECIDE |
| MC-33 | Website field accepts "@handle". The API accepts a URL only, and a handle does not say which network | DECIDE |
| MC-34 | Business verification: GSTIN number field (frame `business-verification`). The API accepts an optional GSTIN; neither client sent it. Built on mobile and web | READY |
| MC-35 | My Posts: Brand Collabs and Casting Calls tabs (frames `my-brand-collabs`, `my-casting-calls`). Built; `/listings/mine` gains `type` | PARTLY |
| MC-36 | My Posts: "N new" applicants tag per post. Built; `/listings/mine` returns `newApplicantsCount` (applied, not yet opened) | PARTLY |

## 5. Web dashboard, company

| Id | Missing or incomplete | Status |
| --- | --- | --- |
| WC-1 | Header: Post opportunity on every page (now dashboard only) | READY |
| WC-2 | Header: language switch (now only in Settings) | READY |
| WC-3 | Sidebar: credit balance card with View plans, and the shortlist count | READY |
| WC-4 | Dashboard: greeting with date, "Need help? Talk to us", bottom post-opportunity banner | READY |
| WC-5 | Dashboard KPIs: new applicants, shortlisted | READY |
| WC-6 | Dashboard: live campaign pipeline (Applied, Shortlisted, Selected, days left) with View pipeline and Review now | READY |
| WC-7 | Dashboard: recent activity, from notifications | READY |
| WC-8 | Dashboard: recommended talent with View profile and Shortlist | READY |
| WC-9 | Discovery: quick chips (All, Creators, Actors, Models) and the total count | READY |
| WC-10 | Discovery: profile quick view | READY |
| WC-11 | Discovery: "Shortlisted" state on cards, shortlist bar, Compare shortlist | READY |
| WC-12 | Applicants: Shortlist and Decline in the list, as on mobile | READY |
| WC-13 | Posting: submitted-for-review confirmation and ASCI checkbox, as on mobile | READY |
| WC-14 | Settings: blocked accounts with unblock. The API exists; the web has no screen | READY |
| WC-15 | Report dialog: details are required; Figma marks them optional | READY |
| WC-16 | Header search across talent, campaigns and applications. Only talent by name has an API | PARTLY |
| WC-17 | Opportunity views, and week-on-week trends | BACKEND |
| WC-18 | "Reviewed" pipeline stage (there is no such status) | BACKEND |
| WC-19 | Match percentage; engagement and niche on cards | BACKEND |
| WC-20 | Invite to opportunity, charged only after the talent accepts | BACKEND |
| WC-21 | Response time, rate card "Updated 6 days ago" and item notes, Portfolio verified badge | BACKEND |
| WC-22 | Company switcher, company admin role and team activity (one login per company today) | BACKEND |

## 6. Web dashboard, talent

Figma has no frames here. These are defects, or places where the mobile Figma shows behavior the web lacks.

| Id | Missing or incomplete | Status |
| --- | --- | --- |
| WT-1 | **Broken link:** the notification pop-up's View opens `/member/notifications`, which does not exist | READY |
| WT-2 | Settings: blocked accounts with unblock | READY |
| WT-3 | Application detail: campaign details, attached profile, audition playback and steps, pending timeline steps | READY |
| WT-4 | Apply: final amount and confirmed terms summary | READY |
| WT-5 | Same rate-card loss as MI-7 | READY |

## 7. Super Admin panel

| Id | Missing or incomplete | Status |
| --- | --- | --- |
| AD-1 | Dashboard: Download report | READY |
| AD-2 | Dashboard charts: talent and company split, totals, growth signal, best period | READY |
| AD-3 | Dashboard: city on latest sign-ups (already in the response) | READY |
| AD-4 | Header: notification bell with All, Unread and Mark all as read | PARTLY: only the verification-SLA alert is produced for staff |
| AD-5 | Header: search shortcut (Ctrl/⌘ K) | READY |
| AD-6 | Dashboard: individual items with Review and View all (now counts only) | PARTLY: report rows have no names |
| AD-7 | Verifications: pending pill, verification id, 24-hour countdown | READY |
| AD-8 | Verification detail: time left; company city and category | READY |
| AD-9 | Reports: high-priority pill. "User reports" opens highlighted but also lists auto-flagged chats, and cannot show all user sources at once | READY |
| AD-10 | Users: CSV exports only the loaded rows | READY |
| AD-11 | User detail: basic details (birth date, city, languages, roles) already in the response | READY |
| AD-12 | Payments: Export finance report; company name instead of an id | READY |
| AD-13 | Pricing: plan Features editor. The API field exists; the UI does not | READY |
| AD-14 | Analytics: overview KPIs with previous-period change, sign-up growth, revenue by period, funnel, campaigns against unlocks, what changed | PARTLY: no shortlisted metric |
| AD-15 | Admin team: search, role and status filters, section access column, restore suspended access | READY |
| AD-16 | Sign-in: "Admin accounts are created by Super Admin only" | READY |
| AD-17 | Dashboard trends ("+12.4%", "6 urgent", "+42 this week") and monthly revenue target | BACKEND |
| AD-18 | Staff alerts for reports, payments, appeals and minors; staff alert preferences; daily 9 AM summary | BACKEND |
| AD-19 | Global search over reports and payments | BACKEND |
| AD-20 | Verifications: search, all statuses, sort, and the profile type, documents and KYC name columns | BACKEND |
| AD-21 | Verification detail: file name and size, Readable tag, face match, name and birth-date match, talent profile on KYC, guardian phone and email, signed consent file | BACKEND |
| AD-22 | Reports: search, sort, who reported whom, details column | BACKEND |
| AD-23 | Users: city and verification filters; category, badge, application, campaign, credit and plan columns; suspension reason, date, length and actor | BACKEND |
| AD-24 | User detail: creator details, rate card, casting details, portfolio media | BACKEND |
| AD-25 | Payments: credit pack, subscription and boost totals; invoice number; search by company or invoice | BACKEND |
| AD-26 | Credits log for all companies with search and movement filter (needs one company id today) | BACKEND |
| AD-27 | Pricing: direct outreach price and "Top of search for 3 days" boost | BACKEND |
| AD-28 | Analytics: shortlisted count, applicant and direct unlock split, selection rate by city | BACKEND |
| AD-29 | Settings: edit phone and work email | BACKEND |
| AD-30 | Account appeals by suspended users | BACKEND |
| AD-31 | Roles: Figma can grant Admin Team to a role. The API forbids it on purpose: it would let that role create admins | DECIDE |
| AD-32 | Pricing: Figma sells "Featured for 7 days"; the API prices featuring per day | DECIDE |
| AD-33 | "Need admin support? Read operations guide" card: no guide exists to link to | DECIDE |

## 8. Landing page

The site was redesigned after Figma under `docs/LANDING_REDESIGN.md`, so each difference may be intentional.

| Id | Missing or incomplete | Status |
| --- | --- | --- |
| LP-1 | Live board of open posts and "See all open requirements". No public listing feed exists | BACKEND |
| LP-2 | Telugu, Hindi and English band. The web UI text is English only, so the claim needs care | DECIDE |
| LP-3 | "Need the whole shoot?" SlideShow Media promotion | DECIDE |
| LP-4 | "2.4K talent active now" in the header. The repository forbids invented numbers | DECIDE |
| LP-5 | Header links For Brands and For Producers (now For companies, Brand Collabs, Casting Calls) | DECIDE |

## 9. Flow differences

| Flow | Figma | Code |
| --- | --- | --- |
| Influencer setup | 5 or 6 steps; the hero number runs 01 to 07 | Same steps and order |
| Company posting, mobile | 3 steps, preview card, then Submitted for review | 4 steps (preview is its own step), then straight to the post (MC-9) |
| Company applicant | Select available at any open stage | Mobile forces Shortlist first (MC-2) |
| Direct outreach | From the talent profile | Web yes, mobile no (MC-4) |
| Company sign-up, web | Access, Company, Verification | Same |
| Admin record view | Side drawer | Full page. Visual only, not a gap |

## 10. Baseline before any change

| Package | Result |
| --- | --- |
| Web | Types pass, lint passes with 96 warnings, 74 of 74 tests pass |
| Mobile | Types, lint and format pass, 34 of 34 tests pass |
| API | Types pass, lint passes, **308 of 310 unit tests pass**. The two failures are in `env.validation.test.ts` (a safe production configuration should boot; missing B2 bucket message) and exist already |
| Not run | API e2e, web build, mobile build, any device or browser test |
