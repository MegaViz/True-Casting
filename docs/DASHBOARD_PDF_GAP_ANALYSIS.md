# Company and Talent dashboard gap analysis (PDF designs vs. code)

Date: 2026-12-03. Baseline commit: `0c0de6a`. Inputs: `Company.pdf` (17 pages) and `Talent.pdf` (22 pages), both at the repository root.

## 0. Scope, method and flags

- **Target platform.** Every PDF frame is a 1280 px desktop layout with a sidebar, so this report compares against the **Next.js web app**: `app/(app)/(company)/company/*`, `app/(app)/(talent)/home/*`, `app/(app)/auth/signup`, and the NestJS API they call. The Expo app is out of scope. If the PDFs are meant for mobile too, say so (see question Q1).
- **Method.** Both PDFs were read page by page, using the embedded text and the rendered frames. Routes, components, hooks, the Prisma schema and `context/api-routes.md` were checked against each design item. Every "Exists" below was confirmed in code. Anything that could not be confirmed is marked **Unknown**.
- **Status values.** **Exists**: the feature and its options are in code (layout may differ). **Partial**: some of the options or behaviour are missing (named in the row). **Missing**: not in code. **Unknown**: the design is not drawn or not readable, or the answer depends on data and not code.
- **Duplicate frames.** Talent pages 2 and 3 are pixel-identical, and so are Talent pages 7 and 8. They are counted once.
- **Not counted.** Items in code that are not in the PDFs (Shortlists, Support, Team & seats, Privacy, the "Under review" and "Rejected" listing states, business verification) are not part of the gap. Removing them is not suggested.
- **Layout pattern.** The PDFs open campaign detail, the create-campaign wizard, talent profiles, opportunity detail, application detail and chat as a **right-side drawer** over the list. The code uses full pages for these. This is recorded once here as a layout difference and not repeated in every row.

### Design details that are ambiguous or not drawn (need an answer)

| # | Where | Issue |
| --- | --- | --- |
| F1 | Company onboarding, step 4 "Team & contact" | Shown in the stepper on pages 2–4, but no frame is drawn. The code's step 4 is **Business verification** (business proof and GSTIN). Fields, and whether verification moves or goes away, are unknown. |
| F2 | Create campaign, step 3 "Publish immediately" toggle and "Campaign is live" success (pages 12–13) | The code sends every listing to **admin moderation** (`POST /listings/:id/submit` → `UNDER_REVIEW`). An immediate publish conflicts with that rule. Decide: keep moderation (the toggle means "submit now vs. save draft"), or let some companies skip review. |
| F3 | Chat composer "+" button (Company page 16, Talent page 20) | What it attaches is not shown. The chat backend is text-only (masked text, agreed terms). |
| F4 | "⋯" menus on campaign cards, campaign detail and chat headers | The menu items are not drawn. |
| F5 | Rate card rows | Onboarding (Talent page 10) shows *Instagram reel, Story set, Shoot day, Usage add-on / month*. The profile (Talent page 21) and the company view (Company page 15) show *Instagram reel, Story set, YouTube integration, Usage add-on*. The two lists do not match each other. |
| F6 | Talent profile tabs "Portfolio", "Rates", "Preferences"; Company account tabs "Notifications", "Security", "Billing details" | Only the first tab of each is drawn. |
| F7 | Company "Messages" nav item | The company PDF has no Messages list frame (page 16 shows only a conversation drawer opened from Find talent). The Talent PDF's list frame is assumed to apply to both roles. |
| F8 | Recommended talent and talent cards | Every card uses the same placeholder photo. Not a defect, just noted. |

---

## 1. Full feature inventory per role (from the PDFs)

### 1.1 Company (Company.pdf)

**Sign-up (p1).** Split screen: a dark brand panel ("Build your team with people who fit.") and a form card tagged "Company workspace". Fields: Your name, Email address, Mobile number (+91). Checkbox: "I agree to the Terms of Service and Privacy Policy." Primary button: *Continue with mobile*. "OR" divider. *Continue with Google*. Link: "Already have an account? Sign in". "Back" at top left. Footer line: "Safe conversations · Transparent terms · Verified community".

**Onboarding wizard (p2–p4).** Left stepper with 4 steps (Company details, Your work, Preferences, Team & contact). Completed steps show a check. Top bar has "Back", "STEP n OF 4" and a progress bar. Footer: "Save and finish later" link and a *Save & continue* button.
- Step 1 Company details: logo initials, Company name, Company type (e.g. "Brand / Agency"), Website, Headquarters, About company.
- Step 2 Your work: "What do you hire for?" multi-select chips: Brand campaigns, Film & OTT, Music videos, Voice-over, Production crew, Ad commercials, Social content, Modeling.
- Step 3 Preferences: Primary hiring cities (multi), Typical project budget (e.g. ₹25K–₹2L), Preferred languages (multi), toggle "Show verified talent first – Prioritize identity-verified profiles in search".
- Step 4 Team & contact: not drawn (F1).

**Workspace shell (p5–p17).** Dark sidebar with "TRUE CASTING · COMPANY" and nav: Overview, Campaigns, Find talent, Messages (unread badge), Wallet & plans, Account. Top bar: company name, "Search anything" field, credits pill ("24 credits"), notification bell with unread dot, avatar with user name and company name.

**Notifications panel (p7).** "Activity centre / Notifications – Updates from your work on True Casting." Items have a title, a body and a relative time: new applicants, negotiation request, talent replied, credits refunded.

**Overview (p5).**
- Hero: "Good morning, {first name}", "Find the right face for it.", "Your active campaigns have received {n} new applications this week.", *Create campaign* button.
- KPIs: Live campaigns, New applicants, Shortlisted.
- "Your hiring pipeline": one card per active campaign with a type badge (Brand collab / Casting call), "LIVE · Closes in n days", title, "category · city · budget", Applied / Shortlisted / Selected counts, *View campaign*, *Review applicants*, and a "⋯" menu. Link: *View all campaigns*.
- "Recommended talent": 3 cards (photo, name, roles, "n% match"). Link: *Explore talent*.
- "Workspace updates": an activity feed with relative times.

**Campaigns list (p8).** Tabs: All, Live, Drafts, Completed. Count cards: Total, Live, Drafts, Completed. *Create campaign* button. Grid of campaign cards (the same card as on Overview).

**Campaign detail drawer (p9).** "LIVE CAMPAIGN · Closes in n days", title, "type · city · budget". Stats: Applied, Shortlisted, Selected, Views. Actions: *Review applicants*, *Edit campaign*, "⋯". Sections, each with an "Edit" link: Campaign brief (text), Talent requirements (chips: role, city, follower floor, language), Timeline & budget (Applications close, Content live, Budget, Deliverables).

**Create campaign drawer (p10–p13).**
- Step 1/3 "Choose a campaign type": *Brand Collab* (influencer campaign) or *Casting Call* (film · OTT · ads). Buttons: Back, Continue.
- Step 2/3 "Build your brief": Campaign title, Category, Location, Talent needed, Language, Campaign brief. Buttons: Back, Continue.
- Step 3/3 "Budget and publish": Budget from, Budget to, Applications close (date), Campaign dates (range), Deliverables, toggle "Publish immediately – visible to matching talent", *Publish campaign*.
- Success: "CAMPAIGN IS LIVE – Ready to meet the right talent. Your campaign is published and matched talent can start applying now." Button: *View campaign*.

**Find talent (p14).** Search box "Search by name, role, city or skill". *Filters* button with an active-count badge. Sort dropdown "Best match". Removable active-filter chips (city, role, role, "Verified only"). Card grid: photo, "n% MATCH", name, "roles · city", VERIFIED badge, Reach, "Starts at ₹… / reel | day".

**Talent profile drawer (p15).** Photo, VERIFIED, "n% MATCH", name, roles, "city · languages", *Start conversation*. Tabs: Creator profile, Casting profile. Stats: Instagram, Engagement, YouTube. Rate card (4 rows, see F5). Portfolio grid with labelled tiles and a "View all" link.

**Conversation drawer (p16).** Header: avatar, name, "{campaign} · Active now", "⋯". Safety banner: "Conversations are protected. Keep payments and agreements on True Casting." "TODAY" day divider. Bubbles with times. Composer: "+", "Write a message…", send.

**Wallet & plans (p6).** Available balance with the hint "1 credit for applicant unlocks · 2–3 credits for direct outreach". Current plan card ("Pay as you go", ACTIVE). Credit packs (10 / 25 / 50 credits with price, per-credit price and a POPULAR tag). Monthly plans (Starter, Growth) with seats, campaigns, bonus credits and *Choose …*. Recent transactions (purchases, unlocks, outreach).

**Account (p17).** Left menu: Company profile, Notifications, Security, Billing details. Company profile card: logo, name, "Verified company", *Change logo*. Fields: Company name, Company type, Website, Headquarters, About. *Save changes* button at the top right.

### 1.2 Talent (Talent.pdf)

**Role chooser (p1).** Hero "Where the right people find each other.", stats strip (12K+ talent · 1,800+ brands · Verified profiles), "Already a member? Sign in". Three options: *I'm an Influencer*, *I'm Casting Talent*, *Company or agency*. "You can update your roles at any time."

**Sign-up (p2).** "Talent workspace – Create your account". Fields: Full name, Email address, Mobile number. Terms checkbox, *Continue with mobile*, *Continue with Google*, sign-in link, Back.

**Profile wizard, 7 steps (p4–p11).** Left stepper, "STEP n OF 7", progress bar, "Save and finish later", *Save & continue*.
1. Basic details: photo with *Change photo*, Full name, Display name, Date of birth, Gender, City, Languages, toggle "This profile is for a minor – A parent or guardian must create and manage this account."
2. Your roles: Model, Influencer, Actor, Dancer, Singer, Voice artist, Director, Cinematographer.
3. Interests "What are you open to?": Paid brand collabs, Web Series / OTT, Ad Commercials, Modeling, Music videos, Voice-over, Technical crew, Feature films, Short films.
4. Creator profile: Instagram and YouTube cards marked CONNECTED (followers or subscribers · engagement), Primary niche, Audience location, Portfolio link.
5. Casting profile: Height, Body type, Screen age, Base city, toggle "Willing to travel – Show opportunities outside your city", uploads for Close-up, Mid-shot, Full-length and Showreel.
6. Rates & portfolio: Instagram reel, Story set, Shoot day, Usage add-on (₹ / month), Portfolio URL 1, Portfolio URL 2.
7. Identity check: "Upload Aadhaar, PAN or passport", consent checkbox, *Complete setup*.

**Workspace shell (p12–p22).** Sidebar "TRUE CASTING · TALENT": Home, Opportunities, Applications, Messages (badge), Profile. Top bar: "Talent workspace", "Search anything", bell with dot, avatar with name and roles.

**Home (p12).**
- Hero: "Good morning, {name}", "Your next role could start here.", "{n} new opportunities match your creator and casting profile.", *Explore matches*, and a "96% TOP MATCH TODAY" ring.
- Stat cards: Profile strength (bar plus "Add one showreel to reach 100%"), Applications ("4 active · 2 shortlisted"), Profile views ("+18% this week"), Messages ("2 new from companies").
- "Best matches": 3 opportunity cards (company initials, type badge, "Closes in n days", bookmark, title, "company · city · category", pay, "n% MATCH"). Link: *View all opportunities*.
- "Keep things moving": recent applications with a status pill (Shortlisted / In review / Applied) and an arrow.

**Opportunity detail drawer (p13, p16).** Type, closes-in, title, "company · city · Posted n days ago", Budget, Your match, Deliverables, About the campaign, Who they're looking for (chips), Timeline (Apply by, Content live), Estimated pay, *Save*, *Apply now*.

**Opportunities (p15).** Search "Search roles, brands or categories". Tabs: All opportunities, Brand collabs, Casting calls, Saved. *Filters* with a count badge. Sort "Best match". Card grid (the same card as on Home).

**Applications (p17).** Counts: Total, Active, Shortlisted, Selected. Tabs: All, Active, Shortlisted, Selected, Closed. Rows: initials, title, "company · Updated / Applied / Closed date", status pill (Shortlisted, In review, Applied, Not selected).

**Application detail drawer (p14, p18).** Status badge, title, "company · Applied date". "Application progress": Application sent → Profile reviewed → Shortlisted → Final selection, with timestamps and "Waiting for update". "Your application": quote, availability dates, portfolio link, *View profile*. Note: "The company can message you next – Keep all commercial discussions in True Casting chat."

**Messages (p19–p20).** List with "Search conversations"; rows show company, campaign, last message, time and an unread count. Empty pane: "Select a conversation – Your messages, shared briefs and agreed terms will appear here." Conversation: header with "{campaign} · Active now" and "⋯", safety banner, **Agreed terms** card (amount, "deliverables · dates", RECORDED IN CHAT), TODAY divider, bubbles, "+" composer.

**Profile (p21–p22).** Dark hero: photo, name, VERIFIED, roles, "city · languages", *Edit profile*. Left column: Profile strength card, "Profile modes" (Creator profile / Casting profile switch), Profile links. Tabs: Overview, Portfolio, Rates, Preferences.
- Creator mode, Overview tab: Creator snapshot (IG followers, engagement, YT subscribers, primary niche, *Edit*) and Rate card (*Manage rates*).
- Casting mode: Casting details (screen age, height, body type, travel, *Edit*) and Media (Close-up, Mid-shot, Full-length, Showreel, *Add media*).

**States shown in the PDFs.** Empty: "Select a conversation" (Talent p19). Success: "Campaign is live" (Company p13). Status states: application pills and the progress tracker. **Not drawn in either PDF:** loading, error and validation states, and empty lists (no campaigns, no matches, no applications). The code already has skeletons, inline field errors and empty states for these. The PDFs ask for nothing more, so they are not counted as gaps.

**Permissions and role behaviour in the PDFs.** Companies and talent get separate workspaces and navigation. The minor profile is managed by a guardian. Identity verification raises visibility. Credits are spent on unlocks and outreach. "Verified only" and "Show verified talent first" filters. The PDFs show no team-member versus owner distinction.

---

## 2. What exists in code today

| Area | Company | Talent |
| --- | --- | --- |
| Guard and shell | `app/(app)/(company)/company/layout.tsx`: company accounts only, redirects to onboarding, owner vs. member (members cannot open Wallet), seat lock, suspension screen | `app/(app)/(talent)/home/layout.tsx`: talent only, redirects to onboarding, suspension screen |
| Shell components | `components/layout/main-layout.tsx`, `desktop-sidebar.tsx`, `content-header.tsx`, `components/shared/notification-bell.tsx`, `components/company/company-search.tsx`, `credit-balance-card.tsx`, `post-opportunity-menu.tsx` | Same shell; header has only `LanguageMenu` and the bell |
| Sign-up | `app/(app)/auth/signup/page.tsx` (role → access → company wizard) | Same page (role → mobile access) |
| Onboarding | `components/company/company-setup-steps.tsx`, `company-work-steps.tsx`, `lib/company-work.ts` | `app/(app)/(talent)/home/onboarding/page.tsx`, `components/talent/setup-steps.tsx` |
| Dashboard | `app/(app)/(company)/company/page.tsx`, `components/company/dashboard-sections.tsx` (`GET /company/dashboard`, `/company/activity`) | `app/(app)/(talent)/home/page.tsx` (feed, filters, readiness, pipeline) |
| Listings / opportunities | `company/listings/page.tsx`, `listings/[id]/page.tsx`, `listings/[id]/edit`, `components/company/listing-editor.tsx`, `create-listing-button.tsx` | `home/listing/[id]/page.tsx` (detail and apply) |
| Applicants / applications | `company/listings/[id]/applicants`, `company/applications/[id]`, `applicant-actions.tsx` | `home/applications/page.tsx`, `home/applications/[id]/page.tsx` |
| Talent search | `company/talent/page.tsx`, `talent/[id]/page.tsx`, `talent-profile-view.tsx`, `talent-quick-view.tsx`, `add-to-shortlist.tsx`, `message-talent.tsx`, `unlock-chat-dialog.tsx` | — |
| Chat | `components/company/chat/chat-workspace.tsx`, `conversation.tsx`, `agreed-terms-panel.tsx` (shared by both roles) | `home/chat/*` reuses `ChatWorkspace` |
| Wallet | `company/wallet/page.tsx`, `wallet/buy/page.tsx`, `wallet/orders`, `billing-details.tsx` | — |
| Settings | `company/settings/*` (account and notifications, security, company profile, team, privacy) | `home/settings/*` (profile, account, security, privacy) |
| Main API | `/company/me`, `/company/dashboard`, `/company/activity`, `/listings*`, `/talent-search`, `/credits/*`, `/billing/*`, `/chat/*`, `/notifications*` | `/talent/me*`, `/feed/collabs`, `/feed/casting`, `/listings/:id`, `/applications*`, `/chat/*`, `/notifications*` |
| Main models | `CompanyProfile`, `Listing` (budget, `applyBy`, `shootStart/End`, deliverables), `ListingViewDay`, `Application`, `Wallet`/ledger, plans and packs, `Notification` | `TalentProfile`, media slots, rate card (`DeliverableKind`), `Application` (`quotePaise`, `pitch`, `reviewedAt`, `shortlistedAt`, `selectedAt`) |

Missing from the schema (checked against `nestjs-backend/prisma/schema.prisma`): any saved/bookmarked listing model, any talent profile-view tracking, application availability dates, a "usage add-on" deliverable kind, and a passport KYC document type.

---

## 3. Gap table

### 3.1 Company

| ID | Item (PDF page) | Status | Existing file or component | What's missing |
| --- | --- | --- | --- | --- |
| C1 | Sign-up: name, email, mobile, terms, mobile CTA, Google, sign-in link (p1) | Exists | `app/(app)/auth/signup/page.tsx` `AccessStep`, `GoogleButton` | Labels differ ("Name", "Official work email"). |
| C2 | 4-step onboarding stepper, STEP n OF 4, progress bar (p2–4) | Partial | `signup/page.tsx` `WIZARD_STEPS`, `Stepper` | Step 4 is "Business verification", not "Team & contact" (F1). |
| C3 | Step 1: name, logo, type, website, HQ, about (p2) | Exists | `company-setup-steps.tsx` `CompanyDetailsStep` | — (code also asks for a handle). |
| C4 | Step 2: "What do you hire for?" 8 options (p3) | Exists | `company-work-steps.tsx`, `lib/company-work.ts` `HIRING_TYPES` | Same 8 options. |
| C5 | Step 3: cities, budget, languages, verified-first toggle (p4) | Exists | `CompanyPreferencesStep`, `BUDGET_RANGES` | — |
| C6 | Step 4 "Team & contact" (p2–4 stepper) | Unknown | — | Frame not drawn (F1). |
| C7 | "Save and finish later" (p2–4) | Partial | `StepActions` "Skip for now" | Code skips to the next step. The design implies saving and leaving the wizard. |
| C8 | Sidebar: Overview, Campaigns, Find talent, Messages + badge, Wallet & plans, Account (p5) | Partial | `company/layout.tsx` `config.groups` | Labels differ: Dashboard, Listings, Talent search, Wallet & billing, Settings. |
| C9 | Top bar: company name, Search anything, credits pill, bell, avatar + name + company (p5) | Partial | `CompanySearch`, `NotificationBell`, `CreditBalanceCard` | Credits sit in the sidebar footer, not as a header pill. Header identity block differs. |
| C10 | Notifications panel with titled items and relative times (p7) | Exists | `components/shared/notification-bell.tsx` (`/notifications`) | — |
| C11 | Hero: greeting, weekly new-applications line, Create campaign (p5) | Partial | `company/page.tsx` (`newApplicantsThisWeek`), `PostOpportunityMenu` | No time-of-day greeting with first name. No hero block. |
| C12 | KPIs: Live campaigns, New applicants, Shortlisted (p5) | Exists | `company/page.tsx` `StatCard`s | — (code shows extra KPIs). |
| C13 | Hiring pipeline: one card per active campaign + "⋯" + View all (p5) | Partial | `dashboard-sections.tsx` "Live campaign" | Shows only the newest live post. No grid of all live campaigns. "⋯" menu (F4). |
| C14 | Recommended talent cards with "n% match" + Explore talent (p5) | Partial | `dashboard-sections.tsx` "Recommended talent" | Match % is not rendered on these cards (it is on the search cards). |
| C15 | Workspace updates feed (p5) | Exists | `dashboard-sections.tsx` `RecentActivity` (`/company/activity`) | — |
| C16 | Campaign tabs: All, Live, Drafts, Completed (p8) | Exists | `company/listings/page.tsx` `TABS` | — (code has more states). |
| C17 | Count cards: Total, Live, Drafts, Completed (p8) | Partial | `listings/page.tsx` stat cards | Code shows Live, Under review, Drafts, Total applicants. No Total campaigns or Completed count. |
| C18 | Campaign card grid with Applied / Shortlisted / Selected (p8) | Partial | `listings/page.tsx` `DataTable` | Table with one Applicants column. No per-status counts or card actions. |
| C19 | Create campaign button (p8) | Exists | `CreateListingButton`, `PostOpportunityMenu` | — |
| C20 | Campaign detail header: status, closes-in, title, type · city · budget (p9) | Exists | `company/listings/[id]/page.tsx` | Page, not drawer. |
| C21 | Detail stats: Applied, Shortlisted, Selected, Views (p9) | Partial | `listings/[id]/page.tsx` `StatCard`s | **Views** per campaign missing. Data exists in `ListingViewDay` but only admin `/admin/listings/:id/performance` exposes it. |
| C22 | Review applicants, Edit campaign, "⋯" (p9) | Exists | `listings/[id]/page.tsx` "Manage listing" | "⋯" contents unknown (F4). |
| C23 | Brief / Talent requirements chips / Timeline & budget, each with "Edit" (p9) | Partial | `components/shared/listing-view.tsx` | Per-section "Edit" links missing (editing goes to the full editor). |
| C24 | Create step 1: choose Brand Collab or Casting Call (p10) | Exists | `PostOpportunityMenu`, `CreateListingButton` | Code requires verification before Casting Calls; not shown in the design. |
| C25 | Create step 2: title, category, location, talent needed, language, brief (p11) | Exists | `listing-editor.tsx` steps Basics / Requirements | Code splits these across two steps and asks more. |
| C26 | Create step 3: budget from/to, applications close, campaign dates, deliverables, **Publish immediately**, Publish (p12) | Partial | `listing-editor.tsx` "Budget & publish" | Fields exist. The "Publish immediately" toggle is missing and conflicts with moderation (F2). |
| C27 | "Campaign is live" success screen (p13) | Partial | Listing detail "Our team is reviewing this listing" | No success screen. The code state is "under review" (F2). |
| C28 | Search by name, role, city or skill (p14) | Exists | `company/talent/page.tsx` | — |
| C29 | Filters with active count (p14) | Exists | `talent/page.tsx` filter panel, "Clear (n)" | — |
| C30 | Removable active-filter chips (p14) | Partial | `QUICK_CHIPS` (category toggles) | No "value ×" chip per applied filter (city, role, verified). |
| C31 | Sort "Best match" (p14) | Exists | `talent/page.tsx` sort `relevance` | — |
| C32 | Card: photo, match %, name, roles · city, VERIFIED, Reach, Starts at (p14) | Exists | `talent/page.tsx` result card | — |
| C33 | Profile header + Start conversation (p15) | Exists | `talent-profile-view.tsx`, `message-talent.tsx`, `unlock-chat-dialog.tsx` | Page, not drawer. |
| C34 | Creator / Casting tabs (p15) | Exists | `talent-profile-view.tsx` `TabBar` | — |
| C35 | IG / Engagement / YouTube stats (p15) | Exists | `talent-profile-view.tsx` "Social profiles" | — |
| C36 | Rate card incl. **Usage add-on** (p15) | Partial | `talent-profile-view.tsx`, `lib/rate-card.ts` | No usage add-on row or deliverable kind (F5). |
| C37 | Portfolio grid with labels, View all (p15) | Exists | `talent-profile-view.tsx` "Portfolio" | — |
| C38 | Chat header: name, campaign, Active now, "⋯" (p16) | Exists | `chat/conversation.tsx` (presence "online", actions) | — |
| C39 | Safety banner "Conversations are protected…" (p16) | Missing | — | One static line in `conversation.tsx`. |
| C40 | "TODAY" day divider (p16) | Missing | — | Day grouping in the message list. |
| C41 | Composer with "+" (p16) | Partial | `conversation.tsx` send | "+" action missing (F3). |
| C42 | Balance + usage hint (p6) | Exists | `company/wallet/page.tsx` "Available balance" | Exact hint copy not checked. |
| C43 | Current plan card, ACTIVE (p6) | Exists | `wallet/page.tsx` "Current plan" | — |
| C44 | Credit packs with per-credit price and POPULAR (p6) | Partial | `wallet/buy/page.tsx` "Credit packs" (`isPopular`) | On a separate page. Per-credit price not shown. |
| C45 | Monthly plans with Choose (p6) | Partial | `wallet/buy/page.tsx` "Subscription plans" | On a separate page, not inline on Wallet. |
| C46 | Recent transactions (p6) | Exists | `wallet/page.tsx` "Credit history" | — |
| C47 | Account menu: Company profile, Notifications, Security, Billing details (p17) | Exists | `company/settings/layout.tsx`, `settings/account` (`NotificationSection`), `settings/security`, `billing-details.tsx` | Grouping and labels differ. |
| C48 | Company profile form: logo, Change logo, name, type, website, HQ, about, Save (p17) | Exists | `company-profile-form.tsx` | — |
| C49 | Notifications, Security, Billing tab contents (p17) | Unknown | — | Not drawn (F6). Code has all three. |

### 3.2 Talent

| ID | Item (PDF page) | Status | Existing file or component | What's missing |
| --- | --- | --- | --- | --- |
| T1 | Role chooser with 3 options + stats strip (p1) | Partial | `signup/page.tsx` `ROLES` | Two options (Talent, Company). Influencer vs. Casting is chosen later in "Your roles". No stats strip. |
| T2 | Sign-up: Full name, Email, Mobile, terms, Google (p2) | Partial | `signup/page.tsx` `AccessStep` | Name and email are collected only for companies. Talent gives a mobile number only. |
| T3 | 7-step wizard, stepper, progress, Save and finish later (p4–11) | Exists | `home/onboarding/page.tsx` | Creator and casting steps show according to the chosen roles. |
| T4 | Basic: photo, full name, display name, DOB, gender, city, languages (p4) | Exists | `setup-steps.tsx` `BasicStep` | "Display name" is "Stage name". |
| T5 | "This profile is for a minor" toggle (p4) | Partial | `BasicStep` (minor derived from DOB) | No explicit toggle. Minor status is computed from age. |
| T6 | Roles: Model … Cinematographer (p5) | Unknown | `RolesStep` (options from `/catalog` categories) | Options come from catalog data, not code. Check that the 8 roles exist (Q3). |
| T7 | Interests: 9 options (p6) | Unknown | `OpenToStep` (options from `/catalog` interests) | Same as T6. |
| T8 | Creator: IG/YT connected cards, niche, audience location, portfolio link (p7) | Partial | `CreatorStep`, `extra-social-adder.tsx` | Code requires 2 sample-reel links, not 1 portfolio link. |
| T9 | Casting: height, body type, screen age, base city, travel, 4 uploads (p9) | Partial | `CastingStep` (`PHOTO_LABELS`, showreel) | No separate "Base city" (uses the profile city). Travel is a checkbox stored as a skill. |
| T10 | Rates: IG reel, Story set, Shoot day, Usage add-on / month, 2 portfolio URLs (p10) | Partial | `RatesStep`, `RATE_CARD_FORM`, day rate, `LinksEditor` | No usage add-on. Code adds YouTube and Facebook rows (F5). |
| T11 | Identity: Aadhaar, PAN **or passport**, consent (p11) | Partial | `setup-steps.tsx` KYC doc select | No passport option. |
| T12 | Sidebar: Home, Opportunities, Applications, Messages + badge, Profile (p12) | Partial | `home/layout.tsx` | No Opportunities. "Chats" and "My profile" labels. |
| T13 | Top bar: Search anything, bell, avatar + roles (p12) | Partial | `MainLayout`, `NotificationBell` | No global search for talent. |
| T14 | Notifications (bell) | Exists | `notification-bell.tsx` (`notificationArea: "member"`) | — |
| T15 | Hero: greeting, "n new opportunities match", Explore matches, Top match ring (p12) | Missing | — | No hero, new-match count or top-match %. |
| T16 | Stats: Profile strength, Applications, **Profile views**, Messages (p12) | Partial | `home/page.tsx` "Profile readiness", "Your pipeline", unread chats | Profile views (and week-over-week %) has no backend. |
| T17 | Best matches cards with match %, closes-in, **bookmark** (p12) | Partial | `home/page.tsx` feed card ("% interest match") | Bookmark missing. No separate 3-card "best matches" block. |
| T18 | "Keep things moving" recent applications list (p12) | Partial | `home/page.tsx` "Your pipeline" (counts) | Counts only. No list rows with status pills. |
| T19 | Dedicated Opportunities page (p15) | Missing | Feed lives on `home/page.tsx` | Route and nav entry. |
| T20 | Tabs: All, Brand collabs, Casting calls, **Saved** (p15) | Partial | `home/page.tsx` type tabs | No "All" (the API has separate feeds) and no "Saved". |
| T21 | Search roles, brands or categories (p15) | Exists | `home/page.tsx` search | — |
| T22 | Filters with count (p15) | Exists | `home/page.tsx` `activeFilterCount` | — |
| T23 | Sort "Best match" (p15) | Partial | `listings-feed.service.ts` (`ORDER BY score DESC`) | The feed is already ranked by match score. There is no sort control and no `sort` query parameter (`feedQuery` DTO). |
| T24 | Save / bookmark opportunity (p12–16) | Missing | — | No model or endpoint. |
| T25 | Opportunity detail: budget, match, deliverables, about, chips, timeline, estimated pay, Save, Apply (p13, p16) | Partial | `home/listing/[id]/page.tsx` | Save missing. Page, not drawer. |
| T26 | Counts: Total, Active, Shortlisted, Selected (p17) | Partial | `home/applications/page.tsx` | Code shows Applied, Shortlisted, Selected, Declined. |
| T27 | Tabs: All, Active, Shortlisted, Selected, Closed (p17) | Partial | `applications/page.tsx` (all / active / history) | Shortlisted and Selected tabs missing. "Closed" is "history". |
| T28 | Rows with status pills incl. "Not selected" (p17) | Exists | `applications/page.tsx` | Pill wording may differ ("Declined"). |
| T29 | Detail header: status, title, company · applied date (p14, p18) | Exists | `home/applications/[id]/page.tsx` | — |
| T30 | Progress: sent → **profile reviewed** → shortlisted → final (p14) | Partial | `applications/[id]/page.tsx` "Status timeline" | No "Profile reviewed" step. `Application.reviewedAt` exists in the DB; whether the talent API returns it is unverified. |
| T31 | Your application: quote, **availability**, portfolio, View profile (p14) | Partial | `applications/[id]/page.tsx` "What I submitted" | No availability field (not in `Application` or the apply form). No "View profile" link. |
| T32 | "The company can message you next" note (p14) | Missing | — | Static note. |
| T33 | Conversation list: search, campaign, last message, unread (p19) | Exists | `ChatWorkspace` (`home/chat`) | — |
| T34 | Empty state "Select a conversation" (p19) | Exists | `chat-workspace.tsx` | Sub-copy may differ. |
| T35 | Conversation header with Active now, "⋯" (p20) | Exists | `conversation.tsx` | — |
| T36 | Safety banner (p20) | Missing | — | Same as C39. |
| T37 | Agreed terms card, RECORDED IN CHAT (p20) | Exists | `agreed-terms-panel.tsx` | — |
| T38 | Composer "+" (p20) | Partial | `conversation.tsx` | Same as C41 (F3). |
| T39 | Profile hero: photo, name, VERIFIED, roles, city · languages, Edit profile (p21) | Partial | `home/settings/profile/page.tsx` (`/home/profile` redirects there) | Lives inside the Settings layout. No profile hero in the workspace shell. |
| T40 | Profile strength card with hint (p21) | Exists | `settings/profile/page.tsx` completeness, `pendingCompletenessItems` | — |
| T41 | Profile modes switch: Creator / Casting (p21–22) | Missing | — | — |
| T42 | Profile links (p21) | Exists | `components/talent/profile-links.tsx` | — |
| T43 | Tabs: Overview, Portfolio, Rates, Preferences (p21) | Missing | — | Contents of 3 tabs not drawn (F6). |
| T44 | Creator snapshot + Edit (p21) | Exists | `settings/profile/page.tsx` "Verified stats" | — |
| T45 | Rate card + Manage rates (p21) | Partial | `settings/profile/page.tsx` "Rates" | No usage add-on (F5). |
| T46 | Casting details + Edit (p22) | Exists | `settings/profile/page.tsx` "Casting profile" | — |
| T47 | Media slots + Add media (p22) | Exists | `settings/profile/page.tsx` reuses `CastingStep` | — |

---

## 4. Implementation list to reach a 100% match

Each package lists UI, routes, data models, API endpoints and dependencies. "No backend" means the API already returns what is needed. Backend work is marked **needs owner decision** where it adds a model or changes a product rule. A note from 2026-11-29 records that gap work must not invent backend without sign-off.

### WP1. Talent Opportunities page with tabs, sort and Saved (T19, T20, T23, T24, T17 bookmark, T25 Save)
- **UI:** `app/(app)/(talent)/home/opportunities/page.tsx`. Move the feed, search and filters out of `home/page.tsx` into a shared `components/talent/opportunity-feed.tsx`. Tabs All / Brand collabs / Casting calls / Saved. Sort select. A bookmark toggle on each card and a Save button on `home/listing/[id]`.
- **Routes:** `/home/opportunities` (`?tab=&sort=`), plus a nav item in `home/layout.tsx`.
- **Data model (needs owner decision):** `SavedListing { talentId, listingId, createdAt, @@id([talentId, listingId]) }`.
- **API:** `PUT /feed/saved/:listingId`, `DELETE /feed/saved/:listingId`, `GET /feed/saved` (cursor). Add `isSaved` to feed rows and `/listings/:id`. "All" can merge `/feed/collabs` and `/feed/casting` on the client, or use a new `GET /feed?type=all`. Sort: the feed already orders by match score ("Best match"). A sort select only needs an optional `sort=match|recent` in `feedQuery` (`listings/dto/listings.dto.ts`).
- **Depends on:** nothing. It unblocks WP2's "Best matches" link.

### WP2. Talent Home redesign (T15, T16, T17, T18)
- **UI:** `home/page.tsx`: hero (time-of-day greeting with `displayName`, new-match count, *Explore matches* → `/home/opportunities`, top-match ring), 4 stat cards, 3-card "Best matches" (`sort=match&limit=3`), and a "Keep things moving" list from `useMyApplications` (latest 3, with a status pill).
- **API:** new-match count: `GET /feed/summary` → `{ newMatches, topMatchPercent }` (new; definition: listings published since the last visit with match ≥ threshold, **needs owner decision**). Profile views: **needs owner decision**, either a `ProfileViewDay { talentId, day, views }` table written when a company opens `/talent-search/:id`, plus `GET /talent/me/stats` → `{ profileViews7d, profileViewsPrev7d }`.
- **Depends on:** WP1 (link target, sort).

### WP3. Talent Profile page (T39, T41, T43, T45)
- **UI:** a new `app/(app)/(talent)/home/profile/page.tsx` inside the workspace shell (replace the redirect). Dark hero, left column (strength, Profile modes switch, links), and tabs Overview / Portfolio / Rates / Preferences. Reuse the sections from `settings/profile/page.tsx`. "Edit profile" opens the existing editors.
- **Routes:** `/home/profile?mode=creator|casting&tab=…`. Nav label "Profile".
- **API:** none (uses `/talent/me`).
- **Depends on:** answer to F6 for what the Portfolio and Preferences tabs hold.

### WP4. Rate card "Usage add-on" and rate rows (C36, T10, T45)
- **Model / API (needs owner decision):** add `USAGE_ADDON` to `DeliverableKind` (Prisma enum and DTO), with unit `MONTH`. Update `lib/rate-card.ts` `RATE_CARD_FORM` and the mobile `rateCard.ts` together (the comment requires both to match).
- **UI:** `RatesStep`, `talent-profile-view.tsx`, profile Rates section.
- **Depends on:** F5 (which four rows are canonical).

### WP5. Company Campaigns list and Overview pipeline as cards (C13, C17, C18, C14)
- **UI:** `components/company/campaign-card.tsx` (type badge, LIVE · closes in n days, title, meta, Applied / Shortlisted / Selected, View campaign, Review applicants, "⋯"). Use it on `company/listings/page.tsx` (grid instead of `DataTable`, plus Total and Completed counts) and on `company/page.tsx` (all live campaigns). Show match % on the recommended-talent cards in `dashboard-sections.tsx` (the field is already in `useTalentSearch` results).
- **API:** extend `GET /listings/mine` rows with `shortlistedCount` and `selectedCount` (the dashboard query already counts these per listing), and `GET /company/dashboard` with `liveListings[]` instead of only the newest. Small backend change.
- **Depends on:** F4 for the "⋯" items.

### WP6. Campaign detail: views and per-section Edit (C21, C23)
- **API:** add `views` (total, from `ListingViewDay`) to the owner view of `GET /listings/:id`.
- **UI:** a Views `StatCard` on `listings/[id]/page.tsx`. "Edit" links in `listing-view.tsx` that open `listings/[id]/edit?step=basics|requirements|budget`. Keep the existing "Edit this live post?" re-review dialog.

### WP7. Create-campaign publish behaviour (C26, C27)
- **Needs owner decision (F2).** Option A (keeps moderation): rename the toggle to "Submit for review now" (off = save draft) and make the success screen say it is in review. Option B: bypass review for trusted or verified companies, which needs an API rule in `POST /listings/:id/submit` and admin settings.
- **UI:** a toggle and a success screen in `listing-editor.tsx` after submit.

### WP8. Shell and navigation alignment (C8, C9, C11, T12, T13)
- **UI:** company nav labels Overview / Campaigns / Find talent / Messages / Wallet & plans / Account (keep Shortlists and Support). A credits pill in the company header (reuse `useWallet`, link to `/company/wallet`). Header identity block. Company dashboard hero with greeting. Talent nav Home / Opportunities / Applications / Messages / Profile.
- **Talent global search (T13):** **Unknown scope.** The PDF shows the field but not its results. Smallest version: route the query to `/home/opportunities?q=`.
- **Depends on:** WP1, WP3 (nav targets). The memory note says "keep current UI", but this request asks for a 100% match. Confirm whether the rename is wanted (Q2).

### WP9. Talent Applications list and detail (T26, T27, T30, T31, T32)
- **UI:** `applications/page.tsx` counts Total / Active / Shortlisted / Selected and tabs All / Active / Shortlisted / Selected / Closed (filter `useMyApplications` by status on the client). `applications/[id]/page.tsx`: add a "Profile reviewed" step (from `reviewedAt`), an availability line, a "View profile" link and the "company can message you next" note.
- **API:** check that `GET /applications/:id` returns `reviewedAt` to talent; add it if not. Availability (**needs owner decision**): `Application.availableFrom` / `availableTo` (nullable dates), accepted by `POST /applications`, plus inputs in the apply form `home/listing/[id]/page.tsx`.

### WP10. Chat polish (C39, C40, T36, C41, T38)
- **UI:** a safety banner line and day dividers in `chat/conversation.tsx` (both roles share it). No backend.
- **"+" composer (F3):** **needs owner decision.** If it means media, it needs a chat attachment message type, upload slot and moderation, which is a large backend change.

### WP11. Sign-up and onboarding alignment (T1, T2, T5, T8, T9, T11, C2, C6, C7)
- **UI:** a 3-option role chooser (Influencer and Casting Talent both create a TALENT account and pre-select the "Influencer" or casting categories in `RolesStep`). Full name and email on the talent access step (saved to `/talent/me/basic` after OTP). A "This profile is for a minor" toggle that drives the guardian fields (keep the DOB check as validation). A single portfolio link in `CreatorStep` (**conflicts with the current 2-reel rule**, decide). A Base city field in `CastingStep`. "Save and finish later" exits to the dashboard.
- **Model / API:** passport → add `PASSPORT` to the KYC document enum and the admin review UI (**needs owner decision**: compliance). Base city → `TalentProfile.baseCityId` or reuse `cityId` (decide). Company step 4: blocked on F1.
- **Depends on:** F1, Q3.

### WP12. Find talent active-filter chips; wallet layout (C30, C44, C45)
- **UI:** render one removable chip per applied filter param in `company/talent/page.tsx`. Show the per-credit price (`price / credits`) on packs. Optionally show packs and plans inline on `wallet/page.tsx` (reuse the `wallet/buy` sections). No backend.

---

## 5. Priority and build order

| Order | Package | Priority | Why |
| --- | --- | --- | --- |
| 1 | WP7 decision, F1–F6 answers | High | They block or change WP5, WP7 and WP11. Decisions only, no code. |
| 2 | WP1 Opportunities + Saved | High | A whole missing page and nav item. Home and Profile depend on it. |
| 3 | WP5 Campaign cards / pipeline | High | Main company workflow. Small API extension. |
| 4 | WP9 Applications tabs and detail | High | Main talent workflow. Mostly UI. |
| 5 | WP3 Talent Profile page | Medium | A drawn screen with no direct equivalent. UI only. |
| 6 | WP2 Talent Home redesign | Medium | Needs WP1. Profile views needs a new model. |
| 7 | WP6 Campaign views + section Edit | Medium | Small API addition. |
| 8 | WP11 Sign-up / onboarding alignment | Medium | Touches auth and KYC. Needs owner sign-off on passport, minor toggle and reels. |
| 9 | WP4 Usage add-on | Medium | Enum change across web, mobile and API. Blocked on F5. |
| 10 | WP8 Shell / nav alignment | Low | Labels and header placement. Do after WP1 and WP3 exist. |
| 11 | WP10 Chat banner and dividers | Low | Static UI. The "+" attachment is a separate, large decision. |
| 12 | WP12 Chips, per-credit price, inline plans | Low | Pure UI polish. |

---

## 6. Count summary

| Role | Items | Exists | Partial | Missing | Unknown |
| --- | --- | --- | --- | --- | --- |
| Company | 49 | 27 | 18 | 2 | 2 |
| Talent | 47 | 16 | 22 | 7 | 2 |
| **Total** | **96** | **43** | **40** | **9** | **4** |

Unknown items: C6 (step 4 not drawn), C49 (account tabs not drawn), T6 and T7 (option lists come from catalog data).

---

## 7. Questions for the owner

1. **Q1.** Are these PDFs for the web app only, or should the Expo app match them too?
2. **Q2.** This request asks for a 100% match, while the earlier Figma work kept the current UI. Should the nav labels and layout (drawers, cards, hero blocks) change, or only features and options?
3. **Q3.** Which categories and interests are in the live catalog? (Check in Admin → Catalog against the 8 roles and 9 interests in T6 and T7.)
4. F1–F6 in section 0.
