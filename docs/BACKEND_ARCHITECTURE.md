# True Casting: Backend Architecture (v1)

> **Audience:** backend, mobile (React Native), web (Next.js) and DevOps engineers.
> **Inputs:** `True_Casting_Project_Document_v1.0.pdf` (PRD v1.0, 26 Nov 2026), the repository (`nestjs-backend/`, Next.js web with a BFF proxy), `docs/PROJECT_SPEC.md`, `AI_CONTEXT.md`.
> **Fixed constraints:** NestJS + Fastify + PostgreSQL (existing stack); web on Vercel (Next.js); backend on one **Hostinger KVM 2** VPS (2 vCPU, 8 GB RAM, 100 GB NVMe, 8 TB traffic; check the current plan sheet before ordering).
> **Status:** proposal for review. Items marked **[CONFIRM]** need a client or product decision; they have a default so work is not blocked.
> **Later decisions (see [`docs/plans/`](plans/README.md)):** the mobile app is **React Native** (not Flutter), and Phase 1 integrates only **Resend** and **Backblaze B2**; SMS, push, WhatsApp, payments, KYC and social providers ship as interfaces with local adapters. Where this document and the phase plans differ, the phase plans win.

---

## Contents

0. [Executive summary](#0-executive-summary)
1. [Requirements-to-feature mapping](#1-requirements-to-feature-mapping)
2. [Overall architecture and module structure](#2-overall-architecture-and-module-structure)
3. [Database schema, indexing and migrations](#3-database-schema-indexing-and-migrations)
4. [API design, authentication and role-based access](#4-api-design-authentication-and-role-based-access)
5. [Caching, queues, background jobs and rate limiting](#5-caching-queues-background-jobs-and-rate-limiting)
6. [Scalability and performance within KVM 2](#6-scalability-and-performance-within-kvm-2)
7. [Security, logging, monitoring and error handling](#7-security-logging-monitoring-and-error-handling)
8. [Deployment, backups and rollback](#8-deployment-backups-and-rollback)
9. [Delivery plan](#9-delivery-plan)
10. [Decisions needed from the client](#10-decisions-needed-from-the-client)

---

## 0. Executive summary

- **One backend, three clients.** A single NestJS + Fastify **modular monolith** (`nestjs-backend/`) serves the React Native app (talent and company sides), the Next.js website / company web access and the Next.js admin panel. The same codebase runs in two process roles: **`api`** (HTTP + Socket.io) and **`worker`** (BullMQ jobs and schedules). Splitting by role, not by service, gives isolation of slow work without the cost of microservices on a 2 vCPU box.
- **Data:** PostgreSQL 16 is the system of record (Prisma 7 + raw SQL for partial/GIN indexes). **Redis** is added (the PRD lists it) for the session cache, rate limits, Socket.io fan-out, presence, OTP state and BullMQ queues. Search uses Postgres (`pg_trgm`, GIN on arrays, `tsvector` with the `simple` config for Telugu/Hindi), not Elasticsearch, to stay inside 8 GB.
- **Media never touches the VPS.** Clients upload straight to **Backblaze B2** (S3-compatible, already chosen in `PROJECT_SPEC.md`) with presigned multipart URLs. Delivery goes through Cloudflare (free B2 egress via the Bandwidth Alliance). The worker only validates (`ffprobe`), makes thumbnails and strips EXIF. No server-side video transcoding on KVM 2.
- **Auth builds on the existing core.** Argon2id, refresh rotation with reuse detection, `sessionVersion`, lockout and the error envelope stay. Additions: **phone OTP** for talent and companies (same session payload), **mobile refresh-token transport**, **admin TOTP** (email + password + OTP), account `status`, `accountType`, and a Redis-cached session check so the per-request database round trips go away.
- **Money and trust rules live in the database, not only in code.** The credit wallet is a ledger with `CHECK (balance >= 0)`, unique unlock per (company, talent, listing) and a unique refund per thread, so the 1-credit unlock and the 72-hour refund cannot double-charge or double-refund, even under retries.
- **Topology on KVM 2:** Cloudflare → Nginx → 2 × `api` + 1 × `worker` → PostgreSQL + Redis, all in Docker Compose, images built in CI and tagged by git SHA, zero-downtime rolling restarts, continuous WAL archiving to B2 (point-in-time recovery) plus the daily dump the PRD asks for.
- **Expected headroom:** about 1,000–2,000 concurrent app users, 2,000–3,000 open sockets and a few hundred API requests per second at p95 < 300 ms, enough for the Hyderabad / Telugu launch. Section 6 gives the numbers to load-test and the upgrade path (bigger VPS, then a separate DB host).

---

## 1. Requirements-to-feature mapping

Every line of the PRD is mapped to a backend capability. **Module** names refer to §2.3. "Provider" means an integration behind an interface with a dev stub until the client confirms the vendor (PRD §9, `PROJECT_SPEC.md` §2).

### 1.1 Applications (PRD §1)

| PRD item | Backend support | Module(s) |
| --- | --- | --- |
| Mobile app, Talent side (sign-up, profile, feed, apply, negotiate, audition, applications, chat, notifications) | `/api/v1/*` REST + Socket.io `/chat` namespace; JWT access token + refresh token in body (`X-Client: mobile`) | all app modules |
| Mobile app, Company side (sign-up + verification, post listings, review applicants, talent search, credits + chat, wallet) | same API; `accountType=COMPANY` guards | company, listings, applications, talent-search, chat, credits, billing |
| Website: landing pages | public, cacheable endpoints: catalog, public listing preview (share links/OG), contact form, app config | catalog, listings (public), content |
| Website: company web access | the same company endpoints through the existing Vercel BFF (`app/api/v1/[...path]`); chat connects straight to `api.` over WebSocket | all company modules |
| Admin panel (verifications, listing approvals, reports, users, payments, pricing) | `/api/v1/admin/*`, `@Roles('Admin' \| 'Support')`, audit log on every action | admin controllers in each domain + `admin` module |
| Backend: APIs, real-time chat, credits, notifications, integrations | this document | — |
| "Talent and Company are two sides of one app; role picked at sign-up" | `Member.accountType` set once during onboarding; returned in the session payload so the app picks the tab set | accounts, auth |

### 1.2 User roles (PRD §2)

| Role / permission | Enforcement |
| --- | --- |
| Talent: free account | no paywall on any talent endpoint; credits exist only on company wallets |
| Talent: one profile for Creator and Casting | one `talent_profiles` row; `talent_creator_details` and `talent_casting_details` 1:1 children (tabs) |
| Talent: apply to Brand Collabs and Casting Calls | `POST /applications` with `accountType=TALENT`, status `ACTIVE`, profile visible |
| Talent: negotiate | `POST /applications/:id/negotiations` (or inline at apply) |
| Talent: upload audition video | media module, `kind=AUDITION` |
| Talent: reply in chat only once unlocked | thread must exist **and** have `first_company_msg_at`; socket + REST both check |
| Talent: report and block | safety module |
| Child artists only through a guardian | guardian-run account (`talent_profiles.is_minor`, `guardian_consents`); §4.6 |
| Company: post Brand Collabs | allowed for any `ACTIVE` company (verified or not) |
| Company: post Casting Calls once verified | `@RequireVerifiedCompany()` + DB check in service on publish |
| Company: view profiles free | `GET /talent/:id` costs nothing; contact data never in the payload |
| Company: shortlist, select, decline | application state machine (§4.7) |
| Company: spend credits to unlock chat | `POST /chat/unlock` debits 1 credit transactionally |
| Company: buy credits or plans | billing module (Razorpay/Cashfree provider) |
| Company: report and block | safety module |
| Admin: Super Admin | `role=Admin`: everything, including pricing, payments, banners, admin team |
| Admin: Trust & Safety Moderator | `role=Support`: verifications, listings, reports, user warnings/suspensions; no pricing, payments, team |
| Admin: approve verifications and listings; flagged chats, reports, disputes; users, payments, pricing, banners | admin endpoints in §4.4 |

### 1.3 Modules (PRD §3)

| # | PRD module and every sub-item | Backend design |
| --- | --- | --- |
| 1 | **Auth & Onboarding**: role choice | `accountType` chosen before OTP, stored on first verify; immutable afterwards except by Admin |
| | mobile OTP | `otp` sub-module: `POST /auth/otp/request`, `POST /auth/otp/verify`; hashed code in Redis, 5-minute TTL, attempt and resend caps; provider MSG91 (DLT) or Firebase Auth (§4.5) |
| | step-by-step setup per role | `members.onboarding_step` (enum) + `GET /me/onboarding`; each step is its own idempotent `PUT`, so the app can resume |
| | language choice (en, te, hi) | `members.locale`; `Accept-Language` fallback; push/WhatsApp/email templates per locale; catalog labels stored as `{en,te,hi}` JSONB |
| 2 | **Talent Profile**: basic details | `talent_profiles` (name, stage name, gender, DOB, city, languages, photo) |
| | categories (many) | `category_codes text[]` + `categories` catalog; GIN index |
| | interest badges | `interest_codes text[]` + `interests` catalog; used for feed ranking |
| | Creator tab: connected Instagram, YouTube, Facebook stats | `social_accounts` (OAuth tokens encrypted) + daily `social.sync` job; manual entry fallback while API approval is pending |
| | niche, sample reels (2), rate card | `talent_creator_details.niches`, `talent_media(kind=SAMPLE_REEL, max 2)`, `rate_card jsonb` |
| | Casting tab: physical details, 3 photos, showreel, scene comfort, day rate | `talent_casting_details` (height, body type, screen age range, scene comfort codes, day rate) + `talent_media(kind=CASTING_PHOTO, exactly 3 to complete; SHOWREEL, 1)` |
| | "Suggested rate shown; user sets final rate" (flow 4.1) | `GET /talent/me/rate-suggestions` from admin-managed `rate_benchmarks` (category × follower tier × city) |
| 3 | **Company Profile**: company details | `company_profiles` (name, representative, work email, category, city, website, logo) |
| | work email verification | 6-digit code by email (Resend), hashed in Redis, `work_email_verified_at`; free-mail domains (gmail etc.) flagged for admin **[CONFIRM: block or allow]** |
| | business verification documents | `company_verifications` (GSTIN, proof documents in private bucket), optional GSTIN check via KYC provider |
| | verified badge | `company_profiles.verification_status=VERIFIED`, returned on every listing and chat header |
| 4 | **Brand Collabs**: create campaign (Paid, Barter, Affiliate, Reimbursement) | `listings(type=COLLAB, compensation_type)` + type-specific fields (budget range, barter item/value, affiliate terms, reimbursement cap) |
| | feed with search and filters | `GET /feed/collabs` (pay type, city, language, category/role, age, gender, platform, text) with keyset pagination and per-user ranking (§5.1) |
| | detail page | `GET /listings/:id` (includes company verified badge, disclosures, has-applied flag) |
| | #ad (ASCI) disclosure | `disclosure_texts(code=ASCI_AD, version)` shown on detail; `applications.ad_disclosure_version/accepted_at` required for COLLAB |
| 5 | **Casting Calls**: create (verified companies only) | `listings(type=CASTING)` + `listing_roles`; publish blocked unless company `VERIFIED` |
| | feed with search and filters | `GET /feed/casting` (same filter engine, plus role age/gender) |
| | scene and content disclosure | `listings.scene_disclosures` (codes such as intimacy, smoking, stunts, swimwear) + free text; acknowledged at apply (`scene_disclosure_accepted_at`) |
| | child-role guardian notice | `listing_roles.is_child_role`; detail payload carries the on-set guardian notice; minors may apply only to child roles **[CONFIRM]** |
| | Free or Featured listing | `listings.is_featured / featured_until`; featured is a paid order (billing) or plan perk; ranking boost in feeds |
| 6 | **Applications**: one-tap apply with auto-attached profile | `POST /applications` stores a `profile_snapshot jsonb` (key fields at apply time) and links the live profile |
| | quote and pitch | `quote_amount`, `pitch` |
| | status pipeline | `APPLIED → SHORTLISTED → SELECTED`, or `DECLINED` (+ `WITHDRAWN` by talent **[CONFIRM]**), enforced by a transition table |
| | history and timeline | `application_events` (append-only); `GET /applications/:id/timeline` |
| 7 | **Negotiation**: preferred amount + reason; company accepts or declines | `negotiations` (`PENDING → ACCEPTED / DECLINED`), at most one pending per application (partial unique index); on accept, `applications.agreed_amount` is set |
| 8 | **Audition Video**: upload or record when applying to a casting call | presigned **multipart** upload to B2 (resumable, per-part progress); `audition_videos` row |
| | upload progress and status | `UPLOADING → UPLOADED (FAILED → retry) → SUBMITTED → VIEWED`; progress is client-side per part; server status via `GET /media/:id` and socket event `media.status` |
| 9 | **Talent Search**: all talent with filters | `GET /talent-search` (category, city, language, gender, age, height, body type, screen age, platform, followers, niche, rate, KYC-verified, text) |
| | shortlists | `shortlists` + `shortlist_items` (named lists per company) |
| 10 | **Chat**: text-only real-time | Socket.io on the `api` process with the Redis adapter; messages persisted before broadcast; REST fallback for history and sending |
| | contact masking | server-side masking pipeline (§4.8) on every message; original stored encrypted for moderation |
| | auto-flagging offensive language | async `chat.moderation` job against `offensive_terms` (en/te/hi + transliterated "Tenglish/Hinglish"); flagged → `reports(source=AUTO_FLAG)` |
| | agreed-terms card | `agreed_terms` (amount, deliverables, dates), rendered as a system message `kind=AGREED_TERMS` |
| | report and block | in-thread report (`target_type=MESSAGE/THREAD`), block closes thread for both sides |
| 11 | **Credits & Plans**: wallet | `wallets` + `credit_ledger` (append-only) |
| | credit packs | `credit_packs` (admin-managed), purchase via `orders` + provider |
| | subscription plans | `plans` + `subscriptions` (provider subscription, webhook-driven renewals, credits granted per period) |
| | unlock rules | 1 credit per (company, talent, listing); `chat_threads` unique on that triple; repeat unlock returns the existing thread, no charge |
| | 72-hour refund | delayed job at unlock + 72 h, plus a 15-minute sweeper; unique ledger row per thread refund |
| | payment history | `GET /billing/orders`, `GET /credits/ledger` |
| | GST invoices | `invoices` with gap-free numbering per financial year, CGST+SGST vs IGST by place of supply, PDF in private bucket; credit notes for refunds |
| 12 | **Verification & KYC**: company business verification | `company_verifications`, admin review, provider GSTIN check |
| | talent ID KYC (Aadhaar or PAN + selfie) | `kyc_submissions` via provider (Digio/Signzy/IDfy) with face match; Aadhaar number never stored in full (§7.2) |
| | minor and guardian consent | `guardian_consents` + guardian and child KYC submissions; profile hidden until approved |
| 13 | **Report & Safety**: report users, chats, listings with reasons | `POST /reports` (target type + reason code + details) |
| | block | `POST /blocks` (symmetric hiding in feeds, search, chat, applications) |
| | admin moderation | `moderation_actions` + `audit_logs`; actions dismiss / warn / suspend / block / remove listing |
| 14 | **Notifications**: push (Firebase) | FCM via `firebase-admin`; `devices` table holds tokens |
| | WhatsApp alerts | WhatsApp Business API provider (template messages, opt-in recorded) |
| | status changes, new matches, messages, approvals | event catalogue in §5.4; transactional outbox guarantees no lost notifications |
| 15 | **Admin Panel**: dashboard | `GET /admin/dashboard` (needs-attention counts, cached 30 s) |
| | verifications | `/admin/verifications/{companies,kyc,minors}` |
| | listings | `/admin/listings` queue, approve/reject/remove |
| | reports and flags | `/admin/reports` with message context |
| | users | `/admin/users` search, suspend/block/reactivate, warn |
| | payments | `/admin/payments` orders, payments, refunds, manual credit adjustments |
| | pricing and plans | `/admin/pricing` packs, plans, featured price, sign-up credits, unlock cost, refund window |
| | banners | `/admin/banners` scheduled, per placement/audience/locale |
| | analytics | `/admin/analytics` from `daily_metrics` rollups (no heavy live counts) |
| | admin team | `/admin/team` invite, role change, deactivate (Admin only) |

### 1.4 User flows (PRD §4)

| Flow step | API / rule |
| --- | --- |
| **4.1** Open app → choose role (Cast or influencer) | client state; sent with `otp/verify` as `accountType=TALENT` |
| Mobile number + OTP | `otp/request` → `otp/verify` returns session; new number creates `Member(status=ACTIVE, onboarding_step=BASIC_DETAILS)` |
| Basic details (name, stage name, gender, DOB, city, languages, photo) | `PUT /talent/me/basic`; photo via media upload |
| Under 18: account created and run by a parent or guardian | DOB < 18 ⇒ `is_minor=true`, guardian fields required, profile `visibility=HIDDEN_PENDING_CONSENT` |
| Pick categories (many) | `PUT /talent/me/categories` |
| Pick interests (badges, personalise feed) | `PUT /talent/me/interests` |
| Influencer? connect Instagram, YouTube, Facebook + niche + 2 sample reels | `/social/:platform/connect` (OAuth), `PUT /talent/me/creator`, media `SAMPLE_REEL` ×2 |
| Actor or crew? height, body type, screen age, 3 photos, showreel, scene comfort | `PUT /talent/me/casting`, media `CASTING_PHOTO` ×3, `SHOWREEL` |
| Set rates (rate card, day rate; suggested rate shown) | `GET /talent/me/rate-suggestions`, `PUT /talent/me/rates` |
| ID KYC (Aadhaar or PAN + selfie); minor: guardian ID, child ID, relationship proof, consent | `POST /kyc/submissions` (subject `SELF` / `GUARDIAN` / `CHILD`), `POST /guardian-consent` |
| Home feed | `onboarding_step=DONE`; KYC may still be pending (KYC is required only before final selection on paid work, PRD §6) |
| **4.2** Home feed, Brand Collabs or Casting Calls | `GET /feed/collabs`, `GET /feed/casting` |
| Search + filters (pay type, city, language, role, age, gender, platform) | query params, validated by zod; same engine as feeds |
| Open full detail page | `GET /listings/:id` |
| Happy with budget? No → negotiate (amount + reason; Pending/Accepted/Declined) | `negotiation` object accepted inside `POST /applications`, or later `POST /applications/:id/negotiations` |
| Apply: profile auto-attached + quote + pitch | `POST /applications` (idempotency key) |
| Casting call? upload or record audition | `POST /media/uploads` → parts → `complete`; `auditionMediaId` on the application |
| Accept disclosures and submit (free) | disclosure versions required by type; server rejects missing acceptance (`422 DISCLOSURE_REQUIRED`) |
| My Applications: status + timeline (Applied, Shortlisted, Selected, Declined; WhatsApp + push) | `GET /applications/mine`, timeline; each transition emits an outbox event → push + WhatsApp |
| Company unlocks chat; talent can reply only after company starts | thread state check on send |
| Agree terms in chat | `agreed_terms` card; talent confirms **[CONFIRM: talent confirmation required?]** |
| Selected; collabs: talent shares the live post link | `SELECTED` = **booking** (contact masking lifts for new messages, §4.8); `POST /chat/threads/:id/post-link` validates the platform URL |
| **4.3** Company: choose role, mobile + OTP | `accountType=COMPANY` |
| Company profile (name, representative, work email, category, city, website) | `PUT /company/me` |
| Verify work email (code) | `POST /company/me/work-email/send-code`, `.../verify` |
| Business verification: GSTIN + proof upload; skip allowed; casting locked | `POST /company/me/verification`; status `NOT_SUBMITTED` keeps Brand Collabs available, Casting locked |
| Admin review within 24 hours; rejected → reason shown → re-upload | admin queue sorted by age; SLA alert at 20 h; rejection reason required and returned |
| Verified: badge + free sign-up credits | on approve: `VERIFIED`, ledger `SIGNUP_GRANT` (amount from `pricing_settings`, once per company, unique) |
| **4.4** Post opportunity: Collab or Casting? (casting needs verified) | `POST /listings` (`type`), verification check |
| 3-step form: Basics → Requirements → Budget and publish (with disclosures) | `DRAFT` listing updated with `PATCH /listings/:id` per step; server validates the full shape only on submit |
| Preview and submit | `POST /listings/:id/submit` → `UNDER_REVIEW` |
| Admin approves? No → rejected with reason; edit and resubmit | `/admin/listings/:id/approve` / `reject` (reason); `REJECTED` listings editable → resubmit |
| Live: matching talent get push + WhatsApp | `listing.published` event → `match.fanout` job (batched, capped, respects opt-in and quiet hours) |
| Close or mark completed | `POST /listings/:id/close`, `/complete` |
| **4.5** Applicants for a post: search, filters, counts per status | `GET /listings/:id/applicants?status=&q=&…` + `counts` block |
| View full profile (free): stats, rates, reels, photos, audition, quote, pitch | `GET /applications/:id` (company view); first audition view sets `VIEWED` |
| Shortlist or decline | `POST /applications/:id/shortlist`, `/decline` |
| Negotiation request? accept or decline | `POST /negotiations/:id/accept`, `/decline` |
| Unlock chat: 1 credit; stays open for this talent on this post | `POST /chat/unlock {listingId, talentId}` |
| Enough credits? No → buy a pack or plan | `402 INSUFFICIENT_CREDITS` with `requiredCredits` and purchase options |
| Chat (text only): contacts masked; no reply in 72 h → 1 credit refunded | §4.8, §5.3 |
| Log agreed terms (amount, deliverables, dates) | `POST /chat/threads/:id/agreed-terms` |
| Select: talent notified; others can be declined | `POST /applications/:id/select` (KYC gate for paid work); `POST /listings/:id/applicants/decline-remaining` bulk action |
| Mark completed | `POST /applications/:id/complete` (sets `completed_at`) and/or listing complete |
| **4.6** Message sent → contact masking | synchronous masking in the send path (< 1 ms) |
| Offensive language? auto-flag to admin | async moderation job; message delivered but flagged; severe terms can be held **[CONFIRM: hold or deliver]** |
| Manual report from chat, profile or listing (reason + details) | `POST /reports` |
| Admin reviews flagged message with context | `GET /admin/reports/:id` returns ±10 surrounding messages (decrypted originals, access audited) |
| Action: dismiss, warn, suspend, block, remove listing | `POST /admin/reports/:id/resolve {action}` |
| **4.7** Admin login: email + password + OTP | password sign-in returns `mfa_required` + short-lived MFA token → `POST /auth/mfa/verify` (TOTP; email OTP fallback) |
| Dashboard needs attention | counts endpoint |
| Verifications: companies, talent KYC, minors | admin verification endpoints |
| Listing approvals: approve, reject, remove | admin listing endpoints |
| Reports and flags: auto-flagged chats, user/listing reports, disputes | `reports.reason=PAYMENT_DISPUTE / OTHER`, filter by source |
| Users, payments, pricing: suspend/block; edit packs, plans, prices | admin users, billing, pricing endpoints (Admin only for money) |

### 1.5 Statuses (PRD §5) as database enums

| Item | Enum (exact PRD order) | Transition owner |
| --- | --- | --- |
| Application | `APPLIED → SHORTLISTED → SELECTED`, or `DECLINED` | company (talent may withdraw **[CONFIRM]**) |
| Listing | `DRAFT → UNDER_REVIEW → LIVE → CLOSED / COMPLETED`, or `REJECTED` (+ `REMOVED` for admin takedown of a live listing) | company, admin |
| Negotiation | `PENDING → ACCEPTED / DECLINED` | company |
| Audition video | `UPLOADING → UPLOADED (FAILED → retry) → SUBMITTED → VIEWED` | client, worker, company view |
| Company verification | `NOT_SUBMITTED → UNDER_REVIEW → VERIFIED`, or `REJECTED` | company, admin |
| Talent KYC / Minor consent | `PENDING → APPROVED`, or `REJECTED` | provider + admin |
| Report | `OPEN → IN_REVIEW → RESOLVED` | admin |
| User account | `ACTIVE`, `SUSPENDED`, `BLOCKED` (+ internal `PENDING_DELETION`, `DELETED`) | admin, user (deletion) |

Every state machine is one table of allowed transitions in code (`<domain>.transitions.ts`), and every write is a conditional update (`UPDATE … WHERE id = $1 AND status = $expected`) so two admins or a double tap cannot apply conflicting transitions.

### 1.6 Business rules (PRD §6)

| Rule | Where it is enforced |
| --- | --- |
| Free for talent | no billing endpoints accept `accountType=TALENT` |
| Free for companies: account, basic listing, applications, viewing profiles, reels and pitches | listing create/publish never touches credits; profile views free |
| 1 credit unlocks chat with one talent for one post; stays open | `chat_threads UNIQUE (company_id, talent_id, listing_id)`; unlock in one transaction with the ledger debit |
| No reply in 72 h → 1 credit refunded | delayed job + sweeper; refund only if `first_talent_reply_at IS NULL` at deadline; `UNIQUE (ref_type, ref_id, reason)` on ledger |
| Contact masking until booking | masking on send; booking = application `SELECTED` |
| Only the company starts a chat; text only; offensive language auto-flagged | send-path checks; message schema accepts only `text` (≤ 2,000 chars); no attachment fields exist |
| Casting calls only by verified companies; scene/content disclosures shown before applying | publish gate; disclosure acceptance required at apply |
| Minors: guardian-run; hidden until guardian KYC + consent approved; hidden from unverified companies; chats go to guardian; on-set guardian notice | visibility enum on profile; search/feed/applicant queries filter `is_minor` for unverified companies; the account owner **is** the guardian, so chat reaches the guardian by construction |
| ID KYC required before final selection on paid work | `select` checks `kyc_status=APPROVED` when the listing/role is paid; returns `409 KYC_REQUIRED` and notifies the talent |
| #ad rule | ASCI disclosure version stored on every collab application |
| Payments to talent agreed in chat, paid outside the app (no escrow) | no payout code; agreed amount stored for the record only |

### 1.7 Tech stack and integrations (PRD §7)

| PRD line | Decision for this backend |
| --- | --- |
| Backend: Node.js (Express or NestJS), PostgreSQL, Redis | NestJS 12 + Fastify, PostgreSQL 16, **Redis 7 added** |
| Real-time chat: Socket.io with server-side masking and offensive-language filter | `@nestjs/websockets` + `socket.io` + `@socket.io/redis-adapter`, WebSocket transport only |
| Media: S3 + CloudFront, or Cloudflare Stream / Mux | **Backblaze B2 + Cloudflare** (already decided in `PROJECT_SPEC.md`; S3-compatible, so moving to S3 later is a config change). Mux / Cloudflare Stream is the upgrade path for adaptive video. **[CONFIRM with client: PRD lists S3/Stream/Mux]** |
| Login and OTP: Firebase Auth or MSG91 (DLT SMS) | `OtpProvider` interface; recommended MSG91 (DLT template, lower per-SMS cost, server-controlled limits); Firebase adapter verifies an ID token instead |
| Email: SES, ZeptoMail or SendGrid | **Resend** already integrated; `src/integrations/email-<provider>` pattern allows swapping |
| KYC: Digio, Signzy or IDfy (PAN, GST, Aadhaar) | `KycProvider` interface: `verifyPan`, `verifyGstin`, `startAadhaarEkyc` (DigiLocker/offline XML), `faceMatch` |
| Payments: Razorpay or Cashfree (credits, subscriptions, featured, GST invoices) | `PaymentProvider` interface; Razorpay adapter first (orders, subscriptions, webhooks); invoices generated by us |
| Social stats: Instagram Graph API, YouTube Data API v3, Facebook | `SocialProvider` per platform; daily sync within API quotas |
| Notifications: FCM + WhatsApp Business API | `PushProvider` (FCM), `WhatsAppProvider` (Meta Cloud API or a BSP such as Gupshup/Interakt) |
| Languages: en, te, hi with i18n files (more later) | locale enum is extensible; message keys + JSON catalogs in `src/i18n/{en,te,hi}.json` for server-rendered text; catalog labels JSONB |
| Environments: dev, staging, production; CI/CD; daily DB backups; SSL | §8 |
| Hosting | Hostinger KVM 2 for the backend, Vercel for web (this document) |

### 1.8 Not in this version (PRD §8): design hooks only

| Excluded item | Hook kept so it can be added without migration pain |
| --- | --- |
| In-app escrow and payouts | ledger already double-entry style; `orders.kind` is an enum that can grow |
| E-sign contracts, invoice generator for talent | `agreed_terms` is versioned and immutable once accepted |
| Ratings and reviews | `applications.completed_at` marks the eligible pair |
| GPS nearby search | `cities` table has `lat/lng`; PostGIS can be added later |
| Crew directory | talent categories already include crew roles |
| AI matching / brief writer | match fan-out is a job with a pluggable scorer |
| Creator Pro plan | `plans.audience` column (`COMPANY` now, `TALENT` later) |
| Tamil, Kannada, Malayalam | `locale` enum + JSONB labels; no schema change |
| Image/video/file sharing in chat | `chat_messages.kind` enum; schema rejects attachments today |

### 1.9 Requirements not written in the PRD but needed to ship

| Requirement | Why | Design |
| --- | --- | --- |
| **In-app account deletion** | Apple App Store and Google Play both require apps with sign-up to offer account deletion; DPDP Act 2023 right to erasure | `POST /me/deletion` → `PENDING_DELETION` (7-day grace) → worker anonymises PII, deletes media, keeps invoices and ledger (tax law) |
| **DPDP Act 2023 compliance** (India) | personal data of talent, KYC, minors | consent records with version, purpose-bound retention, grievance contact endpoint, data export `GET /me/export` (async job) |
| **Children's data** | DPDP requires verifiable parental consent and forbids tracking / behavioural monitoring / targeted advertising directed at children | guardian consent before any processing beyond sign-up; **no interest-based personalisation, no analytics events for minor accounts**; minor media in private bucket |
| **Store billing rules for credits** | buying digital credits inside an iOS/Android app may require Apple IAP / Google Play Billing | see risk R1 in §9.3; billing module supports `channel = WEB \| RAZORPAY_IN_APP \| APPLE_IAP \| GOOGLE_PLAY` |
| **Forced app update / maintenance mode** | protect old React Native builds from breaking API changes | `GET /app-config` (min version per platform, flags, maintenance banner) |
| **OpenAPI contract** | React Native and Next.js generate typed clients | OpenAPI 3.1 generated from zod DTOs, published per build |
| **Contact form** (`/api/v1/contact` is called by the site but not implemented) | known gap in `PROJECT_SPEC.md` §11.1 | `POST /contact` with Cloudflare Turnstile + Resend |
| **Minor turning 18** | guardian-run account must transfer | daily job flags the birthday; guardian completes a hand-over (new phone OTP + own KYC) |
| **Audit trail** | every admin action needs who/what/when/why | `audit_logs` append-only (DB trigger blocks UPDATE/DELETE) |

---

## 2. Overall architecture and module structure

### 2.1 System context

```mermaid
flowchart LR
  subgraph Clients
    FA[React Native app<br/>Talent + Company]
    WEB[Next.js website +<br/>company web access]
    ADM[Next.js admin panel]
  end

  subgraph Vercel["Vercel (region bom1)"]
    BFF[Next.js BFF<br/>/api/auth, /api/v1 proxy]
  end

  subgraph CF[Cloudflare]
    DNS[DNS + TLS + WAF<br/>rate rules, cache for public GETs]
  end

  subgraph VPS["Hostinger KVM 2 (Docker Compose)"]
    NGX[Nginx<br/>TLS origin cert, real IP,<br/>limit_req, WS upgrade]
    API1["api 1<br/>HTTP + Socket.io"]
    API2["api 2<br/>HTTP + Socket.io"]
    WRK[worker<br/>BullMQ + schedules]
    PG[(PostgreSQL 16)]
    RQ[(Redis: queues<br/>noeviction, AOF)]
    RC[(Redis: cache/limits/presence<br/>allkeys-lru)]
  end

  B2[(Backblaze B2<br/>public-media + private-docs)]
  EXT[Providers: MSG91/Firebase, Resend,<br/>FCM, WhatsApp, Razorpay,<br/>KYC, Instagram/YouTube/Meta]

  FA -->|HTTPS REST + WSS| DNS
  WEB --> BFF
  ADM --> BFF
  WEB -.->|WSS chat only| DNS
  BFF -->|HTTPS + signed proxy header| DNS
  DNS --> NGX
  NGX --> API1 & API2
  API1 & API2 --> PG & RQ & RC
  WRK --> PG & RQ & RC
  FA -.->|presigned upload/download| B2
  WEB -.->|presigned upload/download| B2
  WRK --> B2
  API1 & API2 & WRK --> EXT
  EXT -->|webhooks| DNS
```

**Domains:** `truecasting.in` and `admin.truecasting.in` (or `/admin` in the same Next app) on Vercel; `api.truecasting.in` → Cloudflare (proxied) → VPS; `media.truecasting.in` → Cloudflare → B2 public bucket.

**Why the web goes through the BFF but chat does not:** the existing BFF keeps the refresh cookie first-party and must stay. Vercel Functions cannot hold WebSockets, so the browser opens the Socket.io connection directly to `api.truecasting.in`, authenticating with the in-memory access token in the handshake (`auth: { token }`), never with cookies.

### 2.2 Architectural style

| Choice | Reason |
| --- | --- |
| **Modular monolith**, one repository, one deployable image | 2 vCPU cannot carry the overhead of many services; module boundaries keep the option to extract chat or notifications later |
| **Two process roles from one image**: `node dist/main.js` (api) and `node dist/worker.js` (worker) | slow, bursty or third-party work (media, notifications, KYC, invoices, refunds) never blocks request latency; worker can be restarted or throttled on its own |
| **Synchronous core, asynchronous side effects** | the request path writes the business change and an **outbox event** in one transaction; everything else (push, WhatsApp, email, counters, search refresh) runs from the outbox |
| **Postgres is the source of truth; Redis is disposable** (except queue data) | a Redis flush must never lose money or messages |
| **Database-enforced invariants** for money, uniqueness and state | application code is the first line, constraints are the last |
| **Provider interfaces with stubs** | the PRD leaves vendors open; each integration lives in `src/integrations/<kind>-<vendor>/` behind an interface, chosen by env |

### 2.3 Module map (`nestjs-backend/src/`)

```
src/
├─ main.ts                    # api entry: Fastify, Socket.io adapter, HTTP modules
├─ worker.ts                  # worker entry: no public HTTP; /metrics + /health on an internal port
├─ app.module.ts              # api root (global guards, filter, interceptors) – register modules here only
├─ worker.module.ts           # worker root (processors, schedulers)
├─ core/                      # framework plumbing, no business rules
│  ├─ prisma/                 # PrismaService (DI), tx helper, retry on serialization failure
│  ├─ redis/                  # RedisModule: cache client, queue connection, pub/sub
│  ├─ cache/                  # CacheService (get-or-set, tag invalidation, stampede lock)
│  ├─ queue/                  # BullMQ registration, job names, OutboxRelay
│  ├─ events/                 # domain event types + outbox writer
│  ├─ rate-limit/             # Redis GCRA store, policies
│  ├─ storage/                # StorageService (presign, multipart, delete) over S3 API (B2)
│  ├─ crypto/                 # field encryption (AES-256-GCM, key ring), HMAC helpers
│  ├─ i18n/                   # message catalogs en/te/hi, locale resolution
│  ├─ observability/          # pino logger, metrics (prom-client), Sentry, request context (ALS)
│  └─ config/                 # env validation (extends existing env.validation.ts)
├─ common/                    # EXISTING: decorators, guards, filters, pipes (+ new ones below)
│  ├─ decorators/             # @Public @Roles @RateLimit @RequireTrustedOrigin @CurrentUser
│  │                          # + @AccountType @RequireVerifiedCompany @Idempotent @Permission
│  └─ guards/                 # TrustedOrigin → RateLimit(IP) → JwtAuth → AccountStatus → Roles/Permissions → RateLimit(user)
├─ integrations/              # one folder per vendor, each implements an interface from core
│  ├─ email-resend/           # EXISTING
│  ├─ sms-msg91/  sms-firebase/
│  ├─ push-fcm/
│  ├─ whatsapp-meta/          # or a BSP adapter
│  ├─ payments-razorpay/      # payments-cashfree/ if chosen
│  ├─ kyc-<vendor>/
│  ├─ social-instagram/ social-youtube/ social-facebook/
│  └─ storage-b2/
└─ modules/
   ├─ auth/                   # EXISTING core: sessions, refresh rotation, password, email tokens
   │  ├─ otp/                 # NEW: phone OTP request/verify → same issueSession()
   │  └─ mfa/                 # NEW: admin TOTP / email OTP second factor
   ├─ accounts/               # me, onboarding state, locale, devices, consents, deletion, export
   ├─ catalog/                # categories, interests, niches, languages, cities, disclosures, rate benchmarks
   ├─ talent/                 # profile, creator tab, casting tab, rates, talent media slots
   ├─ company/                # profile, work email, verification submission
   ├─ verification/           # KYC submissions, guardian consent, company verification review
   ├─ media/                  # upload sessions, processing state, signed reads
   ├─ listings/               # collabs + casting calls, roles, lifecycle, featured
   ├─ feed/                   # talent feeds, ranking, public listing preview
   ├─ applications/           # apply, pipeline, timeline, audition linkage
   ├─ negotiations/
   ├─ talent-search/          # company search + shortlists
   ├─ chat/                   # gateway, threads, messages, masking, agreed terms, presence
   ├─ credits/                # wallet, ledger, unlock, refunds
   ├─ billing/                # packs, plans, orders, payments, webhooks, invoices, GST
   ├─ safety/                 # reports, blocks, offensive terms, moderation actions
   ├─ notifications/          # in-app feed, preferences, push, WhatsApp, email fan-out
   ├─ social/                 # OAuth connect, stats sync
   ├─ content/                # banners, app-config, contact form
   ├─ admin/                  # dashboard, analytics, team, audit-log viewer, queue dashboard
   └─ health/                 # EXISTING (extended with Redis/queue checks)
```

Each domain module has the same internal layout:

```
modules/listings/
├─ listings.module.ts
├─ listings.controller.ts          # app routes  /api/v1/listings
├─ listings.admin.controller.ts    # admin routes /api/v1/admin/listings  (class-level @Roles)
├─ listings.service.ts             # use cases, transactions, outbox events
├─ listings.repository.ts          # Prisma + raw SQL queries (only place that touches tables)
├─ listings.policy.ts              # ownership / visibility rules (pure functions, unit tested)
├─ listings.transitions.ts         # status machine
├─ listings.events.ts              # event payload types
├─ listings.processor.ts           # worker-side handlers (registered only in worker.module)
└─ dto/                            # zod schemas → types + OpenAPI
```

**Boundary rules (enforced in review, optionally by `dependency-cruiser` in CI):**

1. A module reads and writes only its own tables. Cross-module reads go through the other module's exported service (or a read-only SQL view for admin analytics).
2. Cross-module side effects go through domain events (outbox), not direct calls, unless the caller needs the result inside the same transaction (for example `credits.debitForUnlock(tx, …)` called by `chat.unlock`). Those calls take the transaction client `tx` as a parameter.
3. Controllers contain no business logic; services contain no HTTP types.
4. Admin controllers live inside the domain they administer, so the rules for "approve listing" sit next to "submit listing".

### 2.4 Request lifecycle (api process)

```
Cloudflare → Nginx (real IP, limit_req, body size) → Fastify
  onRequest hook: request id (validated) + AsyncLocalStorage context + access log
  Guards (global, in order):
    1. TrustedOriginGuard   – CSRF, only for cookie-authenticated or @RequireTrustedOrigin browser calls
    2. RateLimitGuard (ip)  – Redis GCRA, per-route policy + global
    3. JwtAuthGuard         – verify JWT, session snapshot from Redis (DB on miss)
    4. AccountStatusGuard   – ACTIVE only (SUSPENDED: read-only allow-list; BLOCKED: 403)
    5. RolesGuard / PermissionGuard / AccountTypeGuard
    6. RateLimitGuard (user) – per-member policies (apply, unlock, messages, search)
  Pipe: ZodValidationPipe (existing)
  Interceptors: Idempotency (for @Idempotent routes), response envelope, timing metrics
  Service → repository → Postgres (transaction + outbox row)
  Filter: AllExceptionsFilter (existing envelope)
```

### 2.5 Worker process

- Runs BullMQ processors with **per-queue concurrency** tuned for 2 vCPU (§5.3).
- Owns **all schedules** (BullMQ job schedulers). The current `setInterval` token purge in `LifecycleService` moves here so it runs once, not once per API instance.
- Runs the **outbox relay**: polls `outbox_events WHERE published_at IS NULL` every 500 ms (or wakes on `LISTEN outbox`), enqueues jobs, marks published. At-least-once; every consumer is idempotent.
- Exposes `/health` and `/metrics` on `127.0.0.1:5010` only.

### 2.6 Real-time chat architecture

```mermaid
sequenceDiagram
  participant C as Company app
  participant A1 as api 1 (socket)
  participant PG as Postgres
  participant R as Redis (adapter + presence)
  participant A2 as api 2 (socket)
  participant T as Talent app
  participant W as worker

  C->>A1: emit message.send {threadId, clientMsgId, text}
  A1->>A1: auth (socket session), thread access, rate limit, mask contacts
  A1->>PG: INSERT chat_messages (+ thread last_message, outbox) in one tx
  A1-->>C: ack {id, maskedText, createdAt}
  A1->>R: publish to room thread:{id} (redis adapter)
  R->>A2: fan-out
  A2-->>T: message.new
  A1->>W: outbox → chat.moderation job (offensive filter)
  W->>R: presence check (is talent online?)
  W-->>T: FCM push if offline (collapsed per thread)
```

- **Transport:** WebSocket only (`transports: ['websocket']`), so no sticky sessions are needed between the two api processes. Cloudflare proxies WebSockets; heartbeat every 25 s keeps connections under Cloudflare's 100 s idle limit.
- **Auth:** access token in the handshake; the server re-validates the session on connect and every 15 minutes; a `session.revoked` pub/sub event disconnects sockets of a suspended user immediately.
- **Rooms:** `member:{id}` (personal events: notifications, application status, unread counts) and `thread:{id}` (joined on demand after an access check).
- **Ordering and idempotency:** `chat_messages.id` is a `bigint` identity (monotonic per database), clients send `clientMsgId` (UUID) → `UNIQUE (sender_member_id, client_msg_id)` makes retries safe.
- **Delivery guarantees:** persisted before broadcast; clients resync with `GET /chat/threads/:id/messages?after=<lastId>` after reconnect, so a missed socket event never loses a message.

---

## 3. Database schema, indexing and migrations

### 3.1 Conventions

| Topic | Rule |
| --- | --- |
| Primary keys | `uuid` generated as **UUIDv7** in the app (`@default(uuid(7))`): time-ordered (B-tree friendly), not guessable. High-volume append tables (`chat_messages`, `credit_ledger`, `application_events`, `audit_logs`, `outbox_events`) use `bigint GENERATED ALWAYS AS IDENTITY` |
| Naming | Prisma models in PascalCase mapped to `snake_case` tables/columns (`@@map`, `@map`) for all **new** models. Existing auth tables keep their names (renaming `Member` is not worth the risk) |
| Money | integer **paise** (`bigint`), never floats; currency fixed to INR in v1 |
| Time | `timestamptz` everywhere; server in UTC; clients render Asia/Kolkata |
| Enums | Postgres enums for closed sets that drive logic (statuses, types); **catalog tables** for lists the admin may grow (categories, interests, niches, cities, scene comfort options) |
| Multilingual labels | `labels jsonb` shaped `{ "en": "...", "te": "...", "hi": "..." }` with a `CHECK (labels ? 'en')` |
| Soft delete | only where needed (`members.deleted_at`, `listings` via status, `media_assets.deleted_at`); everything else is hard-deleted or status-driven |
| Optimistic locking | `version int` on rows edited in multi-step forms (`listings`, profiles); `UPDATE … WHERE version = $v` |
| Extensions | `pg_trgm`, `citext`, `pg_stat_statements`, `btree_gin` |
| Database image | `postgres:16` (Debian, glibc + ICU), **not** `-alpine`: musl's limited locale support makes `pg_trgm` and collation behave poorly on Telugu/Devanagari text. Create the DB with `--locale-provider=icu --icu-locale=und` and `LC_CTYPE=C.UTF-8` |

### 3.2 Entity overview

```mermaid
erDiagram
  members ||--o| talent_profiles : "accountType=TALENT"
  members ||--o| company_profiles : "accountType=COMPANY"
  members ||--o{ sessions : has
  members ||--o{ devices : has
  talent_profiles ||--o| talent_creator_details : has
  talent_profiles ||--o| talent_casting_details : has
  talent_profiles ||--o{ social_accounts : connects
  talent_profiles ||--o{ talent_media : has
  talent_profiles ||--o| guardian_consents : "if minor"
  members ||--o{ kyc_submissions : submits
  company_profiles ||--o{ company_verifications : submits
  company_profiles ||--o{ listings : posts
  listings ||--o{ listing_roles : "casting roles"
  listings ||--o{ applications : receives
  talent_profiles ||--o{ applications : makes
  applications ||--o{ application_events : timeline
  applications ||--o{ negotiations : has
  applications ||--o| audition_videos : has
  company_profiles ||--o{ shortlists : owns
  chat_threads }o--|| listings : "for post"
  chat_threads ||--o{ chat_messages : contains
  chat_threads ||--o{ agreed_terms : logs
  company_profiles ||--|| wallets : owns
  wallets ||--o{ credit_ledger : entries
  company_profiles ||--o{ orders : buys
  orders ||--o{ payments : paid_by
  orders ||--o| invoices : billed
  members ||--o{ reports : files
  members ||--o{ notifications : receives
```

### 3.3 Tables

Only the important columns are listed; every table also has `created_at` / `updated_at` unless noted. **Bold** columns carry constraints that protect business rules.

#### Identity and accounts

**`Member` (existing table, extended; expand-only migration)**

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid PK | existing |
| **phone_e164** | `varchar(16)` UNIQUE NULL | `+91XXXXXXXXXX`, normalised with `libphonenumber-js` |
| phone_verified_at | timestamptz NULL | |
| email | `citext` UNIQUE **NULL** | was NOT NULL; staff and companies may have it, talent may not |
| username | text UNIQUE | generated (`tc_<base32>`) for phone sign-ups; keeps existing uniqueness |
| first_name / last_name | text | existing |
| password_hash | text **NULL** | was NOT NULL; only staff (and optionally companies on web) have passwords |
| role | `MemberRole` | existing (`Admin`, `Manager`, `Support`, `member`) |
| **account_type** | enum `TALENT \| COMPANY` NULL | NULL for staff; `CHECK ((role = 'member') = (account_type IS NOT NULL))` |
| **status** | enum `ACTIVE \| SUSPENDED \| BLOCKED \| PENDING_DELETION \| DELETED` | source of truth; `is_active` kept in sync by trigger for the existing guard during migration, then derived |
| status_reason, status_changed_at, status_changed_by | | shown to the user on suspension |
| onboarding_step | enum | `ROLE`, `BASIC_DETAILS`, `CATEGORIES`, `INTERESTS`, `CREATOR`, `CASTING`, `RATES`, `KYC`, `COMPANY_PROFILE`, `WORK_EMAIL`, `VERIFICATION`, `DONE` |
| locale | enum `en \| te \| hi` default `en` | |
| mfa_totp_secret_enc | bytea NULL | AES-GCM encrypted; staff only |
| mfa_enabled_at | timestamptz NULL | required for staff in production |
| session_version, failed_attempts, lock_until, email_verified_at, password_changed_at, is_active | | existing |
| last_seen_at | timestamptz | updated at most once per 5 minutes (Redis debounce) |
| deleted_at | timestamptz NULL | |

Indexes: `UNIQUE(phone_e164)`, `UNIQUE(email)` (citext makes it case-insensitive, fixing the current `mode: insensitive` sequential scan), `(account_type, status)`, partial `(role) WHERE role <> 'member'`.

**`sessions` (existing `RefreshToken`) – add:** `client_kind` (`WEB \| MOBILE \| ADMIN`), `device_id`, `app_version`, `last_used_at`. Keep `tokenHash`, `family`, rotation fields. Add a partial index `(member_id) WHERE revoked_at IS NULL` for "active devices" screens.

**`devices`**: `id`, `member_id`, `device_id` (app install UUID), `platform` (`ANDROID \| IOS \| WEB`), **`fcm_token` UNIQUE**, `app_version`, `locale`, `last_active_at`, `revoked_at`. Index `(member_id) WHERE revoked_at IS NULL`. A token moving to a new member is reassigned (unique constraint + upsert), so a shared phone never receives the previous user's pushes.

**`member_consents`**: `member_id`, `kind` (`TERMS`, `PRIVACY`, `WHATSAPP_OPT_IN`, `MARKETING`, `GUARDIAN_CONSENT`), `version`, `granted_at`, `revoked_at`, `ip`, `user_agent`. PK `(member_id, kind, version)`.

**`account_deletion_requests`**: `member_id` PK, `requested_at`, `scheduled_for`, `cancelled_at`, `completed_at`.

#### Catalog (admin-managed, cached)

`categories(code PK, kind TALENT|COMPANY, labels jsonb, sort, active)`, `interests(code, labels, sort, active)`, `niches(...)`, `languages(code ISO-639-1, labels)`, `cities(id, labels, state, state_code char(2) for GST, lat, lng, active)`, `scene_comfort_options(code, labels)`, `body_types(code, labels)`, `disclosure_texts(code, version, body jsonb, active, PK(code, version))`, `rate_benchmarks(category_code, follower_tier, city_id NULL, min_paise, max_paise)`.

#### Talent

**`talent_profiles`**

| Column | Notes |
| --- | --- |
| id uuid PK, **member_id UNIQUE** | |
| display_name, stage_name, gender (enum), dob date, city_id FK, bio | |
| language_codes text[], **category_codes text[]**, interest_codes text[] | GIN indexes |
| profile_photo_media_id FK | |
| **is_minor** bool | set from DOB on save, re-evaluated daily |
| **visibility** enum | `VISIBLE`, `HIDDEN_PENDING_CONSENT`, `HIDDEN_BY_ADMIN`, `HIDDEN_BY_USER` |
| kyc_status enum | `NOT_SUBMITTED`, `PENDING`, `APPROVED`, `REJECTED` (denormalised from latest submission) |
| followers_total bigint, primary_platform | denormalised from `social_accounts` for search sort |
| min_rate_paise, day_rate_paise | denormalised for filters |
| completeness smallint | 0–100 |
| search_text tsvector | generated: `to_tsvector('simple', coalesce(display_name,'') || ' ' || coalesce(stage_name,'') || ' ' || coalesce(bio,''))` |
| last_active_at, version | |

**`talent_creator_details`**: `talent_id PK`, `niche_codes text[]`, `rate_card jsonb` (validated shape: `[{deliverable: "IG_REEL", price_paise}]`), `audience_notes`.

**`social_accounts`**: `id`, `talent_id`, `platform` (`INSTAGRAM \| YOUTUBE \| FACEBOOK`), `external_id`, `handle`, `profile_url`, `followers`, `avg_views`, `engagement_rate numeric(5,2)`, `connection` (`OAUTH \| MANUAL`), `verified bool`, `access_token_enc`, `refresh_token_enc`, `token_expires_at`, `last_synced_at`, `sync_status`, `sync_error`. Constraints: `UNIQUE(talent_id, platform)`, `UNIQUE(platform, external_id) WHERE connection = 'OAUTH'` (one Instagram account cannot be claimed by two talents).

**`social_stats_daily`**: `(social_account_id, day) PK`, followers, avg_views. Kept 180 days.

**`talent_casting_details`**: `talent_id PK`, `height_cm smallint CHECK (height_cm BETWEEN 50 AND 250)`, `body_type`, `screen_age_min`, `screen_age_max` (`CHECK (screen_age_min <= screen_age_max)`), `scene_comfort_codes text[]`, `skills text[]`, `day_rate_paise`.

**`talent_media`**: `(talent_id, media_id) PK`, `slot` (`CASTING_PHOTO`, `SAMPLE_REEL`, `SHOWREEL`, `PORTFOLIO`), `position smallint`. Slot limits (3 photos, 2 reels, 1 showreel) enforced in the service and by a partial unique index `UNIQUE(talent_id, slot, position)`.

**`guardian_consents`**: `talent_id PK`, `guardian_name`, `relationship` (`PARENT`, `LEGAL_GUARDIAN`), `guardian_kyc_id FK`, `child_id_kyc_id FK`, `relationship_proof_media_id`, `consent_text_version`, `consented_at`, `status` (`PENDING \| APPROVED \| REJECTED`), `reviewed_by`, `reviewed_at`, `reason`.

#### KYC and verification

**`kyc_submissions`**: `id`, `member_id`, `subject` (`SELF`, `GUARDIAN`, `CHILD`), `doc_type` (`AADHAAR`, `PAN`), `id_last4`, **`id_hash`** (HMAC-SHA256 with a server pepper, for duplicate detection without storing the number), `doc_media_ids uuid[]` (private bucket), `selfie_media_id`, `provider`, `provider_ref`, `provider_status`, `face_match_score numeric(5,2)`, `status` (`PENDING \| APPROVED \| REJECTED`), `reason`, `reviewed_by`, `reviewed_at`. Indexes: `(status, created_at) WHERE status = 'PENDING'` (admin queue), `(id_hash)` (fraud: same ID on many accounts).

**`company_profiles`**: `id`, **`member_id UNIQUE`**, `company_name`, `representative_name`, `designation`, `work_email citext`, `work_email_verified_at`, `category_code`, `city_id`, `website`, `logo_media_id`, `about`, `gstin` (UNIQUE when verified: partial unique index `WHERE verification_status = 'VERIFIED'`), `billing_state_code`, `billing_address jsonb`, **`verification_status`** (`NOT_SUBMITTED \| UNDER_REVIEW \| VERIFIED \| REJECTED`), `verified_at`, `signup_credits_granted_at`.

**`company_verifications`**: `id`, `company_id`, `gstin`, `document_media_ids uuid[]`, `provider_result jsonb`, `status`, `submitted_at`, `reviewed_by`, `reviewed_at`, `reason`. Partial unique `(company_id) WHERE status = 'UNDER_REVIEW'` (one open request at a time); index `(status, submitted_at)` for the 24-hour SLA queue.

#### Media

**`media_assets`**: `id`, `owner_member_id`, `bucket` (`PUBLIC_MEDIA \| PRIVATE_DOCS \| PRIVATE_MEDIA`), **`object_key` UNIQUE**, `kind` (`PROFILE_PHOTO`, `CASTING_PHOTO`, `SAMPLE_REEL`, `SHOWREEL`, `AUDITION`, `KYC_DOC`, `SELFIE`, `VERIFICATION_DOC`, `LOGO`, `BANNER`, `LISTING_REF`, `INVOICE_PDF`), `mime`, `size_bytes`, `width`, `height`, `duration_ms`, `sha256`, `status` (`PENDING_UPLOAD`, `UPLOADED`, `PROCESSING`, `READY`, `FAILED`, `DELETED`), `multipart_upload_id`, `variants jsonb` (thumb/medium keys), `failure_reason`, `deleted_at`. Indexes: `(owner_member_id, kind)`, `(status, created_at) WHERE status IN ('PENDING_UPLOAD','UPLOADED')` for orphan cleanup.

Bucket rules: KYC, verification documents, invoices, audition videos and **all media of minors** go to private buckets (short-lived presigned GETs). Adult profile photos/reels/showreels go to the public bucket under unguessable keys and are served via Cloudflare **[CONFIRM: profile media visible only to signed-in companies? If yes, all media private]**.

#### Listings

**`listings`**

| Column | Notes |
| --- | --- |
| id, **company_id FK**, **type** (`COLLAB \| CASTING`) | |
| **status** | `DRAFT`, `UNDER_REVIEW`, `LIVE`, `CLOSED`, `COMPLETED`, `REJECTED`, `REMOVED` |
| title, description, slug (public share link) | |
| category_codes text[], language_codes text[], city_ids int[], is_remote bool | GIN |
| platforms text[] (collab: `INSTAGRAM`, `YOUTUBE`, `FACEBOOK`) | |
| compensation_type | `PAID`, `BARTER`, `AFFILIATE`, `REIMBURSEMENT` (collab); `PAID`, `UNPAID` (casting) **[CONFIRM]** |
| budget_min_paise, budget_max_paise | `CHECK (budget_min_paise <= budget_max_paise)` |
| barter_details, affiliate_terms, reimbursement_cap_paise | type-specific |
| deliverables jsonb | collab deliverables (e.g. 1 reel + 2 stories) |
| gender_pref text[], age_min, age_max, follower_min, niche_codes text[] | requirements |
| apply_by date, shoot_start, shoot_end, location_text | |
| scene_disclosure_codes text[], content_disclosure text | casting |
| **has_child_roles** bool | maintained from roles |
| **is_featured**, **featured_until** | |
| reject_reason, submitted_at, published_at, closed_at | |
| search_text tsvector (generated, `simple` config) | |
| version | optimistic lock |

Checks: `CHECK (type = 'CASTING' OR scene_disclosure_codes = '{}')`, `CHECK (status <> 'REJECTED' OR reject_reason IS NOT NULL)`.

**`listing_roles`** (casting): `id`, `listing_id`, `title`, `gender`, `age_min`, `age_max`, `is_child_role`, `description`, `pay_paise`, `pay_unit` (`DAY \| PROJECT`), `openings`, `audition_required bool`, `audition_instructions`, `sort`.

**`listing_media`**: reference images / brief PDFs.

#### Applications, negotiation, audition

**`applications`**

| Column | Notes |
| --- | --- |
| id, **listing_id**, **role_id NULL**, **talent_id**, company_id (denormalised for company inbox queries) | |
| **status** | `APPLIED`, `SHORTLISTED`, `SELECTED`, `DECLINED` (+ `WITHDRAWN` if confirmed) |
| quote_paise, pitch (≤ 1,000 chars), agreed_paise | |
| profile_snapshot jsonb | key profile fields at apply time |
| ad_disclosure_version, ad_disclosure_accepted_at | required for COLLAB |
| scene_disclosure_version, scene_disclosure_accepted_at, guardian_notice_ack_at | required for CASTING / child roles |
| audition_video_id | |
| shortlisted_at, selected_at, declined_at, decline_reason, completed_at | |

Constraint: `UNIQUE NULLS NOT DISTINCT (listing_id, role_id, talent_id)` (Postgres 15+), so a talent applies once per role (or once per collab). Indexes: `(listing_id, status, created_at DESC)`, `(talent_id, created_at DESC)`, `(company_id, status, updated_at DESC)`.

**`application_events`**: `id bigint identity`, `application_id`, `from_status`, `to_status`, `actor_member_id`, `actor_kind` (`TALENT`, `COMPANY`, `ADMIN`, `SYSTEM`), `note`, `created_at`. Index `(application_id, id)`.

**`negotiations`**: `id`, `application_id`, `requested_paise`, `reason`, `status` (`PENDING \| ACCEPTED \| DECLINED`), `responded_by`, `responded_at`. Partial unique `(application_id) WHERE status = 'PENDING'`.

**`audition_videos`**: `id`, **`application_id UNIQUE`**, `media_id`, `status` (`UPLOADING`, `UPLOADED`, `FAILED`, `SUBMITTED`, `VIEWED`), `attempts`, `failure_reason`, `first_viewed_at`, `first_viewed_by`.

#### Talent search

**`shortlists`**: `id`, `company_id`, `name`, `UNIQUE(company_id, name)`. **`shortlist_items`**: `(shortlist_id, talent_id) PK`, `note`, `listing_id NULL`, `created_at`.

#### Chat

**`chat_threads`**

| Column | Notes |
| --- | --- |
| id, listing_id, application_id NULL, company_id, talent_id, company_member_id, talent_member_id | talent_member_id is the guardian's account for minors |
| **`UNIQUE (company_id, talent_id, listing_id)`** | one credit per talent per post |
| unlock_ledger_id FK | the debit that opened it |
| unlocked_at, **refund_due_at** (= unlocked_at + refund window) | |
| first_company_msg_at, first_talent_reply_at | |
| **refund_status** | `PENDING`, `NOT_DUE` (talent replied), `REFUNDED` |
| contacts_revealed_at | set when the application becomes `SELECTED` |
| status | `OPEN`, `CLOSED`, `BLOCKED` |
| last_message_id, last_message_at, last_message_preview (masked) | |

Indexes: `(company_member_id, last_message_at DESC)`, `(talent_member_id, last_message_at DESC)`, partial `(refund_due_at) WHERE refund_status = 'PENDING'`.

**`chat_messages`**: `id bigint identity`, `thread_id`, `sender_member_id`, `kind` (`TEXT`, `SYSTEM`, `AGREED_TERMS`, `POST_LINK`), `body_masked text` (≤ 2,000), `body_original_enc bytea NULL` (only when masking changed the text or a flag was raised), `mask_hits smallint`, `moderation` (`CLEAN`, `FLAGGED`, `REVIEWED`, `REMOVED`), `client_msg_id uuid`, `created_at`. Constraints: `UNIQUE (sender_member_id, client_msg_id)`. Indexes: `(thread_id, id DESC)`, partial `(created_at) WHERE moderation = 'FLAGGED'`, BRIN `(created_at)` for retention jobs.

**`chat_read_state`**: `(thread_id, member_id) PK`, `last_read_message_id`, `muted`, `archived`. Unread count = messages with `id > last_read_message_id` (index-only on `(thread_id, id)`), cached in Redis per member.

**`agreed_terms`**: `id`, `thread_id`, `application_id`, `amount_paise`, `deliverables text`, `start_date`, `end_date`, `due_dates jsonb`, `notes`, `version`, `proposed_by`, `status` (`PROPOSED`, `CONFIRMED`, `SUPERSEDED`), `confirmed_by`, `confirmed_at`. Immutable once confirmed (new version supersedes).

#### Credits and billing

**`wallets`**: **`company_id PK`**, **`balance int NOT NULL CHECK (balance >= 0)`**, `lifetime_purchased`, `lifetime_spent`, `version`.

**`credit_ledger`**: `id bigint identity`, `company_id`, `delta int CHECK (delta <> 0)`, `balance_after int`, `reason` (`SIGNUP_GRANT`, `PURCHASE`, `PLAN_GRANT`, `UNLOCK`, `NO_REPLY_REFUND`, `ADMIN_GRANT`, `ADMIN_DEBIT`, `EXPIRY`, `CHARGEBACK`), `ref_type`, `ref_id`, `actor_member_id`, `note`, `created_at`. **`UNIQUE (reason, ref_type, ref_id)`** for system reasons (one sign-up grant per company, one refund per thread, one grant per paid order) via a partial unique index excluding `ADMIN_*`. Index `(company_id, id DESC)`.

> Credits expiry is not in the PRD. If plan credits expire per period **[CONFIRM]**, add `credit_lots(company_id, source, remaining, expires_at)` and consume FIFO; the ledger already records `EXPIRY`.

**`pricing_settings`**: key/value with types (`unlock_cost=1`, `refund_window_hours=72`, `signup_free_credits`, `featured_price_paise_per_day`, `gst_rate_bps=1800`, `seller_state_code='36'` for Telangana). Every change is audited and cached.

**`credit_packs`**: `id`, `code`, `labels`, `credits`, `price_paise` (pre-tax), `active`, `sort`, `valid_from`, `valid_to`.

**`plans`**: `id`, `code`, `labels`, `audience` (`COMPANY`), `price_paise`, `interval` (`MONTH \| QUARTER \| YEAR`), `credits_per_period`, `featured_listings_per_period`, `perks jsonb`, `provider_plan_id`, `active`.

**`subscriptions`**: `id`, `company_id`, `plan_id`, `status` (`CREATED`, `ACTIVE`, `PAST_DUE`, `CANCELLED`, `EXPIRED`), `provider_subscription_id UNIQUE`, `current_period_start`, `current_period_end`, `cancel_at_period_end`. Partial unique `(company_id) WHERE status IN ('CREATED','ACTIVE','PAST_DUE')`.

**`orders`**: `id`, `company_id`, `kind` (`CREDIT_PACK`, `FEATURED_LISTING`, `PLAN_PERIOD`), `item_ref`, `quantity`, `taxable_paise`, `cgst_paise`, `sgst_paise`, `igst_paise`, `total_paise`, `channel` (`WEB`, `IN_APP_GATEWAY`, `APPLE_IAP`, `GOOGLE_PLAY`), `status` (`CREATED`, `PAID`, `FAILED`, `REFUNDED`), `provider_order_id UNIQUE`, **`idempotency_key UNIQUE`**, `billing_snapshot jsonb` (name, GSTIN, address, state code at purchase time), `fulfilled_at`.

**`payments`**: `id`, `order_id`, `provider_payment_id UNIQUE`, `method`, `status`, `amount_paise`, `captured_at`, `raw jsonb`.

**`payment_webhook_events`**: `id`, `provider`, **`event_id UNIQUE`**, `type`, `payload jsonb`, `received_at`, `processed_at`, `error`. Retained 1 year.

**`invoices`**: `id`, **`invoice_number UNIQUE`** (`TC/2026-27/000123`), `financial_year`, `order_id UNIQUE`, `company_id`, `seller_gstin`, `buyer_gstin NULL`, `place_of_supply char(2)`, amounts (taxable, CGST, SGST, IGST, total), `pdf_media_id`, `issued_at`. **`invoice_sequences(financial_year PK, last_number)`** updated with `UPDATE … RETURNING` inside the payment fulfilment transaction, so numbers are gap-free and never duplicated. **`credit_notes`** mirror invoices for refunds.

#### Safety, notifications, admin

**`reports`**: `id`, `reporter_member_id NULL` (NULL for auto-flags), `source` (`CHAT`, `PROFILE`, `LISTING`, `AUTO_FLAG`), `target_type` (`MEMBER`, `LISTING`, `MESSAGE`, `THREAD`), `target_id`, `reason` (`SPAM`, `HARASSMENT`, `ABUSIVE_LANGUAGE`, `FAKE_PROFILE`, `SCAM`, `NUDITY_SEXUAL`, `MINOR_SAFETY`, `CONTACT_SHARING`, `PAYMENT_DISPUTE`, `OTHER`), `details`, `priority` (`MINOR_SAFETY` = P0), `status` (`OPEN`, `IN_REVIEW`, `RESOLVED`), `assigned_to`, `resolution` (`DISMISSED`, `WARNED`, `SUSPENDED`, `BLOCKED`, `LISTING_REMOVED`), `resolution_note`, `resolved_at`. Partial unique `(reporter_member_id, target_type, target_id) WHERE status <> 'RESOLVED'` stops report spamming. Indexes: `(status, priority, created_at)`, `(target_type, target_id)`.

**`blocks`**: `(blocker_member_id, blocked_member_id) PK`, `created_at`; index on `blocked_member_id`.

**`offensive_terms`**: `id`, `term`, `language` (`en`, `te`, `hi`, `translit`), `match` (`WORD`, `SUBSTRING`, `REGEX`), `severity` (`LOW`, `HIGH`), `active`.

**`moderation_actions`**: `id`, `actor_member_id`, `action` (`DISMISS`, `WARN`, `SUSPEND`, `BLOCK`, `REACTIVATE`, `REMOVE_LISTING`, `REMOVE_MESSAGE`), `target_type`, `target_id`, `report_id NULL`, `reason`, `expires_at NULL` (timed suspension), `created_at`.

**`notifications`**: `id uuid v7`, `member_id`, `type`, `params jsonb` (rendered in the member's locale at read time), `deep_link`, `read_at`, `created_at`. Indexes: `(member_id, created_at DESC)`, partial `(member_id) WHERE read_at IS NULL`. Retention 90 days.

**`notification_preferences`**: `(member_id, channel, category) PK`, `enabled`. Channels `PUSH`, `WHATSAPP`, `EMAIL`; categories `APPLICATION_STATUS`, `MESSAGES`, `MATCHES`, `VERIFICATION`, `BILLING`, `MARKETING`.

**`notification_deliveries`**: `id bigint`, `notification_id`, `channel`, `provider_message_id`, `status`, `error`, `attempts`, `cost_paise NULL` (WhatsApp cost tracking). Retention 30 days.

**`outbox_events`**: `id bigint identity`, `aggregate_type`, `aggregate_id`, `event_type`, `payload jsonb`, `created_at`, `published_at`. Partial index `(id) WHERE published_at IS NULL`. Published rows deleted after 7 days.

**`banners`**: `id`, `title`, `image_media_id`, `deep_link`, `placement` (`TALENT_HOME`, `COMPANY_HOME`, `COLLAB_FEED`, `CASTING_FEED`, `WEB_LANDING`), `audience`, `locales text[]`, `starts_at`, `ends_at`, `sort`, `active`, `created_by`.

**`audit_logs`**: `id bigint identity`, `actor_member_id`, `actor_role`, `action`, `entity_type`, `entity_id`, `before jsonb`, `after jsonb`, `reason`, `ip inet`, `user_agent`, `request_id`, `created_at`. A trigger raises on `UPDATE`/`DELETE`. Index `(entity_type, entity_id, id DESC)`, `(actor_member_id, id DESC)`.

**`admin_invites`**: `id`, `email`, `role` (`Admin \| Support`), `token_hash`, `invited_by`, `expires_at`, `accepted_at`.

**`app_config`**: `key PK`, `value jsonb` (`min_version_android`, `min_version_ios`, `maintenance`, `feature_flags`).

**`daily_metrics`**: `(day, metric, dimension) PK`, `value bigint`. Filled by a nightly + 15-minute partial rollup job.

**`idempotency_keys`** (Redis primary, Postgres fallback for money routes): `key`, `member_id`, `route`, `request_hash`, `response jsonb`, `status_code`, `expires_at`.

### 3.4 Indexing strategy

General rules:

1. Every foreign key used in a `WHERE` or `JOIN` gets an index (Postgres does not create them automatically).
2. Composite indexes follow **equality columns first, then range/sort**, matching the query's `ORDER BY` so the planner can stop early: e.g. `(listing_id, status, created_at DESC)`.
3. **Partial indexes** for work queues and hot subsets: live listings, pending KYC, under-review listings, unpublished outbox rows, pending refunds, unread notifications, flagged messages. They stay small, so they stay in memory.
4. **GIN** on `text[]` filter columns (`category_codes`, `language_codes`, `city_ids`, `interest_codes`) queried with `&&` (overlaps) and `@>` (contains).
5. **Trigram GIN** (`gin_trgm_ops`) on names for typo-tolerant search: `talent_profiles(display_name)`, `talent_profiles(stage_name)`, `company_profiles(company_name)`, `listings(title)`.
6. **Full-text** with the `simple` configuration (no stemming dictionaries exist in Postgres for Telugu or Hindi; `simple` tokenises Unicode words correctly) in a generated `tsvector` column with a GIN index.
7. **Keyset pagination** everywhere a list can grow: `WHERE (published_at, id) < ($1, $2) ORDER BY published_at DESC, id DESC LIMIT 20`. No `OFFSET` beyond the first page in app endpoints; admin tables may use `OFFSET` with a hard cap.
8. Review `pg_stat_statements` weekly for the top 20 by total time; add or drop indexes from evidence, and remove unused ones (`pg_stat_user_indexes.idx_scan = 0` after 30 days).

Key indexes (raw SQL in migrations because Prisma cannot express partial/GIN/expression indexes):

```sql
-- Live feed (by type), newest first; featured boost handled in the query
CREATE INDEX listings_live_feed_idx ON listings (type, published_at DESC, id DESC) WHERE status = 'LIVE';
CREATE INDEX listings_live_featured_idx ON listings (type, featured_until DESC) WHERE status = 'LIVE' AND is_featured;
CREATE INDEX listings_live_categories_gin ON listings USING gin (category_codes) WHERE status = 'LIVE';
CREATE INDEX listings_live_languages_gin  ON listings USING gin (language_codes) WHERE status = 'LIVE';
CREATE INDEX listings_live_cities_gin     ON listings USING gin (city_ids)       WHERE status = 'LIVE';
CREATE INDEX listings_search_gin          ON listings USING gin (search_text);
CREATE INDEX listings_review_queue_idx    ON listings (submitted_at) WHERE status = 'UNDER_REVIEW';
CREATE INDEX listings_company_idx         ON listings (company_id, status, updated_at DESC);

-- Talent search (only searchable rows indexed)
CREATE INDEX talent_search_categories_gin ON talent_profiles USING gin (category_codes) WHERE visibility = 'VISIBLE';
CREATE INDEX talent_search_languages_gin  ON talent_profiles USING gin (language_codes) WHERE visibility = 'VISIBLE';
CREATE INDEX talent_search_city_gender_idx ON talent_profiles (city_id, gender, dob) WHERE visibility = 'VISIBLE';
CREATE INDEX talent_search_followers_idx  ON talent_profiles (followers_total DESC, id) WHERE visibility = 'VISIBLE';
CREATE INDEX talent_name_trgm             ON talent_profiles USING gin (display_name gin_trgm_ops, stage_name gin_trgm_ops);

-- Applications
CREATE UNIQUE INDEX applications_unique_apply ON applications (listing_id, role_id, talent_id) NULLS NOT DISTINCT;
CREATE INDEX applications_listing_status_idx ON applications (listing_id, status, created_at DESC);
CREATE INDEX applications_talent_idx         ON applications (talent_id, created_at DESC);
CREATE UNIQUE INDEX negotiations_one_pending ON negotiations (application_id) WHERE status = 'PENDING';

-- Money and chat invariants
CREATE UNIQUE INDEX chat_threads_unlock_once ON chat_threads (company_id, talent_id, listing_id);
CREATE INDEX chat_threads_refund_due_idx ON chat_threads (refund_due_at) WHERE refund_status = 'PENDING';
CREATE UNIQUE INDEX credit_ledger_system_once ON credit_ledger (reason, ref_type, ref_id)
  WHERE reason IN ('SIGNUP_GRANT','PURCHASE','PLAN_GRANT','UNLOCK','NO_REPLY_REFUND','CHARGEBACK');
CREATE INDEX chat_messages_thread_idx ON chat_messages (thread_id, id DESC);

-- Queues
CREATE INDEX outbox_unpublished_idx ON outbox_events (id) WHERE published_at IS NULL;
CREATE INDEX kyc_pending_idx ON kyc_submissions (created_at) WHERE status = 'PENDING';
CREATE INDEX notifications_unread_idx ON notifications (member_id) WHERE read_at IS NULL;
```

### 3.5 Data volume and retention (planning numbers)

| Table | Year-1 estimate | Size class | Retention |
| --- | --- | --- | --- |
| members / talent_profiles | 100k / 95k | < 500 MB with indexes | life of account |
| listings | 20k | small | forever (closed listings archived after 2 years) |
| applications + events | 1M + 3M | ~1.5 GB | forever |
| chat_messages | 5–10M | 3–6 GB | 2 years, then purge (flagged kept per legal hold) |
| notifications | 20M rows/year | deleted at 90 days, so ~5M live | 90 days |
| credit_ledger / orders / invoices | < 1M | small | at least 8 years (GST/accounting retention; confirm with the client's CA) |
| audit_logs | 1M | small | 3 years |

Total stays well under 40 GB in year 1, inside the 100 GB disk with room for WAL and local temp files (backups go off-box). `chat_messages` and `notifications` are the first candidates for **monthly range partitioning** (declarative partitioning, dropping old partitions instead of `DELETE`) once they pass ~20M rows.

### 3.6 Migrations

| Practice | How |
| --- | --- |
| Tool | Prisma Migrate (existing). Schema in `prisma/schema.prisma`, SQL in `prisma/migrations/*` committed |
| Raw SQL features | `prisma migrate dev --create-only`, then add partial/GIN/trigram indexes, `CHECK` constraints, triggers and `NULLS NOT DISTINCT` by hand in the generated `migration.sql`. Mark such indexes in `schema.prisma` comments so nobody "fixes" the drift |
| Safety settings | every migration starts with `SET lock_timeout = '5s'; SET statement_timeout = '15min';` so a blocked `ALTER` fails fast instead of queueing every request behind it |
| Large indexes | `CREATE INDEX CONCURRENTLY` in a **migration file of its own containing only that statement** (it cannot run inside a transaction block) |
| Expand → migrate → contract | e.g. making `Member.email` nullable and adding `phone_e164`: (1) add nullable columns + new indexes, deploy code that writes both; (2) backfill in batches from a worker job; (3) a later release adds `NOT NULL`/drops old columns. Never rename in one step |
| Destructive changes | forbidden in the same release that stops using a column; a CI check (`prisma migrate diff` + grep for `DROP`/`ALTER … TYPE`) requires a `-- destructive-approved:` comment |
| Running | the candidate release applies migrations before Coolify starts the replacement. The pre-deploy hook runs in the current container. Candidate startup checks the migration history before opening the HTTP port. See the [deployment runbook](runbooks/deploy.md) |
| Seeds | reference data (catalog, disclosure texts, pricing defaults) in an idempotent `db:seed:reference` script; the first Admin only from `db:seed` (existing script) |
| Verification | backend CI runs the e2e suite against Postgres 16 and Redis 7. The suite applies all migrations from zero. CI then checks Prisma drift and builds the application |

---

## 4. API design, authentication and role-based access

### 4.1 Conventions (extends `docs/API.md`)

| Topic | Rule |
| --- | --- |
| Base paths | `/api/v1/<resource>` for app clients, `/api/v1/admin/<resource>` for the admin panel, `/api/v1/public/<resource>` for unauthenticated landing-page data, `/api/v1/webhooks/<provider>` for providers. Auth stays at `/api/auth/*` and `/api/v1/auth/*` (existing) |
| Envelope | existing: `{ success, data, message }` / `{ success:false, error:{ code, message, requestId, timestamp, details } }`. Lists return `data: { items, nextCursor, counts? }` |
| Pagination | cursor (opaque base64 of the keyset), `limit` default 20, max 50 (admin max 100) |
| Filtering | explicit query params validated by zod (`?city=12&lang=te&category=ACTOR,MODEL&payType=PAID`); no generic query language |
| Versioning | URI major version. Additive changes (new fields, new endpoints) need no new version; breaking changes ship as `/api/v2/...` for the affected resources while `/api/v1` keeps working until `min_version` forces old apps to update |
| Idempotency | `Idempotency-Key` header **required** on `POST /chat/unlock`, `POST /billing/orders`, `POST /applications`, `POST /chat/.../messages` (REST path). Stored 24 h with a request hash; a replay returns the original response; same key with a different body → `409 IDEMPOTENCY_MISMATCH` |
| Concurrency | `version` field in bodies of multi-step edits → `409 VERSION_CONFLICT` |
| Errors | stable machine `code` per case (catalogue in `src/common/errors/codes.ts`), human `message` localised by `Accept-Language`; clients switch on `code` only |
| Localisation | `Accept-Language: te` (or `members.locale`); catalog labels returned in the requested locale with `en` fallback |
| Dates and money | ISO-8601 UTC strings; money as integer paise + `currency: "INR"` |
| Media in responses | never raw object keys; `url` (CDN or presigned, with `expiresAt`) and `variants` |
| Contract | OpenAPI 3.1 generated from zod schemas at build (`/api/v1/openapi.json` in non-production, artifact in CI); the React Native client is generated from it |
| Compression | done by Cloudflare/Nginx, not Node (frees CPU) |

### 4.2 Endpoint catalogue (app clients)

`T` = talent, `C` = company, `C✓` = verified company, `*` = any signed-in member, `P` = public.

| Area | Method and path | Who | Notes |
| --- | --- | --- | --- |
| **Auth (new)** | `POST /auth/otp/request` | P | `{ phone, purpose: LOGIN, accountType? }`; always `200` with `resendAfter`; Turnstile token required from web |
| | `POST /auth/otp/verify` | P | `{ phone, code, accountType?, deviceId }` → session payload (+ `refreshToken` in body for `X-Client: mobile`) + `isNewMember`, `onboardingStep` |
| | `POST /auth/refresh` | P | web: cookie (existing); mobile: `{ refreshToken }` body when `X-Client: mobile` |
| | `POST /auth/sign-out`, `POST /auth/revoke-all`, `GET /auth/me` | * | existing |
| | `POST /auth/mfa/verify` | P (MFA token) | admin second factor |
| **Account** | `GET /me`, `PATCH /me` (locale, names) | * | |
| | `GET /me/onboarding` | * | next step + missing fields |
| | `PUT /me/devices/:deviceId` / `DELETE` | * | FCM token registration |
| | `GET/PUT /me/notification-preferences` | * | |
| | `POST /me/consents` | * | terms/privacy/WhatsApp opt-in versions |
| | `POST /me/deletion`, `DELETE /me/deletion` | * | request / cancel deletion |
| | `POST /me/export` | * | async data export (email link) |
| **Catalog** | `GET /public/catalog` | P | categories, interests, niches, languages, cities, scene options, body types, disclosure texts; `ETag` + 1 h CDN cache |
| | `GET /public/app-config` | P | min versions, flags, maintenance |
| **Talent profile** | `GET /talent/me`, `PUT /talent/me/basic`, `PUT /talent/me/categories`, `PUT /talent/me/interests`, `PUT /talent/me/creator`, `PUT /talent/me/casting`, `PUT /talent/me/rates` | T | each step idempotent |
| | `GET /talent/me/rate-suggestions` | T | |
| | `PUT /talent/me/media/:slot/:position` / `DELETE` | T | attach a READY media asset to a slot |
| | `POST /social/:platform/connect` → `GET /social/:platform/callback` | T | OAuth; state bound to session |
| | `POST /social/:platform/manual`, `DELETE /social/:platform` | T | manual stats (unverified badge) |
| | `GET /talent/:id` | C | full profile (free); respects minor/visibility/block rules |
| **Company** | `GET/PUT /company/me` | C | |
| | `POST /company/me/work-email/send-code`, `POST /company/me/work-email/verify` | C | |
| | `POST /company/me/verification`, `GET /company/me/verification` | C | GSTIN + document media ids |
| **KYC** | `POST /kyc/submissions`, `GET /kyc/submissions/mine` | T | `subject: SELF \| GUARDIAN \| CHILD` |
| | `POST /kyc/aadhaar/start` → provider redirect / OTP → `POST /kyc/aadhaar/complete` | T | provider-hosted flow |
| | `POST /guardian-consent` | T (minor account) | |
| **Media** | `POST /media/uploads` | * | `{ kind, mime, sizeBytes, sha256? }` → `{ mediaId, uploadId, partSize, partUrls[] }` (or single PUT under 8 MB) |
| | `POST /media/uploads/:mediaId/parts` | * | re-issue URLs for missing parts (retry) |
| | `POST /media/uploads/:mediaId/complete` | * | `{ parts:[{n, etag}] }` → `UPLOADED`, processing queued |
| | `GET /media/:id` | owner / allowed viewer | status + signed URLs |
| **Listings (company)** | `POST /listings` | C (casting: C✓) | creates DRAFT |
| | `PATCH /listings/:id` | C owner | step saves; `version` |
| | `PUT /listings/:id/roles` | C owner | casting roles |
| | `POST /listings/:id/submit` | C owner | → UNDER_REVIEW |
| | `POST /listings/:id/close`, `/complete` | C owner | |
| | `POST /listings/:id/feature` | C owner | creates a featured order (billing) |
| | `GET /listings/mine?status=` | C | |
| **Feed (talent)** | `GET /feed/collabs`, `GET /feed/casting` | T | filters: `payType, city, lang, category, role, age, gender, platform, q` |
| | `GET /listings/:id` | * | detail + disclosures + `myApplication` |
| | `GET /public/listings/:slug` | P | share preview (no budget details for unverified viewers **[CONFIRM]**) |
| | `GET /banners?placement=` | * | |
| **Applications** | `POST /applications` | T | `{ listingId, roleId?, quotePaise, pitch, negotiation?, auditionMediaId?, disclosures:{ ad?, scene?, guardianNotice? } }` |
| | `GET /applications/mine?status=` | T | |
| | `GET /applications/:id`, `GET /applications/:id/timeline` | T owner / C owner | |
| | `POST /applications/:id/negotiations` | T owner | |
| | `GET /listings/:id/applicants?status=&q=&cursor=` | C owner | includes `counts` per status |
| | `POST /applications/:id/shortlist`, `/decline`, `/select`, `/complete` | C owner | select runs KYC gate |
| | `POST /negotiations/:id/accept`, `/decline` | C owner | |
| | `POST /listings/:id/applicants/decline-remaining` | C owner | bulk, async |
| **Talent search** | `GET /talent-search?...` | C | |
| | `GET/POST /shortlists`, `PUT/DELETE /shortlists/:id/items/:talentId` | C | |
| **Credits / billing** | `GET /credits/wallet`, `GET /credits/ledger` | C | |
| | `GET /billing/catalog` | C | packs, plans, featured price (with GST) |
| | `POST /billing/orders` | C | `{ kind, itemId, billing }` → provider order/checkout payload |
| | `POST /billing/orders/:id/confirm` | C | client-side confirmation (signature verified); webhook is authoritative |
| | `POST /billing/subscriptions`, `DELETE /billing/subscriptions/current` | C | |
| | `GET /billing/orders`, `GET /billing/invoices/:id/pdf` | C | |
| **Chat** | `POST /chat/unlock` | C | `{ listingId, talentId }` → thread (charged or existing) |
| | `GET /chat/threads?cursor=`, `GET /chat/threads/:id` | * participant | |
| | `GET /chat/threads/:id/messages?before=&after=` | * participant | |
| | `POST /chat/threads/:id/messages` | * participant | REST fallback of the socket event |
| | `POST /chat/threads/:id/read` | * participant | |
| | `POST /chat/threads/:id/agreed-terms`, `POST /agreed-terms/:id/confirm` | C / T | |
| | `POST /chat/threads/:id/post-link` | T | after SELECTED |
| **Safety** | `POST /reports`, `GET /reports/mine` | * | |
| | `POST /blocks`, `DELETE /blocks/:memberId`, `GET /blocks` | * | |
| **Notifications** | `GET /notifications?cursor=`, `POST /notifications/read` (ids or all), `GET /notifications/unread-count` | * | |
| **Landing** | `POST /public/contact` | P | Turnstile + Resend, strict rate limit |
| **Webhooks** | `POST /webhooks/razorpay`, `/webhooks/kyc/:provider`, `/webhooks/whatsapp`, `/webhooks/msg91` | provider | `@Public()`, signature verified on the raw body, no origin check, IP allow-list where the provider publishes one |

**Socket.io contract (`/chat` namespace)**

| Direction | Event | Payload |
| --- | --- | --- |
| client → server | `thread.join` / `thread.leave` | `{ threadId }` |
| client → server | `message.send` (with ack) | `{ threadId, clientMsgId, text }` → ack `{ ok, message \| error:{code} }` |
| client → server | `typing` | `{ threadId }` (throttled, not persisted) |
| client → server | `read` | `{ threadId, lastReadMessageId }` |
| server → client | `message.new`, `message.updated` (moderation removal) | message DTO (masked) |
| server → client | `thread.updated` | unlock/refund/agreed terms/contacts revealed |
| server → client | `notification.new`, `unread.count` | |
| server → client | `application.status`, `media.status` | |
| server → client | `session.revoked` | then disconnect |

### 4.3 Admin endpoints

| Area | Endpoints | Roles |
| --- | --- | --- |
| Dashboard | `GET /admin/dashboard` | Admin, Support |
| Verifications | `GET /admin/verifications/companies?status=`, `POST …/:id/approve`, `POST …/:id/reject {reason}`; same for `/kyc` and `/minors` | Admin, Support |
| Documents | `GET /admin/media/:id/view` → 60 s presigned URL; every view written to `audit_logs` | Admin, Support |
| Listings | `GET /admin/listings?status=UNDER_REVIEW`, `POST /:id/approve`, `/reject {reason}`, `/remove {reason}`, `POST /:id/feature` (comp) | Admin, Support (feature: Admin) |
| Reports and flags | `GET /admin/reports?status=&source=&priority=`, `GET /admin/reports/:id` (with message context), `POST /:id/assign`, `POST /:id/resolve {action, note, suspendDays?}` | Admin, Support |
| Users | `GET /admin/users?q=&type=&status=`, `GET /admin/users/:id` (profile, applications, threads, reports, ledger), `POST /:id/warn`, `/suspend`, `/block`, `/reactivate`, `POST /:id/revoke-sessions` | Admin, Support |
| Payments | `GET /admin/orders`, `GET /admin/payments`, `POST /admin/orders/:id/refund`, `POST /admin/credits/adjust {companyId, delta, reason}` | Admin |
| Pricing and plans | CRUD `/admin/credit-packs`, `/admin/plans`, `PUT /admin/pricing-settings` | Admin |
| Banners | CRUD `/admin/banners` | Admin |
| Catalog | CRUD `/admin/catalog/:kind`, `/admin/offensive-terms`, `/admin/rate-benchmarks`, `/admin/disclosures` | Admin (offensive terms: Admin, Support) |
| Analytics | `GET /admin/analytics?from=&to=&metric=` | Admin |
| Team | `GET /admin/team`, `POST /admin/team/invites`, `PATCH /admin/team/:id {role}`, `POST /:id/deactivate` | Admin |
| Audit | `GET /admin/audit-logs?entity=&actor=` | Admin |
| Ops | `GET /admin/queues` (Bull Board, read-only for Support), `POST /admin/queues/:q/retry` | Admin |

Every admin mutation requires `reason` where a user is affected, writes `audit_logs` (before/after) in the same transaction, and emits an outbox event so the user is notified with the reason (PRD: "reason shown").

### 4.4 Authentication design (built on the existing core)

What stays exactly as it is: Argon2id hashing, opaque refresh tokens stored as SHA-256, family rotation with reuse detection and the 10 s grace window, `sessionVersion` global sign-out, lockout, anti-enumeration responses, the error envelope, the HttpOnly cookie for web.

What is added:

| # | Addition | Design |
| --- | --- | --- |
| A1 | **Phone OTP** for talent and companies | new `modules/auth/otp`; on success calls the **existing** `issueSession()`; members are created with `phone_e164`, no password, `email_verified_at` irrelevant |
| A2 | **Admin MFA** | staff sign in with email + password (existing) → if `mfa_enabled_at` the response is `{ mfaRequired: true, mfaToken }` (5-minute signed token, single use) instead of a session → `POST /auth/mfa/verify { mfaToken, code }` → session. TOTP (RFC 6238, `otplib`) with 10 hashed recovery codes; email OTP via Resend as fallback. Production refuses staff sessions without MFA after enrolment grace |
| A3 | **Mobile token transport** | `X-Client: mobile` → refresh token returned in the body and accepted from the body on `/refresh` and `/sign-out` (stored by React Native in `expo-secure-store`). Web keeps cookie-only. Rotation and reuse detection identical |
| A4 | **Account status** | `status` enum; `AccountStatusGuard`; suspend/block bumps `sessionVersion` and publishes `session.revoked` |
| A5 | **Minors / guardian** | the guardian signs up with their own phone; the account's talent profile is the child's (`is_minor`); consent + guardian KYC unlock visibility |
| A6 | **Company work email** | separate verification code, does not change login |
| A7 | **Web company login** | phone OTP on the web too (BFF passes through); Turnstile on OTP request |
| A8 | **Session snapshot cache** | see §5.1; keeps "revocation is immediate" because revocation deletes the cache key synchronously |
| A9 | **Access-token claims** | `sub`, `sid`, `sv` (sessionVersion), `role`, `acct` (accountType), `iat/exp/iss/aud`. Drop `email` from the JWT (phone users have none; PII should not sit in tokens). TTL 15 min app, 10 min staff |
| A10 | **Session lifetimes** | mobile refresh 60 days absolute (rotated on use), web 7 days (existing), staff 12 hours absolute + 30 min idle |
| A11 | **Remove public email/password sign-up in production** | `EMAIL_SIGNUP_ENABLED=false`; staff accounts only via `admin_invites` or the seed script; the "first member becomes Admin" branch is deleted |

**OTP flow details**

```mermaid
sequenceDiagram
  participant App
  participant API
  participant Redis
  participant SMS as SMS provider (MSG91 DLT)

  App->>API: POST /auth/otp/request {phone:+91…, accountType}
  API->>API: normalise (libphonenumber), India-only allow-list, rate limits (phone, IP, device)
  API->>Redis: store hmac(code) with attempts=0 (TTL 300 s) and a 30 s resend cooldown
  API->>SMS: send DLT template (async job, 1 retry, failover provider optional)
  API-->>App: 200 {resendAfter:30}
  App->>API: POST /auth/otp/verify {phone, code, deviceId}
  API->>Redis: compare in constant time, count attempts (5 max, then invalidate)
  API->>API: find-or-create Member (serializable tx), issueSession()
  API-->>App: session payload (+ refreshToken for mobile), isNewMember, onboardingStep
```

- Codes: 6 digits from `crypto.randomInt`, stored as `HMAC-SHA256(pepper, phone + code)`, never logged; in non-production a fixed test number list may use a static code (never in production; boot fails if set).
- Abuse limits: per phone 1/30 s and 5/hour and 10/day; per IP 20/hour; per device 10/day; global circuit breaker on SMS spend (alert if hourly sends > 3× baseline: SMS pumping signal). Web requests need a Cloudflare Turnstile token; mobile can add Play Integrity / App Attest later.
- Response is identical for new and existing numbers (no enumeration).
- If Firebase Auth is chosen instead: the app completes phone auth with Firebase, sends the Firebase ID token to `POST /auth/firebase/verify`; the API verifies it with `firebase-admin`, reads the phone number and issues our own session. Our session model stays the single source of truth either way.

### 4.5 Authorisation model

Three layers, all server-side:

1. **Role (staff)**: `Admin`, `Support` via the existing `@Roles()`; `Manager` stays reserved and unused.
2. **Account type and capability (marketplace)**: new decorators backed by guards reading the cached session snapshot:
   - `@AccountType('TALENT' | 'COMPANY')`
   - `@RequireVerifiedCompany()`: needs `company_profiles.verification_status = VERIFIED` (snapshot field, invalidated on change)
   - `@RequireOnboarded()`: `onboarding_step = DONE`
3. **Resource policy (ownership and visibility)**: pure functions in `<domain>.policy.ts`, called by services, never by controllers alone. Examples: a company may read an application only if `application.company_id = me.companyId`; a talent profile is visible to a company only if `visibility = VISIBLE`, not blocked either way, and (`is_minor = false` or the company is verified).

Permission matrix (summary):

| Capability | Talent | Company (unverified) | Company (verified) | Support | Admin |
| --- | --- | --- | --- | --- | --- |
| Build profile, apply, negotiate, audition | ✓ | | | | |
| Browse feeds / listing details | ✓ | own listings | own listings | read | read |
| Post Brand Collab | | ✓ | ✓ | | |
| Post Casting Call | | ✗ (locked) | ✓ | | |
| View talent profiles (adults) | | ✓ | ✓ | ✓ | ✓ |
| View minor profiles | | ✗ | ✓ (after consent approval) | ✓ | ✓ |
| Talent search, shortlists | | ✓ | ✓ | | |
| Unlock chat / spend credits | | ✓ **[CONFIRM: allow before verification?]** | ✓ | | |
| Send first chat message | | ✓ | ✓ | | |
| Reply in chat | ✓ (after company starts) | ✓ | ✓ | | |
| Buy credits, plans, featured | | ✓ | ✓ | | |
| Report, block | ✓ | ✓ | ✓ | | |
| Approve verifications, KYC, minors | | | | ✓ | ✓ |
| Approve / reject / remove listings | | | | ✓ | ✓ |
| Resolve reports, warn, suspend, block users | | | | ✓ | ✓ |
| Read decrypted chat context of a report | | | | ✓ (audited) | ✓ (audited) |
| Payments, refunds, credit adjustments | | | | | ✓ |
| Pricing, plans, banners, catalog | | | | offensive terms only | ✓ |
| Admin team, roles, audit logs | | | | | ✓ |

Implementation note: permissions are a static map in code (`PERMISSIONS: Record<Permission, MemberRole[]>`) and a `@Permission('reports.resolve')` decorator, so the admin UI can ask `GET /admin/me/permissions` and hide what is not allowed. A database-driven permission editor is not needed for two staff roles.

### 4.6 Minors: end-to-end rules

| Rule | Mechanism |
| --- | --- |
| Account created and run by guardian | DOB under 18 at sign-up ⇒ guardian details step, guardian is the phone/account owner |
| Hidden until guardian KYC + consent approved | `visibility = HIDDEN_PENDING_CONSENT`; feeds/search/applicants exclude; applying blocked with `403 GUARDIAN_CONSENT_REQUIRED` |
| Hidden from unverified companies | query filter `AND (NOT tp.is_minor OR :viewerVerified)` in search, applicant lists and profile reads |
| Chats go to guardian | thread's `talent_member_id` is the guardian's member; nothing else needed |
| On-set guardian notice on child roles | role flag → notice text (versioned) in the detail payload; `guardian_notice_ack_at` required at apply |
| No profiling of children (DPDP) | no interest-based ranking, no analytics events, no marketing notifications for minor accounts |
| Media | all minor media in private buckets with short presigned URLs; EXIF and GPS always stripped |
| Turning 18 | daily job; account switches to adult mode after the talent completes own KYC; guardian consent archived |

### 4.7 Key transactional flows

**Unlock chat (1 credit, idempotent, race-safe)**

```sql
BEGIN;
-- 1. Existing thread? return it, no charge (stays open for this talent on this post)
SELECT id FROM chat_threads WHERE company_id=$c AND talent_id=$t AND listing_id=$l;
-- 2. Policy checks in code: listing owned by company and LIVE/CLOSED, talent visible, no block either way
-- 3. Debit only if enough balance (no read-modify-write race)
UPDATE wallets SET balance = balance - 1, lifetime_spent = lifetime_spent + 1
 WHERE company_id = $c AND balance >= 1 RETURNING balance;      -- 0 rows → 402 INSUFFICIENT_CREDITS
INSERT INTO chat_threads (..., refund_due_at = now() + interval '72 hours', refund_status='PENDING')
 ON CONFLICT (company_id, talent_id, listing_id) DO NOTHING RETURNING id;  -- 0 rows → ROLLBACK, return existing
INSERT INTO credit_ledger (company_id, delta, balance_after, reason, ref_type, ref_id) VALUES ($c, -1, $bal, 'UNLOCK', 'THREAD', $thread);
INSERT INTO outbox_events (..., 'chat.unlocked', ...);           -- schedules refund check + notifies talent
COMMIT;
```

**72-hour refund**: the `chat.unlocked` event schedules a delayed BullMQ job at `refund_due_at`; a sweeper every 15 minutes catches anything missed (Redis loss, downtime). Both run the same idempotent SQL:

```sql
UPDATE chat_threads SET refund_status='REFUNDED'
 WHERE id=$id AND refund_status='PENDING' AND first_talent_reply_at IS NULL AND refund_due_at <= now()
RETURNING company_id;   -- 0 rows → nothing to do
UPDATE wallets SET balance = balance + 1 WHERE company_id = $c RETURNING balance;
INSERT INTO credit_ledger (..., reason='NO_REPLY_REFUND', ref_type='THREAD', ref_id=$id);  -- unique index blocks doubles
```

The talent's first reply sets `first_talent_reply_at` and `refund_status='NOT_DUE'` in the message transaction. **[CONFIRM]** "reply" = the talent's first message after unlock (the PRD's wording); the window counts from unlock, not from the company's first message, and the company should be nudged to message promptly.

**Select with KYC gate**: conditional update `APPLIED|SHORTLISTED → SELECTED` only if (`listing is unpaid` or `talent.kyc_status = APPROVED`); sets `chat_threads.contacts_revealed_at`; writes `application_events`; emits `application.selected` (push + WhatsApp to talent).

**Payment fulfilment** (webhook-authoritative): verify HMAC on the raw body → insert `payment_webhook_events` (unique `event_id`; duplicate → 200 and stop) → in one transaction: mark order `PAID`, credit wallet / activate subscription / set `featured_until`, ledger row (unique per order), allocate invoice number, outbox `invoice.generate` → `200`. The client-side `confirm` call only speeds up UX; if the webhook is late, the order stays `CREATED` until the webhook or the reconciliation job resolves it.

### 4.8 Contact masking and offensive-language filter

Masking runs synchronously on every message (and on listing descriptions, pitches, profile bios, since contact details leak there too):

| Pattern | Examples caught | Replacement |
| --- | --- | --- |
| Indian mobile numbers, incl. spaced, dotted, `+91`, `0` prefix, words for digits (`nine eight…`), Telugu (౦–౯) and Devanagari (०–९) numerals, mixed separators | `98 480 22 222`, `9️⃣8️⃣…`, `తొమ్మిది…` (common words list) | `[number hidden]` |
| Emails, incl. `name (at) gmail (dot) com` | | `[email hidden]` |
| URLs and bare domains, link shorteners | `bit.ly/x`, `wa.me/…`, `t.me/…` | `[link hidden]` |
| Social handles and contact intents | `@handle`, `insta: xyz`, `DM me on whatsapp`, `ig id` | `[handle hidden]` |

- Normalise first (Unicode NFKC, strip zero-width characters, map digit look-alikes and emoji digits, collapse separators), then match. Tests use a fixture corpus of real evasion attempts; false positives (prices like "₹15000", dates) have their own fixtures.
- Masking is lifted for messages sent after `contacts_revealed_at` (booking = `SELECTED`). Earlier messages stay masked **[CONFIRM]**.
- Repeated masking hits (e.g. 3 in a thread) raise an auto-flag `CONTACT_SHARING`.
- Offensive filter: an in-memory Aho-Corasick matcher over `offensive_terms` (reloaded on admin change via Redis pub/sub) in the `chat.moderation` job; flagged → `chat_messages.moderation = FLAGGED` + `reports(source=AUTO_FLAG)`. Running it in the worker keeps the send path fast; HIGH severity terms can optionally run inline to hold a message **[CONFIRM]**.

---

## 5. Caching, queues, background jobs and rate limiting

### 5.1 Redis layout

Two Redis 7 instances (both tiny), because BullMQ requires `maxmemory-policy noeviction` while a cache needs eviction:

| Instance | Purpose | Config |
| --- | --- | --- |
| `redis-queue` | BullMQ queues, delayed jobs, schedules, idempotency keys | `maxmemory 384mb`, `noeviction`, AOF `everysec`, password, internal network only |
| `redis-cache` | cache, session snapshots, rate limits, OTP, presence, Socket.io adapter pub/sub | `maxmemory 384mb`, `allkeys-lru`, no persistence, password |

OTP state lives in the cache instance by design: losing it only forces a resend.

### 5.2 Cache catalogue

All keys are prefixed `tc:{env}:`. Pattern: read-through `getOrSet(key, ttl, loader)` with a short **stampede lock** (`SET NX PX 3000`) and jittered TTLs.

| Key | Content | TTL | Invalidation |
| --- | --- | --- | --- |
| `sess:{sid}` | session snapshot: memberId, role, accountType, status, sessionVersion, companyId, companyVerified, talentId, isMinor, family alive | 60 s | deleted on sign-out, revoke-all, refresh reuse, suspend/block, verification change, role change |
| `catalog:{locale}` | all catalog lists | 1 h | admin catalog edit → delete + bump `catalog:ver` |
| `pricing` | pricing settings, packs, plans | 10 min | admin edit |
| `appcfg` | app config | 60 s | admin edit |
| `banners:{placement}:{locale}` | active banners | 5 min | admin edit |
| `feed:{memberId}:{type}:{filtersHash}` | ranked listing id list (max 500) | 5 min | none needed (short TTL); new listings appear within 5 min |
| `listing:{id}` | listing detail DTO (without viewer-specific fields) | 2 min | listing update/status change |
| `talent:{id}:public` | company-view profile DTO | 5 min | profile/media/social update |
| `applicants:counts:{listingId}` | counts per status | 30 s | application transitions |
| `unread:{memberId}` | chat + notification unread counts | 10 min | incremented/decremented on events |
| `admin:dashboard` | needs-attention counts | 30 s | none |
| `presence:{memberId}` | connected socket count | 60 s, refreshed by heartbeat | disconnect |
| `rl:{policy}:{key}` | GCRA state | window | n/a |
| `otp:*`, `otp:cool:*`, `mfa:*` | OTP/MFA state | 30 s – 5 min | consumed on success |

What is **not** cached: wallet balances, ledger, application status for the owner (read from Postgres; they are cheap indexed reads and must be exact).

HTTP caching: `/api/v1/public/*` sends `Cache-Control: public, max-age=60, s-maxage=300, stale-while-revalidate=600` with `ETag`; Cloudflare caches them (cache rule on that path only). Authenticated responses send `Cache-Control: private, no-store`.

### 5.3 Queues and jobs (BullMQ in the worker)

| Queue | Jobs | Concurrency (KVM 2) | Retry policy | Idempotency |
| --- | --- | --- | --- | --- |
| `outbox` | relay outbox rows to the queues below | 1 (single consumer, batch 100) | n/a | `published_at` |
| `notify` | `notify.dispatch` (resolve recipients, prefs, locale) → in-app row, then fan out | 8 | 5 × exponential (1 s → 1 min) | jobId = `{event}:{member}` |
| `push` | FCM multicast (≤ 500 tokens/call); prune invalid tokens | 8 | 5 × exp | jobId |
| `whatsapp` | template send; respects opt-in, quiet hours (21:00–08:00 IST except security), daily cap per member | 4, plus BullMQ limiter (e.g. 20/s) | 3 × exp; permanent errors not retried | jobId |
| `email` | Resend sends (work-email codes, admin invites, invoices, exports) | 4 | 5 × exp | jobId |
| `sms` | OTP sends | 8 | 1 retry, optional failover provider | otp request id |
| `match` | `listing.published` → matching talent query in pages of 1,000 → `notify` jobs | 1 | 3 | listing id + page |
| `media` | validate (magic bytes, `ffprobe` duration ≤ limit), image variants with `sharp` (EXIF strip, WebP), video poster frame, B2 multipart abort for stale uploads | 2 (CPU bound) | 3 | media id |
| `moderation` | offensive filter on messages and text fields; auto-flag reports | 4 | 3 | message id |
| `credits` | delayed `refund.check` per thread | 4 | 5 | thread id |
| `billing` | webhook processing, invoice PDF render, reconciliation | 2 | 8 × exp (webhook) | provider event id |
| `kyc` | submit to provider, poll status, ingest webhook result | 2 + limiter | 5 | submission id |
| `social` | token refresh, stats sync (YouTube quota-aware) | 2 + limiter | 3 | account id + day |
| `maintenance` | cleanup and rollups (schedules below) | 1 | 3 | job name + window |

Failed jobs stay in the failed set for 14 days and are visible in Bull Board (`/api/v1/admin/queues`, Admin only, read-only for Support). An alert fires when any queue's failed count rises or waiting count stays above a threshold for 5 minutes.

**Schedules (BullMQ job schedulers, worker only, run exactly once per tick)**

| Schedule | Every | Purpose |
| --- | --- | --- |
| `refund.sweep` | 15 min | safety net for 72-hour refunds |
| `listings.autoclose` | 15 min | close listings past `apply_by` **[CONFIRM: auto-close or just stop accepting]** |
| `featured.expire` | 15 min | clear `is_featured` after `featured_until` |
| `verification.sla` | 30 min | alert admins for company verifications older than 20 h (24 h promise) |
| `audition.stale` | 1 h | `UPLOADING` older than 24 h → `FAILED`, abort multipart uploads |
| `media.orphans` | daily 03:00 IST | delete `PENDING_UPLOAD` older than 48 h and unattached assets |
| `media.sanitize-legacy` | every 10 min | re-mux `SAMPLE_REEL`/`SHOWREEL`/`AUDITION` videos stored before metadata stripping (25 per run; ends sanitised or `FAILED`, then idles) |
| `auth.purge` | hourly | moved from `LifecycleService` (expired sessions/tokens) |
| `minors.birthday` | daily 01:00 IST | flag accounts turning 18 |
| `social.sync` | daily 02:00 IST | refresh follower stats within quotas |
| `payments.reconcile` | daily 04:00 IST | compare provider payments with orders; alert on mismatch |
| `subscriptions.grant` | hourly | grant period credits for renewed subscriptions missed by webhooks |
| `metrics.rollup` | 15 min + nightly full | `daily_metrics` for dashboard and analytics |
| `notifications.retention` | daily | delete > 90 days; deliveries > 30 days |
| `outbox.cleanup` | daily | delete published > 7 days |
| `deletion.execute` | hourly | anonymise accounts past the grace period |
| `backup.verify` | daily | check last base backup/WAL archive age; alert |

### 5.4 Notification event catalogue

| Event | In-app | Push | WhatsApp | Email |
| --- | --- | --- | --- | --- |
| Application shortlisted / selected / declined | ✓ | ✓ | ✓ (selected, shortlisted) | |
| Negotiation accepted / declined | ✓ | ✓ | | |
| New applicant on my listing (company, batched hourly) | ✓ | ✓ | | |
| Listing approved / rejected (with reason) / removed | ✓ | ✓ | ✓ | |
| Company verified / rejected (with reason) | ✓ | ✓ | ✓ | ✓ |
| KYC / guardian consent approved / rejected | ✓ | ✓ | ✓ | |
| New matching listing (talent) | ✓ | ✓ (max 3/day) | ✓ (max 1/day, opt-in) | |
| Chat unlocked / new message (when offline) | ✓ | ✓ (collapsed per thread) | | |
| Credit refunded (72 h) | ✓ | ✓ | | |
| Payment success / invoice ready | ✓ | ✓ | | ✓ (invoice) |
| Account warned / suspended / blocked | ✓ | ✓ | | ✓ if email |

WhatsApp templates must be pre-approved per language (en/te/hi) by Meta; the template registry maps `event × locale → template name`.

### 5.5 Rate limiting

Three layers:

1. **Cloudflare** (edge): WAF managed rules, bot fight mode, rate rules on `/api/auth/otp/*` and `/api/v1/public/contact` (blocks floods before they reach the VPS).
2. **Nginx** (origin): `limit_req` per real client IP as a coarse flood guard (e.g. 30 r/s burst 60) and `limit_conn` for sockets.
3. **Application** (Redis, exact policies): the existing `RateLimitGuard` and `@RateLimit()` API stay; the store changes from an in-process `Map` to an atomic Redis **GCRA** Lua script, so limits are shared by both api processes and survive restarts. A second guard runs **after** authentication so authenticated limits key on `memberId` (Indian mobile carriers put many users behind one CGNAT IP; Vercel BFF traffic arrives from a few egress IPs).

| Policy | Key | Limit |
| --- | --- | --- |
| `global` (anonymous) | IP | 300/min (existing) |
| `global` (signed-in) | member | 600/min |
| `otpRequest` | phone / IP / device | 1 per 30 s, 5/h, 10/day / 20/h / 10/day |
| `otpVerify` | phone | 5 attempts per code, 20/h |
| `signIn`, `signInBurst`, `refresh`, `emailAction`, `tokenRedeem`, `availability` | existing | existing |
| `apply` | member | 30/h, 100/day |
| `unlock` | member | 60/h |
| `chatSend` | member | 20 per 10 s, 600/h |
| `search` | member | 60/min |
| `uploadInit` | member | 30/h |
| `report` | member | 20/day |
| `contact` | IP | 5/h |
| `adminWrite` | member | 120/min |
| `webhooks` | provider | no app limit (signature-verified) |

Responses keep the existing `429 RATE_LIMITED` envelope and `Retry-After`; add `RateLimit-*` headers (already exposed in CORS config).

---

## 6. Scalability and performance within KVM 2

### 6.1 Resource budget (2 vCPU, 8 GB RAM, 100 GB NVMe)

| Component | Instances | Memory limit | Notes |
| --- | --- | --- | --- |
| Nginx | 1 | 64 MB | TLS (Cloudflare origin cert), real IP, `limit_req`, WebSocket upgrade, gzip off (Cloudflare compresses) |
| `api` | 2 | 768 MB each (`--max-old-space-size=512`) | one per vCPU; also enables rolling restarts |
| `worker` | 1 | 1 GB (`--max-old-space-size=640`) | `sharp` and `ffprobe` need headroom; CPU-heavy queues at concurrency 1–2 |
| PostgreSQL 16 | 1 | 3 GB | `shared_buffers=1536MB`, rest is work memory; OS page cache adds more |
| redis-queue | 1 | 450 MB | `maxmemory 384mb` |
| redis-cache | 1 | 450 MB | `maxmemory 384mb` |
| Grafana Alloy (metrics/logs agent) | 1 | 150 MB | ships to Grafana Cloud free tier; no Prometheus/Grafana/Loki on the box |
| OS, Docker, headroom | | ~0.9 GB | plus a 2 GB swap file (`vm.swappiness=10`) as a safety net only |

Total committed ≈ 7.1 GB. Nothing memory-hungry runs on the VPS: no Elasticsearch, no self-hosted observability stack, no ClamAV, no video transcoding.

### 6.2 PostgreSQL tuning for this box

```ini
max_connections = 60                 # api 2×12 + worker 16 + ops 6 = 46 in use
shared_buffers = 1536MB
effective_cache_size = 3GB
work_mem = 8MB                       # per sort/hash node; raise per-query for admin analytics only
maintenance_work_mem = 256MB
wal_compression = zstd
max_wal_size = 4GB
min_wal_size = 1GB
checkpoint_timeout = 15min
checkpoint_completion_target = 0.9
random_page_cost = 1.1               # NVMe
effective_io_concurrency = 200
jit = off                            # short OLTP queries get slower with JIT
max_worker_processes = 4
max_parallel_workers_per_gather = 1
autovacuum_max_workers = 2
autovacuum_vacuum_scale_factor = 0.05   # tighter on hot tables via ALTER TABLE … SET (...)
idle_in_transaction_session_timeout = 30s
log_min_duration_statement = 500ms
shared_preload_libraries = 'pg_stat_statements'
archive_mode = on
archive_timeout = 60s                # bounds RPO for PITR
```

The application role has `ALTER ROLE tc_app SET statement_timeout = '10s'`; the worker role gets `60s` for rollups. Connection pools: `DB_POOL_MAX=12` per api process, `16` for the worker (34 → 28 concurrent jobs: notify 6, sms 4). PgBouncer is not needed at this size; add it (transaction mode) only when a second app host joins.

### 6.3 Node.js and Fastify tuning

- `UV_THREADPOOL_SIZE=8` (Argon2, crypto, fs and DNS share the libuv pool; the default 4 lets a sign-in burst stall everything else).
- Remove `@fastify/compress` from the API; Cloudflare/Nginx compress.
- Response DTOs built with explicit `select` (never full Prisma rows); hot list endpoints use raw SQL through the repository with keyset pagination.
- No N+1: feed and applicant lists fetch related data in one query (`JOIN` or `= ANY($ids)` batch).
- Monitor event-loop lag (alert > 100 ms p99); anything CPU-heavy (image resize, PDF render, CSV export, bulk notifications) runs in the worker.
- Socket.io: `perMessageDeflate: false` (CPU), `maxHttpBufferSize: 16 KB`, heartbeat 25 s, WebSocket-only.
- Keep `bodyLimit` at 100 KB (existing) for JSON; media never passes through the API.

### 6.4 Query patterns that keep the database cheap

| Hot path | Strategy |
| --- | --- |
| Talent feed (most frequent read) | candidate set from partial GIN/B-tree indexes on `LIVE` listings (filters + last 60 days), scored in SQL (featured, category/city/language/interest overlap, recency), top 500 ids cached per member for 5 min; pages served from the cached id list + `listing:{id}` cache |
| Listing detail | cached DTO + one small viewer-specific query (has applied, blocked) |
| Talent search | bitmap AND of GIN/B-tree partial indexes on `VISIBLE` profiles; trigram only when `q` is present; keyset on `(followers_total, id)` or `(last_active_at, id)`; result count capped ("1,000+") instead of exact `COUNT(*)` |
| Applicants per listing | `(listing_id, status, created_at DESC)` index; counts via `GROUP BY status` cached 30 s |
| Chat history | `(thread_id, id DESC)` index, 50 per page |
| Unread counts | Redis counters, rebuilt from `chat_read_state` on miss |
| Admin dashboard / analytics | partial-index counts (`UNDER_REVIEW`, `PENDING`, `OPEN`) cached 30 s; trends from `daily_metrics` only |
| Match fan-out on publish | worker, paged by `id`, 1,000 per batch, capped daily notifications per talent |

### 6.5 Capacity targets (to validate with load tests before launch)

| Workload | Target on KVM 2 |
| --- | --- |
| Mixed API traffic (70% reads cached/indexed, 30% writes) | 400 req/s sustained, p95 < 300 ms reads, < 600 ms writes |
| Concurrently active app users (≈ 1 request / 5 s each) | ~2,000 |
| Open WebSocket connections | 3,000 (memory ≈ 50 KB each incl. buffers) |
| Chat messages | 150 msg/s sustained with masking and persistence |
| OTP verifications | 20/s (bounded by SMS throughput, not CPU) |
| Unlock race correctness | 50 parallel unlocks on one wallet with balance 10 → exactly 10 succeed, 0 negative balances |

**Load-test plan (k6, against staging sized like production):** feed browsing, search, apply with audition metadata, company review + unlock, chat soak (3,000 sockets for 30 min), OTP flood (verify limits hold, no SMS leak), webhook replay storm (idempotency). Record CPU, event-loop lag, DB pool waits, slowest queries; tune and re-run.

### 6.6 When and how to scale beyond KVM 2

| Trigger (sustained at peak for 15 min) | Action |
| --- | --- |
| CPU > 70%, or p95 > 500 ms, or event-loop lag p99 > 100 ms | upgrade to KVM 4 (4 vCPU / 16 GB), run 3–4 api processes; same compose file |
| Postgres buffer cache hit < 99%, or DB disk > 60% | larger `shared_buffers` after upgrade; partition `chat_messages` / `notifications` |
| RAM > 85% | move Postgres to its own VPS (connected over WireGuard) or a managed Postgres in Mumbai |
| > ~10k sockets or chat CPU dominates | run the chat gateway as its own process type (same image, `ROLE=chat`) |
| Need for high availability (99.9%) | second app VPS behind a load balancer (the app is already stateless: Redis-backed limits, sessions, sockets and queues, media on B2), Postgres streaming replica with manual failover |
| Heavy video use | move auditions/showreels to Mux or Cloudflare Stream (adaptive streaming, transcoding off our CPU) |

The design keeps every node stateless except Postgres and redis-queue, so each step is a deployment change, not a rewrite.

---

## 7. Security, logging, monitoring and error handling

### 7.1 Host and network hardening

| Control | Setting |
| --- | --- |
| Edge | Cloudflare proxied DNS, SSL mode **Full (strict)** with a Cloudflare Origin CA certificate on Nginx, **Authenticated Origin Pulls** (mTLS) so only Cloudflare can reach Nginx, WAF managed rules, bot protection |
| Firewall | UFW: 80/443 only from Cloudflare IP ranges (refreshed by a cron script); SSH key-only, no root login, no passwords, ideally reachable only over Tailscale/WireGuard; `fail2ban` for sshd |
| Docker | publish only Nginx ports; every other service on an internal network with no published ports (Docker-published ports bypass UFW); containers run as non-root (existing), `read_only: true`, `no-new-privileges`, `cap_drop: [ALL]`, `tmpfs` for `/tmp` |
| OS | Ubuntu LTS, `unattended-upgrades` for security patches, automatic reboot window 04:00 IST with rolling restart |
| Deploy access | dedicated `deploy` user whose SSH key is restricted (`command="/opt/tc/deploy.sh"`) to the deploy script |
| Data stores | Postgres and Redis bound to the internal network, passwords set, Redis `rename-command` for `FLUSHALL`, `CONFIG`, `KEYS` |

### 7.2 Data protection and privacy

| Data | Protection |
| --- | --- |
| Passwords (staff) | Argon2id (existing) |
| Refresh tokens, email tokens, OTP codes | SHA-256 / HMAC at rest (existing pattern extended) |
| Aadhaar | never stored in full; only last 4 digits, provider reference and HMAC for duplicate detection; use provider DigiLocker / offline e-KYC flows; raw document images deleted after approval + retention window **[CONFIRM with legal]** |
| PAN, GSTIN | stored (needed for invoices/verification), access-logged in admin |
| Social OAuth tokens, MFA secrets, original chat text | application-level AES-256-GCM with a versioned key ring (`ENCRYPTION_KEYS=v2:…,v1:…`); ciphertext carries the key id so keys can rotate without downtime |
| KYC and verification documents | private B2 bucket, server-side encryption, 60-second presigned URLs for admins only, each view audited |
| Backups | encrypted before upload (pgBackRest cipher / `age`), separate B2 bucket with **Object Lock** (ransomware-safe), separate application key with write-only rights from the server |
| Logs | phone numbers masked (`+91******1234`), emails hashed, no message text, no tokens; `authorization`, `cookie`, `set-cookie`, `password`, `code`, `refreshToken` redacted by pino paths |
| Images | EXIF/GPS stripped and re-encoded by `sharp` (removes location data and polyglot payloads) |
| DPDP Act | consent records with versions, purpose-limited retention table, data export and erasure endpoints, grievance contact, breach-notification runbook, children's data rules (§4.6) |

### 7.3 Application security controls (OWASP API Top 10)

| Risk | Control in this design |
| --- | --- |
| API1 Broken object-level authorisation | every read/write of a resource goes through `<domain>.policy.ts`; e2e tests per endpoint assert another member's id returns `404` (not `403`, to avoid enumeration); UUIDv7 ids |
| API2 Broken authentication | existing core + OTP limits + MFA for staff + session cache invalidation + refresh reuse detection |
| API3 Object property level authorisation | zod DTOs with `.strict()` on input (no mass assignment of `status`, `role`, `balance`); explicit response DTOs; private fields (contact data, KYC) never serialised for other members |
| API4 Unrestricted resource consumption | rate limits (§5.5), pagination caps, body limit, upload size/duration caps checked on complete, query timeouts |
| API5 Broken function-level authorisation | admin routes under `/api/v1/admin` with class-level `@Roles`; a test enumerates all routes and fails if an admin route lacks a role decorator or a mutating route lacks a rate-limit policy |
| API6 Sensitive business flows | OTP pumping limits, unlock/refund invariants in the DB, report spam limits, duplicate-application constraint, idempotency keys on money routes |
| API7 SSRF | the server never fetches user-supplied URLs; post links are parsed and validated against an allow-list of platform hosts, not fetched |
| API8 Security misconfiguration | env validation fails fast (existing), CSP/HSTS/frame-deny (existing), stack traces off in production (existing), CORS allow-list (existing) |
| API9 Improper inventory | OpenAPI generated per build, `oasdiff` breaking-change check in CI, staging and production only |
| API10 Unsafe consumption of APIs | provider responses validated with zod, 5 s timeouts, webhook signatures verified on the raw body, replay-safe by event id |

**CSRF and origin policy (revised):** browser requests that carry the refresh cookie (`/auth/refresh`, `/auth/sign-out`) must have a trusted `Origin`; Bearer-token requests and mobile requests (no cookies) are not CSRF-exposed and skip the check. The BFF authenticates itself to the API with an HMAC header, and the API trusts BFF-forwarded client IPs only when that header verifies.

**Uploads:** presigned URLs are bound to the exact object key, content type and expiry (10 min); B2's S3 API cannot enforce size on a presigned PUT, so `complete` does a `HEAD`, rejects oversize objects (deleted, `FAILED`), and the worker checks magic bytes and media metadata. Media is served from `media.truecasting.in` (no cookies on that host) with `Content-Type` fixed and `X-Content-Type-Options: nosniff`.

**Secrets:** production secrets in `/opt/tc/.env.production` (root-owned, `0600`) or SOPS-encrypted in the infra repo; JWT signing supports `kid` with a current and previous secret for rotation; provider keys scoped to least privilege (B2 keys per bucket; Razorpay webhook secret distinct from API secret).

**Supply chain:** lockfiles committed, `npm ci`, Renovate/Dependabot, `osv-scanner` in CI, Trivy image scan blocks on critical CVEs, base images pinned by digest.

**Before launch:** external penetration test of API + admin panel + mobile app, threat-model review of chat masking and minors, and a DPDP compliance review.

### 7.4 Logging

- Replace the custom logger with **pino** (`nestjs-pino`, Fastify's native logger) in JSON to stdout; keep the existing `Logger` facade signature so call sites do not change.
- Per request: `reqId`, `route` (template, not raw URL), `method`, `status`, `latencyMs`, `memberId`, `accountType`, `clientKind`, `appVersion`, `ip` (real client IP).
- Request id: generated in Fastify `genReqId` (accepts an incoming `X-Request-Id` only if it matches `^[A-Za-z0-9-]{8,64}$`), stored in AsyncLocalStorage from `onRequest` so guards, services, Prisma logs and outbound provider calls share it; jobs carry `requestId` in their data so a notification can be traced back to the request that caused it.
- Docker `json-file` driver with `max-size: 50m`, `max-file: 5`; Grafana Alloy tails and ships to Grafana Cloud Loki (or Better Stack) with 14–30 days retention.
- **Audit logs are not log lines:** admin and security events go to the `audit_logs` table (queryable, tamper-resistant), plus a log line for correlation.

### 7.5 Monitoring and alerting

| Signal | Source |
| --- | --- |
| HTTP rate, errors, latency histograms per route | `prom-client` in each process, `/metrics` on the internal network |
| Event-loop lag, heap, GC, active handles | `prom-client` default metrics |
| DB pool in-use/waiting, query duration | pg pool hooks + Prisma metrics |
| Sockets connected, messages/s, masking hits, moderation flags | custom counters |
| Queue waiting/active/failed/delayed, job duration | BullMQ metrics exporter in the worker |
| Business: OTP sent/verified ratio, SMS spend estimate, unlocks, refunds, purchases, webhook failures, verification queue age | custom counters/gauges |
| Host, Postgres, Redis | `node_exporter`, `postgres_exporter`, `redis_exporter` via Alloy |
| Exceptions | **Sentry** for API, worker, Next.js and React Native (release = git SHA; PII scrubbing on) |
| Uptime | external checks (Better Stack or UptimeRobot) on `https://api.truecasting.in/readyz`, a WebSocket handshake check, and the website |

**SLOs:** monthly availability 99.5% (single host); API p95 < 300 ms reads / < 600 ms writes; chat delivery p95 < 500 ms; OTP SMS delivered p95 < 15 s; 72-hour refunds executed within 20 minutes of the deadline; company verification reviewed within 24 h (operational SLO).

| Alert | Condition | Severity |
| --- | --- | --- |
| API down | external `/readyz` fails 2 checks in a row | page |
| Error rate | 5xx > 2% for 5 min | page |
| Latency | p95 > 800 ms for 10 min | warn |
| DB pool saturation | waiting > 0 for 5 min | warn |
| Queue backlog / failures | `notify` waiting > 5,000 or failed > 50 in 15 min; `billing` any failure | warn / page |
| Refund sweeper | pending refunds overdue > 30 min | page |
| OTP anomaly | sends per hour > 3× trailing average, or verify ratio < 30% | page (SMS pumping) |
| Payments | webhook signature failures, reconciliation mismatch | page |
| Disk | > 75% (warn), > 85% (page) | |
| Backups | no successful base backup in 8 days, WAL archive lag > 10 min, nightly dump missing | page |
| Certificates | origin cert expiring < 21 days | warn |
| Verification SLA | company verification older than 20 h | warn (to admin team) |

Alerts route to a Slack/Telegram channel; pages go to the on-call phone.

### 7.6 Error handling

| Layer | Approach |
| --- | --- |
| HTTP | keep `AllExceptionsFilter` and the envelope. Add typed domain errors (`DomainError(code, status, details)`) with a stable code catalogue, e.g. `INSUFFICIENT_CREDITS` (402), `KYC_REQUIRED` (409), `ALREADY_APPLIED` (409), `COMPANY_NOT_VERIFIED` (403), `GUARDIAN_CONSENT_REQUIRED` (403), `CHAT_NOT_STARTED` (403), `INVALID_TRANSITION` (409), `VERSION_CONFLICT` (409), `IDEMPOTENCY_MISMATCH` (409), `DISCLOSURE_REQUIRED` (422), `ACCOUNT_SUSPENDED` (403), `MAINTENANCE` (503) |
| Prisma | map `P2002` per constraint name to a domain code (not the generic `DUPLICATE_KEY`); retry `P2034` (serialization failure / deadlock) up to 3 times inside the transaction helper; `P2024` (pool timeout) → 503 + alert |
| Providers | 5 s timeout, retries with jitter only for idempotent calls, a simple circuit breaker per provider; graceful degradation: WhatsApp down → push only; KYC provider down → submission stays `PENDING` and is queued; SMS provider down → optional failover provider |
| Socket.io | errors returned in the ack (`{ ok: false, error: { code } }`), never thrown to the client as raw errors |
| Worker | retries with backoff per queue, failed set with alerting, idempotent handlers, poison messages parked after max attempts |
| Process | `unhandledRejection` / `uncaughtException` → log + Sentry + exit (Docker restarts it); never keep running in an unknown state |
| Shutdown | `SIGTERM` → stop accepting connections, drain HTTP (Fastify close), emit `server.restart` so sockets reconnect to the other api instance, BullMQ `worker.close()` waits for active jobs (≤ 25 s), disconnect Prisma/Redis; `stop_grace_period: 30s` |
| Health | `/livez` (process only), `/readyz` (Postgres, redis-cache and redis-queue ping within 1 s), worker `/health` on the internal port |

---

## 8. Deployment, backups and rollback

### 8.1 Environments

| Environment | Where | Data | Integrations |
| --- | --- | --- | --- |
| Local | developer machine, `docker compose up` (existing file, plus Redis and worker) | seeds | stubs (OTP printed in logs in non-production only) |
| Staging | small separate VPS (Hostinger KVM 1 or 2); Vercel Preview deployments point to it | synthetic + anonymised copies only | provider sandboxes (Razorpay test mode, MSG91 test route, Meta test numbers) |
| Production | Hostinger KVM 2 + Vercel Production | real | live providers |

Staging on the same VPS as production is avoided: a runaway test can starve production of its 2 vCPUs.

### 8.2 Production topology (Docker Compose)

```yaml
# /opt/tc/docker-compose.prod.yml (abridged)
x-app: &app
  image: ghcr.io/<org>/true-casting-api@${API_DIGEST}
  env_file: /opt/tc/.env.production
  read_only: true
  tmpfs: [/tmp]
  security_opt: ["no-new-privileges:true"]
  cap_drop: [ALL]
  networks: [internal]
  logging: { driver: json-file, options: { max-size: "50m", max-file: "5" } }
  stop_grace_period: 30s

services:
  nginx:
    image: nginx:1.27
    ports: ["80:80", "443:443"]          # the only published ports
    volumes: ["./nginx:/etc/nginx:ro", "./certs:/etc/ssl/cf:ro"]
    networks: [internal]
  api-1: { <<: *app, command: ["node", "dist/main.js"], mem_limit: 768m, environment: { INSTANCE: "api-1" } }
  api-2: { <<: *app, command: ["node", "dist/main.js"], mem_limit: 768m, environment: { INSTANCE: "api-2" } }
  worker: { <<: *app, command: ["node", "dist/worker.js"], mem_limit: 1g }
  migrate: { <<: *app, command: ["npx", "prisma", "migrate", "deploy"], profiles: ["migrate"], restart: "no" }
  postgres:
    image: postgres:16                   # Debian image (ICU/glibc), not alpine
    volumes: ["pgdata:/var/lib/postgresql/data", "./postgres/postgresql.conf:/etc/postgresql/postgresql.conf:ro"]
    command: ["postgres", "-c", "config_file=/etc/postgresql/postgresql.conf"]
    mem_limit: 3g
    networks: [internal]
  redis-queue: { image: redis:7, command: ["redis-server", "/usr/local/etc/redis/queue.conf"], volumes: ["redisq:/data", "./redis:/usr/local/etc/redis:ro"], mem_limit: 450m, networks: [internal] }
  redis-cache: { image: redis:7, command: ["redis-server", "/usr/local/etc/redis/cache.conf"], volumes: ["./redis:/usr/local/etc/redis:ro"], mem_limit: 450m, networks: [internal] }
  alloy: { image: grafana/alloy, mem_limit: 150m, networks: [internal] }

networks: { internal: {} }
volumes: { pgdata: {}, redisq: {} }
```

Nginx essentials:

```nginx
# real client IP from Cloudflare only
set_real_ip_from 173.245.48.0/20;  # … full Cloudflare list, generated
real_ip_header CF-Connecting-IP;

upstream tc_api {
  server api-1:5003 max_fails=2 fail_timeout=5s;
  server api-2:5003 max_fails=2 fail_timeout=5s;
  keepalive 64;
}

limit_req_zone $binary_remote_addr zone=perip:10m rate=30r/s;

server {
  listen 443 ssl;
  http2 on;
  server_name api.truecasting.in;
  ssl_certificate     /etc/ssl/cf/origin.pem;
  ssl_certificate_key /etc/ssl/cf/origin.key;
  ssl_client_certificate /etc/ssl/cf/authenticated_origin_pull_ca.pem;
  ssl_verify_client on;                 # Cloudflare Authenticated Origin Pulls
  client_max_body_size 1m;              # media never comes through here

  location /socket.io/ {
    proxy_pass http://tc_api;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_read_timeout 120s;
  }
  location /metrics { return 404; }
  location / {
    limit_req zone=perip burst=60 nodelay;
    proxy_pass http://tc_api;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_set_header X-Forwarded-For $remote_addr;   # already the real IP
    proxy_set_header X-Forwarded-Proto https;
    proxy_set_header X-Request-Id $http_cf_ray;
  }
}
```

The API's Fastify `trustProxy` is set to the internal Docker network CIDR, so `req.ip` is the real client IP for mobile clients; for web traffic the API uses the BFF's signed client-IP header.

### 8.3 CI/CD (GitHub Actions)

```mermaid
flowchart LR
  PR[Pull request] --> CHK[Biome · tsc · unit tests<br/>e2e with Postgres 16 + Redis services<br/>migrations from zero + prisma migrate diff<br/>OpenAPI diff · osv-scanner]
  CHK --> MERGE[Merge to main]
  MERGE --> IMG["Build image, prod deps only<br/>Trivy scan, push to GHCR by SHA"]
  IMG --> STG[Deploy to staging<br/>migrate → rolling restart → smoke tests]
  STG --> GATE{Manual approval}
  GATE --> PROD[Deploy same digest to production]
  PROD --> SMOKE[Smoke tests + 15 min watch<br/>auto-rollback on failed readiness]
```

**Production deploy script (`/opt/tc/deploy.sh <digest>`):**

1. `docker pull` the new image by digest; record the current digest as `PREVIOUS`.
2. Run `migrate` (expand-only migrations; aborts on lock timeout).
3. Restart `api-1` with the new digest; wait until `/readyz` returns 200 three times (max 90 s), else roll back and stop.
4. Repeat for `api-2`; then restart `worker` (graceful: active jobs finish, delayed jobs persist in Redis).
5. Run smoke tests (health, OTP stub path on a test number list in staging only, catalog, authenticated `/me` with a synthetic account).
6. Write the release (digest, git SHA, time, migrations applied) to `/opt/tc/releases.log` and post to the ops channel.

Nginx's passive health checks plus Socket.io client auto-reconnect make each restart invisible to users (in-flight requests to the restarting instance finish during the 30 s grace period).

**Web (Vercel):** preview deployment per PR pointing to the staging API; production deploys on `main`; region `bom1`; `BFF_SHARED_SECRET` and `BACKEND_URL` as encrypted env vars. Because API changes are additive and versioned, web and API deploy independently.

**Mobile:** release through staged rollout; the API's `app-config.min_version` forces an update only when a breaking change is unavoidable.

### 8.4 Backups

| What | How | Frequency | Retention | Restore target |
| --- | --- | --- | --- | --- |
| PostgreSQL (physical + WAL) | **pgBackRest** (or WAL-G) to a dedicated B2 bucket, encrypted | full weekly, differential daily, WAL continuously (`archive_timeout=60s`) | 4 weekly fulls + 30 days WAL | point-in-time recovery, **RPO ≤ 5 min** |
| PostgreSQL (logical) | `pg_dump -Fc`, encrypted with `age`, to a separate B2 bucket with **Object Lock** (30 days, compliance mode) | daily (the PRD's "daily database backups") | 30 daily, 12 monthly | full restore on any Postgres 16 host; table-level recovery |
| redis-queue | AOF on volume + daily RDB copy to B2 | daily | 7 days | queues; outbox + sweepers recreate critical jobs anyway |
| Media (B2) | bucket versioning / lifecycle keeps deleted versions | continuous | 30 days for deleted versions | accidental deletion |
| Configuration | compose, Nginx, Postgres/Redis configs, deploy scripts in the infra git repo; secrets in a password manager / SOPS | each change | git history | rebuild host |
| Whole VPS | Hostinger snapshots (convenience only, not the primary backup) | weekly | per plan | quick rollback of OS-level mistakes |

**Restore drills:** monthly automated restore of the latest backup to staging (PITR to "now minus 1 hour"), followed by checks (migration table matches, row counts within expected range, sample queries). The measured time is the real RTO; target **≤ 2 hours** for full host loss.

**Disaster recovery (VPS lost):** provision a new VPS with the bootstrap script (`infra/provision.sh`: Docker, UFW, users, Alloy), restore pgBackRest to the latest WAL, pull the last image digest, start the stack, point the Cloudflare origin record at the new IP (proxied, so the change is effective in seconds), run smoke tests.

### 8.5 Rollback

| Situation | Action | Time |
| --- | --- | --- |
| Bad API release, schema unaffected | `deploy.sh <PREVIOUS_DIGEST>` (last 5 images kept on the host) | < 3 min |
| Bad API release with a new migration | roll back the app only; expand-only migrations keep the old version compatible; fix forward with a new migration (existing runbook: never roll the schema back) | < 3 min + fix |
| Feature misbehaving (WhatsApp spam, featured pricing, refunds) | kill switch in `app_config.feature_flags` / env, takes effect within 60 s (cache TTL) | 1 min |
| Data corruption by a bug | PITR restore to a **separate** instance at a timestamp before the incident; copy back the affected rows with a reviewed script; never overwrite production wholesale | hours |
| Bad web release | Vercel instant rollback to the previous deployment | < 1 min |
| Bad mobile release | cannot be pulled back from devices: server flags + `min_version`, then hot-fix release | hours–days |
| Payments incident | flag `billing.purchases_enabled=false` (catalog shows "temporarily unavailable"); webhooks still processed | 1 min |

### 8.6 Launch checklist (backend)

- [ ] DLT entity, header and OTP template approved; WhatsApp Business verified and templates approved in en/te/hi.
- [ ] Razorpay (or Cashfree) live keys, webhook secret, GSTIN and invoice format approved by the client's CA.
- [ ] Meta app review for Instagram/Facebook permissions submitted early (weeks of lead time).
- [ ] Load tests (§6.5) passed on staging; slow-query review done.
- [ ] Restore drill passed and RTO measured.
- [ ] Pen test findings fixed; DPDP and KYC data-retention review signed off.
- [ ] Alerts tested end to end (fire a synthetic alert per category).
- [ ] Staff accounts created via invite with MFA enforced; public email sign-up disabled.

---

## 9. Delivery plan

Ordered so each step unblocks the next; aligned with `PROJECT_SPEC.md` §9.

| Step | Scope | Exit criteria |
| --- | --- | --- |
| **0. Foundations** | git + CI; `core/` layer (PrismaService, Redis, cache, BullMQ, outbox, storage, crypto, pino, Sentry, metrics); `worker.ts`; OpenAPI generation; staging environment | mobile can call mutating routes in a production-mode build; e2e suite green with Postgres + Redis; staging deploy pipeline works |
| **2a. Identity and profiles** | member migration, OTP (provider stub + MSG91 adapter), mobile refresh transport, admin MFA, account status, onboarding, catalog, talent profile (both tabs), company profile + work email, media uploads (B2 multipart), company verification submission + admin review, guardian flow (manual review) | a talent and a company can sign up on the app and complete onboarding; admin approves a company |
| **2b. Marketplace** | listings (both types, roles, disclosures, featured flag), admin listing approval, feeds and ranking, applications, negotiation, audition video, talent search + shortlists, in-app + push notifications, match fan-out | full apply → shortlist → select path works with notifications |
| **2c. Chat and money** | Socket.io gateway, masking, moderation job, agreed terms, unlock, 72-hour refund, wallet/ledger, packs/plans/orders (Razorpay test mode), webhooks, GST invoices | concurrency tests for unlock/refund pass; payment webhook replay is idempotent |
| **2d. Admin and safety** | reports, blocks, moderation actions, users, payments, pricing, banners, analytics rollups, team invites, audit log viewer, Bull Board | every admin action audited; Support role cannot reach Admin-only routes (route-enumeration test) |
| **2e. Integrations and launch** | WhatsApp, KYC provider, social APIs, i18n templates, account deletion/export, load tests, pen test, restore drill, launch checklist | §8.6 complete |

---

## 10. Decisions needed from the client

Defaults in brackets are what this design assumes until told otherwise.

1. **Billing channel for in-app credit purchases** (R1) [web purchase + balance in app, pending legal view].
2. **OTP provider** [MSG91 with DLT; Firebase adapter available].
3. **Payment gateway** [Razorpay].
4. **KYC provider** [any of Digio / Signzy / IDfy; interface ready].
5. **WhatsApp provider** [Meta Cloud API or a BSP].
6. **Media provider** [Backblaze B2 + Cloudflare; Mux/Stream later].
7. **Hosting** [Hostinger KVM 2 for API, Vercel for web, separate small staging VPS].
8. **"Continue with Google"** [not in v1; phone OTP only].
9. **Booking definition for unmasking contacts** [application `SELECTED`; earlier messages stay masked].
10. **72-hour refund start** [from unlock; "reply" = talent's first message].
11. **Unverified companies spending credits** [allowed for Brand Collab listings].
12. **Minors applying** [child roles only; guardian notice acknowledged].
13. **Talent withdrawing an application** [allowed before `SELECTED`].
14. **Offensive language with HIGH severity** [delivered and flagged, not held].
15. **Listing auto-close at apply deadline** [stop accepting applications; company closes].
16. **Credit expiry for plan credits** [no expiry].
17. **Free-mail work emails** (gmail etc.) for companies [allowed, flagged to admin].
18. **Profile media visibility** [adult profile media via CDN with unguessable URLs; minors and KYC private].
19. **Audition limits** [≤ 2 min, ≤ 100 MB, 720p after client compression].
20. **Data retention periods** for KYC images, chat history and invoices [KYC images 30 days after decision; chat 2 years; invoices and ledger ≥ 8 years, to confirm with the client's CA].
