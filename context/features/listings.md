---
last_updated: 2026-12-09
status: stable
---
## Purpose
Company-created opportunities of two types: **COLLAB** (influencer brand collaboration; compensation PAID/BARTER/AFFILIATE/REIMBURSEMENT) and **CASTING** (film/OTT/ad roles; compensation PAID/UNPAID, one or more roles with age/gender/child flags). Includes admin review, public share pages and featured placement.

## User Flow
1. Company opens the Create Campaign drawer (`CreateCampaignDrawer`), which validates mandatory fields inline per step (using `usePatchListingById` / `useSubmitListingById` so the newly created draft ID is patched immediately on the first click) and creates the draft (`POST /listings` + `PATCH /listings/:id`, `PUT /listings/:id/roles` for casting roles) only when Step 2 saves (`applyBy` formatted `YYYY-MM-DD`, past dates rejected). Editable only in `DRAFT` or `REJECTED`; unused `DRAFT` listings with no applications can be deleted (`DELETE /listings/:id`).
2. Optional preview (`GET /listings/:id/preview`). Submit (`POST /listings/:id/submit`) validates completeness (`LISTING_INCOMPLETE` with per-field problems: title ≥ 5 chars, description ≥ 20, categories, languages, city or remote, `applyBy` in the future, platforms and deliverables for collabs, compensation fields, roles for casting, scene-disclosure confirmation, audition instructions when an audition is required, child-role age rules) → `UNDER_REVIEW`.
3. Staff approve (→ `LIVE`, slug finalized, share page `/l/<slug>` live) or reject with reason (→ `REJECTED`, editable again); staff can remove (`REMOVED`).
4. Company can close (`LIVE → CLOSED`) or complete (`LIVE|CLOSED → COMPLETED`). `listings.autoclose` stops accepting after `applyBy`.
5. Featured placement: company buys/uses a plan perk via `POST /listings/:id/feature` ([credits-and-billing](credits-and-billing.md)); admin can also feature. `featured.expire` clears expired placements.
6. Talents discover listings through [feed-and-search](feed-and-search.md); the public page `GET /public/listings/:slug` serves shares/OG images.

## API Endpoints Touched
`POST /listings`, `GET /listings/mine`, `DELETE /listings/:id`, `PATCH /listings/:id`, `PUT /listings/:id/roles`, `GET /listings/:id/preview`, `POST /listings/:id/{submit,close,complete,feature}`, `GET /public/listings/:slug`, `GET /listings/:id`, admin: `GET /admin/listings[/:id]`, `POST /admin/listings/:id/{approve,reject,remove,feature}`.

## DB Models/Tables Touched
`Listing`, `ListingRole`, `ListingMedia`, `Application` (counts), `MediaAsset` (LISTING_REF), `Order` (FEATURED_LISTING), `Subscription.featuredRemaining`, `DisclosureText`, `AuditLog`, `Notification`.

## Plan/Tier Gating Logic (if applicable)
- Submitting any listing and creating a CASTING draft require a VERIFIED company (`COMPANY_NOT_VERIFIED`); unverified companies may draft collabs.
- Approval gating: members not yet approved cannot publish (see [accounts-and-onboarding](accounts-and-onboarding.md)).
- Featured placement: paid per day (`pricing_settings.featured_price_paise_per_day`, max `max_featured_days`) or from a plan's `featuredListingsPerPeriod`; gated by env flag `FEATURE_FEATURED_LISTINGS`.
- COLLAB: `adDisclosureRequired` (ASCI #ad text accepted by applicants). CASTING: scene/content disclosure and child-role guardian notice.

## Related File Paths
- API: `nestjs-backend/src/modules/listings/` (`listings.controller.ts`, `listings.service.ts`, `listings.rules.ts`, `listings-feed.service.ts`, `listings.processor.ts`, `dto/`), `src/modules/feed/feed.controller.ts` (detail), `src/modules/billing/billing.controller.ts` (feature).
- Web: `components/company/{listing-editor,create-campaign-drawer,campaign-detail-drawer,campaign-card,feature-listing-dialog}.tsx`, `components/shared/listing-view.tsx`, `app/(app)/(company)/company/listings/**`, `app/(app)/(admin)/admin/listings/**`, `app/(landing)/l/[slug]/`, `lib/api/listings.ts`.
- Mobile: `my-expo-app/app/company/listing/`, `app/listing/[id].tsx`, `app/l/[slug].tsx`, `src/features/listings/`, `src/features/company/RoleSheet.tsx`.
- Tests: `nestjs-backend/test/marketplace.e2e.test.ts`, `src/modules/domain-rules.test.ts`.

## Known Issues / Edge Cases
- Status transitions are conditional updates; illegal ones return `INVALID_TRANSITION` (409): submit from DRAFT|REJECTED, approve/reject from UNDER_REVIEW, remove from LIVE|CLOSED|UNDER_REVIEW, close from LIVE, complete from LIVE|CLOSED.
- Child roles: `isChildRole` requires `ageMax < 18`; non-child roles require `ageMin ≥ 18`.
- Draft slugs are temporary (`draft-…`); only live listings have stable public slugs.
- `sitemap.ts` has no live-listing entries (no public listing index endpoint).
- Listing payload cached in Redis (`listingCacheKey`); invalidate on every mutation.

## Figma gap implementation

Revising a live post takes it offline for approval while preserving listing and role IDs, applicants, and threads. Casting calls carry a project type. Brand collabs can specify a follower maximum and company disclosure text. The company can choose free placement, featuring, or a boost. A public listing's view days are counted once per viewing talent per IST day. `GET /listings/mine` accepts `type` (`COLLAB` or `CASTING`) and returns `newApplicantsCount`: applications still `APPLIED` that the company has not opened (`reviewed_at IS NULL`). Mobile My listings uses both for the Brand collabs / Casting calls tabs and the "N new" tag (Figma `my-brand-collabs`, `my-casting-calls`).

The public share index at `GET /public/listings/index/shares` exposes slug, title, type and modification date for LIVE listings only. It supports pagination by slug and feeds the website sitemap and related-share links.
