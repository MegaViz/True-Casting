---
last_updated: 2026-12-20
status: draft
---
## Purpose
The signed-in web application: Next.js 16 surfaces for talent (`/member`), companies (`/company`) and staff (`/admin`), the auth screens, the same-origin BFF proxy to the API, the typed API/query layer, theming and the realtime client. `draft` because the route groups were just reorganized under `src/app/(app)/` and are uncommitted. All three signed-in shells share `WorkspaceShell` (`bg-sidebar` outer frame—always-dark `#111114` via `[data-app-sidebar]` and `--sidebar` tokens in `src/app/globals.css`—with `.app-panel` `#ffffff` inner canvas and hairline border, and `border-l-[3px] border-brand bg-accent-soft` / `text-accent-text` active sidebar items).

## User Flow
- `src/proxy.ts` runs first: host routing (`admin.<domain>` serves `/admin/*`; `/admin` and `/auth/staff` on the main host 404 in production unless `ADMIN_ON_MAIN_HOST=true` or the request is on `*.vercel.app` with `NEXT_PUBLIC_ADMIN_URL` unset), per-request CSP nonce, security headers, noindex on private surfaces. The app root layout also supplies robots metadata and robots.txt lets crawlers read it.
- `src/app/(app)/layout.tsx` (force-dynamic, `data-surface="app"`) wraps `RootProviders` (theme, query client, auth context, toasts, offline). Each surface layout guards by account type/role and onboarding state, then renders the shared `src/components/layout` shell with a `ShellConfig` (nav groups, settings link) and `RealtimeProvider`:
  - `(talent)/home/layout.tsx`: talent only; routes `/home` (home feeds), `/home/opportunities`, `/home/listing/[id]`, `/home/applications[/id]`, `/home/chat[/threadId]`, `/home/profile`, `/home/settings`, `/home/onboarding`, `/home/support[/id]`. The header search is `src/app/(app)/(talent)/home/components/talent-header-search.tsx` (owns its state; submits to `/home/opportunities?q=`).
  - Each surface (`admin/`, `company/`, `home/`) has an `error.tsx` that re-exports `src/components/common/segment-error.tsx`: a failing page shows `ErrorPanel` with Try again inside the shell, so the sidebar and header stay usable. `src/app/(app)/error.tsx` remains the fallback for auth pages and layout crashes.
  - `(company)/company/layout.tsx`: company only; unfinished onboarding redirects to `/company/onboarding`; routes for dashboard, listings (`[id]`, `edit`, `preview`, `applicants`), applications, talent search/profile, shortlists, chat, wallet (`buy`, `orders`), settings, onboarding (+ `verification`).
  - `(admin)/admin/layout.tsx`: staff only; nav derived from `/admin/me/permissions`; 30-minute idle sign-out.
  - `auth/`: `sign-in`, `signup`, `forgot-password`, `reset-password`, `verify-email`, `staff` (+ `mfa-setup`, `accept`).
- Toasts (`src/components/common/toast/toast-provider.tsx`, `toast-viewport.tsx`, `toast-item.tsx`, `src/lib/toast/sound.ts`): Radix Toast anchored bottom-right (`fixed bottom-0 right-0`), wrapped in Framer Motion `<AnimatePresence>` with spring slide/scale transitions (`ToastItem`). Success toasts trigger a subtle Web Audio API ascending chime (`playSuccessToastSound`, unlocked on first pointer/key gesture via `primeToastAudio`) unless `{ sound: false }`. All talent/company/admin/account CRUD mutations in `src/lib/api/*` (and auth/contact actions) emit `successToast` via `MutationCache` or `showSuccessToast` (with `silent` options on autosave/chained steps to prevent duplicate toasts).
- Data: pages call hooks in `src/lib/api/*` (TanStack Query) → `src/lib/api/client.ts` → `/api/v1/*` BFF route → `BACKEND_URL`. 401 triggers one refresh under a per-scope Web Lock (`src/lib/bff-api-client.ts`, `src/lib/auth/session-scope.ts`); errors become `ApiError` with `code`, UI copy from `src/lib/api/errors.ts`.
- Suspended/maintenance states render `SuspendedScreen` / `MaintenanceBanner` (`src/components/common/account-screens.tsx`); pending/rejected approval shows `ApprovalNotice` (`src/components/common/approval-notice.tsx`). Verification, maintenance, SLA (`ReviewBanner`), and leadership (`AlertList`) banners stack cleanly on mobile viewports without side-by-side text squeezing.
- Mobile navigation (`src/components/layout/mobile-sidebar.tsx`, `mobile-layout.tsx`): unified scrollable drawer with frequency-ordered nav groups (Talent puts `Home`, `Applications`, `Chats`, `My profile` first; Company puts `Dashboard`, `Listings`, `Talent search`, `Shortlists`, `Messages` first; Admin groups `Operations`, `Platform`, `Account`), compact 2-column `Resources` (`FAQ`, `Contact us`, `Privacy`, `Public site`), scrollable `sidebarFooter`, and a pinned account/theme/sign-out footer with no duplicate `Settings` link. `CompanySearch` and `GlobalSearch` expose mobile search triggers in `ContentHeader`.

## API Endpoints Touched
BFF: `/api/auth/[...path]`, `/api/v1/[...path]`, `/api/health`. Everything else is proxied: see [api-routes.md](../api-routes.md).

## DB Models/Tables Touched
None directly.

## Plan/Tier Gating Logic (if applicable)
Access by `accountType` and staff role/permission (enforced in layouts and by the API). Company wallet/credits UI is shown only to companies; admin sections by permission.

## Related File Paths
- `src/proxy.ts`, `next.config.ts`, `src/app/(app)/**`, `src/app/api/**`, `src/app/globals.css` + `src/styles/*.css`, `src/app/global-error.tsx`, `src/app/global-not-found.tsx`.
- `src/components/layout/` (shell), `src/components/providers/` (`root-providers.tsx`, theme, cookie consent), `src/components/shared/` (including `sign-out-confirm-dialog.tsx` over `ConfirmDialog`), `src/components/ui/` (including unified `src/components/ui/icons/` wrapper over `@animateicons/react` + `lucide-react` fallbacks), `src/components/toast/`, `src/components/realtime/`.
- `src/lib/api/`, `src/lib/auth-context.tsx`, `src/lib/bff-api-client.ts`, `src/lib/auth/{routes,session-scope}.ts`, `src/lib/server/{backend-proxy,bff-security,config,public-api}.ts`, `src/lib/query-client.tsx`, `src/lib/root-layout.ts`, `src/lib/safe-redirect.ts`, `src/app/(app)/(admin)/admin/utils/permissions.ts`, `src/lib/shared/**`.
- Config: `.env.example` (all `NEXT_PUBLIC_*`, `BACKEND_URL`, `BFF_SHARED_SECRET`, `ADMIN_ON_MAIN_HOST`, `TRUSTED_CLIENT_IP_HEADER`), `tsconfig.json`, `tsconfig.next.json`, `vercel.json`.
- Docs: `docs/WEB.md` (partly stale about route paths), `docs/plans/PHASE_2_WEB.md`.
- Tests: `src/lib/**/*.test.ts` (`bff-security`, `safe-redirect`, `phone`, `permissions`, `format`, `domain`, `identity`, `api/errors`).

## Known Issues / Edge Cases
- `docs/WEB.md` and `AI_CONTEXT.md` still list `src/app/(talent)`, `src/app/(company)`, `src/app/(admin)` at the app root; the real paths are under `src/app/(app)/`. Old paths show as deleted in `git status` until the refactor is committed.
- Portal language switching changes the API locale only; UI strings are English until dictionaries exist.
- No "current subscription" view; no generated OpenAPI types; no Playwright/MSW suite.
- CSP: signed-in pages must stay dynamic so the nonce reaches scripts; new third-party origins must be added to `src/proxy.ts` env-driven lists, not hardcoded.
- **Performance (2026-12-05):** Shell, auth, and marketing components use `m` under `LazyMotion` (`MotionProvider`); E2EE (`src/lib/e2ee/use-e2ee.ts`) and campaign/talent drawers load dynamically on demand; marketing-only CSS lives in `src/app/(landing)/landing.css` while shared styles live in `src/app/globals.css`; `useCursorList` polls only page 1 (and skips hidden tabs); chat/support/company/admin lists rely on socket invalidation instead of polling intervals; `NameAvatar` sets `loading="lazy" decoding="async"`; save listing, shortlist, and notification read mutations apply optimistic updates with rollback; `src/providers/web-vitals-lazy.tsx` reports RUM Web Vitals to `POST /api/v1/telemetry/web-vitals`; `scripts/bundle-budget.mjs --check` enforces per-surface JS gzip budgets in CI.
- The BFF must never invent an `Origin`; cookie-bearing mutations from foreign origins are rejected (`CSRF_ORIGIN_BLOCKED`).
- Next.js 16 differs from older versions: read `node_modules/next/dist/docs/` before changing routing, caching or `src/proxy.ts`.
- Form actions and secondary buttons (`Cancel`, `Back`, submit/save actions) across member, company, and admin web surfaces align on the right (`justify-end`) with secondary buttons placed before primary actions.

## Figma gap implementation

The company workspace header and navigation include grouped search, notifications, a "+ Create campaign" action that opens `CreateCampaignDrawer` (right-side drawer), a single header verification badge with a combined profile + business verification tooltip (`ApprovalNotice variant="badge"`), the company name + role in the top-left brand menu (`brandTitle`/`brandSubtitle` beside the brand mark and in its dropdown) instead of a separate sidebar workspace card, brand-menu Support (`supportHref`/`supportBadge`), and company logo/profile identity in the account menu. The company invite acceptance route uses the existing auth shell. Company settings, billing, and checkout controls reflect the owner role. Member, company, and admin notifications live in `NotificationBell` (configured via `ShellConfig.notificationArea`, placed in the desktop sidebar header next to the brand menu and in the mobile top bar; standalone `/member/notifications` and `/company/notifications` pages were removed).

## Company portal layouts

All `/company/*` operational surfaces use space-efficient multi-column grids (`2-column` and `3-column` workbenches with sticky side rails and balanced KPI strips):
- `/company`: 6-column KPI ribbon + 3-column workspace (`LivePipeline` + recent listings | messages + recommended talent | verification, quick workspace & activity rail).
- `/company/listings`: 4-column clickable summary strip + 2-column listings table & launch rail; `[id]` uses a 5-column funnel + 2-column view/lifecycle rail; `[id]/edit` pairs the 3-step form with a sticky live draft summary; `[id]/applicants` pairs a collapsible/sticky filter rail with the status tabs & table.
- `/company/talent`: collapsible grouped filter rail (`FilterGroup`) + 3-column dossier cards with reach/engagement/rate strips.
- `/company/shortlists`: 2-column shortlist cards (with preview avatars & quick compare) + sticky create/summary rail; `[id]` adds a 3-column summary strip and 3-column cards.
- `/company/chat`: 3-pane inbox with All/Unread thread filter, "Ready to unlock" leads section, overview empty state, and `AgreedTermsPanel`.
- `/company/wallet` (`buy`, `orders`): 3-column wallet KPIs + 2-column ledger/entitlements rail, per-credit pricing cards + sticky GST invoice rail, and order summary strip.
- `/company/settings/<section>`: see "Settings view" below (old `?tab=` links redirect to the matching section).

## Two-factor and security (auth-security plan)
`src/app/(app)/auth/components/mfa-challenge.tsx` is the second step for the member sign-in, sign-up and staff sign-in; `reauth-dialog.tsx` provides `ReauthProvider` (in `RootProviders`) and `useReauth().run(action)`, which opens the dialog on `403 REAUTH_REQUIRED` and retries once; `two-factor-setup.tsx` (QR + key or email code, then recovery codes) is shared with `/auth/staff/mfa-setup`. `src/components/common/security-settings.tsx` is the member/company "Sign-in and security" section. The reset-password page reads the token from the URL fragment, removes it at once with `history.replaceState`, asks for an authenticator or recovery code on `RESET_SECOND_FACTOR_REQUIRED`, and links to the staff or member sign-in by `surface`. `src/proxy.ts` sends `Referrer-Policy: no-referrer` on the token pages.

## Settings view
One shared full-page layout, `src/components/layout/settings-layout.tsx` (`SettingsLayout`, plus `SettingsCard`/`SettingsRow` for row-style cards), replaces the app nav with a "Back to app" link, a settings search, grouped sidebar items, a Settings > Group > Page breadcrumb and the page title. Each role's `settings/layout.tsx` supplies its groups; the role layouts (talent, company, admin) render settings paths without `MainLayout` (the admin idle sign-out still runs). `PageHeaderActions` works inside it through `HeaderActionsProvider`.
- Talent `/home/profile` (tabbed: `Overview`, `Portfolio`, `Rates`, `Preferences`, `Account`, `Security`, `Privacy & data`, with inline section editing via `ProfileInlineEditor`); `/home/settings/*` redirects to the matching `/home/profile` tab or section so there is no separate talent settings shell.
- Company `/company/settings/{account,security,company,team,privacy}`; `company` and the Billing link (`/company/wallet`, also `/company/settings/billing`) are owner-only.
- Admin `/admin/settings/{profile,security,notifications}` (sections in `src/app/(app)/(admin)/admin/(settings)/settings/components/staff-account.tsx`), plus permission-filtered links to platform pages; `/admin/account` redirects.
- `/settings/<section>` (`src/app/(app)/settings/[[...slug]]`) forwards to the signed-in role's area; unknown sections 404 there.

## December 12 retest

A refreshed DONE or limited-browsing member session renders immediately across hard reloads via a CSP-nonced `<Script strategy="beforeInteractive">` boot refresh in `src/app/(app)/layout.tsx`, adopted once by `src/lib/bff-api-client.ts`, paired with a non-PII `NavHint` (`tc_nav_hint` / `tc_nav_hint_staff`, 30m TTL, no tokens/IDs/PII) so `home`/`company` layouts render the shell without flashing `WorkspaceLoader` for 3 seconds. `useCompany` uses a 60s `staleTime` and `src/lib/api/client.ts` fails fast (`SESSION_INVALID`) when refresh resolves null. The cookie banner stacks below modal dialogs so invitation actions stay reachable. Mobile responsive polish guarantees >= 44x44px interactive touch targets (`Button`, `Input`, `Select`, `Combobox`, `Dialog` close, `DataTable` sort buttons, inline actions), `TabBar`/`TabLinkBar` horizontal scroll chevrons when overflowing, single-row mobile application status tabs, unclipped `SlateStatCard` headers, >= 11px app typography labels, and `min-w-0` / `grid-cols-1` form grids.
