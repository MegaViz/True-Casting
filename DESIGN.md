---
name: True Casting — Spotlight
description: Brand collabs and casting calls in one place.
colors:
  primary: "#d7263d"
  primary-hover: "#b81b31"
  primary-dark: "#ff5c70"
  spotlight: "#f2a93b"
  spotlight-dark: "#f7bd57"
  ivory-bg: "#fbf8f4"
  ivory-surface: "#ffffff"
  ivory-raised: "#f7f3ee"
  ivory-muted: "#f1ece5"
  velvet-bg: "#0b0910"
  velvet-surface: "#14111a"
  velvet-raised: "#1a1621"
  ink: "#16121c"
  ink-muted: "#6f6878"
  border-warm: "#e9e2d9"
  border-velvet: "#2a2433"
typography:
  display:
    fontFamily: "Bricolage Grotesque, system-ui, sans-serif"
    fontSize: "clamp(2rem, 3vw + 0.75rem, 3rem)"
    fontWeight: 700
    lineHeight: 1.08
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Bricolage Grotesque, system-ui, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Plus Jakarta Sans, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Plus Jakarta Sans, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: 1.25
rounded:
  md: "8px"
  lg: "12px"
  xl: "16px"
  full: "9999px"
spacing:
  label: "6px"
  field: "16px"
  section: "24px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "#ffffff"
    rounded: "{rounded.md}"
    height: "40px"
---

# Design System: True Casting — Spotlight

## Overview

**Creative North Star: "Warm Ivory Stage & Velvet Screening Room"**

True Casting pairs the tactile warmth of an editorial casting call sheet (warm ivory `#FBF8F4`, crisp `1px` warm borders, Bricolage Grotesque display headings) with the depth of a velvet screening room (`#0B0910` lit subtly by Premiere Red `#D7263D` and Spotlight Gold `#F2A93B`). Light and dark themes share one cohesive studio grammar rather than drifting into generic cold SaaS grays.

**Key Characteristics:**
- Warm ivory light surfaces (`#FBF8F4`, `#FFFFFF`, `#F7F3EE`) and deep plum-velvet dark surfaces (`#0B0910`, `#14111A`).
- Expressive Bricolage Grotesque display typography paired with Plus Jakarta Sans UI controls and Noto Sans Telugu / Devanagari script fallbacks.
- Real studio, casting, and creator photography in grounded hairline frames—never tilted 3D SaaS windows or generic metric cards.

## Colors

The palette is restrained on task surfaces and commits to Premiere Red and Spotlight Gold only for primary actions, focus accents, and stage highlights.

### Primary
- **Premiere Red** (`#D7263D` light / `#FF5C70` dark): Primary CTAs, active stage indicators, focus ring, and brand mark anchor.

### Secondary
- **Spotlight Gold** (`#F2A93B` light / `#F7BD57` dark): Editorial highlights, verification accents, and warm ambient stage glow.

### Neutral
- **Warm Ivory** (`#FBF8F4`): Default light-mode page canvas.
- **Pure Paper** (`#FFFFFF`): Elevated cards and input wells in light mode.
- **Velvet Night** (`#0B0910`): Dark-mode canvas and always-dark editorial showcase panels.
- **Deep Ink** (`#16121C`) & **Muted Plum** (`#6F6878`): Primary and secondary typography on light surfaces.
- **Warm Ivory Ink** (`#F7F3EF`) & **Soft Slate** (`#9D95A6`): Primary and secondary typography on dark surfaces.

**The Single-Spotlight Rule.** Premiere Red stays reserved for primary conversion actions and key state markers so forms remain calm and unmistakable.

## Typography

**Display Font:** Bricolage Grotesque (optical size + width axes) with system-ui fallback.
**Body Font:** Plus Jakarta Sans with system-ui, Noto Sans Telugu, and Noto Sans Devanagari fallbacks.

**Character:** Expressive cinematic warmth in headings paired with crisp, legible geometry in form fields, labels, and status messages.

### Hierarchy
- **Display** (`500`, `clamp(2rem, 3vw + 0.75rem, 3rem)`, `1.08` line-height): Auth showcase headlines and marketing hero statements.
- **Headline** (`500`, `1.75rem`, `1.15` line-height): Auth form titles (`Welcome back`, `Create your account`).
- **Body** (`400`, `0.875rem`, `1.5` line-height): Form descriptions, helper copy, and legal notes.
- **Label** (`500`, `0.8125rem`, `1.25` line-height): Field labels, navigation links, and interactive tabs.

## Layout

Auth and operational routes live inside `100dvh` desktop viewports with comfortable breathing room, asymmetric balance (`1fr` task canvas + dedicated editorial showcase on `lg+`), and single-column focus on mobile (`< 1024px`) with zero horizontal overflow.

## Elevation & Depth

Surfaces rely primarily on `1px` warm hairline borders (`#E9E2D9` light / `#2A2433` dark) and subtle tonal stepping (`--bg` -> `--surface` -> `--surface-raised`), reserving soft shadows for elevated media frames and floating overlays.

## Shapes

- Controls and inputs use a compact `8px` (`--radius-md`) radius.
- Cards and framed photography use `12px–16px` (`--radius-lg` / `--radius-xl`).
- Status pills and step badges use full pill radii (`9999px`).

## Components

### Buttons
- **Shape:** `8px` (`--radius-md`), `40px` (`h-control-lg`) for primary auth CTAs.
- **Primary:** Premiere Red gradient with crisp top highlight border and full-contrast white text; avoid washed-out disabled primary buttons on untouched forms so inline validation stays responsive.

### Inputs / Fields
- **Style:** `40px` (`h-control-lg`) `FloatingLabelInput` with `--input` hairline border, leading icon, and clear inline validation alerts.
- **Focus:** Smooth border shift to `--ring` (`#D7263D` / `#FF5C70`).

## Do's and Don'ts

### Do:
- **Do** use Bricolage Grotesque (`font-display`) for primary headings and Plus Jakarta Sans for controls and body copy.
- **Do** ground brand showcases with real True Casting studio/creator photography from `public/images/landing/` and honest `Sample` labels.
- **Do** read brand copy and palette constants from `config/project.ts` and CSS tokens in `src/styles/theme.css`.

### Don't:
- **Don't** use tilted 3D generic SaaS dashboard windows, fake progress bars, or placeholder `A / M / J` avatar circles.
- **Don't** invent testimonials, company logos, or usage metrics.
- **Don't** hardcode colors outside CSS tokens or brand config.
