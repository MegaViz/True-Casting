# Anti-slop audit (phase 1, read-only)

Date: 2026-11-30. Method: regex scans over `app`, `components`, `lib`, `my-expo-app/app|src`, `nestjs-backend/src`. Counts are files matched, not defects. Nothing was changed except this file. Not yet done: visual review in a browser/device, dependency-usage check (knip not installed), API response-shape review.

## Headline

The repo is closer to hand-built than the brief assumes. It already has a brand (`DESIGN.md`: crimson `#d7263d`, spotlight amber `#f2a93b`, ivory/velvet neutrals), a font pairing (Bricolage Grotesque + Plus Jakarta Sans, not Inter), one icon library per platform (lucide), 30 `prefers-reduced-motion` guards, and none of: `href="#"`, gradient text, empty catch blocks, TODO stubs, lorem/John Doe, invented stats, invented testimonials. The real work is concentrated in the landing hero layer and a few copy/code items.

## Findings

| # | Pattern | Severity | Where | Notes |
|---|---|---|---|---|
| 1 | Radial-gradient glows behind heroes | High | `components/landing/hero-section.tsx:182,185`, `companies-hero.tsx:238,458`, `home-sections.tsx:249`, `landing-media.tsx:81,258`, `landing-footer.tsx:113`, `auth/auth-layout.tsx:203`, `app/(landing)/landing.css:170-180,326` | Amber/crimson colored radial glows. Replace with flat velvet or image. |
| 2 | Scrim linear-gradients over photos | Low | `home-sections.tsx:727,755`, `marketing-kit.tsx:402,1221`, `auth-layout.tsx:199`, `landing.css:313` | Legit for text legibility over imagery. Keep. |
| 3 | Glassmorphism (`backdrop-blur`) | Medium | `landing-navbar.tsx`, `hero-section.tsx`, `companies-hero.tsx`, `cookie-*`, `shortlist-bar.tsx`, `desktop-sidebar.tsx`, `auth-layout.tsx`, `features/page.tsx` (20 files) | Sticky nav/sheets blur is functional; blur on cards and cookie dialog (`blur-2xl`) is decoration. |
| 4 | Heavy/glow shadows | Medium | `globals.css`, `hero-section.tsx`, `home-sections.tsx`, `landing-navbar.tsx`, `desktop-sidebar.tsx`, `mobile-layout.tsx`, `toast-item.tsx` (7 files) | Need per-line review for `shadow-xl/2xl` and `shadow-[0_0...]`. |
| 5 | `rounded-2xl/3xl` on everything | Medium | `hero-section.tsx`, `companies-hero.tsx`, `product-mockups.tsx`, `chat-workspace.tsx`, 7 landing/auth pages (11 files) | DESIGN.md scale is 8/12/16. No radius tokens are enforced. |
| 6 | Fake product mock UI | Medium | `components/landing/product-mockups.tsx` | Hand-built mock UI, not screenshots. Needs real screenshots from you. |
| 7 | Purple/indigo defaults | Low | `toast-item.tsx`, `toast-content.tsx`, `name-avatar.tsx`, `social-icon.tsx`, `auth/signup/page.tsx` | Toast "info" tint and avatar palette are off-brand. Social icon colors are brand colors of other companies, fine. |
| 8 | Entrance animations | Medium | `landing/reveal.tsx` consumers, `landing-navbar.tsx`, `contact-form.tsx`, `safety-tips-accordion.tsx`, auth pages, `mobile-layout.tsx` (21 files) | Scroll-reveal on landing sections is decorative. Accordion/dialog motion explains state, keep. |
| 9 | `globals.css` is ~8,000 lines | Medium | `app/globals.css` | Contains `elevate`/`seamless` in comments. Large size makes tokens hard to enforce. |
| 10 | Vague CTA | Low | `my-expo-app/app/(public)/welcome.tsx:78` "Get Started" | Web hits are body-copy "Learn more in our [policy]", acceptable. |
| 11 | Generic error copy | Medium | `app/(app)/error.tsx`, `toast-content.tsx`, `ui/query-state.tsx`, `lib/api/errors.ts`, `my-expo-app/src/api/errors.ts`, `nestjs-backend/src/core/errors/codes.ts`, `shared/utils/errors.util.ts`, `chat.gateway.ts` | "Something went wrong" fallback in 8 files. Backend already has a codes registry (`docs/ERRORS.md`), so fix is wiring specific messages. |
| 12 | `console.log` in prod paths | Low | `nestjs-backend/src/bootstrap/startup-banner.ts`, `config/env.validation.ts` | The other six hits are CLI scripts (seed, render-emails), where it is the output. |
| 13 | Buzzwords | Low | Only in `globals.css` comments (4). "unlock" appears in 37 UI files but means the paid "unlock chat" feature, so it is product vocabulary. | Keep "unlock"; remove the comments. |
| 14 | Emoji in UI | Unverified | `my-expo-app/src/components/brand/Logo.tsx:32` contains a star glyph | Scan crashed on Windows encoding after first hit. Needs rerun. |
| 15 | Duplicated logic web/mobile/backend | Unverified | `lib/api/errors.ts` vs `my-expo-app/src/api/errors.ts`, `packages/` | `packages/` exists. Needs a diff-based check. |
| 16 | Dashboard layouts (KPI row + chart + table) | Unverified | `components/admin/analytics-overview.tsx`, `company/page.tsx` | Needs visual review. |
| 17 | Mobile tab icons, safe areas, touch targets | Unverified | `my-expo-app/app` | Needs device/emulator review. |
| 18 | Dead routes (links to pages that don't exist) | Unverified | all | `#` hrefs are zero, but route targets not cross-checked. |

Not found (checked): gradient text, empty `catch {}`, `href="#"`, lorem/John Doe/Acme/example.com in UI, fake stat strings, testimonial components, Inter font, TODO/FIXME in app code (6 files matched `TODO|FIXME|HACK|XXX` in the first scan, but the second scan with the same words found none, so those were likely `XXX` placeholders such as phone masks).

## Proposed order and questions

Proposed: tokens file (map existing DESIGN.md values to CSS vars plus a radius and shadow scale), then remove glows and card blur (#1, #3, #4, #5), toast/avatar palette (#7), generic error copy (#11), mobile CTA (#10), then `ANTI-SLOP.md` and lint rules.

Needs your decision before I touch it:
- `product-mockups.tsx` (#6): replace with real screenshots (you supply), or remove the mockup sections?
- Landing page restructure (brief item 14): `FullLandingPage` order is hero, what-is, how-it-works, safety. That is already not the 7-block template, so I'd leave the structure alone. Agree?
- `DESIGN.md` and `PRODUCT.md` already exist. I'd extend them with tokens and the voice guide rather than create a competing file.

Real assets needed so far: product screenshots for the landing page (#6).

## Status after fixes (2026-11-30)

Fixed: hero/footer/auth/loader glows (#1), decorative blur on cookie UI, shortlist bar, popovers, hero pills (#3), heavy and colored shadows plus text drop-shadows (#4), purple/indigo in toasts, avatars, signup (#7), rainbow gradient avatars (now a flat four-color brand set), generic error copy (#11), mobile "Get Started" (#10). Added `ANTI-SLOP.md` and `npm run check:slop` (part of `npm run check`).
Verified clean: no emoji in UI strings (one checkmark glyph, one comment, one test fixture), no internal link points to a missing page.
Left on purpose: sticky-nav and dialog-overlay blur (functional), photo scrims, social-icon brand colors, `console.log` in CLI scripts and the startup banner, "unlock" (paid feature name).
Not done (needs you): `product-mockups.tsx` (real screenshots), `rounded-2xl/3xl` sweep (no radius tokens yet, risk of layout drift), dashboard and mobile visual review, duplicated-logic and unused-dependency review, entrance-animation trimming.
