---
last_updated: 2026-12-21
status: in-progress
---
# Plan: centralize web styling on Tailwind v4 (Phase 0 audit)

Scope: the Next.js web app (`src/`, `packages/ui-tokens/`). The Expo app (`my-expo-app/`) uses React Native StyleSheet + `src/theme/`; Tailwind there would mean adopting NativeWind, which is a separate decision and is out of scope here.

Baseline: `main` @ `e6a141d`. Numbers come from a read-only scan of 591 `.ts/.tsx` files (tests excluded) and every `.css` file in `src/` and `packages/ui-tokens/`.

## 1. Stack found

| Item | Finding |
| --- | --- |
| Tailwind | **v4.3.5 already**: `@import "tailwindcss" source(none)` + explicit `@source` list, `@tailwindcss/postcss`, no `tailwind.config.*`. No upgrade needed. |
| Next.js | 16.5, App Router (`src/app/`, route groups `(app)`, `(landing)`). |
| Helpers | `clsx`, `tailwind-merge` 3.7, `class-variance-authority` already installed; `cn()` lives in `src/lib/utils.ts` (107 importers). |
| UI libs | Radix primitives (dialog, dropdown, popover, select, switch, toast, tooltip, slot), shadcn-style `src/components/ui/`. No MUI, no styled-components, no CSS Modules. |
| Dark mode | `next-themes`, `attribute="class"`; `@custom-variant dark (&:is(.dark *))`. Semantic vars redefined in `:root` / `.dark`. |
| Lint/format | **Biome** (`tailwindDirectives: true`), not ESLint/Prettier. |
| Plain CSS | `globals.css` **6,417 lines**, `(landing)/landing.css` 652, `floating-overrides.css` 35, `ui/route-progress.css` 81, `ui/tabs.css` 56, `packages/ui-tokens/src/tokens.css` 74. |

## 2. Findings (before numbers)

| Metric | Count |
| --- | --- |
| Class-string literals (≥3 utilities) | 4,908 |
| Distinct class strings repeated in 2+ places | **526** (1,917 occurrences) |
| Arbitrary values `x-[…]` | **1,023** (218 colors, 478 px/rem, 13 `var()`) |
| Hex literals in TS/TSX | 227 |
| Raw palette classes (`text-emerald-600`, `bg-red-50`…) | 756 |
| `dark:` color overrides in TSX | 339 |
| Inline `style={{}}` | 70 in 27 files (most are dynamic, e.g. widths/positions; to verify one by one) |
| Dynamic class names (`text-${x}`) | 0 ✔ |
| CSS classes defined in global CSS | 344, of which **236 are referenced nowhere** in the repo (grep across `src`, `e2e`, docs) |
| `!important` in `globals.css` | 287 |
| `@apply` in `globals.css` | 55 (almost all in dead `form-grid-*` helpers) |
| Hex / rgba in `globals.css` | 469 / 127 |

### Structural problems in `globals.css`

1. **Tokens defined in three places**: `packages/ui-tokens/src/tokens.css`, two `:root` blocks (l.562, l.1298) and two `.dark` blocks (l.954, l.1322), plus `@theme inline` (l.256). Radius is declared in all three.
2. **Hidden radius trap**: `:root` sets `--radius-2xl` and `--radius-3xl` to `var(--radius-xl)` (16px), so `rounded-2xl` = `rounded-3xl` = 16px. Anyone mapping `rounded-[24px]` to `rounded-3xl` changes pixels.
3. **Duplicate keyframes** (last one wins today): `shimmer` ×5, `spin` ×3, `skeleton-breathe` ×2, `glow` ×2, `fade-in-up` ×2.
4. The header comment still describes a "legacy `tailwind.config.ts`" that no longer exists.
5. Sonner toast overrides (`[data-sonner-toast]`) remain, but `sonner` is not a dependency.

### Top arbitrary values (candidates for tokens)

| Value | Uses | Proposed token (keeps pixels identical) |
| --- | --- | --- |
| `text-[11px]` | 170 | `--text-2xs: 0.6875rem` → `text-2xs` |
| `text-[#F7F3EF]` | 66 (+82 hex total) | `--color-velvet-fg` (always-dark panels) |
| `text-[13px]` / `text-[15px]` / `text-[10px]` / `text-[14px]` | 28 / 22 / 17 / 5 | `text-xs2`/`text-sm2` style tokens, or `text-sm` where 14px |
| `rounded-[20px]` / `rounded-[24px]` / `rounded-[12px]` | 20 / 19 / 8 | `--radius-panel` (20), `--radius-hero` (24); 12px = `rounded-lg` here |
| `max-w-[1200px]` / `max-w-[1360px]` | 16 / 7 | `--container-page`, `--container-wide` → `Container` |
| `bg-[#0B0910]`, `bg-[#07060B]`, `bg-[#111114]`, `#16121C` | 15 / 4 / 5 / 12+ | `--color-velvet`, `--color-velvet-deep`, `--color-sidebar` (exists), `--color-ink` (exists) |
| `tracking-[-0.02em…-0.04em]`, `tracking-[0.08em/0.1em]` | 33 | `--tracking-display`, `--tracking-eyebrow` |
| `leading-[1.55/1.6/1.65]` | 16 | `--leading-body` |
| `z-[100]` | 6 | `--z-toast` / `--z-overlay` scale |
| Button `default` variant | 8 hex + 4 shadow arbitraries | `--color-primary-*` gradient + `--shadow-primary` tokens |

Raw palette status colors (`emerald`/`amber`/`red`, 756 uses) map to the existing `success`/`warning`/`destructive` + `*-muted`/`*-border` tokens. Each mapping must be checked against the current computed color: token values are not guaranteed to equal Tailwind's `emerald-600` etc.

### Top duplicated class strings → proposed home

| Pattern | Uses | Home |
| --- | --- | --- |
| `flex items-center gap-2` (+ `gap-1.5`, `gap-3`, `justify-between`, `flex-wrap` variants) | 71 / 42 / 29 / 15 / 15 / 13 / 11 | **leave inline.** Single-purpose layout utilities; wrapping them in `Stack` adds indirection without central value. Use `Stack` only where it removes ≥3 utilities. |
| `rounded-xl border border-border bg-card [p-3/p-4/p-5]` (+ `rounded-2xl … bg-surface-raised/60`) | ~49 files | **new `ui/card.tsx`** (cva: `tone`, `padding`) |
| `text-[11px] font-medium text-muted-foreground`, `text-xs font-medium text-muted-foreground`, `mt-1 text-xs text-muted-foreground`, `truncate text-xs text-muted-foreground`, `text-xs tabular-nums …` | 25 / 15 / 11 / 15 / 11 | **new `ui/text.tsx`** (cva `variant`: `caption`, `label`, `meta`, `stat`) |
| `text-sm/lg font-semibold text-foreground`, `font-display text-lg font-bold … tabular-nums` | 29 / 14 / 10 | `ui/text.tsx` `Heading` (`size`) |
| `h-3.5 w-3.5 shrink-0`, `h-4 w-4 text-muted-foreground` | 15 / 14 / 12 | `Icon` wrapper already exists (`ui/icons/icon.tsx`): add a `size`/`tone` variant |
| `grid gap-3 sm:grid-cols-2/3`, `grid gap-4 sm:grid-cols-2` | 16 / 12 / 12 | form-field grids: `Field` in `common/page-parts.tsx` already exists; add `FieldGrid` there |
| `flex justify-end gap-2` (dialog/form footers) | 15 | `ui/dialog-actions.tsx` already exists: route callers through it |
| `border-t border-border/60 bg-surface-raised/35` (landing bands) | 17 | `@utility band-muted` or landing `Section` |
| `font-semibold text-accent-text hover:underline` | 11 | `Button variant="link"` or `@utility link-accent` |
| `text-sm font-medium text-foreground` (form labels) | 11 | `ui/label.tsx` already exists |

Existing reusable parts to build on, not duplicate: `common/page-parts.tsx` (`PageTitle`, `Section`, `Field`, `DefinitionList`, `StatCard`), `ui/status-badge.tsx` (`StatusBadge`, `Pill`), `common/slate-stat-card.tsx`, `ui/button.tsx` (cva), `ui/dialog-actions.tsx`, `ui/empty-state.tsx`.

### Plain CSS: convert vs keep

| File / block | Verdict |
| --- | --- |
| 236 dead classes in `globals.css` (`btn-gel*`, `form-grid-*`, `mobile-*`, `skeleton-*` variants, `animate-delay-*`, `stagger-*`, `sidebar-*`, `toast-glow-*`, `card-modern/glass`…) | **delete** (est. 3,000+ lines) |
| Duplicate keyframes | **dedupe**, keep the last (effective) definition |
| Two `:root` / two `.dark` blocks + `tokens.css` | **merge** into `src/styles/theme.css` (one `@theme` + one `:root` + one `.dark`) |
| `landing.css` (scroll-reveal, `tc-*` motion, `<details>` animation) | **keep** (keyframes/complex selectors), move to `src/styles/landing.css`, register animation tokens in `@theme` |
| `route-progress.css` (nprogress overrides), `floating-overrides.css` (Radix floating) | **keep** → `src/styles/vendor-overrides.css` |
| `tabs.css` | review: likely convertible to `data-[state]` utilities in `tab-bar.tsx` |
| `@font-face RupeeFont`, print, reduced-motion, high-contrast, scrollbar rules | **keep** → `src/styles/base.css` |
| Sonner toast block | **delete** if no `data-sonner-toast` in rendered DOM (sonner not installed) |

## 3. Proposed token set (`src/styles/theme.css`)

Semantic names already in use are kept as is (renaming 4,900 class strings for naming purity is churn with no visual gain): `background`, `foreground`, `surface`, `surface-raised`, `surface-1/2/3`, `border`, `border-strong`, `accent`, `accent-soft`, `accent-text`, `text-secondary`, `muted-foreground`, `success|warning|info|destructive` (+ `-muted`, `-border`), `link`, `hover`, `selected`, `sidebar-*`, `chart-1..5`, `ink`, `paper`, `spotlight*`.

Added (each defined once in `@theme`, light/dark values in `:root`/`.dark`):

- Colors: `primary-from`, `primary-to`, `primary-border` (button gradient), `velvet`, `velvet-deep`, `velvet-fg` (always-dark editorial panels).
- Type: `--text-2xs` (11px), `--text-13`/`--text-15` named by role once usage is read (e.g. `--text-meta`, `--text-lead`); `--tracking-display`, `--tracking-eyebrow`; `--leading-body`.
- Radius: one scale only. Decide **D2** below.
- Layout: `--container-page` (1200px), `--container-wide` (1360px).
- Shadow: `--shadow-primary`, `--shadow-primary-hover` (from Button).
- z-index: `--z-dropdown`, `--z-overlay`, `--z-toast`.
- Motion: existing `--ease-*`/`--duration-ui`; `--animate-*` for every kept keyframe.

## 4. Migration batches (each visually identical, one commit each)

1. **CSS split + dead code**: create `src/styles/{theme,base,utilities,vendor-overrides,landing}.css`, imported from `src/app/globals.css`; merge token blocks; delete dead classes and duplicate keyframes. Biggest win, lowest risk (no TSX change).
2. **Tokens for top arbitraries**: add the tokens above, codemod exact-match arbitraries (`text-[11px]` → `text-2xs`, etc.). Mechanical, pixel-identical by construction.
3. **Button**: move gradient/shadow hex into tokens.
4. **Card**, 5. **Text/Heading**, 6. **Icon size/tone**, 7. **FieldGrid / DialogActions adoption**: one component per batch, callers migrated in the same batch.
8. **Status palette → semantic tokens** (only where computed colors match; list mismatches for approval).
9. **Always-dark velvet hex → `velvet-*` tokens** (landing + auth layout + sidebar).
10. Tooling + docs (see 6, 7).

Verification per batch: `npm run type-check`, `npm run lint`, `npm run format:check`, `npm run check:slop`, `npm test`, `npm run build`; Playwright screenshots of every route at 375 / 768 / 1440 in light + dark, diffed against a baseline captured before batch 1.

## 5. Decisions (all six approved 2026-12-21 as proposed)

- **D1 Folder names.** The brief asks for `src/lib/cn.ts`. `cn` already lives in `src/lib/utils.ts` with 107 importers. Proposal: keep it there (moving it is churn only). Create `src/styles/` as specified.
- **D2 Radius.** Today `rounded-2xl` and `rounded-3xl` both render 16px. Keep that quirk (pixel-identical), or restore Tailwind defaults (24px for `3xl`) and migrate callers? Restoring changes any element currently using `rounded-3xl`.
- **D3 Raw palette → semantic tokens.** Where `emerald-600` ≠ `--success` exactly, accept the token color (small visual shift, real centralization) or keep raw classes?
- **D4 Layout one-liners.** Proposal: do **not** wrap `flex items-center gap-2`-style strings in components; they are already the smallest unit. The "nothing duplicated" rule then applies to multi-property visual patterns (cards, text styles, panels), not layout atoms.
- **D5 Tooling.** The repo uses Biome, not ESLint/Prettier. Proposal: enable Biome's `nursery/useSortedClasses` (Tailwind class sorting) instead of adding Prettier + `prettier-plugin-tailwindcss` + an ESLint Tailwind plugin, which would run two formatters on the same files.
- **D6 Mobile.** Leave `my-expo-app/` out of scope (no NativeWind)?

## 6. Progress

### Batch 1: CSS split + dead code (done 2026-12-21, uncommitted)

- `src/app/globals.css` 6,417 → 16 lines (entry only). New: `src/styles/theme.css` 1,024, `base.css` 353, `vendor-overrides.css` 184, `components.css` 1,241, `utilities.css` 257; `landing.css` moved from `src/app/(landing)/` (627). `src/app/floating-overrides.css` merged into `vendor-overrides.css`. Total web CSS 7,309 → 3,773 lines.
- Removed: 241 unused classes (incl. `.tooltip`, used only as a word in comments), 35 duplicate/unused `@keyframes`, all Sonner toast rules + `--toast-*` vars (sonner not installed), the duplicate `:root`/`.dark` pair (identical values, asserted), 111 orphaned comments, stale `tailwind.config.ts` notes. `:root` motion tokens merged into the main `:root`.
- Kept on purpose: selectors where an unused class appears only inside `:is()`/`:not()` (removing a `:not(.x)` changes matching); `route-progress.css` and `tabs.css` stay colocated with their components (separate chunks; moving them changes cascade order vs global CSS).
- Proof (scripts kept outside the repo): Tailwind-compiled CSS of every entry, before vs after, compared declaration by declaration (context | selector | prop:value): 0 unjustified removals, 0 new declarations; every removal is a dead class, removed keyframe, Sonner rule, or merged duplicate. Order safety: every pair of unlayered rules whose order flipped was checked for equal specificity + same pseudo-element + same importance + class co-occurrence in source; 3 remain and each needs a skeleton/spinner class on an input or focusable element, which never happens (they render `div`s).
- Checks: `type-check` ✔, `lint` ✔ (warnings only, pre-existing), `build` ✔, `test` ✔ (one interaction test timed out under the parallel `check` run and passes alone). `format:check` and `check:slop` fail on pre-existing issues (CRLF in untouched TSX with `core.autocrlf=true`; radial-gradient in `og-image.tsx`); all changed files pass Biome. `biome.json` no longer ignores `globals.css`.
- Not done: screenshot comparison (CSS-level proof used instead).

Next: batch 2 (tokens for the top arbitrary values).

## 7. Docs to update when done

`README.md` "Styling Conventions" section, `context/design.md`, `DESIGN.md` token tables, `packages/ui-tokens/README.md` (merged into `src/styles/theme.css` or kept as the import source, per batch 1).
