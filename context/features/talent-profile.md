---
last_updated: 2026-12-20
status: stable
---
## Purpose
One talent profile serves both Brand Collabs (creator) and Casting Calls (actor/crew): basic details, categories, interest badges, creator tab (niches, social accounts, reels, rate card), casting tab (physical details, scene comfort, photos, showreel) and rates.

## User Flow
Talent completes the onboarding steps ([accounts-and-onboarding](accounts-and-onboarding.md)) then edits the same sections from Profile (including optional `bio` on the Basic step, with inline error focus/scroll on failed validation; saving Basic also backfills empty `Member.firstName`/`lastName`). Social accounts can use manual entry or provider OAuth when enabled. Web onboarding (`src/app/(app)/(talent)/home/components/setup-steps.tsx`) also asks influencers for audience location (`creator.audienceNotes`), a shoot-day rate (`dayRatePaise`, optional when not casting), portfolio links (`POST /talent/me/links`, rates step, onboarding only) and a client-side "I consent to identity verification" tick before the self ID submit (not stored). Rates: the app shows a suggested range from admin-managed benchmarks (`rate-suggestions`); the talent sets the final rate. Photos/reels/showreel are uploaded via [media-uploads](media-uploads.md) then attached to a slot/position. `completeness` is recomputed on save. Companies see a profile view at `GET /talent/:id`. The API gates social handles and private links on an unlock. On `/home`, `TopMatchRing` renders only when `topMatchPercent` is present for active matches (never falling back to `completeness`).

## API Endpoints Touched
`GET /talent/me`; `GET /talent/me/stats` (7-day, previous 7-day, and total profile views); `PUT /talent/me/{basic,categories,interests,creator,casting,rates,availability}`; `PUT|DELETE /talent/me/social/:platform`; `PUT|DELETE /talent/me/media/:slot/:position`; `GET /talent/me/rate-suggestions`; `GET /talent/:id` (COMPANY, records profile view). See [api-routes.md](../api-routes.md).

## DB Models/Tables Touched
`TalentProfile`, `TalentCreatorDetails`, `SocialAccount`, `TalentCastingDetails`, `TalentMedia` (slots `CASTING_PHOTO|SAMPLE_REEL|SHOWREEL|PORTFOLIO`), `MediaAsset`, catalogs (`Category`, `Interest`, `Niche`, `Language`, `City`, `SceneComfortOption`, `BodyType`), `RateBenchmark`, `DisclosureText`.

## Plan/Tier Gating Logic (if applicable)
Talent is free; no plan gating. Profile `visibility` (VISIBLE, HIDDEN_PENDING_CONSENT for minors without approved guardian consent, HIDDEN_BY_ADMIN, HIDDEN_BY_USER) controls search/feed appearance. Applying requires KYC `APPROVED` (`KYC_NOT_APPROVED`), and selecting a talent for paid work re-checks it (`KYC_REQUIRED`) ([applications-and-negotiation](applications-and-negotiation.md)).

## Related File Paths
- API: `nestjs-backend/src/modules/talent/` (`talent.controller.ts`, `talent.service.ts`, `talent.policy.ts`, `talent.onboarding.ts`, `talent-search.service.ts`, `dto/`), `src/modules/catalog/catalog.service.ts`.
- Web: `src/app/(app)/(talent)/home/profile/page.tsx`, `src/app/(app)/(talent)/home/settings/profile/page.tsx`, `src/components/common/verified-tick.tsx`, `src/app/(app)/(talent)/home/profile/components/profile-hero.tsx`, `src/app/(app)/(talent)/home/profile/components/profile-sidebar.tsx`, `src/app/(app)/(talent)/home/profile/components/profile-tab-panels.tsx`, `src/app/(app)/(talent)/home/profile/components/profile-inline-editor.tsx`, `src/app/(app)/(talent)/home/components/setup-steps.tsx`, `src/components/common/profile-links.tsx`, `src/app/(app)/(talent)/home/profile/components/extra-social-adder.tsx`, `src/components/common/social-icon.tsx`, `src/app/(app)/(company)/company/components/talent-profile-view.tsx`, `src/app/(app)/(company)/company/components/talent-profile-drawer.tsx`, `src/app/(app)/(talent)/home/utils/talent-completeness.ts`, `src/lib/rate-card.ts`, `src/services/talent-me.ts`, `src/services/talent.ts`, `src/lib/social-links.ts`.
- Mobile: `my-expo-app/app/(talent)/profile.tsx`, `src/app/onboarding/talent/*`, `src/features/talent/TalentProfileView.tsx`, `src/features/onboarding/`, `src/api/talent.ts`.
- Tests: `nestjs-backend/test/profiles.e2e.test.ts`.

## Known Issues / Edge Cases
- Profile writes use optimistic `version`; stale writes conflict.
- Slot limits (`SLOT_LIMITS` in `talent.policy.ts`): CASTING_PHOTO 3, SAMPLE_REEL 2, SHOWREEL 1, PORTFOLIO 6.
- Company profile view (`src/app/(app)/(company)/company/components/talent-profile-view.tsx`): when the talent has no casting profile there is no Casting tab, so the Creator tab's Portfolio section also shows casting photos and showreel media (QA B_036).
- A minor's profile is visible in search only to verified companies (`talent.policy.ts`).
- Each platform uses manual entry when its OAuth credentials are absent.
- Minors' profiles stay hidden until guardian consent is approved; at 18 the adult-handover flow applies.

## Figma gap implementation

Talent can add portfolio and past-brand links, enter titles for sample reels, attach an uploaded or linked showreel, and control whether they are open to opportunities. OAuth connectors for Instagram, YouTube, and Facebook Pages expose verified stats when enabled. The API hides handles and private links from a company until the relevant paid unlock. The web and mobile rate forms share the canonical `FB_REEL` code and keep unrelated rate items.

## Public handles

Public profile URLs (`/@handle`, `/c/handle`), the handle editor and old-handle redirects are described in [public profiles](public-profiles.md).

## December 12 retest

Basic details and onboarding grids use `grid-cols-1` and `min-w-0` wrappers (`HandleEditor`, `Section`, `Field`, `SocialRow`, `CastingStep`) to prevent horizontal overflow at narrow mobile widths. `CreatorStep` flushes filled manual social rows automatically on `Continue` and `Save & finish later`; casting photos, showreel, and KYC uploads provide `Remove`/`Change` actions; mobile tap targets across onboarding/profile controls meet 44x44px minimums.
