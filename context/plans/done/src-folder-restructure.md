---
last_updated: 2026-12-20
status: done
---
# Web app: `src/` folder restructure (pure refactor)

Goal: move the Next.js web app into `src/` with feature colocation. **No change** to behavior, UI, styling, routes, URLs or API contracts. Every step below is mechanical: move files with `git mv`, then rewrite import paths. No component logic is touched.

Scope: the web app only (`app/`, `components/`, `lib/`, `config/`, `types/`, `seed/`, `proxy.ts`). `nestjs-backend/`, `my-expo-app/` and `packages/` are not touched.

---

## 0. Audit findings (2026-12-20)

| Item | Finding | Impact on the plan |
| --- | --- | --- |
| Router | **App Router only**, Next.js **16.5.0**. No `pages/`. | Only `app/` moves. |
| Root layout | **There is no `app/layout.tsx` on purpose.** `(landing)/layout.tsx` and `(app)/layout.tsx` are two root layouts; `experimental.globalNotFound` + `app/global-not-found.tsx` cover the 404. | **Do not add** a `src/app/layout.tsx`. The target tree in the request shows one, but adding it would change rendering. |
| Middleware | Next 16 **`proxy.ts`** at the root (it replaces `middleware.ts`). It handles host routing, CSP nonce and noindex. | Move it to **`src/proxy.ts`**: with a `src/` folder, Next looks for it next to `app/`. Do not rename it to `middleware.ts`. |
| TypeScript | `tsconfig.json` (strict, `moduleResolution: bundler`), and `tsconfig.next.json` extends it (`next.config.ts` → `typescript.tsconfigPath`). | Update `paths` + `include` in `tsconfig.json`. `tsconfig.next.json` needs no change. |
| Path aliases | `@/*` → `./*` is used in **369 files**. `@components/*`, `@lib/*` and `@shared/*` are declared but **used 0 times**. `@truecasting/validation` → `packages/validation` (16 files). | Switching `@/*` to `./src/*` keeps every `@/lib/...` and `@/components/...` import resolving after the move. Remove the 3 unused aliases. |
| Relative imports | Only 26 non-icon files use `./` or `../` imports (listed in Phase 1). `next.config.ts` imports `./config/project`, `./lib/security-headers` and `./lib/site-config`. | Change those imports to `@/` **before** moving anything, so files can move independently. |
| Tailwind | **v4**, via `@tailwindcss/postcss`. There is **no `tailwind.config.*`**. Content comes from `@source` lines in `app/globals.css` (`../app`, `../components`, `../lib`, `../styles`) plus `@import "../packages/ui-tokens/src/tokens.css"`. | The `@source` paths still work after the move (`src/app/globals.css` → `../components` = `src/components`). The tokens import must become `../../packages/...`. Add `@source "../hooks"`, `"../providers"` and `"../services"`. |
| CSS | `app/globals.css`, `app/floating-overrides.css`, `app/(landing)/landing.css`, `components/ui/route-progress.css`, `components/ui/tabs.css` | They move with their folders. Their relative imports stay valid. |
| Lint / format | **Biome**, not ESLint. `npm run lint` = `biome lint app components lib config seed next.config.ts proxy.ts e2e playwright.config.ts`. `biome.json` ignores `!app/globals.css`. | Update the script paths and the ignore entry. |
| Tests | Jest has two projects. `unit` (roots `lib`, `packages`, `*.test.ts`) and `dom` (roots `app`, `components`, `lib`, `*.test.tsx`), with mapper `^@/(.*)$ → <rootDir>/$1`. Playwright tests live in `e2e/`. | Update the roots and the mapper. Add `src/app` to the `unit` roots, because colocated `*.test.ts` files land there. |
| Env | `.env`, `.env.example`, `.env.production` at the root. Env is read in `lib/server/config.ts`, `lib/site-config.ts` and `config/features.ts`. | `.env*` files stay at the root. Next reads them from the project root whatever `src/` contains. |
| API routes | `app/api/auth/[...path]`, `app/api/v1/[...path]` (BFF proxy), `app/api/health`, `app/.well-known/*` | Move as-is under `src/app/`. |
| Deploy | `vercel.json` → `functions: "app/**/*.{js,ts,tsx}"`. `nixpacks.toml` has no paths. | Change it to `src/app/**/*.{js,ts,tsx}`. |
| Scripts | `scripts/sync-project-config.mjs` reads `config/project.ts`. `scripts/check-anti-slop.mjs` scans `app` and `components`. `scripts/bundle-budget.mjs` matches `[project]/app/global-error` and `[project]/app/global-not-found`. `package.json` `test:e2ee` runs `lib/e2ee/engine.selftest.mts`. | Update all four. |
| Path-sensitive code | `lib/landing/media-scanner.ts` uses `process.cwd()/public`, which stays valid. `lib/icons.test.ts` uses `path.resolve(__dirname, "..")` as the repo root. `lib/server/csp.test.ts` imports `../../proxy`. | `icons.test.ts`: change `".."` to `"../.."` (test only). `csp.test.ts` still resolves (`src/lib/server` → `src/proxy`). |
| E2EE self-test | `lib/e2ee/engine.selftest.mts` runs under plain `node`, which does not understand the `@/` alias. | Move `lib/e2ee/` as one unit. **Do not change its relative imports.** |
| Shared packages | `packages/validation` and `packages/ui-tokens` are also used by `my-expo-app`. | They **stay at the root**. |
| `seed/demo/content` | Holds landing-page FAQ data (2 files), used only by the web app. | Colocate it into the landing routes (Phase 4), then drop `seed` from the scripts. |
| Unused but planned | `components/company/talent-quick-view.tsx` and `components/layout/language-menu.tsx` (both in `context/plans/figma-gaps.md` WC-10 and WC-2), and `components/ui/mascot.tsx` (in the `context/design.md` inventory). Nothing imports them. | **Not dead code: keep them.** Move them like everything else. |
| Truly dead | The 3 unused tsconfig aliases. The `lib/shared/config/index.ts` one-line barrel. `@source "../styles"` points to a folder that does not exist. | Listed in Phase 5. Remove only after you confirm. |
| node_modules | Not installed in this checkout. | Phase 0 starts with `npm ci`. |

### How usage was measured

I wrote a script that resolves every import (aliases, relative paths, `jest.mock`) across 654 files. It records which route folders reach each file, directly or through other files. Results for the 345 component and 140 lib files:

- **57** are used by exactly one route folder → page-local.
- **61** are used by several routes of **one surface** (admin, company, talent, auth or landing) → surface-local.
- **318** are used by two or more surfaces → global (`src/components`, `src/lib`, `src/hooks`, ...).
- The rest are tests, which move beside their subject.

---

## 1. Decisions to confirm before Phase 1

These are the places where your rules conflict with each other or with this codebase. The plan uses the **recommended** choice; tell me if you want the alternative.

| # | Question | Recommended (used in this plan) | Alternative |
| --- | --- | --- | --- |
| D1 | Where does a component go when **several pages of one surface** use it (for example `admin-ui.tsx`, used by 17 admin pages)? | **Nearest common route folder.** Example: `src/app/(app)/(admin)/admin/components/`. `src/components/` is kept for code used by 2+ **surfaces**. This follows both Rule 1 ("find a page's UI without leaving its folder") and Rule 2. | Rule 2 read literally: every 2+ page component goes to `src/components/common/`. That moves about 60 admin, company and talent files into the global folder. |
| D2 | File naming: your rule says PascalCase component files. The project uses **kebab-case** (`workspace-shell.tsx`), and `context/code-quality.md` documents it. | **Keep kebab-case.** Rule 7 forbids renaming. Windows is case-insensitive, so case-only `git mv` needs two steps. Renaming would also touch about 480 files and every import of them. | Rename to PascalCase in a separate follow-up PR (`git mv a.tsx tmp && git mv tmp A.tsx`). |
| D3 | "One component per file": many files export several components (`page-parts.tsx`, `skeletons.tsx`, `marketing-kit.tsx`). | **Out of scope.** Splitting them means rewriting modules, which Rule 7 forbids. | A separate follow-up PR. |
| D4 | Route group name: your target says `(marketing)`, the repo uses `(landing)`. | **Keep `(landing)`.** URLs are the same either way, and `(landing)` is referenced in `next.config.ts` comments, docs and context files. | Rename to `(marketing)` (URLs unchanged; doc churn). |
| D5 | Service layer: should single-surface API modules (`lib/api/admin.ts`, `platform.ts`, `system-ops.ts`) be colocated into routes? | **No.** Every domain module goes to `src/services/`. They are the data layer, one file per backend domain, and are shared through `keys.ts` and the cache. Rule 1's colocation applies to UI, hooks, utils and types. | Colocate the 3 admin-only modules under `admin/`. |
| D6 | Server-only modules (`lib/server/public-profile.ts`, used only by `/c/[handle]` and `/u/[handle]`) | **Stay in `src/lib/server/`.** That folder is the server-only boundary: BFF, CSP and the secrets config. | Colocate under `(landing)/utils/`. |

---

## 2. Target structure (final tree)

```text
True-Casting/
├── src/
│   ├── proxy.ts                         # Next 16 proxy (was ./proxy.ts)
│   ├── app/
│   │   ├── globals.css  floating-overrides.css
│   │   ├── global-error.tsx  global-not-found.tsx  manifest.ts  robots.ts  sitemap.ts
│   │   ├── .well-known/{apple-app-site-association,assetlinks.json}/route.ts
│   │   ├── api/{auth/[...path],v1/[...path],health}/route.ts
│   │   ├── (landing)/                   # public site, root layout #1
│   │   │   ├── layout.tsx  page.tsx  error.tsx  landing.css
│   │   │   ├── components/              # surface-shared: marketing-kit, landing-media, faq-section, legal-layout …
│   │   │   │   ├── shell/               # layout only: landing-shell, navbar, footer, footer-wordmark, layout-wrapper
│   │   │   │   ├── home/                # home page only: full-landing-page, hero, sections, site-schema
│   │   │   │   └── seo/                 # breadcrumbs, faq-schema, json-ld
│   │   │   ├── content/faq-data.ts      # was seed/demo/content
│   │   │   ├── utils/                   # media, media-scanner, og-image, schema-generator, contact-mailto
│   │   │   ├── companies/{page.tsx,opengraph-image.tsx,components/companies-hero.tsx}
│   │   │   ├── contact/{…,components/contact-form.tsx}
│   │   │   ├── faq/{…,components/faq-directory.tsx}
│   │   │   ├── features/{…,content/features-faq-data.ts}
│   │   │   ├── safety/{…,components/safety-tips-accordion.tsx}
│   │   │   └── about/ brand-collabs/ c/[handle]/ casting-calls/ community-guidelines/ cookies/ download/
│   │   │       guardians/ l/[slug]/ pricing/ privacy/ talent/ terms/ u/[handle]/   (unchanged)
│   │   └── (app)/                       # signed-in + auth, root layout #2
│   │       ├── layout.tsx  loading.tsx  error.tsx
│   │       ├── components/linear-loader.tsx
│   │       ├── settings/[[...slug]]/page.tsx
│   │       ├── auth/
│   │       │   ├── components/          # auth-layout, mfa-challenge, phone-input
│   │       │   ├── utils/               # phone.ts (+test), phone-otp.ts
│   │       │   ├── company/accept/components/company-invite-form.tsx
│   │       │   ├── forgot-password/components/floating-input.tsx
│   │       │   ├── reset-password/{components/password-input.tsx, utils/reset-token.ts (+test)}
│   │       │   └── sign-in/ signup/ staff/ unsubscribe/ verify-email/   (unchanged)
│   │       ├── (admin)/admin/
│   │       │   ├── components/          # admin-context, admin-ui, admin-header-tools, bar/line-chart, alert-list, dashboard-charts
│   │       │   ├── hooks/use-idle-timeout.ts
│   │       │   ├── utils/               # analytics.ts, permissions.ts (+tests)
│   │       │   ├── (settings)/components/labels-fields.tsx
│   │       │   ├── (settings)/settings/components/staff-account.tsx
│   │       │   ├── (settings)/settings/notifications/components/staff-settings.tsx
│   │       │   ├── (settings)/offensive-terms/utils/terms.ts
│   │       │   ├── analytics/components/  # analytics-overview, insight-views, insight-parts
│   │       │   ├── audit/utils/audit.ts
│   │       │   ├── reports/components/priority-pill.tsx
│   │       │   ├── system/{components/*, utils/system-helpers.ts}
│   │       │   ├── users/[id]/components/member-activity.tsx
│   │       │   └── verifications/{components/review-timer.tsx, utils/review-timer.ts (+test)}
│   │       ├── (company)/company/
│   │       │   ├── components/          # layout + 2+ company pages (see §4)
│   │       │   ├── utils/filter-buckets.ts
│   │       │   ├── listings/[id]/applicants/components/applicant-actions.tsx
│   │       │   ├── listings/[id]/edit/components/listing-editor.tsx
│   │       │   ├── settings/company/components/{company-profile-form,representative-id}.tsx
│   │       │   ├── settings/team/components/company-team.tsx
│   │       │   ├── talent/components/shortlist-bar.tsx
│   │       │   └── wallet/components/wallet-nav.tsx
│   │       └── (talent)/home/
│   │           ├── components/          # layout + 2+ talent pages (see §4)
│   │           ├── utils/               # attachments.ts, talent-completeness.ts (+tests)
│   │           ├── applications/components/invitations-section.tsx (+test)
│   │           ├── opportunities/components/opportunity-feed.tsx
│   │           └── profile/components/  # profile-hero, -inline-editor, -sidebar, -tab-panels, extra-social-adder
│   ├── components/                      # used by 2+ surfaces only
│   │   ├── ui/                          # primitives + icons/ (unchanged contents, minus 3 page-local ones)
│   │   ├── layout/                      # app shell, shell-config, settings-layout, language-menu
│   │   └── common/                      # cross-surface composites
│   │       ├── auth/  chat/  cookie-consent/  onboarding/  support/  toast/
│   │       └── account-screens.tsx, listing-view.tsx, page-parts.tsx, skeletons.tsx, …
│   ├── providers/                       # root-providers, theme, motion, cookie-consent, web-vitals, realtime, offline, responsive-layout
│   ├── hooks/                           # use-debounce, use-url-state, use-draft-save, …
│   ├── store/toast-store.ts
│   ├── services/                        # per-domain API modules + TanStack hooks (account, admin, billing, chat, …)
│   ├── lib/                             # api/ (client, errors, keys, types, hooks), auth/, e2ee/, realtime/, server/,
│   │                                    # upload/, validation/, seo/, toast/, utils.ts, format.ts, …
│   ├── config/                          # project.ts, features.ts, page-bottom-padding.ts
│   └── types/index.ts
├── packages/  public/  e2e/  test/  scripts/  docs/  context/  figma-designs/   # stay at root
├── my-expo-app/  nestjs-backend/                                                  # untouched
├── AGENTS.md  CLAUDE.md  AI_CONTEXT.md  README.md  .cursorrules  *.md            # stay at root
└── next.config.ts  tsconfig*.json  biome.json  jest.config.js  jest.setup.dom.ts
    playwright.config.ts  postcss.config.mjs  vercel.json  nixpacks.toml  package.json  .env*
```

`components/` folders inside `src/app/` are safe. A folder becomes a route only when it holds `page.tsx` or `route.ts`. **Never** give a colocated file one of Next's special names: `page`, `layout`, `loading`, `error`, `not-found`, `template`, `default`, `route`, `icon`, `apple-icon`, `opengraph-image`, `twitter-image`, `sitemap`, `robots` or `manifest`. None of the files moved by this plan has such a name. `icons/icon.tsx` stays in `src/components/ui`, outside `app/`.

---

## 3. Migration map (old → new)

Paths on the right are relative to `src/`. A test file (`*.test.ts(x)`) always moves with its subject; "(+test)" marks those.

Abbreviations: **A** = `app/(app)/(admin)/admin` · **C** = `app/(app)/(company)/company` · **T** = `app/(app)/(talent)/home` · **AU** = `app/(app)/auth` · **L** = `app/(landing)`

### 3.1 Phase 2: wholesale moves (no specifier rewrite needed)

| Old | New |
| --- | --- |
| `app/**` (159 files) | `app/**` |
| `components/**` (345) | `components/**`, then re-homed in 3.2 and 3.3 |
| `lib/**` (140) | `lib/**`, then re-homed in 3.2 and 3.3 |
| `config/project.ts`, `config/features.ts` | `config/project.ts`, `config/features.ts` |
| `types/index.ts` | `types/index.ts` |
| `proxy.ts` | `proxy.ts` |

### 3.2 Phase 3: global layers (import paths change)

| Old (`src/…` after Phase 2) | New (`src/…`) |
| --- | --- |
| `components/shared/{account-screens, account-settings (+test), approval-notice, blocked-accounts, brand-logo, chat-backup-section, error-reference, handle-editor, listing-view, notification-bell (+test), page-parts, page-transition, report-dialog, route-error, security-settings, segment-error (+test), sign-out-confirm-dialog, skeletons, slate-stat-card, social-icon, state-city-fields, verified-tick}.tsx` | `components/common/<same name>` |
| `components/support/{support-conversation, support-views, team-chat (+test)}.tsx` | `components/common/support/` |
| `components/toast/{toast-content, toast-item, toast-provider, toast-viewport}.tsx` | `components/common/toast/` |
| `components/cookie-consent-banner.tsx`, `components/cookie-preferences-dialog.tsx` | `components/common/cookie-consent/` |
| `components/company/chat/{agreed-terms-panel, chat-workspace, conversation, message-text}.tsx` | `components/common/chat/` |
| `components/company/unlock-chat-dialog.tsx` | `components/common/chat/unlock-chat-dialog.tsx` |
| `components/company/{company-setup-steps, company-work-steps}.tsx` | `components/common/onboarding/` |
| `components/talent/profile-links.tsx` | `components/common/profile-links.tsx` |
| `components/auth/{auth-header, onboarding-layout (+test), otp-input, reauth-dialog, two-factor-setup (+test)}.tsx` | `components/common/auth/` |
| `components/features/auth/{google-button, password-strength-meter}.tsx` | `components/common/auth/` |
| `components/settings/settings-layout.tsx` | `components/layout/settings-layout.tsx` |
| `components/layout/*` (9, incl. planned `language-menu.tsx`) | `components/layout/*` (unchanged) |
| `components/ui/*` except `floating-input`, `linear-loader`, `phone-input` | `components/ui/*` (unchanged; `mascot.tsx` kept) |
| `components/providers/{cookie-consent-provider, motion-provider, root-providers, theme-provider, web-vitals, web-vitals-lazy}.tsx` | `providers/` |
| `components/realtime/realtime-provider.tsx` | `providers/realtime-provider.tsx` |
| `lib/shared/providers/offline-provider.tsx` (+test) | `providers/offline-provider.tsx` |
| `lib/shared/contexts/responsive-layout-context.tsx` | `providers/responsive-layout-context.tsx` |
| `lib/shared/hooks/{use-debounce, use-navigation-progress, use-offline-detection, use-theme-transition, use-url-state}.ts` | `hooks/` |
| `lib/use-draft-save.ts` | `hooks/use-draft-save.ts` |
| `lib/shared/stores/toast-store.ts` | `store/toast-store.ts` |
| `lib/shared/toast/{constants, mutation-meta, sound, toast-api, types}.ts` (+`toast.test.ts`) | `lib/toast/` |
| `lib/shared/config/page-bottom-padding.ts` | `config/page-bottom-padding.ts` |
| `lib/shared/config/index.ts` (barrel: `export * from "./page-bottom-padding"`) | **deleted** (Phase 5). Its 2 importers (`layout/desktop-layout.tsx`, `layout/mobile-layout.tsx`) import `@/config/page-bottom-padding`. |
| `lib/shared/seo/metadata-generator.ts` | `lib/seo/metadata-generator.ts` |
| `lib/shared/utils/password-strength.ts` (+test) | `lib/password-strength.ts` |
| `lib/api/{account, admin, applications, auth, billing, catalog, chat (+test), company, invitations, listings, notifications, platform, safety, support, system-ops, talent-me, talent}.ts` | `services/<same name>.ts` |
| `lib/api/{client, errors (+test), hooks, keys, types}.ts` | `lib/api/` (unchanged) |
| Everything else in `lib/` not listed here or in 3.3 | `lib/` (same path) |

### 3.3 Phase 4: colocation into routes

**Admin (A)**

| Old | New | Used by |
| --- | --- | --- |
| `components/admin/admin-context.tsx` | `A/components/admin-context.tsx` | admin layout + 22 admin pages |
| `components/admin/admin-ui.tsx` | `A/components/admin-ui.tsx` | 17 admin pages |
| `components/admin/admin-header-tools.tsx` | `A/components/admin-header-tools.tsx` | admin layout |
| `components/admin/{alert-list, dashboard-charts}.tsx` | `A/components/` | admin dashboard (`A/page.tsx`) |
| `components/admin/{bar-chart, line-chart}.tsx` | `A/components/` | dashboard + analytics |
| `components/admin/{analytics-overview, insight-views, insight-parts}.tsx` | `A/analytics/components/` | analytics |
| `components/admin/labels-fields.tsx` | `A/(settings)/components/` | catalog + pricing |
| `components/admin/staff-account.tsx` | `A/(settings)/settings/components/` | settings/profile + settings/security |
| `components/admin/staff-settings.tsx` | `A/(settings)/settings/notifications/components/` | settings/notifications |
| `components/admin/member-activity.tsx` | `A/users/[id]/components/` | users/[id] |
| `components/admin/priority-pill.tsx` | `A/reports/components/` | reports + reports/[id] |
| `components/admin/review-timer.tsx` | `A/verifications/components/` | verifications + detail |
| `components/admin/system/{errors-panel, overview-panel, queues-panel, system-skeleton}.tsx` | `A/system/components/` | system |
| `components/admin/system/system-helpers.ts` | `A/system/utils/system-helpers.ts` | system |
| `lib/analytics.ts` (+test) | `A/utils/analytics.ts` | dashboard, analytics, payments |
| `lib/permissions.ts` (+test) | `A/utils/permissions.ts` | admin layouts + admin-context |
| `lib/review-timer.ts` (+test) | `A/verifications/utils/review-timer.ts` | verifications |
| `lib/audit.ts` | `A/audit/utils/audit.ts` | audit (also `lib/domain.test.ts`) |
| `lib/moderation/terms.ts` | `A/(settings)/offensive-terms/utils/terms.ts` | offensive-terms (also `lib/domain.test.ts`) |
| `lib/shared/hooks/use-idle-timeout.ts` | `A/hooks/use-idle-timeout.ts` | admin layout |

**Company (C)**

| Old | New | Used by |
| --- | --- | --- |
| `components/company/{company-search, credit-balance-card}.tsx` | `C/components/` | company layout |
| `components/company/dashboard-sections.tsx` | `C/components/` | company dashboard (`C/page.tsx`) |
| `components/company/{campaign-card, campaign-detail-drawer, create-campaign-drawer (+test), feature-listing-dialog}.tsx` | `C/components/` | layout, dashboard, listings, listings/[id] |
| `components/company/{add-to-shortlist, invite-talent, message-talent, talent-profile-drawer, talent-profile-view}.tsx` | `C/components/` | dashboard, talent, talent/[id], applications/[id], shortlists/[id] |
| `components/company/talent-quick-view.tsx` (planned WC-10, unused today) | `C/components/` | (company talent cards, once wired) |
| `components/company/{billing-details, razorpay-checkout}.tsx/.ts` | `C/components/` | settings/billing, wallet/buy, listings (through feature-listing-dialog) |
| `components/company/applicant-actions.tsx` | `C/listings/[id]/applicants/components/` | applicants |
| `components/company/listing-editor.tsx` | `C/listings/[id]/edit/components/` | edit |
| `components/company/{company-profile-form, representative-id}.tsx` | `C/settings/company/components/` | settings/company |
| `components/company/company-team.tsx` | `C/settings/team/components/` | settings/team |
| `components/company/shortlist-bar.tsx` | `C/talent/components/` | talent search |
| `components/company/wallet-nav.tsx` | `C/wallet/components/` | wallet, wallet/buy, wallet/orders |
| `lib/filter-buckets.ts` | `C/utils/filter-buckets.ts` | applicants + talent |

**Talent (T)**

| Old | New | Used by |
| --- | --- | --- |
| `components/talent/talent-header-search.tsx` (+test) | `T/components/` | talent layout |
| `components/talent/{application-detail-drawer, apply-form, opportunity-card, opportunity-drawer, setup-steps}.tsx` | `T/components/` | home, applications, listing/[id], opportunities, onboarding, profile |
| `components/talent/invitations-section.tsx` (+test) | `T/applications/components/` | applications |
| `components/talent/opportunity-feed.tsx` | `T/opportunities/components/` | opportunities |
| `components/talent/{profile-hero, profile-inline-editor, profile-sidebar, profile-tab-panels, extra-social-adder}.tsx` | `T/profile/components/` | profile |
| `lib/attachments.ts` (+test) | `T/utils/attachments.ts` | apply-form |
| `lib/talent-completeness.ts` (+test) | `T/utils/talent-completeness.ts` | home + profile |

**Auth (AU)** and the app shell

| Old | New | Used by |
| --- | --- | --- |
| `components/auth/{auth-layout, mfa-challenge}.tsx` | `AU/components/` | 9 auth pages |
| `components/ui/phone-input.tsx` | `AU/components/phone-input.tsx` | sign-in, signup, company/accept |
| `components/company/company-invite-form.tsx` | `AU/company/accept/components/` | company/accept |
| `components/ui/floating-input.tsx` | `AU/forgot-password/components/` | forgot-password |
| `components/features/auth/password-input.tsx` | `AU/reset-password/components/` | reset-password |
| `lib/phone.ts` (+test) | `AU/utils/phone.ts` | sign-in, signup, accept |
| `lib/auth/phone-otp.ts` | `AU/utils/phone-otp.ts` | sign-in, signup (+`signup/page.test.tsx`), accept |
| `lib/auth/reset-token.ts` (+test) | `AU/reset-password/utils/reset-token.ts` | reset-password |
| `components/ui/linear-loader.tsx` | `app/(app)/components/linear-loader.tsx` | `(app)/loading.tsx` |

**Landing (L)**

| Old | New | Used by |
| --- | --- | --- |
| `components/landing/{landing-shell, landing-layout-wrapper, landing-navbar, landing-footer, footer-wordmark}.tsx` | `L/components/shell/` | landing layout |
| `components/landing/{full-landing-page, hero-section, home-sections, how-it-works-section, safety-section}.tsx` | `L/components/home/` | home page |
| `components/seo/site-schema.tsx` | `L/components/home/site-schema.tsx` | home page |
| `components/landing/{marketing-kit, landing-media, media-context, editorial-illustrations, scroll-reveal, motion, product-mockups, legal-layout, listing-share-links}.tsx` | `L/components/` | 2+ landing pages |
| `components/faq/faq-section.tsx` | `L/components/faq-section.tsx` | 9 landing pages |
| `components/seo/{breadcrumbs, faq-schema, json-ld}.tsx` | `L/components/seo/` | landing pages only |
| `components/shared/support-menu.tsx` | `L/components/support-menu.tsx` | legal-layout |
| `components/landing/companies-hero.tsx` | `L/companies/components/` | /companies |
| `components/landing/contact-form.tsx` | `L/contact/components/` | /contact |
| `components/landing/safety-tips-accordion.tsx` | `L/safety/components/` | /safety |
| `components/faq/faq-directory.tsx` | `L/faq/components/` | /faq |
| `lib/landing/{media, media-scanner}.ts` | `L/utils/` | landing shell + media |
| `lib/seo/og-image.tsx` | `L/utils/og-image.tsx` | 19 landing `opengraph-image.tsx` |
| `lib/shared/seo/schema-generator.ts` | `L/utils/schema-generator.ts` | faq + seo components |
| `lib/shared/utils/contact-mailto.utils.ts` | `L/utils/contact-mailto.utils.ts` | support-menu |
| `seed/demo/content/faq-data.ts` | `L/content/faq-data.ts` | 8 landing pages + home |
| `seed/demo/content/features-faq-data.ts` | `L/features/content/features-faq-data.ts` | /features |

---

## 4. Promoted to shared vs kept local (with reasons)

**Promoted to `src/components/` (2+ surfaces):**

| Component(s) | Surfaces | Reason |
| --- | --- | --- |
| `ui/*` (≈40 primitives + `icons/`) | all | Design-system primitives |
| `layout/*`, `layout/settings-layout` | admin, company, talent | One app shell for all three workspaces; settings-layout is used by admin + company |
| `common/chat/*` + `unlock-chat-dialog` | company, talent | Same chat workspace on both sides. They sat in `company/` but talent chat pages import them |
| `common/onboarding/{company-setup-steps, company-work-steps}` | auth (signup), company (onboarding) | Signup reuses the company onboarding steps |
| `common/profile-links` | company, talent | Company talent view + talent profile editor |
| `common/auth/*` (auth-header, onboarding-layout, otp-input, reauth-dialog, two-factor-setup, google-button, password-strength-meter) | auth, admin, company, talent, root providers | Re-auth, 2FA and OTP are used in settings across surfaces, not only on auth pages |
| `common/support/*` | admin, company, talent | Support threads on all surfaces |
| `common/toast/*`, `common/cookie-consent/*` | both root layouts | Mounted by `root-providers` |
| `common/*` (account-screens, listing-view, page-parts, skeletons, report-dialog, security-settings, verified-tick, …) | 2-4 surfaces each | Checked file by file with the import graph |
| `providers/*` | both root layouts / all workspaces | State and context providers |

**Kept local:** 57 page-local and 61 surface-local files, listed in §3.3. In every case the import graph found no importer outside that route folder or surface.

**Exceptions** (would be local by usage, kept in a layer on purpose): `services/admin.ts`, `platform.ts`, `system-ops.ts`, `applications.ts`, `listings.ts`, `talent.ts` (D5); `lib/server/public-profile.ts` (D6); `lib/e2ee/*` (runs under plain node). `lib/domain.test.ts` stays in `src/lib/`, because it tests 5 modules from different places. Only its import paths change.

---

## 5. Implementation phases

Each phase ends green (all checks pass) and is **one commit**, so any phase can be reverted alone. Use `git mv` for every move. Quote paths, because `(`, `)`, `[` and `]` are special in shells.

### Phase 0: baseline (no file changes)

1. Run `npm ci`.
2. Record the baseline (save the output under `test-results/`, which is gitignored):
   - `npx tsc --noEmit > baseline-tsc.txt` (count of errors)
   - `npm run lint`, `npm run format:check`, `npm test`, `npm run check:slop`, `npm run check:project`
   - `rm -rf .next && npm run build > baseline-build.txt`, which records the **route table**
   - `npm run bundle:budget`
   - Start the app (`npm run dev`) and the API, then `npm run test:e2e`.
3. Work on a branch: `git switch -c refactor/src-structure`.

### Phase 1: make imports location-independent (no moves)

Rewrite every relative import to `@/…` in these files. **Do not touch** `components/ui/icons/**` (the folder moves as one unit) or `lib/e2ee/**` (plain-node self-test):

`components/admin/{analytics-overview, insight-views}.tsx`, `components/admin/system/{overview-panel, queues-panel}.tsx`, `components/landing/{footer-wordmark, hero-section, home-sections, how-it-works-section, landing-footer, landing-media, landing-shell, legal-layout, marketing-kit, product-mockups, safety-section}.tsx`, `components/layout/{content-header, desktop-layout, desktop-sidebar, main-layout, mobile-layout, mobile-sidebar}.tsx`, `components/seo/{breadcrumbs, faq-schema, site-schema}.tsx`, `components/support/team-chat.tsx`, `components/ui/{dialog, theme-toggle}.tsx`, `lib/api-error.ts`, `lib/api/*.ts` (all 19 that use `./client`, `../…`), `lib/auth-context.tsx`, `lib/realtime/receipts.ts`, `lib/shared/config/index.ts`, `lib/auth/qa-verification.test.ts`.

Find them with: `git grep -nE 'from "\.\.?/' -- components lib ':!components/ui/icons' ':!lib/e2ee'`

Verify with tsc, lint, test and build, then commit: `refactor(web): use @/ imports for cross-file references`.

### Phase 2: move into `src/` and repoint the tooling

```bash
mkdir src
git mv app src/app
git mv components src/components
git mv lib src/lib
git mv config src/config
git mv types src/types
git mv proxy.ts src/proxy.ts
```

Config edits (all mechanical):

| File | Change |
| --- | --- |
| `tsconfig.json` | `paths`: `"@/*": ["./src/*"]`; delete `@components/*`, `@lib/*`, `@shared/*` (unused, see Phase 5); keep `@truecasting/validation` as is. `include`: replace the `app/ components/ lib/ config/ seed/ types/ proxy.ts` entries with `"src/**/*.ts"`, `"src/**/*.tsx"`; keep `next-env.d.ts`, `e2e/**/*.ts`, `playwright.config.ts`, `.next/types/**/*.ts`. Until Phase 4, also keep `"seed/**/*.ts"`. |
| `next.config.ts` | `./config/project` → `./src/config/project`, `./lib/security-headers` → `./src/lib/security-headers`, `./lib/site-config` → `./src/lib/site-config`. In the comments, "root `proxy.ts`" → "`src/proxy.ts`". |
| `jest.config.js` | mapper `"^@/(.*)$": "<rootDir>/src/$1"`; `unit.roots`: `["<rootDir>/src", "<rootDir>/packages"]`; `dom.roots`: `["<rootDir>/src"]`. |
| `biome.json` | `"!app/globals.css"` → `"!src/app/globals.css"` |
| `package.json` | In `lint`, `format` and `format:check`, replace `app components lib config seed … proxy.ts` with `src seed next.config.ts e2e playwright.config.ts`. In `test:e2ee`, `lib/e2ee/engine.selftest.mts` → `src/lib/e2ee/engine.selftest.mts` (3 times). |
| `src/app/globals.css` | `@import "../packages/ui-tokens/src/tokens.css"` → `"../../packages/ui-tokens/src/tokens.css"`. The `@source "../app|../components|../lib"` lines still resolve. Add `@source "../hooks"; @source "../providers"; @source "../services";` now, so Phase 3 cannot drop classes. |
| `vercel.json` | `"app/**/*.{js,ts,tsx}"` → `"src/app/**/*.{js,ts,tsx}"` |
| `scripts/sync-project-config.mjs` | `path.join(rootDir, "config", "project.ts")` → `path.join(rootDir, "src", "config", "project.ts")`; update the 2 comments |
| `scripts/check-anti-slop.mjs` | `roots = ["src/app", "src/components", "src/providers", "my-expo-app/app", "my-expo-app/src"]`. If a new finding appears in a file that used to live in `lib/`, record it; do not fix it in this refactor. |
| `scripts/bundle-budget.mjs` | `[project]/app/global-error` → `[project]/src/app/global-error`, same for `global-not-found`. Confirm the exact key in `.next/server/app/**/page_client-reference-manifest.js` after the build. |
| `src/lib/icons.test.ts` | `path.resolve(__dirname, "..")` → `path.resolve(__dirname, "../..")` (2 places), so the repo-root checks keep meaning something |

Because every import is `@/…` and `@/*` now points to `src/*`, no import needs to change in this phase.

Verify with all checks plus `rm -rf .next && npm run build`. The route table must match `baseline-build.txt` exactly. Commit: `refactor(web): move web app into src/`.

### Phase 3: global layers (§3.2)

1. `mkdir -p src/{providers,hooks,store,services,components/common/{auth,chat,cookie-consent,onboarding,support,toast},lib/toast,lib/seo}`
2. Run `git mv` for every row of §3.2, tests included.
3. Rewrite import specifiers with a one-off codemod (scratch script, not committed). It builds a map from old module path to new module path (no extensions, `@/` form). It then replaces every exact `"@/<old>"` string in `src/**`, `e2e/**` and `test/**`. That covers `import`, `export … from`, dynamic `import()` and `jest.mock("…")`. Sketch:

   ```js
   // node codemod.mjs map.json
   import fs from "node:fs"; import { execSync } from "node:child_process";
   const map = JSON.parse(fs.readFileSync(process.argv[2], "utf8")); // { "@/lib/shared/hooks/use-debounce": "@/hooks/use-debounce", ... }
   const files = execSync("git ls-files src e2e test", { encoding: "utf8" }).split("\n").filter((f) => /\.(m?tsx?)$/.test(f));
   for (const f of files) {
     let s = fs.readFileSync(f, "utf8"), o = s;
     for (const [from, to] of Object.entries(map)) s = s.replaceAll(`"${from}"`, `"${to}"`);
     if (s !== o) fs.writeFileSync(f, s);
   }
   ```

   Directory barrels matter: `@/lib/shared/config` → `@/config/page-bottom-padding`.
4. Run `npx biome check --write src`. It only re-sorts the imports that changed (organize imports is on).
5. Confirm nothing points at the old paths: `git grep -nE '@/(components/(shared|support|toast|providers|realtime|settings|features|company/chat)|lib/shared|lib/api/(account|admin|applications|auth|billing|catalog|chat|company|invitations|listings|notifications|platform|safety|support|system-ops|talent-me|talent)")' -- src e2e test` must return nothing.

Verify with all checks, build and an identical route table. Commit: `refactor(web): split global components, providers, hooks, store and services`.

### Phase 4: colocate into routes (§3.3)

1. Run `git mv` for every row of §3.3, tests included. Create the `components/`, `utils/`, `hooks/` and `content/` folders first. Quote paths, for example `git mv src/components/admin/admin-ui.tsx "src/app/(app)/(admin)/admin/components/admin-ui.tsx"`.
2. Run the same codemod with the §3.3 map, then `npx biome check --write src`.
3. `seed/` is now empty: remove `seed` from the `lint`, `format` and `format:check` scripts and from `tsconfig.json` `include`.
4. Remove the folders left empty: `src/components/{admin,company,talent,auth,features,landing,seo,faq,shared,support,toast,providers,realtime,settings}` and `src/lib/{landing,moderation,shared}`. Run `find src -type d -empty`; git does not track empty folders, so this is cleanup only.
5. Confirm with `git grep -nE '@/(components/(admin|company|talent|landing|seo|faq|auth)/|lib/(landing|moderation|seo/og-image|analytics|permissions|review-timer|audit|attachments|talent-completeness|filter-buckets|phone"|auth/(phone-otp|reset-token)))' -- src e2e test`, which must return nothing.

Verify with all checks, build and an identical route table. Commit: `refactor(web): colocate page and surface components with their routes`.

### Phase 5: dead config cleanup (after you confirm)

These are the only removals. Each one is unused, checked by a project-wide search:

| Item | Evidence |
| --- | --- |
| tsconfig aliases `@components/*`, `@lib/*`, `@shared/*` | 0 imports use them (Phase 2 already drops them from `paths`) |
| `src/lib/shared/config/index.ts` barrel | Its 2 importers are repointed in Phase 3 |
| `@source "../styles"` in `globals.css` | There is no `styles/` folder, then or now. Harmless; removing it is optional |

**Kept on purpose (unused, but planned):** `talent-quick-view.tsx` (figma-gaps WC-10), `layout/language-menu.tsx` (WC-2), `ui/mascot.tsx` (design inventory).

### Phase 6: documentation

Required by AGENTS.md rule 2 ("If a context file disagrees with the code, the code wins: fix the file"):

| File | Update |
| --- | --- |
| `README.md` § Project Structure | Replace it with the section in §7 below |
| `context/folder-structure.md` | New web tree (from §2); remove the stale 2026-11-28 working-tree note; bump `last_updated` |
| `context/code-quality.md` | "Naming and layout" table: web imports `@/…` → `src/…` (drop the 3 aliases). Web routes: logic sits in the route's `components/`, surface-wide pieces in the surface root `components/`, cross-surface pieces in `src/components/common`. Folder-per-feature row. Lint scope `src seed …` → `src next.config.ts e2e playwright.config.ts`. Rule 5 `config/project.ts` → `src/config/project.ts`. Rule 10 `lib/api/errors.ts` → `src/lib/api/errors.ts`. |
| `AGENTS.md` repository map | First bullet: `` `src/` (`app/`, `components/`, `lib/`, `services/`, `providers/`, `hooks/`, `config/`, `proxy.ts`) `` |
| `context/features/*.md` "Related File Paths" | Rewrite old paths with the §3 map. Files: web-app-shell, forms-and-errors, admin-panel, marketing-site, chat, verification-and-kyc, talent-profile, notifications, catalog-and-config, auth-and-sessions, feed-and-search, applications-and-negotiation, mobile-app (web paths only) |
| `context/design.md`, `context/architecture.md`, `context/tech-stack.md`, `context/plans/{figma-gaps,auth-security,frontend-hardening}.md` | Update path mentions (active docs only) |
| `docs/WEB.md`, `docs/FRONTEND_STANDARDS.md` | Update path mentions |
| Leave as history | `context/plans/done/*`, `docs/plans/*`, `docs/*_AUDIT.md`, `AI_CONTEXT.md` (already marked pre-refactor in `context/context.md`) |
| `context/context.md` | Add this plan to "Active plans". When it is done, move this file to `plans/done/`. |

### Phase 7: final verification (all must pass)

| Check | Pass criteria |
| --- | --- |
| `npx tsc --noEmit` | Error count ≤ the Phase 0 baseline, with no new errors |
| `npm run lint` and `npm run format:check` | Pass |
| `npm test` (unit + dom) | Same test count as the baseline, all green. The colocated `*.test.ts` files under `src/app` must run; confirm with `npx jest --listTests` |
| `npm run test:e2ee` | Pass |
| `npm run check:slop`, `npm run check:project` | Pass |
| `rm -rf .next && npm run build` | Succeeds; the route table is **identical** to `baseline-build.txt` (`diff`), including static/dynamic markers |
| `npm run bundle:budget` | Within budget; per-route first-load JS within ±1% of the baseline |
| `npm run test:e2e` (Playwright) | Pass |
| Manual smoke test (dev) | `/`, `/talent`, `/companies`, `/faq`, `/privacy`, `/l/<slug>`, `/@<handle>`, `/auth/sign-in`, `/auth/signup`, `/home`, `/home/profile`, `/home/chat`, `/company`, `/company/talent`, `/company/wallet`, `/company/settings/billing`, `/admin`, `/admin/system`, `/admin/analytics`, `/admin/settings/security`, a 404 URL, `/api/health`, `/.well-known/assetlinks.json`. Each one: no console errors, and styling identical (Tailwind `@source` coverage) |
| Proxy | Response headers on `/` and `/admin` still carry CSP with a nonce, HSTS and `X-Robots-Tag` on private surfaces |

### Risks and how this plan handles them

| Risk | Mitigation |
| --- | --- |
| Tailwind drops classes from moved files | `@source` already covers `src/app`, `src/components` and `src/lib`; Phase 2 adds hooks, providers and services. Phase 7 compares the pages visually. |
| `proxy.ts` not picked up from `src/` | Check after Phase 2 that the CSP header is present. Next 16 expects it at the same level as `app/`. |
| A colocated file named like a Next special file | No moved file has such a name (checked). The convention in §7 forbids it. |
| Windows path quoting with `( ) [ ]` | Quote every path; use the Bash tool (Git Bash) for `git mv`. |
| Git rename detection on large commits | One logical step per commit; `git log --follow` works because the content does not change. |
| A `jest.mock("@/…")` string missed by the codemod | The codemod replaces quoted specifiers wherever they appear; the Phase 3 and 4 `git grep` checks catch leftovers. |

---

## 6. Effort

About 480 files move. Code edits are limited to import strings (codemod), about 12 config/script lines and 2 test path tweaks. Expect roughly half a day including verification, plus about 1 hour of docs.

---

## 7. Text to add to `README.md` (and a pointer from `AGENTS.md`)

```markdown
## 🗂️ Folder Structure & Conventions

The web app lives in `src/`. Config files, `public/`, `packages/` (shared with mobile), `docs/`, `context/` and all AI-context markdown stay at the repo root.

    src/
    ├─ app/            Routes only. page.tsx / layout.tsx stay thin.
    │  ├─ (landing)/   Public site (own root layout)
    │  └─ (app)/       auth/, (talent)/home, (company)/company, (admin)/admin (own root layout)
    ├─ components/     Used by 2+ surfaces only: ui/ (primitives), layout/ (app shell), common/ (composites)
    ├─ services/       One module per API domain: typed calls + TanStack Query hooks
    ├─ lib/            API client (lib/api), auth, e2ee, realtime, server-only BFF code (lib/server), utilities
    ├─ providers/      React context/state providers
    ├─ hooks/          Shared hooks
    ├─ store/          Zustand stores
    ├─ config/         project.ts (brand source of truth), feature flags
    ├─ types/          Shared types
    └─ proxy.ts        Next 16 proxy (host routing, CSP, headers)

**Where does new code go?** Put it in the *nearest route folder that contains every page using it*:

1. Used by one page → `that-page/components/` (also `hooks/`, `utils/`, `content/`, `types.ts`).
2. Used by several pages of one surface → that surface's root, for example `src/app/(app)/(company)/company/components/`.
3. Used by 2+ surfaces (for example company **and** talent) → `src/components/common/` (or `ui/` for a primitive, `layout/` for shell pieces).
4. When a page-local file gains a second user elsewhere, move it up (`git mv`) to the next level. Search with `git grep` before deciding.

**Rules**
- Import with `@/…` (maps to `src/`); no `../` across folders.
- Files and folders are kebab-case; components export PascalCase names; hooks `use-x.ts` → `useX`.
- Tests sit beside their subject: `*.test.ts` (logic, node) and `*.test.tsx` (components, jsdom).
- Never name a non-route file `page`, `layout`, `loading`, `error`, `not-found`, `template`, `default`, `route`, `icon`, `opengraph-image`, `sitemap`, `robots` or `manifest` inside `src/app/`: Next treats those names as special.
- There is deliberately no `src/app/layout.tsx`: each route group owns its `<html>`.
- API calls go through `src/services/*` hooks, never `fetch` in components.
```
