---
last_updated: 2026-12-20
status: in-progress
---
# Web frontend hardening plan

Source: [docs/FRONTEND_AUDIT.md](../../docs/FRONTEND_AUDIT.md) (finding IDs below refer to it).

## Status 2026-12-07 (branch `chore/frontend-hardening`)

Done: 0.1, 1.1-1.3, 1.4 (public and signed-out scope only), 2.2-2.5, 2.8, 2.10, 3.1 (HSTS/headers), 3.2 (rename only), 3.3 (except R5), 3.4, 3.6, close-out standards doc.
Closed with no code change after verification: 2.1 (R2 harmless), 2.6/2.7 (X1/X2 false positives; X4 skeleton roles fixed instead), 2.9 (signed media stays `<img>`; see standards). `loading.tsx` per surface dropped from 2.4: navigations are transitions, the shell already stays.

Open, needing a local database or a signed-in browser (the dev API points at the shared remote dev DB, and sign-in writes to it):
- 0.2 Lighthouse on `/company`; 0.3 browser repro of R1 (confirmed from the compiled output instead) and the Razorpay check for N5.
- 1.4 sign-in flows in Playwright.
- 2.11 splitting the large admin/company pages; 3.2 shared `useSurfaceGuard`; R5 stable ids for campaign deliverables; 3.5 landing hex colours (needs screenshot diffs).
Open, needing a decision: 2.12 (presence cookie), 2.13 (error endpoint), 3.7 (pre-commit hook), the `member` token in the www→apex redirect regex (`next.config.ts`: exclude `home` instead, or drop the list?).

## Ground rules for every step

- One concern per step; each step is one reviewable commit (`type(scope): summary`, per `context/code-quality.md`).
- No UI or behaviour change unless the step says "visible change" and names the bug it fixes.
- Every step runs: `npm run type-check`, `npm run lint`, `npx biome format <touched files>`, `npm test`, `npm run build`, `npm run bundle:budget`. Once step 1.1 lands, CI runs the same list.
- Tests for everything touched. Unit tests for logic in `src/lib/`; component tests once step 1.2 lands.
- Format only the files the step edits (never a folder-wide `--write`).
- Update the matching `context/features/*.md` file in the same step (AGENTS.md rule 2).
- Next 16 APIs are checked against `node_modules/next/dist/docs/` before use.

## Stage 0: baseline (no code changes)

0.1 Run `next build` + `bundle:budget`; record first-load JS per surface in this file.
    Baseline 2026-12-06 (`f29d181`): build passes, budget passes. First-load JS gz: dashboards 289-409 KB (max `/home/profile` 409 of 415 allowed; `/company/settings/company` 359 of 365), auth 214-266 KB, marketing 214-229 KB (budget 250), CSS 52-55 KB.
0.2 Lighthouse (mobile) on `/`, `/talent`, one `/@handle`, `/company`: LCP, CLS, INP, a11y score. Record them.
0.3 Reproduce R1 (talent header search) and R2 (banner reorder) in the browser. Run one Razorpay test-mode checkout to settle N5.

## Stage 1: High

| Step | Findings | Change | Tests / proof | Approval |
|---|---|---|---|---|
| 1.1 | D1, D3 | `.github/workflows/ci-web.yml`: `npm ci`, type-check, lint, format:check, check:slop, test, build, bundle:budget on push + PR. Add `format:check` and `test` to `npm run check`. | Green run on a branch | none |
| 1.2 | Q1 (a) | Second Jest project: `jsdom`, `*.test.tsx` under `src/components/` and `src/app/`, RTL setup file. Existing node project unchanged. | One smoke render test | **new devDeps**: `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`, `jest-environment-jsdom` |
| 1.3 | R1 | Remove the stale `useMemo` in `src/app/(app)/(talent)/home/layout.tsx` (React Compiler memoises). **Visible change (bug fix):** the search field keeps typed text and submits it. | RTL test: type, assert value and pushed URL; browser before/after | none |
| 1.4 | Q1 (b) | Playwright smoke suite in `e2e/`: talent phone-OTP sign-in (dev OTP), company sign-in, staff sign-in + MFA, one core action per surface. Runs locally against the dev stack; CI job added later when the backend stack is available in CI. | Suite passes locally | **new devDep**: `@playwright/test` |

## Stage 2: Medium, grouped by concern

**Correctness and lint (D2 stage 1, R2, R3, T2, S1)**
2.1 Fix R2 (banners/catalog column memos) with a component test for reorder.
2.2 Type the 16 `any` hits (T2).
2.3 `biome.json`: enable `useExhaustiveDependencies`, `useHookAtTopLevel`, `noExplicitAny`, `noDangerouslySetInnerHtml` as errors. Intentional triggers get `biome-ignore` with the reason (audit R3 lists them).

**UX states (N1)**
2.4 `error.tsx` in `admin/`, `company/` and `home/`, rendered inside the shell and reusing `ErrorPanel`; `loading.tsx` there reusing existing skeletons. **Visible change (bug fix):** sidebar and header stay visible on error and during navigation. Component tests for the error boundaries.

**Types at boundaries (T1)**
2.5 Zod schemas for the server-side public reads in `src/lib/server/public-api.ts` (talent profile, company profile, listing, sitemap indexes). Parse failure → `notFound()` and a server log line, never a cached broken page. Unit tests with good and drifted payloads.

**Accessibility (X1, X2, X3; D2 stage 3)**
2.6 Associate the 13 labels with their controls (`useId` + `htmlFor`). No visual change. RTL tests query by label.
2.7 Chart `role="img"` + summary label; `aria-hidden` on decorative SVGs.
2.8 Triage the remaining a11y hits; enable the a11y group as errors with justified ignores.

**Performance (P1, P2; D2 stage 2)**
2.9 `images.remotePatterns` for the media host; `next/image` with `priority` on profile hero/avatar (`u/[handle]`, `c/[handle]`, `name-avatar`), identical rendered size. Lighthouse before/after. Enable `noImgElement`.
2.10 `next/dynamic` for click-opened drawers/dialogs where the 0.1 report shows a win. Bundle report before/after.

**Structure (A1)** — only files already touched above
2.11 Split `pricing`, `catalog` and `company/talent` pages into section components and `columns.tsx`. Pure moves; existing and new tests stay green.

**Needs your decision (not started without it)**
2.12 N2: `tc_signed_in` presence cookie set and cleared by the BFF, plus a redirect in `src/proxy.ts`. Adds a cookie (update the cookie page).
2.13 U1: client error reporting. Needs a new API telemetry endpoint (backend change).

## Stage 3: Low (batched by area)

3.1 Headers: one source per security header (N4); `payment` policy on Razorpay paths only if 0.3 showed it is blocked (N5).
3.2 Auth surface: shared `useSurfaceGuard` hook (A2); rename `COMPANY_SIGN_IN` to `MEMBER_SIGN_IN` (A3). Unit-test the guard's redirect decisions.
3.3 Cleanup: unused imports, unused `serverActions` config, stale `member` token in the www redirect (A4); `/private/` in robots (E1); effect-as-handler in billing (R6); stable keys on editable lists (R5).
3.4 Docs: fix `/member` → `/home` and the CI claim in `context/` (A5).
3.5 Landing colours: replace hex classes only where an identical token exists (Y1). Screenshot diff to prove no visual change.
3.6 Coverage report in CI, no threshold (Q2).
3.7 Optional: `biome check --staged` pre-commit hook (D4; a hook runner is a new devDep).

## Close-out

- `docs/FRONTEND_STANDARDS.md`: the conventions now enforced (server/client boundaries, hooks and memo policy under React Compiler, data fetching and validation at boundaries, error/loading boundaries per surface, a11y rules, image rules, tokens, testing, CI gates).
- Change summary, remaining risks and a Definition of Done checklist in the final report.
- Move this file to `context/plans/done/`.

## Out of scope

NestJS and Expo code; generated API types (T3, proposal only); N3 (landing auth bootstrap) unless the bundle baseline makes it worth doing; S2 (`.env.production` is the owner's local file).
