---
last_updated: 2026-12-06
status: draft
---
# Web frontend audit (Next.js app at the repo root)

Scope: `app/`, `components/`, `lib/`, `config/`, `proxy.ts`, `next.config.ts`, web tooling. NestJS and Expo only where the web touches them.

Baseline on 2026-12-06 (commit `f29d181`): `tsc --noEmit` passes, `npm run lint` 0 errors / 145 warnings, Jest 36 suites / 173 tests pass. `next build` and `bundle:budget` were not run yet (Phase 4 baseline).

Method: code reading plus a one-off Biome run with the `react`, `next` and `a11y` rule groups enabled (scratch config, repo untouched). Lint hits were triaged by hand; only confirmed ones are listed with a severity, the rest are counted.

Severity: **Critical** = exploitable or data loss now. **High** = a user-facing bug, or nothing stops one from shipping. **Medium** = real cost or risk, not urgent. **Low** = hygiene.

No Critical findings. The security model is strong (see §5 "What is already right").

## Resolution (2026-12-07, branch `chore/frontend-hardening`)

Fixed: R1, D1, D3, Q1 (component tests + Playwright smoke; sign-in flows still open), T1, T2, R3, S1 (enforced by lint), N1, N4, X4, P2 (`qrcode`), A3, A4 (except the www-redirect token), A5, E1, Q2, D2 (hooks, `any`, raw HTML, curated a11y rules as errors).
Verified as not a problem: R2, X1, X2, P1 (decision).
Open: N2, U1 (need decisions), N5, R5, A1, A2, Y1 (need a local DB or signed-in browser), T3, D4, N3, S2.
Conventions: [FRONTEND_STANDARDS.md](FRONTEND_STANDARDS.md).

## Summary

| ID | Sev | Area | One line |
|---|---|---|---|
| R1 | High | React | Talent header search keeps no text: input frozen by a stale `useMemo` (fixed `be2cf6c`) |
| D1 | High | DevEx | No CI at all: nothing blocks a broken commit on `main` |
| Q1 | High | Testing | No component or e2e tests; sign-in, sign-up, payments, apply, chat are untested at UI level |
| D2 | Medium | DevEx | Biome lint is close to a no-op: React, Next and a11y rules off, warnings never fail |
| N1 | Medium | Next/UX | No `error.tsx` / `loading.tsx` per surface: an error replaces the whole shell |
| N2 | Medium | Next | Route protection is client-only; signed-out users download surface JS and see a flash |
| T1 | Medium | TS | API responses are cast, not validated; bad shapes get cached on ISR pages |
| S1 | Medium | Security | Marketing CSP allows `'unsafe-inline'` scripts; invariant "no raw HTML" is not enforced |
| A1 | Medium | Arch | Six page files of 775–1,140 lines mix data, logic and UI |
| U1 | Medium | UX | Client errors are only `console.error`'d; production errors are invisible |
| D3 | Medium | DevEx | `npm run check` skips format check and tests |
| …  | Low | various | 20 Low items below |

---

## 1. Architecture

**A1 · Medium · oversized page components**
`app/(app)/(admin)/admin/(settings)/pricing/page.tsx` (1,140 lines), `catalog/page.tsx` (906), `admin/users/[id]/page.tsx` (833), `admin/audit/page.tsx` (830), `app/(app)/auth/signup/page.tsx` (808), `app/(app)/(company)/company/talent/page.tsx` (775).
Problem: query hooks, form state, table column definitions and markup live in one client file. Hard to review, impossible to unit test, and every edit re-ships the whole page.
Fix: extract per-section components into the existing `components/admin/…`, `components/company/…` folders and column definitions into a sibling `columns.tsx`. Pure moves, no behaviour change. Do it only for files being touched for another finding (pricing, catalog, company/talent are touched by X1/R2).

**A2 · Low · each surface layout re-implements the guard**
`app/(app)/(company)/company/layout.tsx:182,266,276`, `app/(app)/(talent)/home/layout.tsx:125,171,186`, `app/(app)/(admin)/admin/layout.tsx:178,244`.
Problem: three copies of "wait for auth → redirect → sign out → replace". They already drifted (admin redirects differently).
Fix: one `useSurfaceGuard(surface)` hook in `lib/auth/`. Pairs with N2.

**A3 · Low · misleading constant name**
`lib/auth/routes.ts:14` `COMPANY_SIGN_IN = "/auth/sign-in"` is the shared member sign-in, and the talent layout signs out to it (`home/layout.tsx:125`).
Fix: rename to `MEMBER_SIGN_IN`.

**A4 · Low · dead code**
Unused imports: `admin/(settings)/team/page.tsx:31`, `admin/layout.tsx:34`, `(landing)/companies/page.tsx:36`, `components/company/company-setup-steps.tsx:17`, `components/talent/setup-steps.tsx:52`, `lib/api/admin.ts:36`. `next.config.ts:141` sets `serverActions.bodySizeLimit` but the app has no Server Actions. `next.config.ts:22` excludes `member` from the www→apex redirect; the talent area is `/home` now.
Fix: delete.

**A5 · Low · stale docs**
`context/folder-structure.md` and `context/features/web-app-shell.md:11` describe the talent area at `/member/*` (it is `/home/*`) and a `.github/workflows/ci-backend.yml` that does not exist in git.
Fix: correct the docs (AGENTS.md rule 6).

## 2. React quality

**R1 · High · talent header search cannot be typed into** (bug)
`app/(app)/(talent)/home/layout.tsx:51-136`. The header `<input value={headerQuery}>` and the form's `onSubmit` (line 97, `headerQuery.trim()`) are built inside `useMemo(() => config, [...])` whose dependency list omits `headerQuery`. Each keystroke calls `setHeaderQuery`, the memo returns the cached element with `value=""`, so the field snaps back, and submit always searches for an empty string.
Fix: remove the manual `useMemo` (React Compiler is on, `next.config.ts:124`, so it adds nothing) or add `headerQuery` to the deps. Test: RTL test that types into the field and asserts the value and the pushed URL. Verify in the browser before and after.

**R2 · Low · admin table column memos flagged by the linter (verified harmless)**
`app/(app)/(admin)/admin/(settings)/banners/page.tsx:226` omits `move` and `bodyOf`; `catalog/page.tsx:143` omits `open`. Checked on 2026-12-07: `move` reads only `banners.data` (a dependency) and TanStack's stable `mutateAsync`, `bodyOf` is pure, and `open` reads only `kind` (a dependency). No stale behaviour.
Fix: a `biome-ignore` with that reason when the hooks rule is enabled (plan step 2.3).

**R3 · Medium · hooks rules are not linted**
`biome.json` sets `"domains": { "react": "none" }`. With the rules on there are 18 `useExhaustiveDependencies` hits. R1 is the real one; R2 is harmless. The others are intentional "run on change" triggers (`components/ui/route-progress.tsx:64`, `components/landing/landing-navbar.tsx:299`, `components/landing/motion.tsx:17`, `lib/api/hooks.ts:78` stabilises the key via `serializedKey`) or harmless (`components/ui/name-avatar.tsx:184`, `components/ui/combobox.tsx:73`, `lib/shared/providers/offline-provider.tsx:85,98`, `lib/shared/hooks/use-offline-detection.ts:106`).
Fix: enable `useExhaustiveDependencies` and `useHookAtTopLevel` as errors; mark intentional triggers with `biome-ignore` plus the reason.

**R4 · Low · redundant manual memoisation**
React Compiler is enabled, yet `useMemo`/`useCallback` are used widely (for example `lib/auth-context.tsx:83-127`). Wrong manual deps are exactly how R1 happened.
Fix: remove manual memos in files touched for other reasons; no mass edit.

**R5 · Low · index keys on editable lists**
Real risk only where items can be added, removed or reordered: `components/company/create-campaign-drawer.tsx:817`, `components/company/campaign-detail-drawer.tsx:346`, `components/talent/opportunity-drawer.tsx:351`, `components/talent/profile-tab-panels.tsx:803`, `components/admin/insight-parts.tsx:185,208`. Skeleton, OTP-digit and wordmark keys are fine.
Fix: key by a stable id or the value.

**R6 · Low · effect used as an event handler**
`app/(app)/(company)/company/settings/billing/page.tsx:25` resets `saved` in an effect on `billing` change.
Fix: reset it in the change handler.

## 3. Next.js

**N1 · Medium · no segment error/loading boundaries in the surfaces**
Only `app/(app)/error.tsx`, `app/(app)/auth/error.tsx`, `app/(landing)/error.tsx` and `app/(app)/loading.tsx` exist. A render error anywhere in `/admin`, `/company` or `/home` unmounts the sidebar and header and shows the root error page; the root `loading.tsx` likewise replaces the shell during navigation.
Fix: add `error.tsx` (and where useful `loading.tsx` reusing `components/shared/skeletons.tsx`) inside `admin/`, `company/` and `home/` so the shell stays mounted. Visible change: the shell stays visible on error, which is a bug fix.

**N2 · Medium · route protection only on the client**
Surface layouts redirect after the client auth check. The API enforces auth, so no data leaks, but signed-out visitors download the whole surface bundle and see a loading flash first. The server cannot check the session because the refresh cookie is scoped to `Path=/api/auth` (`lib/server/backend-proxy.ts` `rewriteSetCookieForFrontend`).
Fix (optional, UX only): the BFF sets a non-sensitive `tc_signed_in=member|staff` cookie next to the refresh cookie and clears it on sign-out; `proxy.ts` redirects to sign-in when it is missing. Never trusted for authorisation. Needs your approval because it adds a cookie (cookie policy page lists cookies).

**N3 · Low · auth bootstraps on every marketing page**
`components/providers/root-providers.tsx` puts `AuthProvider` and `QueryProvider` in the landing root too, and `lib/auth-context.tsx:132` calls `/api/auth/refresh` on boot (skipped only once the "absent" hint is stored). It exists so `components/landing/landing-navbar.tsx:278` can show the signed-in state. Cost: one extra request for first-time visitors and auth/query code on every marketing page.
Fix: keep for now; revisit after the Phase 4 bundle baseline.

**N4 · Low · duplicated, inconsistent security headers**
`next.config.ts:181` sends HSTS `max-age=63072000`, while `proxy.ts` (`applySecurityHeaders`) sends `max-age=31536000` on the same routes; X-Frame-Options, nosniff, Referrer-Policy and Permissions-Policy are set in both places with different values.
Fix: keep one source per header. Proxy wins for routes it matches; `next.config.ts` keeps only what static assets need.

**N5 · Low · verify `payment=()` on checkout paths**
`proxy.ts` sends `Permissions-Policy: payment=()` everywhere, including `/company/wallet` where Razorpay Checkout runs. If Checkout uses the Payment Request API (UPI / wallet intents) it is blocked.
Fix: test a Razorpay test-mode checkout; if blocked, allow `payment=(self "https://api.razorpay.com")` on the Razorpay paths only.

## 4. TypeScript

**T1 · Medium · no runtime validation of API responses**
`lib/api/client.ts:83` returns `(body?.data ?? body) as T`; `lib/server/public-api.ts:23,43` cast the same way. Contract drift fails deep in the UI, and on ISR pages (`/u/[handle]`, `/c/[handle]`, `/l/[slug]`, revalidate 120 s) a broken shape is cached and served.
Fix: Zod schemas (already a dependency) for the server-side public reads first (profile, company, listing, index pages: four shapes), falling back to `notFound()` on parse failure. Then money and billing responses. Do not schema all 1,929 lines of `lib/api/types.ts`.

**T2 · Low · `any` in UI primitives**
16 hits: `components/toast/toast-content.tsx:94-101`, `components/ui/dropdown-menu.tsx:108-131`, `components/ui/progress-link.tsx:90,202`, `components/ui/select.tsx:25`, `lib/shared/hooks/use-navigation-progress.ts:61,81,157,177`.
Fix: type them, then make `noExplicitAny` an error.

**T3 · Low · hand-maintained API types**
`lib/api/types.ts` (1,929 lines) duplicates the backend contract, which already generates OpenAPI (`nestjs-backend/src/scripts/generate-openapi`).
Fix: generate types from the OpenAPI file (new devDependency `openapi-typescript`). Proposal only; needs approval.

`strict: true` is on, the type-check passes, and typed routes are enabled.

## 5. Security

What is already right, so it stays that way: access JWT in memory only (`lib/bff-api-client.ts`); refresh token is an HttpOnly cookie scoped to `/api/auth` and stripped from JSON (`backend-proxy.ts` `removeRefreshTokenFromPayload`); Origin check on every BFF mutation (CSRF); HMAC-signed client IP that only trusts platform-owned headers; path-traversal guard (`SAFE_SEGMENT`); 1 MB body cap; upstream timeout; nonce + `strict-dynamic` CSP on all signed-in and auth pages; `frame-ancestors 'none'`; post-sign-in `next` limited to same-origin paths and to the user's own surface prefix (`lib/safe-redirect.ts`, `lib/auth/routes.ts:43`); JSON-LD escapes `<` (`components/seo/json-ld.tsx`); admin panel 404s on the main host; no secrets in `NEXT_PUBLIC_*`; `.env` and `.env.production` are not tracked.

**S1 · Medium · `'unsafe-inline'` scripts on marketing pages**
`proxy.ts` `buildCSP` falls back to `script-src 'self' 'unsafe-inline'` when there is no nonce (statically rendered marketing pages; external bundles pinned by SRI). It is a documented trade-off, but `/u/[handle]`, `/c/[handle]` and `/l/[slug]` render user-written text, so any future raw-HTML rendering there becomes script execution.
Fix: keep the trade-off, enforce the invariant: Biome `noDangerouslySetInnerHtml` as an error (the two current uses, `root-providers.tsx` and `json-ld.tsx`, keep their reasoned `biome-ignore`).

**S2 · Low · dev OTP variable set in the production env file**
`lib/auth/phone-otp.ts:17` drops `NEXT_PUBLIC_DEV_OTP_CODE` in production builds, and the API refuses test codes in production, but `.env.production` still defines it.
Fix: remove it from `.env.production` (your local file; I will not edit it).

**S3 · Low · `style-src 'unsafe-inline'`**
Needed by Radix/Tailwind runtime styles and the brand `<style>`. Accept.

## 6. Performance

Not measured yet: LCP, CLS, INP and bundle sizes. Phase 4 starts with `next build` + `npm run bundle:budget` and a Lighthouse pass on `/`, `/talent`, one `/@handle` page and `/company`. The app already reports Web Vitals (`components/providers/web-vitals.tsx`).

**P1 · Low · raw `<img>` on public profiles (kept on purpose)**
Checked 2026-12-07: the images already set width/height (no CLS), lazy-load the gallery and use the backend's resized variants (`w720`/`w320`). Their URLs are signed and expire, so routing them through the Next image optimizer would cache short-lived URLs and add server work for no gain. Decision: plain `<img>` for signed media, `next/image` for static assets (documented in `docs/FRONTEND_STANDARDS.md`).

**P2 · Low · code splitting (mostly done already)**
The company drawers (`create-campaign-drawer`, `campaign-detail-drawer`, `talent-profile-drawer`) and admin charts were already `next/dynamic`. The one remaining eager dependency, `qrcode` in `components/auth/two-factor-setup.tsx`, now loads on demand in parallel with the setup request: first-load JS gz `/home/profile` 410→400 KB, company security 352→343, admin security 347→339, staff MFA setup 227→217.

**P3 · Low · `(app)` root is `force-dynamic`**
Required for the per-request CSP nonce. Accept.

TanStack Query defaults are sensible (`lib/query-client.tsx`: 30 s stale time, capped retries, no refetch on focus, devtools loaded only in development).

## 7. UX states

`QueryState`, `ErrorPanel`, `EmptyState`, skeletons and the offline indicator exist and are used consistently. Forms share `@truecasting/validation`. Gaps:

**U1 · Medium · production client errors are invisible**
`app/(app)/error.tsx:19` and `app/global-error.tsx:19` only `console.error`.
Fix: report to a telemetry endpoint (like `/api/v1/telemetry/web-vitals`). There is no error endpoint on the API, so this needs a backend change you approve; otherwise out of scope.

N1 (segment error boundaries) is the other UX-state gap.

## 8. Accessibility

Biome a11y rules report 101 hits; many are false positives (for example `components/ui/data-table.tsx` rows already have `tabIndex` and Enter handling; `file-upload.tsx:101` is a `<label>` drop zone). Confirmed:

**X1 · Low · label lint hits (verified false positives)**
The 13 `noLabelWithoutControl` hits wrap the Radix `Switch`/`Checkbox` components, which render a `<button>`/`<input>`; a wrapping `<label>` names them (checked in jsdom with dom-accessibility-api: "Active", "KYC verified only"). Fixed in config: `inputComponents: ["Checkbox", "Switch"]`.

**X2 · Low · chart and illustration lint hits (verified false positives)**
The charts already use `role="img"` + `aria-labelledby`, per-point `<title>` and a captioned data table; the editorial illustrations spread `aria-hidden` through `svgProps`; the loader SVG sits inside an `aria-hidden` block.

**X4 · Medium · loading skeletons were silent (fixed)**
28 skeletons (`components/shared/skeletons.tsx`, `components/ui/query-state.tsx`, `components/admin/system/system-skeleton.tsx`) had `aria-label` on a generic `div`, which assistive technology ignores. They now have `role="status"`. The chat message list got `role="log"`; `desktop-layout.tsx` dropped a redundant `role="main"`.

**X3 · Low · remaining lint hits to triage**
27 `useAriaPropsSupportedByRole`, 18 `useSemanticElements` (custom calendar grid, segmented controls, search popovers), 3 `noAutofocus` (inside popovers; acceptable). Triage while enabling the rules (D2).

Contrast is not measured. 179 hard-coded hex colours on landing (see Y1) bypass the token system, so token-level contrast checks do not cover them. Check in the browser in Phase 4.

## 9. SEO

Strong already: a metadata helper with canonical URLs on all 20 public pages (`lib/shared/seo/metadata-generator.ts`), 19 `opengraph-image` routes, a sitemap including profiles and listings, JSON-LD on 7 pages, `noindex` on private surfaces via both metadata and `X-Robots-Tag`.

**E1 · Low** `app/robots.ts:9` disallows `/private/`, which does not exist. Remove it. Do not add the private surfaces there: blocking the crawl would hide their `noindex`.
**E2 · Low** `app/sitemap.ts:33` hard-codes `marketingLastModified`, which drifts. Acceptable; update it when copy changes.

## 10. Styling and UI

Tokens in `app/globals.css`, Radix + `cva` primitives in `components/ui`, dark mode via `next-themes` (269 `dark:` usages).

**Y1 · Low · hard-coded colours on landing**
179 arbitrary `-[#hex]` classes, concentrated in `components/landing/companies-hero.tsx` (36), `home-sections.tsx` (26), `marketing-kit.tsx` (14), `landing-footer.tsx` (13), `hero-section.tsx` (11), `components/auth/auth-layout.tsx` (8).
Fix: replace only where a token with the same value exists (no visual change; Figma-exact rule).

**Y2 · Low** 59 inline `style={{}}` uses, mostly data-driven sizes and colours. Leave them.

## 11. Testing

**Q1 · High · no component or end-to-end tests**
`jest.config.js` runs in the `node` environment over `lib/` and `packages/` only (`*.test.ts`). The 173 unit tests cover helpers well, but nothing renders a component or drives a flow. Untested end to end: phone/password/MFA sign-in, sign-up, staff sign-in, wallet purchase (Razorpay test mode), create listing, apply, chat unlock.
Fix: a second Jest project with `jsdom` + React Testing Library for components touched in Phase 4 (R1 first); a Playwright smoke suite (sign-in per surface, one core action each) against the local stack. New devDependencies: `@testing-library/react`, `@testing-library/user-event`, `jest-environment-jsdom`, `@playwright/test`. Needs approval.

**Q2 · Low** No coverage report or threshold. Add `--coverage` in CI without a threshold first.

## 12. DevEx

**D1 · High · no CI**
There is no `.github/` in the repository. Type errors, failing tests and bundle-budget regressions reach `main` unchecked.
Fix: `.github/workflows/ci-web.yml` running `npm ci`, `type-check`, `lint`, `format:check`, `check:slop`, `test`, `build`, `bundle:budget` on pushes and PRs. The backend has its own scripts; its CI is a separate task.

**D2 · Medium · lint does not lint**
`biome.json`: `"preset": "none"`, `"recommended": false`, React and Next domains `none`, a11y off; the 145 warnings never fail a run.
Fix, in stages so each PR is reviewable: (1) React hooks rules + `noDangerouslySetInnerHtml` + `noExplicitAny` as errors after R1/R2/T2; (2) Next rules (`noImgElement` after P1); (3) a11y as errors after X1–X3; then `lint` with `--error-on-warnings`.

**D3 · Medium** `npm run check` runs type-check, lint and slop, but not `format:check` or `test`. Add both.

**D4 · Low · no pre-commit hook**
`biome check --staged` covers it without Husky. Optional; adding a hook runner is a new dependency.

**D5 · Low** README is good (env section, scripts); docs drift is tracked in A5.

## Assumptions

1. Client-rendering the signed-in surfaces is deliberate (in-memory token); not treated as a defect.
2. Figma-exact UI: any visible change is called out as a bug fix (R1, N1).
3. Biome stays; no ESLint/Prettier.
4. New dependencies (Testing Library, Playwright, openapi-typescript) and anything needing a backend change (U1, N2's cookie) wait for explicit approval.
