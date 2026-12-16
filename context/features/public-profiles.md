---
last_updated: 2026-12-07
status: stable
---
## Purpose
Public, human-readable profile URLs: talent at `/@handle`, companies at `/c/handle`. The handle is public-facing only; relations, APIs and private dashboard routes (`/company/talent/[id]`, `/admin/users/[id]`) keep the UUID. Plan and reasoning: [plans/done/public-handles.md](../plans/done/public-handles.md).

## User Flow
- Every new talent or company profile gets a handle at creation, from the member's name (phone sign-ups with no name get `talent_<random>` / `company_<random>`).
- Onboarding (web basic step and company details step, mobile basic and company profile), the talent profile page, company settings and the mobile company profile tab show the handle editor. It checks availability live (debounced), suggests handles from the display or company name, and saves on its own button.
- The first change is free. After that a member can change the handle once every 30 days (`HANDLE_CHANGE_TOO_SOON` with `nextChangeAt`). Company handles are owner-only. Staff can rename a handle (impersonation) without the limit; the rename is audited.
- A retired handle stays reserved forever and redirects (Next `permanentRedirect`, 308) to the current one. Other letter cases and the wrong prefix (`/c/<talent>`) also redirect.
- The public pages are server-rendered with canonical URLs, OG images and ProfilePage JSON-LD (Person / Organization). They are listed in the sitemap. Company pages list LIVE listings, and listing share pages link the company name to `/c/handle`.
- Mobile: App Links / Universal Links cover `/@*` and `/c/*`. `app/+native-intent.ts` maps `/@handle` to `/u/[handle]`. A signed-in company opening a talent link gets the full company view.

## API Endpoints Touched
`GET /public/handles/check`, `GET /public/handles/suggestions`, `GET /public/profiles/:handle`, `GET /public/profiles/index`, `PUT /talent/me/handle`, `PUT /company/me/handle`, `PUT /admin/users/:id/handle`. The `handle` field is added to `GET /talent/me` (+ `nextHandleChangeAt`), `GET /talent/:id`, `GET /company/me` (+ `nextHandleChangeAt`), company summaries, `GET /public/listings/:slug` (`company.handle`) and talent search results. Talent search matches an exact `@handle` too.

## DB Models/Tables Touched
`ProfileHandle` (profile_handles), `TalentProfile.handle/handleChangedAt`, `CompanyProfile.handle/handleChangedAt`, `AuditLog` (staff renames).

## Plan/Tier Gating Logic (if applicable)
A talent page is public only when the member is ACTIVE, the profile is VISIBLE, the talent is an adult and has a display name. A company page is public when the owner is ACTIVE and the company name is set. Hidden, minor, suspended and unknown handles all return the same 404. A deleted account returns 410 from the API; the web page returns 404, because an App Router page cannot send 410. Public talent pages never include social handles, links, rates, DOB, gender, age or guardian data.

## Related File Paths
- API: `nestjs-backend/src/core/text/handle.ts` (rules, reserved words, suggestions; unit tested), `src/modules/handles/` (`HandlesService`: reserve, claim, resolve, history), `src/modules/profiles/` (public controller and service), `talent.service.ts` / `company.service.ts` (`createProfile`, `updateHandle`, `publicView`), `admin.service.ts` (`renameHandle`), migration `prisma/migrations/20261212000100_profile_handles`. Tests: `src/core/text/handle.test.ts`, `test/handles.e2e.test.ts`.
- Web: `app/(landing)/u/[handle]` (served at `/@handle` through `next.config.ts` rewrites; `/u/*` 308s to `/@*`), `app/(landing)/c/[handle]`, `lib/profile-urls.ts` (+ test), `lib/server/public-profile.ts`, `lib/server/public-api.ts`, `lib/server/public-schemas.ts` (Zod shapes for profiles, listing shares and sitemap indexes; a mismatch is treated as "API unavailable" so ISR keeps the last good page; + test), `components/shared/handle-editor.tsx`, `app/sitemap.ts`, `app/.well-known/*`.
- Mobile: `app/u/[handle].tsx`, `app/c/[handle].tsx`, `app/+native-intent.ts`, `src/features/profiles/` (`HandleEditor`, `PublicProfileScreen`, `handleLink` + test, `share`), `app.config.ts` intent filters, `src/navigation/guard.ts` (`u`, `c` are link routes).

## Known Issues / Edge Cases
- Uniqueness is case-insensitive (citext) and shared across talent and companies. Reserved words, `deleted_*` and names containing `truecasting` / `official` / `verified` are rejected. Words on the offensive-terms list are rejected (cached for 5 min).
- The migration backfill has no `unaccent`, so accented names lose the letter (`Zoë` → `zo_...`). New handles use NFKD and keep the base letter (`zoe_...`).
- A deleted account keeps its handle as a reservation (410). Nothing ever releases a handle automatically.
- Mobile typed routes list `/u` and `/c` only after the dev server regenerates `.expo/types`, so the redirect uses a cast.
- No per-member "hide from search engines" switch yet. `HIDDEN_BY_USER` removes the public page entirely.
- New mobile strings are English-only until `te.json` / `hi.json` are updated.
