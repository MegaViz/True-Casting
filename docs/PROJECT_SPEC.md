# True Casting: Project Specification (Web + API)

> Status: **Phase 1 complete (setup and cleanup)** · Source PRD:
> `True_Casting_Project_Document_v1.0.pdf` (v1.0, 26 Nov 2026) · Last updated: 27 Nov 2026
>
> This document is the build reference for the web repository (Next.js website,
> company web access, Super Admin panel) and the API (`nestjs-backend/`). The
> Flutter mobile app is a separate codebase that consumes the same API.
> Approved Figma screens remain the reference for UI copy and fields; anything
> not in the PRD or the screens is confirmed before it is built.

---

## 1. Product in one paragraph

True Casting is one marketplace for **Brand Collabs** (influencer marketing)
and **Casting Calls** (film, OTT, ads), launching in Hyderabad and the Telugu
market in English, Telugu and Hindi. **Talent** (influencers, actors, models,
dancers, anchors, voice artists, directors, musicians, DOPs, editors, makeup
and crew; minors only through a guardian) join and apply for free.
**Companies** (D2C brands, agencies, production houses, OTT teams, casting
directors) post listings for free and spend **credits** to unlock chat with a
talent. **Admins** verify companies and talent, approve listings and moderate
chats and reports.

---

## 2. Confirmed decisions

| Area | Decision | Status |
| --- | --- | --- |
| Product name | True Casting | Confirmed |
| API | **NestJS 12 + Fastify** (`nestjs-backend/`) is the only API. Express and NestJS-Express variants are removed | Confirmed |
| Database | PostgreSQL 16 + Prisma 7 | Confirmed |
| Web | Next.js 16 (App Router, React 19), Tailwind 4, Radix primitives in `components/ui` | Confirmed |
| Transactional email | **Resend** (existing `src/integrations/email-resend`) | Confirmed |
| Object storage | **Backblaze B2** (S3-compatible API) for photos, showreels, audition videos, KYC and verification documents | Confirmed |
| Payments, KYC providers, SMS/OTP, WhatsApp, push, social stats, analytics | **Deferred.** Not integrated in Phase 1 or 2; each sits behind an interface with a no-op/dev stub until the client confirms a provider | On hold |
| Mobile app | Flutter, separate repository, same API | PRD |
| Web scope | Marketing website + Super Admin panel + company web access | Suggested, accepted |

### 2.1 Project identity (`config/project.ts`)

| Key | Value | Note |
| --- | --- | --- |
| `name` / `shortName` | True Casting | |
| `legalName` | True Casting | **Confirm** the registered legal entity |
| `tagline` | Brand collabs and casting calls in one place. | |
| `domain` / `url` | `truecasting.in` / `https://truecasting.in` | **Confirm** before launch |
| `supportEmail` | `support@truecasting.in` | follows domain |
| `emailFrom` | `True Casting <no-reply@truecasting.in>` | Resend domain must be verified |
| `slug` | `true-casting` | JWT issuer/audience defaults, service names |
| prefixes | `tc` (cookie, storage, cache, metrics) | |
| Colors | accent `#B4232A` / hover `#961C22`; dark accent `#F25C54` / hover `#F7837C`; theme `#B4232A` | "Marquee red"; replace with Figma values when supplied |

Brand values are read only from `project.*`; colors come from the CSS tokens
in `app/globals.css` (the accent tokens are overridden at runtime from
`project.colors`).

---

## 3. Roles and access

The auth `MemberRole` enum is reused as-is. The marketplace side is a separate
`accountType`, so the auth layer does not change.

| Auth role | Product meaning | May do |
| --- | --- | --- |
| `Admin` | **Super Admin** | Everything in the admin panel, including pricing, plans, payments, banners and the admin team |
| `Support` | **Trust & Safety Moderator** | Verifications, listing approvals, reports and flags, user warnings/suspensions. No pricing, payments or admin-team management |
| `Manager` | Not used in v1 | Reserved; no screens grant it access |
| `member` | Marketplace user | Behaviour decided by `accountType` |

| `accountType` (Phase 2, on the profile) | Who | Key rules |
| --- | --- | --- |
| `TALENT` | Influencers, actors, crew; minors via guardian | Free; one profile with Creator and Casting tabs; can reply in chat only after the company starts it |
| `COMPANY` | Brands, agencies, producers, casting directors | Free to post Brand Collabs; Casting Calls only once verified; credits to unlock chat |

User account status (Phase 2): `ACTIVE | SUSPENDED | BLOCKED`, stored next to
the existing `isActive` flag (`isActive=false` whenever the status is not
`ACTIVE`, so the per-request session check keeps enforcing it).

---

## 4. Authentication: changes planned for Phase 2

The kit's auth (Argon2id, refresh rotation with reuse detection, lockout,
rate limits, per-request session check, role checks) stays. The PRD needs
these additions, each a new, reviewed piece of work:

| # | Change | Approach |
| --- | --- | --- |
| A1 | Phone + OTP sign-up/sign-in for Talent and Company | New `otp` module next to `auth`; issues the **same** session payload. Email/password stays for admins. SMS provider deferred: dev stub logs codes in non-production only |
| A2 | Admin second factor (email + password + OTP) | Later; email OTP via Resend when enabled |
| A3 | Mobile clients | Refresh token returned in the body when the client sends `X-Client: mobile`; web keeps the HttpOnly cookie. Rotation and reuse detection unchanged |
| A4 | Account status | `status` enum next to `isActive` (see §3) |
| A5 | Minors | Guardian owns the account; child details live on the talent profile; consent tracked in KYC |
| A6 | Email verification | Not required for phone sign-ups; companies verify their **work email** by code |

---

## 5. Data model plan (Phase 2)

All product tables reference `Member.id`. Status enums follow PRD §5.

| Model | Relation | Purpose |
| --- | --- | --- |
| `TalentProfile` | 1:1 Member | Basic details, stage name, DOB, city, languages, categories, interests, rates, minor flag |
| `TalentCreatorDetails` / `SocialAccount` | 1:n TalentProfile | Niche, platform handles and stats (social APIs deferred, manual entry first) |
| `TalentCastingDetails` | 1:1 TalentProfile | Height, body type, screen age, scene comfort, day rate |
| `MediaAsset` | n:1 Member | Backblaze B2 object key, kind (photo, reel, showreel, audition, document), status |
| `GuardianConsent` | 1:1 TalentProfile | Guardian ID, relationship proof, consent status |
| `KycSubmission` | n:1 Member | Talent ID KYC (Pending → Approved/Rejected), reviewer, reason |
| `CompanyProfile` | 1:1 Member | Name, representative, work email, category, city, website, verified badge |
| `CompanyVerification` | n:1 CompanyProfile | GSTIN, documents, Not submitted → Under review → Verified/Rejected |
| `Listing` | n:1 CompanyProfile | `type` COLLAB or CASTING; Draft → Under review → Live → Closed/Completed or Rejected; disclosures; Free/Featured |
| `Application` | n:1 Listing, n:1 TalentProfile | Quote, pitch; Applied → Shortlisted → Selected or Declined; timeline |
| `ApplicationEvent` | n:1 Application | Status history |
| `Negotiation` | n:1 Application | Amount + reason; Pending → Accepted/Declined |
| `AuditionVideo` | 1:1 Application | Uploading → Uploaded (Failed → Retry) → Submitted → Viewed |
| `Shortlist` | Company × Talent | Talent search shortlists |
| `ChatThread` | Company × Talent × Listing | Unlocked by 1 credit; refund deadline (72 h) |
| `ChatMessage` | n:1 ChatThread | Text only; masked body; flag state |
| `AgreedTerms` | 1:1 ChatThread | Amount, deliverables, dates |
| `Wallet` / `CreditTransaction` | 1:1 / n:1 CompanyProfile | Balance and ledger (grant, spend, refund, purchase) |
| `CreditPack` / `Plan` | admin-managed | Pricing catalogue (payments deferred) |
| `Report` / `Block` / `ModerationAction` | various | Open → In review → Resolved; dismiss, warn, suspend, block, remove listing |
| `Notification` | n:1 Member | In-app feed (push/WhatsApp deferred) |
| `Banner` | admin-managed | Home/feed banners |

---

## 6. Marketing website (`app/(landing)`)

Public, server-rendered, SEO-ready (JSON-LD, sitemap, robots). Two audiences:
talent (who download the app) and companies (who post and hire).

| Route | Page | Content |
| --- | --- | --- |
| `/` | Home | Hero ("Get cast. Get collabs."), the problem today, features (Brand Collabs, Casting Calls, verified companies, safe chat, credits, three languages), how it works for talent and for companies, safety, FAQ preview, CTA |
| `/features` | Features | Feature grid, direct-answer block ("What is True Casting?"), feature FAQs, CTA |
| `/about` | About | Mission, who it is for, launch market, principles (free for talent, verified companies, safety first) |
| `/contact` | Contact | Support email, company enquiries, safety reports |
| `/faq` | FAQ | Talent, company, credits, safety and minors questions, with FAQPage schema |
| `/privacy`, `/terms`, `/cookies` | Legal | Template copy; **legal review required before launch** |

Removed in Phase 1 (kit demo pages): blog, careers, changelog, book-demo,
integrations, solutions, security, `/docs`, `/help`.

Rules on marketing copy: no fabricated testimonials, customer logos or usage
numbers until real ones exist. The PRD's business rules are the source for
claims (free for talent, 1 credit per chat, 72-hour refund, verified-only
casting calls, contact masking).

---

## 7. Super Admin panel (web, `app/(dashboard)/admin/*`, Phase 2)

Access: `Admin` (everything) and `Support` (moderation). Enforced on the API
with `@Roles(...)`; the UI uses `<ProtectedRoute requiredRole=...>` for
gating only.

| Section | Route | Roles | What it does |
| --- | --- | --- | --- |
| Dashboard | `/admin` | Admin, Support | "Needs attention" counts: pending verifications, listings under review, open reports, flagged chats; sign-ups and listings trend |
| Verifications | `/admin/verifications` | Admin, Support | Tabs: Companies (GSTIN + documents), Talent KYC, Minors/guardian consent. Approve, or reject with a reason; document preview via signed B2 URLs |
| Listings | `/admin/listings` | Admin, Support | Queue of Under review listings; approve, reject with reason, remove live listing; filters by type, city, company |
| Reports & flags | `/admin/reports` | Admin, Support | Auto-flagged chat messages (with context), user and listing reports, disputes; actions: dismiss, warn, suspend, block, remove listing; status Open → In review → Resolved |
| Users | `/admin/users` | Admin, Support (no role changes) | Search talent and companies; view profile; suspend, block, reactivate; Admin can change admin roles |
| Payments | `/admin/payments` | Admin | Credit ledger and purchase history (read-only until a gateway is confirmed); manual credit grant/refund with reason |
| Pricing & plans | `/admin/pricing` | Admin | Credit packs, subscription plans, featured-listing price, free sign-up credits |
| Banners | `/admin/banners` | Admin | Create, schedule and order feed banners (images on B2) |
| Analytics | `/admin/analytics` | Admin | Sign-ups by side, listings by status, applications, unlocks, refunds |
| Admin team | `/admin/team` | Admin | Invite/assign `Admin` or `Support`, deactivate |

Every admin action writes a `ModerationAction`/audit row (who, what, when,
reason). Rejections always require a reason, which is shown to the user.

### 7.1 Company web access (Phase 2)

Signed-in `COMPANY` members on the web: post opportunities (3-step form),
applicants per listing, talent search and shortlists, chat, credits wallet.
Same API and rules as the mobile company side.

---

## 8. API conventions for new modules

- One NestJS module per domain in `nestjs-backend/src/modules/<domain>/`
  (controller, service, zod DTOs).
- Global guards already apply: trusted origin → rate limit → JWT → roles.
  Every mutating route keeps `@RequireTrustedOrigin()`; every route has a
  `@RateLimit(...)` policy; restricted routes get `@Roles(...)`.
- Routes under `/api/v1/<domain>`; response envelope as in `docs/API.md`.
- Every contract change updates `docs/API.md`.
- Storage: `src/integrations/storage-b2/` exporting a `StorageTransport`
  (presigned upload/download URLs, delete). Media is never proxied through
  the API.
- Deferred providers (payments, KYC, SMS, WhatsApp, push, social stats) get an
  interface plus a development stub. Production refuses to boot only if a
  feature that needs one is switched on without its provider.

### 8.1 Environment additions (Phase 2)

```
B2_KEY_ID=            # Backblaze application key id
B2_APPLICATION_KEY=   # Backblaze application key
B2_BUCKET=            # private bucket for media and documents
B2_REGION=            # e.g. us-west-004
B2_ENDPOINT=          # https://s3.<region>.backblazeb2.com
```

---

## 9. Delivery phases

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Identity, naming, NestJS-only cleanup, docs, marketing site rewrite, removal of kit demo content, checks green | **Done** |
| 2a | Auth additions A1, A3, A4; profiles (talent, company); B2 storage | Next |
| 2b | Listings, applications, negotiation, audition video, talent search | |
| 2c | Chat (Socket.io, masking, offensive-language filter), credits and refunds | |
| 2d | Super Admin panel, reports and safety, notifications feed | |
| 2e | i18n (en/te/hi) for the web | |
| Later | Payments, KYC providers, SMS, WhatsApp, push, social stats, analytics, once confirmed | On hold |

---

## 10. Open confirmations

1. Legal entity name, production domain, and brand colors/logo from Figma.
2. Admin second factor (A2): timing.
3. "Continue with Google" (PRD §9): current assumption is phone OTP only.
4. Payment gateway, KYC provider, SMS/OTP provider, WhatsApp provider, analytics.
5. Hosting (deployment document).
6. Legal copy (privacy, terms, cookies) reviewed by counsel.

---

## 11. Phase 1 change log

| Area | Change |
| --- | --- |
| Identity | `config/project.ts` set to True Casting values; synced to `nestjs-backend/src/config/project.ts` |
| Packages | `true-casting-web` (root), `true-casting-api` (`nestjs-backend`) |
| Backend | NestJS + Fastify is the only API; leftover Express/NestJS-Express references removed from compose, Docker, env examples, scripts, Biome config and code comments; default API port 5003 |
| Docker | `docker-compose.yml`: postgres → migrate → api (`nestjs-backend`) → web |
| Docs | `AI_CONTEXT.md`, `AGENTS.md`, `CONTEXT.md`, `README.md`, `docs/API.md`, ADR 0001 updated for the single API; this spec added |
| Marketing | Home (hero, problem, features, journeys for talent and companies, safety, FAQ), features, about, contact and FAQ rewritten for True Casting; privacy, terms and cookie pages rewritten as templates (legal review pending); kit demo pages (blog, careers, changelog, book-demo, integrations, solutions, security, docs, help), demo testimonials and unused sections removed; sitemap, robots, SEO defaults, JSON-LD, manifest and `public/*.txt` updated |
| Brand assets | Star mark, wordmarks, app icons, favicon and Open Graph images replaced with True Casting placeholders (replace with Figma artwork); kit product screenshots and the kit owner's site-verification token removed |
| Navigation | Sidebar, 404 and error-page links point to FAQ, features and privacy instead of the removed docs and changelog |
| Not changed | Authentication behaviour, database schema, dashboard shell, LICENSE (kit copyright notice kept as the license requires) |

### 11.1 Known gaps carried into Phase 2

- The contact form posts to `/api/v1/contact`, which the API does not implement yet; the form shows "not available" until a contact endpoint (Resend) is added. The mailto support menu works.
- `public/*.txt` and `public/.well-known/security.txt` are static and repeat the domain; update them if the domain changes.
- `vercel.json` still targets the `iad1` region; pick a region (for example `bom1`) once hosting is confirmed.
