# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Talent:** Influencers, actors, models, dancers, anchors, voice artists, directors, musicians, cinematographers, editors, makeup artists, and film crew (minors only via a verified guardian). They join and apply for free.
- **Companies:** D2C brands, marketing agencies, production houses, OTT teams, and casting directors in Hyderabad and the Telugu/Hindi/English market. They post listings free and spend credits to unlock direct chat with shortlisted talent.
- **Operations & Safety:** Super Admins (`Admin`) and Trust & Safety Moderators (`Support`).

## Product Purpose

True Casting unifies Brand Collaborations (influencer marketing) and Casting Calls (film, OTT, ads) into one verified marketplace launching in Hyderabad in English, Telugu, and Hindi. Success means talent can discover genuine opportunities and track applications transparently while keeping personal contact details masked until booking, and verified companies can review applicants and unlock direct chat safely.

## Positioning

One profile covers both Brand Collabs and Casting Calls, backed by verified company checks, masked contact privacy until booking, and transparent application tracking from Applied to Selected—built specifically for the Hyderabad and regional film/creator ecosystem.

## Operating Context

- Web app covers the marketing website, company web access, authenticated inbox/profile, and Super Admin panel; a separate React Native mobile app shares the NestJS API.
- Authentication supports two-step identifier (email or username) → password sign-in, self-serve sign-up, email verification, password reset, and lockout/rate-limit protection.

## Capabilities and Constraints

- `nestjs-backend/` is the sole API; the auth layer (Argon2id, refresh rotation with reuse detection, lockout, rate limits, anti-enumeration) remains intact and must not be weakened.
- Brand identity strings and colors come from `config/project.ts` (`project.*`) and CSS tokens in `src/styles/theme.css`.
- No invented testimonials, logos, or usage metrics may appear in copy.
- Tokens and personal data must never be stored in `localStorage` or `sessionStorage`.

## Brand Commitments

- **Name:** True Casting
- **Visual System ("Spotlight"):** Premiere Red (`#D7263D` light / `#FF5C70` dark), Spotlight Gold (`#F2A93B`), warm ivory canvas (`#FBF8F4`), velvet night (`#0B0910`), Fraunces display serif + Plus Jakarta Sans UI sans (with Telugu/Devanagari fallbacks).
- **Logos:** `/brand/true-casting-mark-light.svg`, `/brand/true-casting-mark-dark.svg`, `/brand/true-casting-wordmark-light.svg`, `/brand/true-casting-wordmark-dark.svg`.

## Evidence on Hand

- Authentic editorial photography under `public/images/landing/` (casting sessions, clapperboard, self-tape, makeup chair, director's chair, Hyderabad film crew, creator unboxing).
- Confirmed product specification in `docs/PROJECT_SPEC.md` and `AI_CONTEXT.md`.
- Absence: no live public usage counts, customer logos, or third-party testimonials exist yet and must not be fabricated.

## Product Principles

1. **Privacy & Safety First:** Contacts stay masked until booking; companies and talent go through verification.
2. **Dual-World Clarity:** Speak naturally to both film/OTT casting and creator/brand collaborations without feeling like generic B2B SaaS.
3. **Calm Precision:** Keep authentication and operational workflows focused, legible, and fast across desktop and mobile.
4. **Honest Proof:** Illustrate product mechanics clearly with labeled sample listings and real studio photography—never fake metrics.
