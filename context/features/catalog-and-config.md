---
last_updated: 2026-12-20
status: stable
---
## Purpose
Admin-managed reference data and runtime configuration shared by all clients: localized catalogs, ad/scene/guardian disclosure texts, rate benchmarks for rate suggestions, pricing settings, feature flags/app config, and promotional banners.

## User Flow
- Clients load `GET /public/catalog` (cached publicly, 5 min client / 1 h edge) for categories, interests, niches, languages, cities, scene-comfort options, body types and disclosure texts, and `GET /public/app-config` (30 s / 60 s) for flags, upload policies, minimum app versions and maintenance state. Labels are `{en,te,hi}` and are rendered by the member's locale.
- Admin (`Admin` only) edits catalog rows (`/admin/catalog/:kind` for `categories|interests|niches|languages|cities|scene-comfort|body-types`, soft-deactivated via `active`), publishes new versions of disclosure texts (`/admin/disclosures`, versioned: applications record the accepted version), manages rate benchmarks (category × follower tier × city min/max paise), pricing settings and app config (feature flags).
- Banners: admin creates scheduled, audience- and locale-targeted banners (`/admin/banners`) for placements TALENT_HOME, COMPANY_HOME, COLLAB_FEED, CASTING_FEED, WEB_LANDING; clients fetch `GET /banners` (signed in) or `GET /public/banners`.
- Seed/reference data lives in `src/scripts/reference-data.ts` (with all 36 Indian states/UTs and their districts in `src/scripts/india-districts.ts`) and is applied by `db:seed:reference`; `CatalogAdminService.list` also auto-seeds reference tables idempotently if categories, cities, and languages are all empty.

## API Endpoints Touched
`GET /public/catalog`, `GET /public/app-config`, `GET /banners`, `GET /public/banners`, `GET|POST|PUT|DELETE /admin/catalog/:kind[/:id]`, `POST /admin/disclosures`, `GET|PUT|DELETE /admin/rate-benchmarks`, `GET|PUT /admin/pricing-settings`, `GET|PUT /admin/app-config`, `GET|POST|PUT|DELETE /admin/banners[/:id]`, `GET /talent/me/rate-suggestions`.

## DB Models/Tables Touched
`Category`, `Interest`, `Niche`, `Language`, `City`, `SceneComfortOption`, `BodyType`, `DisclosureText`, `RateBenchmark`, `PricingSetting`, `AppConfig`, `Banner`, `MediaAsset` (BANNER).

## Plan/Tier Gating Logic (if applicable)
Pricing settings drive credit economics (unlock cost, refund window, signup credits, featured price/day, GST bps, max featured days; see [credits-and-billing](credits-and-billing.md)). Feature flags (`phoneLogin`, `purchases`, `featuredListings`, `emailNotifications`, `maintenance`) come from env defaults overridden by `app_config.feature_flags` (in-process memo ~5 s, invalidated by pub/sub on change). `maintenance` returns 503 `MAINTENANCE` to non-staff members.

## Related File Paths
- API: `nestjs-backend/src/modules/catalog/` (`catalog.controller.ts`, `catalog.service.ts`, `catalog.admin.ts`, `pricing.service.ts`), `src/modules/content/content.controller.ts` (banners, contact form), `src/core/config/feature-flags.service.ts`, `src/scripts/reference-data.ts`, `src/scripts/india-districts.ts`, `src/core/i18n/`.
- Web: `src/services/catalog.ts`, `src/lib/india-districts.ts`, `src/lib/india-languages.ts`, `src/components/common/state-city-fields.tsx`, `src/app/(app)/(admin)/admin/pricing/`, `src/app/(app)/(admin)/admin/(settings)/components/labels-fields.tsx`, `src/config/features.ts` (web-only `NEXT_PUBLIC_FEATURE_*` flags: `marketingSite`, `companyWebAccess`, `publicRoadmap`).
- Mobile: `my-expo-app/src/api/` (catalog/app-config hooks), `src/app/(system)/{maintenance,force-update,unsupported}.tsx`.

## Known Issues / Edge Cases
- `PUT /admin/app-config` with `null` clears a setting (its row is deleted). `feature_flags` is replaced as a whole: send the stored overrides plus the change. Screens: `/admin/app-config`, `/admin/banners`, `/admin/catalog`, `/admin/offensive-terms`.
- Never delete catalog rows referenced by profiles/listings; set `active=false`.
- Codes are stable identifiers stored in arrays on profiles/listings; only labels change.
- `te`/`hi` labels fall back to `en` if missing.
- Frontend flags in `src/config/features.ts` are build-time inlined; keep them aligned with backend flags by hand.

## Figma gap implementation

Admin pricing includes applicant and direct outreach tiers, a threshold for direct outreach, fixed promotion products, plan features, and the monthly revenue target. Public auth config advertises Google availability separately from phone OTP.

## Two-factor flag and policy (auth-security plan)
`FEATURE_FLAG_NAMES` gained `memberMfa` (env `FEATURE_MEMBER_MFA`, default off): member enrolment in two-factor is hidden until the app version that understands a 2FA challenge is the minimum; an enrolled account is always challenged whatever the flag says. It is the only security value in `/public/app-config`. The staff policy `{ superAdminMfaRequired }` lives under its own `app_config` key `security_policy` and is only served by `GET /admin/security-policy` (Super Admin). The environment variable `STAFF_MFA_REQUIRED` is a floor the panel can tighten, never loosen.
