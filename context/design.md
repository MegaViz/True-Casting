---
last_updated: 2026-12-20
status: stable
---
# Design system: "Spotlight"

Source of truth: `DESIGN.md` (rationale), `src/styles/theme.css` (`@theme inline` color/radius/font tokens, light + dark values; imported by `src/app/globals.css` with `base`, `vendor-overrides`, `components`, `utilities`), `packages/ui-tokens/src/tokens.css` (compact density tokens), `src/config/project.ts` (`colors` for brand constants). Mobile mirrors it in `my-expo-app/src/theme/{colors,typography}.ts`. Client designs live in `figma-designs/`: **match Figma exactly, add no extra flows** (see [guardrails.md](guardrails.md)).

## Colors

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| Premiere Red `--accent` / `--primary` | `#D7263D` (hover `#B81B31`, text `#B81B31`) | `#FF5C70` | Primary CTAs, focus ring, active state. Single-Spotlight rule: reserve for conversion actions and key states |
| Spotlight Gold `--spotlight` | `#F2A93B` (soft `#FEF3DF`, ink `#7A4A00`) | `#F7BD57` (soft `#2E2210`, ink `#FCD99A`) | Editorial highlights, verification accents |
| `--bg` | `#FBF8F4` warm ivory | `#0B0910` velvet night | Page canvas |
| `--surface` / `--surface-raised` | `#FFFFFF` / `#F7F3EE` | `#14111A` / `#1A1621` | Cards, wells, elevated layers |
| `--border` / `--border-strong` | `#E9E2D9` / `#D9CFC2` | `#2A2433` | 1px hairlines carry elevation |
| Ink / muted text | `#16121C` / `#6F6878` | `#F7F3EF` / `#9D95A6` | Text |

Use semantic Tailwind classes (`bg-surface`, `text-foreground`, `border-border-strong`, `text-text-secondary`, `bg-accent-soft`, ...). **Never hardcode hex** outside the tokens/brand config. Status colors have `*-muted` / `*-border` tokens (success, warning, info). Marketing utility surfaces: `.tc-stage` (hero spotlight), `.tc-velvet` (deep band), `.tc-grain-layer` (all in `src/styles/components.css`). Styling conventions: README "Styling Conventions".

## Typography

- Display: **Bricolage Grotesque** (`font-display`, CSS var `--font-display`) for headings; clamp(2rem, 3vw + .75rem, 3rem) hero, 1.75rem headline.
- UI/body: **Plus Jakarta Sans** (`font-sans`); body 14px / 1.5, label 13px / 500, helper 12px.
- Fallbacks: Noto Sans Telugu and Noto Sans Devanagari (en/te/hi product). Fonts are loaded in `src/lib/root-layout.ts` (`next/font`) and exposed through `fontClassNames`.

## Spacing, shape, density (tokens.css)

- Controls: `--control-height-sm/md/lg` = 28/32/40px (lg becomes 44px on coarse pointer ≤768px). Buttons default `h-control-md`, auth CTAs `h-control-lg`.
- Radius: controls/inputs 8px (`--radius-md`), cards/dialogs/popovers 12px (`--radius-lg`), sheets/hero frames 16px (`--radius-xl`), pills 9999px.
- Spacing: label gap 6px, field gap 16px, section gap 24px. Auth form max width 420px.
- Elevation: hairline borders + tonal stepping (`bg → surface → surface-raised`); cards and input fields stay flat without drop shadows (`--shadow-control: none`, `--shadow-card: none`); soft shadows reserved for floating overlays (`--shadow-modal`, dialogs, drawers, popovers, toasts).
- Motion: `--duration-ui` 150ms, `--ease-ui` cubic-bezier(0.2,0,0,1); respect `prefers-reduced-motion` (tokens collapse durations). GSAP/framer-motion are used for landing reveals; keep app UI motion subtle (press scale 0.985, color transitions).
- Icons: Unified `Icon` wrapper (`src/components/ui/icons/icon.tsx`) and per-icon tree-shakeable modules (`src/components/ui/icons/items/*.tsx`, re-exported via `src/components/ui/icons/index.tsx`), backed primarily by `@animateicons/react` (132 icons across `/lucide` and `/huge`) with `lucide-react` fallback for the 4 unmatched icons (`FolderKanban`, `IdCard`, `Library`, `Settings2`). Hover/focus/active animations are disabled under `prefers-reduced-motion` and optional (`animated={false}`) in dense tables.

## Components (`src/components/ui`)

Reuse before creating; do not add another component library. Inventory: button (CVA variants `default|secondary|destructive|outline|ghost|link|success|warning|info|none`; sizes `default|sm|lg|xl|icon|icon-sm|icon-lg`), input / floating-input / textarea / phone-input / combobox / multi-select / select / checkbox / switch / date-picker / calendar / file-upload, dialog / confirm-dialog / dialog-actions / popover / dropdown-menu / tooltip, table / data-table (TanStack), tabs / tab-bar, stepper, status-badge, empty-state, query-state, skeleton / spinners / linear-loader / workspace-loader, name-avatar, media-viewer, theme-toggle / theme-segmented-control, offline-indicator, route-progress, mascot. Compose classes with `cn()` from `src/lib/utils.ts`.

Conventions:
- Primary buttons: red gradient with top highlight; one primary action per view.
- Inputs: 40px `FloatingLabelInput`, hairline border, focus shifts border to `--ring`, inline validation messages.
- Server data states use `query-state` + skeletons from `src/components/common/skeletons.tsx`; empty states use `empty-state`.
- Toasts through `src/components/toast` / `src/lib/shared/toast`.
- Layout shells: `src/components/layout` (`workspace-shell`, desktop sidebar, mobile drawer/bottom dock); nav per surface comes from `shell-config.tsx`.
- Imagery: real photography under `public/images/landing/` with honest "Sample" labels. No tilted 3D SaaS windows, fake progress bars, placeholder avatar circles, invented logos/testimonials/metrics.

## Dark / light mode

`next-themes` with `attribute="class"` and `defaultTheme="system"` (`src/providers/root-providers.tsx`); Tailwind variant `@custom-variant dark (&:is(.dark *))`. Every new surface must define both modes via tokens (no `dark:` hex overrides). Theme switching uses View Transitions (`use-theme-transition`); do not add element transitions that fight the `theme-view-transitioning` freeze rule in `globals.css`. Some editorial panels are always dark (velvet).

## Surfaces

`<html data-surface="app|public">`: `app` for signed-in/auth (`src/app/(app)/layout.tsx`), `public` for marketing. Landing components use the marketing kit in `src/components/landing`; signed-in surfaces use `src/components/layout` + `src/components/shared`.

## Mobile

Same palette (`primary #D7263D`, `spotlight #F2A93B`, background `#FBF8F4`); fonts via `@expo-google-fonts/bricolage-grotesque` and `plus-jakarta-sans`; strings via i18next (en/te/hi).

## Known inconsistencies

- Many `!important` declarations remain in `src/styles/` (scrollbar, destructive-color and Radix overrides); see [plans/tailwind-centralization.md](plans/tailwind-centralization.md). `PRODUCT.md` still names Fraunces as the display serif while code uses Bricolage Grotesque.
