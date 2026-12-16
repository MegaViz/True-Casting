---
last_updated: 2026-11-29
status: done
---
# Public site SEO audit

## Scope and plan

Audit the Next.js 16 marketing roots and live listing share route. Infer search terms from the existing copy for talent, companies and guardians in Hyderabad. Check exclusion of public auth pages and protected workspaces. Keep the existing URLs and authentication, update metadata and public discovery, then rebuild and crawl the results locally.

## Route findings

| Page | Issue | Severity | Fix | Status |
| --- | --- | --- | --- | --- |
| `/` | The headline omitted the two core search terms, most FAQ answers were absent from server HTML, and site-wide structured data was repeated on other routes. | Medium | Use casting and brand collaboration terms in the H1, render every answer in native disclosure controls, and emit the Organization and WebSite graph on home. | Fixed |
| `/about` | Short title and generic, long description. | Medium | Use a Hyderabad casting marketplace title, description and headline. | Fixed |
| `/brand-collabs` | Long doubled title, short description, shared social card, and no path to public collab shares. | Medium | Target Hyderabad brand collaborations and link to the first live shares. Use the page’s own social image. | Fixed |
| `/casting-calls` | Long doubled title, short description, shared social card, and no path to public casting shares. | Medium | Target Hyderabad casting calls and auditions and link to the first live shares. Use the page’s own social image. | Fixed |
| `/community-guidelines` | Short description and missing breadcrumbs. | Low | Describe the published community rules and use the shared legal breadcrumbs. | Fixed |
| `/companies` | Long doubled title, short description and generic social image. | Medium | Use hiring intent in the title, description and H1 and reuse the page’s social image. | Fixed |
| `/contact` | Title and description outside the requested lengths, and mismatched OG and Twitter images. | Low | Provide support metadata on the page and use one image for both cards. | Fixed |
| `/cookies` | Short title and missing breadcrumbs. | Low | Describe cookie choices consistently in the head and add legal breadcrumbs. | Fixed |
| `/download` | Short title and description, and H1 followed by H3. | Medium | Describe the casting app and add a section heading before the feature cards. | Fixed |
| `/faq` | Only the first of 30 marked-up answers was available in initial HTML. | Medium | Keep all answers in native disclosures and retain the on-page search and category filters. | Fixed |
| `/features` | Competing metadata sources, short title and description. | Medium | Keep the metadata on the page and identify casting and collaboration features directly. | Fixed |
| `/guardians` | Double branding, long description and three FAQ entries. | Medium | Describe the child artist workflow and answer the on-set guardian question from existing policy copy. | Fixed |
| `/pricing` | Long title and description included fixed pricing details. Three FAQ entries. | Medium | Describe pricing and credit use and add the existing free-to-post policy as a fourth answer. | Fixed |
| `/privacy` | Short title, long description and missing breadcrumbs. | Low | Use privacy and data rights metadata and add legal breadcrumbs. | Fixed |
| `/safety` | Short description and double branding. | Medium | Use casting safety metadata and name the topic in the H1. | Fixed |
| `/talent` | Long doubled title and short description. | Medium | Target free casting calls and collaborations for talent in the title, description and H1. | Fixed |
| `/terms` | Short title and missing breadcrumbs. | Low | Identify who the terms apply to and add legal breadcrumbs. | Fixed |
| `/l/[slug]` | Shares were absent from discovery links and the sitemap. Temporary failures also looked like missing records, and listing markup could be emitted for expired or insufficiently documented jobs. | High | Publish LIVE links via a paginated read, build metadata and breadcrumbs from listing data, return 404 for missing shares, surface temporary failures as 5xx, and narrow JobPosting eligibility. | Fixed locally |
| `/auth/*`, `/member/*`, `/company/*`, `/admin/*` | robots.txt blocked crawlers from seeing existing noindex directives. | High | Allow page crawling and emit noindex in the existing response header and in private page metadata. | Fixed locally |
| `/robots.txt`, `/sitemap.xml` | Framework assets were blocked. Sitemap dates came from the build clock and skipped LIVE shares. | High | Allow framework assets. List canonical pages, using the recorded page revision and each listing’s update time. | Fixed locally |
| Public host and legacy aliases | Multiple hostnames could serve equivalent content. Existing permanent aliases used 308. | Medium | Use 301 for the configured hostname alias and legacy marketing URLs, preserve tracking parameters, and keep those URLs out of the sitemap. | Fixed locally |
| All public pages | A shared motion wrapper emitted an invisible initial state for the entire page. | High | Render the public layout and initial content visibly, with later interactions retaining their existing transitions. | Fixed locally |
| Hosted HTTP, public external links and current Google indexing | Requires published-domain or account access. | Medium | Verify the hosting edge and Google reports after rollout. | Needs verification |

The marketing site serves English pages only. FAQ filtering is local to the directory and there is no separate public search-results or thank-you route. The layout audit checked the rendered alt attributes and kept the existing descriptive asset names. Canonicals, social metadata, the sitemap and JSON-LD use the origin in `NEXT_PUBLIC_FRONTEND_URL`.

## Rendered head samples

SEO tags captured from the built local server are included below. Asset versions and the hostname are specific to this build.

### `/`

```html
<head>
  <title>Casting Calls &amp; Brand Collabs in Hyderabad | True Casting</title>
  <meta name="description" content="Find casting calls and brand collaborations from verified companies in Hyderabad. Free for talent. Companies post free and pay only to chat."/>
  <meta name="robots" content="index, follow"/>
  <meta name="googlebot" content="index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1"/>
  <link rel="canonical" href="http://localhost:3190"/>
  <meta property="og:title" content="Casting Calls &amp; Brand Collabs in Hyderabad | True Casting"/>
  <meta property="og:description" content="Find casting calls and brand collaborations from verified companies in Hyderabad. Free for talent. Companies post free and pay only to chat."/>
  <meta property="og:url" content="http://localhost:3190"/>
  <meta property="og:site_name" content="True Casting"/>
  <meta property="og:locale" content="en_IN"/>
  <meta property="og:image" content="http://localhost:3190/images/landing/shared/01-home-social.png"/>
  <meta property="og:image:type" content="image/png"/>
  <meta property="og:image:width" content="1200"/>
  <meta property="og:image:height" content="630"/>
  <meta property="og:image:alt" content="True Casting"/>
  <meta property="og:type" content="website"/>
  <meta name="twitter:card" content="summary_large_image"/>
  <meta name="twitter:title" content="Casting Calls &amp; Brand Collabs in Hyderabad | True Casting"/>
  <meta name="twitter:description" content="Find casting calls and brand collaborations from verified companies in Hyderabad. Free for talent. Companies post free and pay only to chat."/>
  <meta name="twitter:image" content="http://localhost:3190/images/landing/shared/01-home-social.png"/>
  <meta name="twitter:image:alt" content="True Casting"/>
  <meta name="twitter:image:type" content="image/png"/>
  <meta name="twitter:image:width" content="1200"/>
  <meta name="twitter:image:height" content="630"/>
</head>
```

### `/casting-calls`

```html
<head>
  <title>Casting Calls in Hyderabad for Film &amp; OTT | True Casting</title>
  <meta name="description" content="Find casting calls in Hyderabad for Telugu films, OTT projects and ads from verified companies. See role details and submit audition videos from your phone."/>
  <meta name="robots" content="index, follow"/>
  <meta name="googlebot" content="index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1"/>
  <link rel="canonical" href="http://localhost:3190/casting-calls"/>
  <meta property="og:title" content="Casting Calls in Hyderabad for Film &amp; OTT | True Casting"/>
  <meta property="og:description" content="Find casting calls in Hyderabad for Telugu films, OTT projects and ads from verified companies. See role details and submit audition videos from your phone."/>
  <meta property="og:url" content="http://localhost:3190/casting-calls"/>
  <meta property="og:site_name" content="True Casting"/>
  <meta property="og:locale" content="en_IN"/>
  <meta property="og:image" content="http://localhost:3190/casting-calls/opengraph-image-1rv7ma?64ed830cd615ce80"/>
  <meta property="og:image:type" content="image/png"/>
  <meta property="og:image:width" content="1200"/>
  <meta property="og:image:height" content="630"/>
  <meta property="og:type" content="website"/>
  <meta name="twitter:card" content="summary_large_image"/>
  <meta name="twitter:title" content="Casting Calls in Hyderabad for Film &amp; OTT | True Casting"/>
  <meta name="twitter:description" content="Find casting calls in Hyderabad for Telugu films, OTT projects and ads from verified companies. See role details and submit audition videos from your phone."/>
  <meta name="twitter:image" content="http://localhost:3190/casting-calls/opengraph-image-1rv7ma?64ed830cd615ce80"/>
  <meta name="twitter:image:type" content="image/png"/>
  <meta name="twitter:image:width" content="1200"/>
  <meta name="twitter:image:height" content="630"/>
</head>
```

## Search Console and Rich Results Test

- Submit `/sitemap.xml` under the canonical HTTPS property. Verify the sitemap fetches, includes public listings, and excludes redirects and private routes. [Google sitemap guidance](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap)
- Use URL Inspection on the homepage, a marketing page, a live share, a missing share and a private URL. Check the live fetch, rendered main content and indexing permission. On the indexed report, compare the Google-selected canonical to the declared URL. [URL Inspection help](https://support.google.com/webmasters/answer/9012289/)
- Run Rich Results Test on a nested page and an eligible paid casting share. Check breadcrumbs, the visible listing description, employer, location, deadline and application path. Retest an expired listing to confirm that JobPosting is absent. [Rich Results Test](https://search.google.com/test/rich-results) · [Google JobPosting requirements](https://developers.google.com/search/docs/appearance/structured-data/job-posting)
- Google retired FAQ rich results. Verify FAQ answers in the rendered page and the matching Schema.org markup. [Google Search updates](https://developers.google.com/search/updates)
- Verify the published domain’s HTTP-to-HTTPS redirect and the www variant from outside the hosting network. [Google permanent redirect guidance](https://developers.google.com/search/docs/crawling-indexing/301-redirects)

## Re-audit

- Started the production build locally with a fixture API. Crawled all 17 public marketing pages and seven listing fixtures. The local navigation reached all 24 pages, with no broken internal links or same-page anchors detected. Every page had one H1 with no heading-level jumps or missing image alt attributes. For the marketing pages, titles were unique and 54–60 characters. Descriptions were unique and 140–160 characters.
- Checked one canonical, one set of social tags, and HTML containing the page content and all marked-up FAQ answers. Downloaded 18 social images and read their PNG dimensions as 1200 × 630. Checked the public shell’s initial HTML for the removed invisible state.
- Verified sitemap coverage across paginated API responses, real listing update dates, query-string canonicalization, 301 hostname and legacy redirects, the framework’s 308 trailing-slash redirect, 404 for missing URLs, a 500 when the listing API is unavailable, and noindex on representative auth and workspace responses.
- Web type check, lint, production build, project config check and all 122 tests passed. Web lint reported the same 127 warnings as the baseline. NestJS type check, lint, format check and build passed, along with 415 unit tests and 244 end-to-end tests on embedded PostgreSQL and local Redis. API lint reported five warnings outside the edited files.

## Rollout and limits

- This is a local change set. Live DNS, edge redirects, outbound links, real listing metadata and Google account results still need verification. Exact listing title and description lengths depend on the submitted copy.
- Publish the API change before the web build that uses it. If the index read fails, the sitemap returns a retryable 5xx instead of publishing an incomplete index. Split the sitemap before it exceeds 50,000 URLs. Keep the marketing revision date current after meaningful changes.

## Files changed

- `app/(app)/layout.tsx`
- `app/(landing)/about/page.tsx`
- `app/(landing)/brand-collabs/page.tsx`
- `app/(landing)/casting-calls/page.tsx`
- `app/(landing)/community-guidelines/page.tsx`
- `app/(landing)/companies/page.tsx`
- `app/(landing)/contact/layout.tsx`
- `app/(landing)/contact/page.tsx`
- `app/(landing)/cookies/layout.tsx`
- `app/(landing)/cookies/page.tsx`
- `app/(landing)/download/page.tsx`
- `app/(landing)/faq/page.tsx`
- `app/(landing)/features/layout.tsx`
- `app/(landing)/features/page.tsx`
- `app/(landing)/guardians/page.tsx`
- `app/(landing)/l/[slug]/page.tsx`
- `app/(landing)/loading.tsx`
- `app/(landing)/page.tsx`
- `app/(landing)/pricing/page.tsx`
- `app/(landing)/privacy/layout.tsx`
- `app/(landing)/privacy/page.tsx`
- `app/(landing)/safety/page.tsx`
- `app/(landing)/talent/page.tsx`
- `app/(landing)/terms/layout.tsx`
- `app/(landing)/terms/page.tsx`
- `app/robots.ts`
- `app/sitemap.ts`
- `components/faq/faq-directory.tsx`
- `components/faq/faq-section.tsx`
- `components/landing/companies-hero.tsx`
- `components/landing/hero-section.tsx`
- `components/landing/how-it-works-section.tsx`
- `components/landing/landing-footer.tsx`
- `components/landing/landing-shell.tsx`
- `components/landing/legal-layout.tsx`
- `components/landing/listing-share-links.tsx`
- `components/providers/root-providers.tsx`
- `components/seo/breadcrumbs.tsx`
- `components/seo/site-schema.tsx`
- `context/api-routes.md`
- `context/context.md`
- `context/features/listings.md`
- `context/features/marketing-site.md`
- `context/features/web-app-shell.md`
- `context/plans/done/site-seo.md`
- `docs/API.md`
- `lib/api/types.ts`
- `lib/root-layout.ts`
- `lib/server/public-api.ts`
- `lib/shared/seo/metadata-generator.ts`
- `lib/site-config.ts`
- `nestjs-backend/src/modules/listings/listings.controller.ts`
- `nestjs-backend/src/modules/listings/listings.service.ts`
- `nestjs-backend/test/marketplace.e2e.test.ts`
- `next.config.ts`
