---
last_updated: 2026-12-20
status: stable
---
## Purpose
Discovery on both sides: a ranked, filterable feed of live Brand Collabs and Casting Calls for talent; listing detail; and, for companies, talent search with filters plus named shortlists.

## User Flow
- **Talent feed:** Home tab shows Collabs and Casting feeds (`/feed/collabs`, `/feed/casting`) with search text and filters (pay type, city, language, category/role, age, gender, platform). Keyset (cursor) pagination. Tapping a card opens listing detail (`GET /listings/:id`), which includes the company's verified badge, disclosures and a `myApplication` flag; apply flow in [applications-and-negotiation](applications-and-negotiation.md).
- **Ranking:** per-viewer score = featured boost + overlap bonuses (category +30, city +20, language +15, niche +10) minus recency decay; minors get featured − recency only. The ranked id list is cached in Redis per viewer + filter hash (`FEED_TTL_SECONDS`) and capped at `MAX_RANKED`. Blocked relationships are excluded.
- **Company talent search:** `GET /talent-search` excludes incomplete profiles without `display_name` or any `category_codes`, and filters by categories, city, languages, gender, age, height, body type, screen age, platform, followers range, niche, rate range, KYC-verified, and text query `q` (which also matches `niche` labels/codes via `CatalogService.findByLabel` alongside categories, cities, handles, names, and skills). Talent detail: `GET /talent/:id`.
- **Shortlists:** companies create named shortlists, add/remove talent with a note, optionally tied to a listing (`AddToShortlist` dialog).
- Banners (`/banners`, placement HOME/FEED) appear in feeds ([catalog-and-config](catalog-and-config.md)).

## API Endpoints Touched
`GET /feed/all`, `GET /feed/collabs`, `GET /feed/casting` (`?sort=match|recent`), `GET /feed/summary`, `GET /feed/saved`, `PUT|DELETE /feed/saved/:listingId`, `GET /listings/:id`, `GET /talent-search`, `GET /talent/:id`, `GET|POST /shortlists`, `GET|PATCH|DELETE /shortlists/:id`, `PUT|DELETE /shortlists/:id/items/:talentId`, `GET /banners`.

## DB Models/Tables Touched
`Listing`, `ListingRole`, `CompanyProfile`, `TalentProfile`, `TalentCreatorDetails`, `TalentCastingDetails`, `SocialAccount`, `Shortlist`, `ShortlistItem`, `Block`, `Application` (viewer's own), catalogs. Relies on partial/GIN indexes on live listings and trigram + relevance indexes on talent (migrations `members_search_trgm`, `talent_search_relevance_idx`).

## Plan/Tier Gating Logic (if applicable)
Talent feeds are `@AccountType("TALENT")`; search and shortlists are `@AccountType("COMPANY")`. Viewing profiles is free (no credits); contact data is never in payloads. Featured listings rank higher. A minor's profile is visible in search only to verified companies.

## Related File Paths
- API: `nestjs-backend/src/modules/feed/{feed.controller,feed.service}.ts`, `src/modules/listings/listings-feed.service.ts`, `src/modules/talent/talent-search.service.ts`, `src/modules/talent-search/` (`talent-search.controller.ts`, `shortlists.service.ts`).
- Web: `src/app/(app)/(talent)/home/page.tsx`, `src/app/(app)/(talent)/home/opportunities/page.tsx`, `src/app/(app)/(talent)/home/listing/[id]/page.tsx`, `src/components/talent/{opportunity-feed,opportunity-card,opportunity-drawer}.tsx`, `src/app/(app)/(company)/company/{talent,shortlists}/**`, `src/components/company/{add-to-shortlist,talent-profile-view,talent-profile-drawer}.tsx`, `src/components/common/listing-view.tsx`, `src/lib/api/{listings,talent,company}.ts`.
- Mobile: `my-expo-app/app/(talent)/home.tsx`, `src/app/company/(tabs)/talent.tsx`, `src/app/company/talent/[id].tsx`, `src/app/company/shortlists/`, `src/features/feed/FilterSheet.tsx`, `src/features/company/ShortlistSheet.tsx`.
- Tests: `nestjs-backend/test/marketplace.e2e.test.ts`.

## Known Issues / Edge Cases
- Feed results lag mutations by the cache TTL.
- Telugu/Hindi search relies on trigram matching, not full-text stemming.
- No public listing index, so `src/app/sitemap.ts` has no listing URLs.
- Shortlist names are unique per company.

## Figma gap implementation

Feed responses include a capped total and a rule-based match score where eligible. Company search spans talent, posts, and applications. Talent filters include engagement, travel, verified stats, and overlapping screen age. A block involving any active teammate hides the workspace to the talent and vice versa. Compare-shortlist uses visible profile details and contact links remain gated.
