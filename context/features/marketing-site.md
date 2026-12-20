---
last_updated: 2026-12-20
status: stable
---
## Purpose
Public, indexable website: landing page, audience pages (talent, companies, brand collabs, casting calls, guardians), features, pricing, safety, community guidelines, FAQ, about, contact, download, legal pages, and public listing share pages (`/l/[slug]`) with Open Graph and Twitter images. Also AI/SEO surfaces (`llms.txt`, JSON-LD, sitemap).

## User Flow
Visitors browse static/ISR pages, read pricing (fetched from `GET /public/pricing`, revalidate 300 s), send the contact form (`POST /public/contact`), open a shared listing page (`/l/<slug>`, from `GET /public/listings/:slug`) with crawlable related listing links and app-link handoff (`/.well-known/apple-app-site-association`, `assetlinks.json`), and sign up or sign in through `/auth/*` CTAs. Cookie consent banner/preferences (`src/components/cookie-*.tsx`, `CookieConsentProvider`) gate non-essential cookies.

## API Endpoints Touched
`GET /public/pricing`, `GET /public/listings/:slug`, `GET /public/listings/index/shares`, `GET /public/banners` (WEB_LANDING placement), `POST /public/contact`, `GET /public/catalog` (server reads in `src/lib/server/public-api.ts`). Web routes: `/`, `/about`, `/brand-collabs`, `/casting-calls`, `/community-guidelines`, `/companies`, `/contact`, `/cookies`, `/download`, `/faq`, `/features`, `/guardians`, `/l/[slug]`, `/pricing`, `/privacy`, `/safety`, `/talent`, `/terms` (the homepage uses the shared social preview and nested pages generate their own social images), plus `robots.ts`, `sitemap.ts`, `manifest.ts`.

## DB Models/Tables Touched
None directly (reads through the API): `CreditPack`, `Plan`, `PricingSetting` (pricing page), `Listing` (share pages), `Banner`.

## Plan/Tier Gating Logic (if applicable)
`NEXT_PUBLIC_FEATURE_MARKETING_SITE=false` redirects `/` to sign-in; `NEXT_PUBLIC_FEATURE_COMPANY_WEB_ACCESS` toggles the company web-access note on `/companies`; `NEXT_PUBLIC_FEATURE_PUBLIC_ROADMAP` shows the "coming later" block on `/features` (hidden until client sign-off). Pricing copy must match the pricing catalog from the API.

## Related File Paths
- Routes: `src/app/(landing)/**` (own `layout.tsx` and `error.tsx`), `src/app/{robots,sitemap,manifest}.ts`, `src/app/.well-known/**`.
- Components: `src/components/landing/` (full-landing-page, navbar, footer, hero, home-sections, how-it-works, safety, contact-form, companies-hero, marketing-kit, motion, scroll-reveal, landing media provider, legal layout); styles in `src/app/(landing)/landing.css`, `src/components/faq/`, `src/components/seo/` (`JsonLd`, `Breadcrumbs`, `FAQSchema`, `SiteSchema`), `src/components/cookie-*.tsx`.
- Libs: `src/lib/landing/` (media registry/scanner), `src/app/(landing)/utils/og-image.tsx`, `src/lib/shared/seo/{metadata-generator,schema-generator}.ts`, `src/lib/site-config.ts`, `src/lib/server/public-api.ts`, `src/config/{project,features}.ts`, `seed/demo/content/` (FAQ content), `public/{llms.txt,llms-full.txt,ai.txt,humans.txt,images/landing,badges,brand}`.
- Docs: `docs/LANDING_REDESIGN.md`, `docs/MARKETING_BLUEPRINT.md`, `docs/assets/image-log.md`, `PRODUCT.md`, `DESIGN.md`.

## Known Issues / Edge Cases
- No invented testimonials, customer logos or usage numbers anywhere (rule). Imagery under `public/images/landing/` carries honest "Sample" labels.
- English only for now; Telugu/Hindi landing routes are not built.
- SEO uses `NEXT_PUBLIC_FRONTEND_URL` as the canonical origin. The sitemap includes indexable marketing URLs and all LIVE listing shares from the paginated public index, with a recorded marketing revision date and listing `updatedAt`. Update the marketing revision date after meaningful content or metadata edits. Split the sitemap before the protocol limit of 50,000 URLs. The sitemap returns an error during an index fetch failure so crawlers can retry.
- Casting and brand collaboration pages link to the first listing shares by slug. Each share links forward to four shares of the same type. JobPosting data is limited to paid, in-person casting listings with a known single city, a current deadline, and a description that fits the full public preview.
- Private surfaces stay crawlable so their noindex directives are visible. Public HTTPS enforcement belongs to the hosting edge. Marketing aliases and the configured www hostname variant use HTTP 301.
- All FAQ answers are present in server HTML and can be opened without JavaScript.
- `(landing)/layout.tsx` already renders `LandingShell`; pages must not wrap themselves in it again (a nested shell adds a second fixed scroller and clips the page to a strip).
- Home sections: hero (velvet stage with three drifting reels of cast frames, red | ivory action panels), category reel, field notes, What is (scroll-lit statement + manifesto cards), Audience split, Talent showcase, How it works, Safety, Pricing, FAQ, Closing CTA (hovered half widens).
- Motion system (client request, Dec 2026): `MotionRoot` (`motion.tsx`, mounted in `LandingShell`) reveals every `[data-reveal]` element once it scrolls into view; variants `up | fade | scale | clip | stagger | words | line` live in `landing.css`. Only content that starts below the fold is hidden. `DisplayHeading` splits words so they rise out of a mask (h1 plays on first paint via `data-reveal-auto`); `data-enter` plays hero copy on load. `ScrubText` lights a statement word by word with scroll. Scroll-linked effects (`tc-parallax`, `tc-drift`, `tc-exit`, `tc-zoom`, `tc-widen`, `tc-grow`, `tc-shift`) use CSS scroll timelines and stay still where unsupported (Firefox). Viewfinder brackets (`tc-vf`) echo the footer. Everything moving sits behind `prefers-reduced-motion: no-preference`.
- A `clip` reveal clips its children, not itself: Chrome reports a target hidden by its own `clip-path` as never intersecting.
- Footer sign-off (`footer-wordmark.tsx`, `.tc-cast*` in `landing.css`): `project.name` full-width with a viewfinder of `IMG-CAT-*` portraits (Actor, Influencer, Crew). Decorative (`aria-hidden`), CSS motion only. Landing no longer uses GSAP.
- `StoreBadges` uses the official artwork in `public/badges/`; never recolor, dim or redraw it. Badges are unlinked until `project.apps.*` is set.
- Landing is a separate root layout from the app surfaces; do not import app-only providers into it. Signed-in surfaces are `force-dynamic`; landing is static/ISR.

## Public handles

Public profile URLs (`/@handle`, `/c/handle`), the handle editor and old-handle redirects are described in [public profiles](public-profiles.md).
