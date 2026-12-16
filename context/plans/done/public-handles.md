---
last_updated: 2026-11-30
status: done
---
# Public profile handles (`/@handle`, `/c/handle`)

Approved and built on 2026-11-30 (public pages for adults; `/c/` prefix; old handles kept forever). Final behaviour: [features/public-profiles.md](../../features/public-profiles.md). Deviations: 404 instead of 410 on web pages (App Router limit); no per-member noindex switch.

## 1. Findings: how profiles work today

**There are no public profile pages.** The request says it will "replace ID-based profile URLs", but the only ID-based profile URLs today are private dashboard routes:

| Surface | Today |
| --- | --- |
| Talent profile (web) | `app/(app)/(company)/company/talent/[id]`: signed-in companies only. Linked from search, dashboard, shortlists, compare, applications, quick view, header search (`components/company/{company-search,dashboard-sections,talent-quick-view}.tsx`, `company/{talent,shortlists,applications}/**`). |
| Talent profile (mobile) | `my-expo-app/app/company/talent/[id].tsx`: pushed from `company/(tabs)/{dashboard,talent}.tsx` and `company/shortlists/[id].tsx`. |
| Talent API | `GET /api/v1/talent/:id`: `@AccountType("COMPANY")`. It runs `canCompanyView` (VISIBLE, not blocked, minors only for verified companies) and hides social handles and links until a paid chat unlock (`talent.service.ts` `redact`). |
| Company profile | **No page anywhere**, on web or mobile. Listings show only `company.name`, `company.verified` and the logo (`/l/[slug]`, listing detail). |
| Admin | `/admin/users/[id]`: internal only. Stays as it is. |
| Public, shareable URLs | Only listings, at `/l/[slug]` (`Listing.slug`, unique). |
| Deep links | Scheme `truecasting://`. Universal and App Links cover `/l/*` only (`app/.well-known/*`, `my-expo-app/app.config.ts` `intentFilters`). |
| Notifications, emails, push | No profile links. Email links go to `/auth/*` and `/`; notification `deepLink` is free text that nothing fills with a profile. |
| Sitemap | Marketing pages plus LIVE listing shares (`app/sitemap.ts`). |

**Schema.** `TalentProfile` and `CompanyProfile` each have a UUIDv7 `id`, a `memberId` and an optimistic `version`. Neither has a slug or handle.

`Member.username` already exists. It is unique and lower-cased, made by `uniqueUsername()` in `auth.service.ts`, checked by `POST /auth/check-account`, renamed to `deleted_<id>` on deletion, and it is **a sign-in identifier** (email/username + password).

## 2. Corrections to the proposed approach

1. **`/company/{handle}` collides.** `/company/*` is already the company dashboard (`/company/settings`, `/company/wallet`, `/company/talent`, …). A handle like `wallet` would be shadowed, and every new dashboard page would need a new reserved word. **Use `/c/{handle}`.** It matches the existing short `/l/{slug}` share URLs.
2. **`/@handle` needs a rewrite, not a folder.** In the App Router a folder name that starts with `@` is a parallel-route slot. Plan: in `proxy.ts`, rewrite `/@:handle` to the internal route `/u/:handle`. The canonical URL stays `/@handle`, and `/u/:handle` 301s to it if anyone hits it directly.
3. **Do not reuse `Member.username` as the handle.** Publishing it would publish half of every password login, which helps credential stuffing. It is also per-member, while a company is a team (`CompanyMember`), so the company's handle must belong to `CompanyProfile`. Keep `username` private and add a separate `handle`.
4. **One shared namespace for talent and companies.** Separate namespaces would let a company take `@priya` while a talent owns `/c/priya`, or let a talent take `nike`. One table keeps names unique across both types and also stores old handles for redirects.
5. **A public talent page is a safety change, not just a URL change.** Today only signed-in companies see talent, minors are shown only to verified companies, and handles and links are paid unlocks. A logged-out public page must use a stricter projection (section 4). **Minors never get a public page.**
6. **Private dashboard routes stay ID-based.** `/company/talent/[id]` is never shared outside the app, survives handle changes, and its ID never leaks publicly. The handle goes wherever a link can leave the app: the share button, copy link, the public page, OG tags and the sitemap. Converting the dashboard to handles adds a lookup and a redirect on every click for no user benefit. The page will show a "Public profile" link and handle when one exists.
7. **Old handles are never released automatically.** Releasing them lets someone take a renamed or deleted account's handle and hijack every link already shared. With one change per 30 days, one profile can hold at most about 12 retired handles a year, which is negligible.

## 3. Handle rules

- Format: `^[a-z0-9](?:[a-z0-9._]{1,28}[a-z0-9])$`. That gives 3–30 characters of lowercase letters, digits, `_` and `.`, with no leading or trailing `.`/`_` and no `..`.
- Stored as `citext`, so uniqueness is case-insensitive. Input is lower-cased and the `@` is stripped.
- Reserved: route segments (`admin api auth c l u company member settings support help login signup sign-in logout about faq pricing terms privacy cookies safety download contact features talent guardians brand-collabs casting-calls well-known sitemap robots manifest static _next`), brand terms (`truecasting true_casting official support staff team`), and look-alikes of staff roles.
- Also blocked: words on the existing offensive-terms list (reuse the term matcher in `modules/chat/offensive-terms.admin.ts`), and anything matching `^deleted_`.
- Impersonation: names containing `truecasting`, `official` or `verified` are rejected. Verified status shows only as the existing badge, never through the handle. Admins can force-rename a handle from the user page, which uses the existing report flow.
- Changes: allowed once every 30 days (`handleChangedAt`). The first choice during onboarding does not count. Admin renames bypass the limit and are written to the audit log.

## 4. Public projections

- **Talent `/@handle`.** Shown only when the profile is VISIBLE, not a minor, the member is ACTIVE, and onboarding has reached at least basic details. Fields: display or stage name, photo, city, categories, languages, bio, casting photos and showreel (public media only), niches, follower tier (not exact numbers), and the verified tick. **Never shown:** social handles and links, rates, DOB, gender, guardian fields, email or phone. Indexable by default. The talent can turn on `noindex` in privacy settings (`HIDDEN_BY_USER` already hides the page completely).
- **Company `/c/handle`.** Shown for ACTIVE companies. Fields: name, logo, category, city, website, about, the verified badge, and links to its LIVE listings. Billing, GSTIN and work email stay private.
- **Blocked viewers.** The page is public, so blocking is not checked there. Signed-in actions (Message, Invite) still go through the existing guarded endpoints.
- **Unavailable states.** A minor, a hidden or suspended profile, and an unknown handle all return the same 404, so the page cannot be used to test which handles exist. A deleted account returns 410 and `noindex`.

## 5. Schema and migration

New migration `2026121x_profile_handles`:

```prisma
model ProfileHandle {           // current and retired handles, one shared namespace
  handle     String   @id @db.Citext
  talentId   String?  @map("talent_id")  @db.Uuid
  companyId  String?  @map("company_id") @db.Uuid
  isCurrent  Boolean  @default(true) @map("is_current")
  createdAt  DateTime @default(now()) @map("created_at") @db.Timestamptz(3)
  retiredAt  DateTime? @map("retired_at") @db.Timestamptz(3)
  // raw SQL: CHECK exactly one of talent_id / company_id; FKs ON DELETE SET NULL (keeps the tombstone)
  @@index([talentId]) @@index([companyId])
  @@map("profile_handles")
}
// TalentProfile and CompanyProfile get:
//   handle          String?   @unique @db.Citext
//   handleChangedAt DateTime? @map("handle_changed_at") @db.Timestamptz(3)
```

`profile.handle` is a denormalized copy of the current handle, so listing and search serializers need no join. Both are written in one transaction.

**Backfill**, in the same migration, as SQL with no application code:

1. Build a base from `stage_name`, then `display_name` (company: `company_name`), then `talent` / `company`. Transliterate to ASCII (`unaccent`), lower-case it, turn runs of other characters into `_`, trim to 26 characters, and pad to at least 3.
2. Resolve collisions and reserved words with `row_number()` suffixes (`priya`, `priya2`, …) across the union of both tables. Order rows by `created_at` so the oldest account keeps the plain name.
3. Insert into `profile_handles`, then set `profile.handle`.
4. Leave `handleChangedAt` NULL, so every backfilled user can choose once, free.

The column stays nullable for one release, so old app builds that create profiles without a handle still work. The service assigns one on create. A follow-up migration sets `NOT NULL` once production has no NULLs.

**Rollout:** run the expand-only migration (backward compatible) → deploy the API → deploy the web app → update the store builds with deep links → after a week, add the `NOT NULL` migration. Per the guardrails, I run migrations only against the local embedded Postgres in e2e. The production migration is yours to run.

## 6. File-by-file changes

**API (`nestjs-backend/`)**

- `prisma/schema.prisma` and the new migration: section 5.
- `src/core/text/handle.ts` (new): `normalizeHandle`, `validateHandle` (format, reserved, offensive terms, impersonation) and `suggestHandles(name)`. These are pure functions and get unit tests.
- `src/modules/handles/` (new module):
  - `HandlesService`: `check(handle)` returns available, or the reason plus 3 suggestions. `claim(owner, handle, {admin?})` runs in a transaction: it locks the profile row, enforces the 30-day limit, inserts the new handle and retires the old one. A unique violation returns a clean `HANDLE_TAKEN`. `resolve(handle)` returns `{ type, id, canonicalHandle, status: live | moved | gone }`.
  - Controller:
    - `GET /public/handles/:handle/check`: rate limited with the existing `availability` limiter. Works anonymously because handles are public names, unlike usernames.
    - `GET /public/profiles/:handle`: the public projection and resolve result. Cached in Redis, using the existing `talent:<id>:public` key pattern for invalidation.
    - `PUT /talent/me/handle` and `PUT /company/me/handle` (company OWNER only).
    - `PUT /admin/users/:id/handle`: needs the users permission, is audit-logged, and bypasses the limit.
- `talent.service.ts` / `company.service.ts`: `handle` added to the `me` DTOs and to `GET /talent/:id`. A handle is assigned on create when none was sent. Profile-cache keys are invalidated on handle change.
- `listings` serializers (`GET /public/listings/:slug`, listing detail): add `company.handle`. New: `GET /public/profiles/index` (handles plus `updatedAt`, cursor-paged like the listings share index) for the sitemap.
- `accounts/lifecycle.processor.ts`: on deletion, set `is_current = false` and `retired_at`. The rows stay as tombstones, so the handle is never reissued.
- `src/modules/admin/` user detail: show the handle and history.
- Errors: `HANDLE_TAKEN`, `HANDLE_INVALID`, `HANDLE_RESERVED`, `HANDLE_CHANGE_TOO_SOON` (with the next allowed date) in `docs/ERRORS.md` and the shared error copy.
- Tests: unit tests for `handle.ts`, and an e2e test `test/handles.e2e.test.ts` covering check/claim, case-insensitive collision, the 30-day limit, an old handle resolving as `moved`, the minor → 404 projection, and a deleted account → `gone`. Plus a backfill test that runs the migration on seeded duplicate names.

**Web (Next.js)**

- `proxy.ts`: rewrite `/@:handle` to `/u/:handle`, and keep both paths out of the private-surface `noindex`.
- `app/(landing)/u/[handle]/page.tsx` + `opengraph-image.tsx` (new): server-rendered talent page with `generateMetadata` (canonical `/@handle`), Person JSON-LD via `components/seo/JsonLd`, and a "Message / Invite" CTA that sends signed-out visitors to sign-in.
- `app/(landing)/c/[handle]/page.tsx` + `opengraph-image.tsx` (new): company page with Organization JSON-LD and live listings.
- Both pages: if the result is `moved`, `permanentRedirect()` (308; Next uses 308 for permanent redirects, which search engines treat like 301). If `gone`, return a 410 page. Otherwise call `notFound()`.
- `lib/server/public-api.ts`: `getPublicProfile`, `getPublicProfileIndex`.
- `app/sitemap.ts`: add indexable profiles (talent minus `noindex` opt-outs, plus companies).
- `app/.well-known/{apple-app-site-association,assetlinks.json}`: add `/@*` and `/c/*`.
- `components/shared/handle-field.tsx` (new): input with live availability (debounced 400 ms, uses the existing query client), inline reason, and suggestion chips. Used in `components/talent/setup-steps.tsx` (basic step), `components/company/company-profile-form.tsx` / `company-setup-steps.tsx`, and in settings with the next-change date.
- Share and copy link: on `member/profile`, company settings, `components/company/talent-profile-view.tsx` and `/l/[slug]` (company name links to `/c/handle`).
- Dashboard links stay ID-based (section 2.6).

**Mobile (`my-expo-app/`)**

- `app.config.ts`: add `intentFilters` path prefixes `/@` (Android path patterns need `pathPattern: "/@.*"`) and `/c/`.
- `app/u/[handle].tsx`, `app/c/[handle].tsx` (new): resolve via `/public/profiles/:handle` and render with the existing `TalentProfileView` / a small company view. Expo Router needs a `+native-intent.ts` to map `/@x` to `/u/x`.
- `src/features/onboarding` basic and company steps, plus `app/settings/profiles.tsx`: handle field, the mobile twin of the web component.
- Share sheet on the profile tabs.

**Context and docs:** `context/schema.md`, `api-routes.md`, `features/{talent-profile,company-profile,marketing-site,mobile-app,accounts-and-onboarding}.md`, `docs/API.md`, `docs/ERRORS.md`.

## 7. Not doing (unless you ask)

- Vanity domains, QR codes, a handle marketplace, and paid or verified "premium" handles.
- Releasing old handles after N days.
- Moving the private dashboard and admin routes to handles.

## 8. Decisions needed from the owner

1. **Should adult talent profiles be public to logged-out visitors (and indexable by default)?** The alternative is signed-in companies only, which keeps today's safety model and still gives pretty URLs. Minors are never public either way.
2. Confirm `/c/{handle}` instead of `/company/{handle}`.
3. Confirm old handles are kept forever (section 2.7).
