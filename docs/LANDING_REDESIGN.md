# True Casting: Marketing Website Redesign Specification

> Status: **Draft for build** · Owner: marketing website (`app/(landing)`, `components/landing`) · Written: 27 Nov 2026
>
> This is the single build reference for the redesigned public website: the
> sitemap, every page, every section in order, the final production copy, the
> delivered images, SEO metadata and the design system. Use the previews in
> each section and the asset index in §15. Follow the page build order in §13.
>
> Source of truth for every product claim: `True_Casting_Project_Document_v1.0.pdf`
> and `docs/PROJECT_SPEC.md`. Repository rules still apply (`AI_CONTEXT.md`):
> brand values from `config/project.ts`, colors from tokens in `app/globals.css`,
> and **no invented testimonials, logos, ratings or usage numbers**.

---

## Contents

1. [Positioning and voice](#1-positioning-and-voice)
2. [Sitemap and navigation](#2-sitemap-and-navigation)
3. [Design system for the redesign](#3-design-system-for-the-redesign)
4. [Image system (read before generating images)](#4-image-system)
5. [Global components: navbar, footer, CTA band, app badges](#5-global-components)
6. [Page: Home `/`](#6-page-home-)
7. [Page: For Talent `/talent`](#7-page-for-talent-talent)
8. [Page: For Companies `/companies`](#8-page-for-companies-companies)
9. [Product pages: Brand Collabs, Casting Calls](#9-product-pages)
10. [Trust pages: Safety, Parents & Guardians, Community Guidelines](#10-trust-pages)
11. [Pricing, Features, About, FAQ, Contact, Get the App, Legal, 404](#11-remaining-pages)
12. [SEO, schema and analytics](#12-seo-schema-and-analytics)
13. [Build order and acceptance checklist](#13-build-order-and-acceptance-checklist)
14. [Open decisions for the client](#14-open-decisions-for-the-client)
15. [Master image list](#15-master-image-list)

---

## 1. Positioning and voice

### 1.1 One-line positioning

**True Casting is where Telugu talent gets cast and gets collabs, and where
verified brands and production houses find them, safely.**

### 1.2 The two audiences (every page speaks to one, or routes to both)

| Audience | Who | What they want | What they fear | Primary CTA |
| --- | --- | --- | --- | --- |
| **Talent** | Influencers, actors, models, dancers, anchors, voice artists, directors, musicians, DOPs, editors, makeup artists, crew; child artists through a guardian | Real paid work, a profile that gets seen, knowing where an application stands | Fake casting calls, scams, sharing their number, being ignored | **Create your free profile** |
| **Companies** | D2C brands, ad agencies, production houses, OTT teams, casting directors | The right face, voice or creator, fast; one place to compare and hire | Wasting time on unvetted talent, juggling WhatsApp groups and spreadsheets | **Post an opportunity free** |

Secondary audience: **parents and guardians** of child artists (served by `/guardians`).

### 1.3 Message pillars (use these, in this order of priority)

1. **Free for talent.** No fee to join, build a profile or apply. Ever, in this version.
2. **Verified companies only for casting calls.** Every casting call comes from a company we have checked.
3. **Safe by design.** Contacts stay masked, only companies can start a chat, offensive messages are flagged, minors are guardian-run.
4. **One profile, two worlds.** One profile covers brand collabs and casting calls.
5. **Fair for companies.** Posting is free, viewing profiles is free; you pay one credit only to talk to someone, and get it back if they do not reply in 72 hours.
6. **Built for Hyderabad, in your language.** English, తెలుగు and हिन्दी.

### 1.4 Voice rules

- Confident, warm, direct. Short sentences. Speak to "you".
- Sound like the industry: "casting call", "audition", "showreel", "day rate", "collab", "rate card", "brief", "shortlist".
- Plain promises, never hype. No "revolutionary", "game-changing", "seamless", "unlock your potential", "leverage", "empower".
- Every safety claim must be a mechanism, not an adjective: write "your number stays hidden until you are booked", not "we keep you safe".
- No numbers we cannot prove: no "10,000+ creators", no star ratings, no "trusted by" logo walls, no testimonials until real, signed-off ones exist. Where a page needs social proof before launch, use **mechanism proof** (how verification works) or **founder/market proof** (why Hyderabad), never fake people.
- Sentence case for headings and buttons ("Post an opportunity free", not "Post An Opportunity Free").
- No emoji in UI copy. No exclamation marks except in a success toast.
- Refer to the brand as `{project.name}` in code. Never hardcode "True Casting" in components.

### 1.5 Words to use consistently

| Use | Not |
| --- | --- |
| Talent | users, creators (alone), artists (alone) |
| Company / companies | clients, employers, recruiters |
| Brand Collab | campaign (alone), sponsorship |
| Casting Call | audition post, job |
| Opportunity (umbrella for both) | gig, job |
| Unlock chat | buy contact, pay to message |
| Credit | coin, token, point |
| Verified | approved, certified, trusted |
| Parent or guardian | parent (alone) |

---

## 2. Sitemap and navigation

### 2.1 Final sitemap

Status legend: **New** = create, **Rebuild** = exists, rewrite fully, **Keep** = exists, restyle only.

| # | Route | Page | Status | Audience | Priority (sitemap) |
| --- | --- | --- | --- | --- | --- |
| 1 | `/` | Home | Rebuild | Both | 1.0 |
| 2 | `/talent` | For Talent | **New** | Talent | 0.95 |
| 3 | `/companies` | For Companies | **New** | Companies | 0.95 |
| 4 | `/brand-collabs` | Brand Collabs | **New** | Both | 0.9 |
| 5 | `/casting-calls` | Casting Calls | **New** | Both | 0.9 |
| 6 | `/safety` | Trust & Safety | **New** | Both | 0.9 |
| 7 | `/pricing` | Pricing & Credits | **New** | Companies | 0.85 |
| 8 | `/guardians` | Parents & Guardians | **New** | Guardians | 0.8 |
| 9 | `/features` | All Features | Rebuild | Both | 0.8 |
| 10 | `/faq` | FAQ / Help | Rebuild | Both | 0.85 |
| 11 | `/about` | About | Rebuild | Both | 0.7 |
| 12 | `/contact` | Contact | Rebuild | Both | 0.7 |
| 13 | `/download` | Get the App | **New** | Talent | 0.8 |
| 14 | `/community-guidelines` | Community Guidelines | **New** | Both | 0.5 |
| 15 | `/privacy` | Privacy Policy | Keep | Legal | 0.5 |
| 16 | `/terms` | Terms of Service | Keep | Legal | 0.5 |
| 17 | `/cookies` | Cookie Policy | Keep | Legal | 0.4 |
| 18 | `not-found` | 404 | Rebuild | Both | n/a |

Redirects: `/for-talent` → `/talent`, `/for-companies` and `/hire` → `/companies`, `/features#talent` anchors in old links → `/talent`, `/features#companies` → `/companies`. Add them in `next.config.ts` `redirects()`.

Not in scope: auth pages (`/auth/*`) and the dashboard. They inherit the new tokens but are not redesigned here.

**Why these pages.** Category leaders split the site by audience first (Upwork "Find talent / Find work", Fiverr "Join as a seller", Airbnb "Airbnb your home", Backstage "For talent / For casting"), then by product, then by trust. True Casting's main barrier to adoption is trust, so Safety and Guardians get their own pages instead of a section. Pricing gets its own page because companies always look for it, and the credit model needs explaining.

### 2.2 Primary navigation (desktop)

```
[Logo]   For Talent   For Companies   Product ▾   Safety   Pricing        Sign in   [Get the app]
```

**Product ▾** mega menu (two columns plus a feature card):

| Column 1: Opportunities | Column 2: Platform | Card |
| --- | --- | --- |
| **Brand Collabs**: Paid, barter and affiliate work with brands | **Trust & Safety**: How we keep every chat safe | Image `IMG-NAV-01` + "New to {name}? See how it works in 2 minutes" → `/#how-it-works` |
| **Casting Calls**: Film, OTT and ad roles from verified companies | **Credits & pricing**: Free to post. Pay only to chat | |
| | **All features**: Everything in one profile | |
| | **Parents & guardians**: Child artists, done right | |

Right side:
- Signed out: `Sign in` (text link → `/auth/sign-in`) + `Get the app` (primary pill → `/download`).
- Signed in: `Open dashboard` (primary pill). Keep the existing `useAuth` logic.
- Language switcher (`EN · తె · हि`) appears left of Sign in **only once Phase 2e i18n ships**. Leave the slot in the layout.

Behaviour: transparent over the hero, solid `--bg` with a hairline border and backdrop blur after 24 px of scroll; height 72 px desktop, 64 px mobile; the active page gets a 2 px Premiere Red underline.

### 2.3 Mobile navigation

Full-height drawer from the right: For Talent, For Companies, Brand Collabs, Casting Calls, Safety, Pricing, Parents & guardians, FAQ, About, Contact. Pinned at the bottom: `Get the app` (full-width primary) and `Sign in` (full-width outline). Sticky bottom CTA bar on long pages (`/talent`, `/companies`) after the hero scrolls out: one button matching the page's audience.

### 2.4 Footer navigation

| Talent | Companies | Product | Company | Help | Legal |
| --- | --- | --- | --- | --- | --- |
| For talent | For companies | Brand Collabs | About | FAQ | Privacy |
| Create a profile | Post an opportunity | Casting Calls | Contact | Safety | Terms |
| Get the app | Pricing & credits | All features | Press kit (later) | Report a problem | Cookies |
| Parents & guardians | Company verification | | | Community guidelines | |

---

## 3. Design system for the redesign

Keep the existing **"Spotlight"** brand (it fits the category). Upgrade the
execution to a big-tech product-marketing standard: fewer, larger ideas per
screen, real product UI, generous space, photography with a point of view.

### 3.1 Color (tokens already in `app/globals.css`; do not hardcode)

| Role | Light | Dark | Use |
| --- | --- | --- | --- |
| Background | Warm ivory `#FBF8F4` | Velvet night `#0B0910` | Page |
| Primary | Premiere Red `#D7263D` | `#FF5C70` | Primary buttons, active states, key words in headlines (max one per screen) |
| Highlight | Spotlight Gold `#F2A93B` | `#F7BD57` | Verified badge glow, underlines, the single "spotlight" moment per section |
| Deep band | `.tc-velvet` | `.tc-velvet` | One dark cinematic band per page (safety, final CTA) |

Rules: one red and one gold accent per viewport at most. No purple, no blue gradients, no neon glows, no gradient text except the hero's one phrase. Large surfaces stay neutral; color comes from photography.

### 3.2 Typography

| Style | Font | Size (desktop / mobile) | Weight | Use |
| --- | --- | --- | --- | --- |
| Display XL | Fraunces (`font-serif`) | 88 / 44 px, line-height 1.02, tracking -0.035em | 500 | Home hero only |
| Display L | Fraunces | 64 / 38 px | 500 | Page heroes |
| H2 | Fraunces | 48 / 32 px | 500 | Section titles |
| H3 | Plus Jakarta Sans | 22 / 20 px | 600 | Card titles |
| Eyebrow | Plus Jakarta Sans | 14 px, sentence case | 600, Premiere Red | Above H2 (no uppercase tracking) |
| Body L | Plus Jakarta Sans | 20 / 18 px, line-height 1.55 | 400 | Section intros |
| Body | Plus Jakarta Sans | 16 px, 1.6 | 400 | Everything else |
| Caption | Plus Jakarta Sans | 13 px | 500 | Image captions, "Sample" labels |

Telugu and Devanagari render with Noto Sans fallbacks already set in `lib/root-layout.ts`; test every heading at Telugu length (about 30 % longer).

### 3.3 Layout and spacing

- Container 1200 px (wide sections 1360 px), 24 px gutters mobile, 32 px tablet, 48 px desktop. No horizontal scroll at 360 px.
- 12-column grid. Section padding 128 px desktop, 80 px mobile. Header to content gap 64 px.
- Radius: cards 20 px, images 24 px, pills full. Shadows soft and warm (`rgba(110,10,25,0.12)`), never grey-blue.
- Alternate section rhythm: **light, light, velvet, light, light, CTA velvet**. Never two velvet bands in a row.

### 3.4 Components to build in `components/landing/marketing-kit.tsx` (extend, do not add a library)

| Component | Purpose |
| --- | --- |
| `PageHero` | Eyebrow, display title, intro, 1 to 2 CTAs, media slot (image or phone mockup), optional note line |
| `SectionHeader` | Eyebrow + H2 + intro, left or center aligned |
| `SplitFeature` | Text column + media column, alternates sides; bullet list of 3 mechanisms |
| `FeatureCard` | Icon, title, 1 to 2 line body, optional link |
| `BentoGrid` | 2 large + 4 small tiles mixing images and UI fragments |
| `StepTimeline` | Numbered steps (horizontal desktop, vertical mobile) with a progress line |
| `AudienceSwitch` | Talent / Companies segmented control that swaps a panel (used on Home "How it works") |
| `PhoneMockup` | Device frame that renders real product UI built in code (not a screenshot) |
| `StatusPill` | Applied, Shortlisted, Selected, Declined, Under review, Verified (colors from tokens) |
| `SampleTag` | Small "Sample" label for any illustrative listing, profile or chat |
| `CompareTable` | "Without vs with {name}" rows |
| `CtaBand` | Velvet band, H2, line, two buttons, app badges |
| `FaqAccordion` | Reuse `components/faq/faq-section.tsx` |
| `StoreBadges` | Official App Store + Google Play badges (`public/badges/`) with a "Coming soon" caption |

### 3.5 Motion

- Hero: headline word reveal (existing GSAP), product mockup rises 40 px and fades in over 900 ms.
- Sections: fade-up 12 px on enter, once, 400 ms, stagger 80 ms. Nothing loops, nothing pulses.
- `AudienceSwitch` crossfades 250 ms. `StepTimeline` line draws on scroll.
- Respect `prefers-reduced-motion` (handled in `app/(landing)/landing.css`).
- Performance budget: LCP < 2.5 s on 4G mobile, CLS < 0.05, no animation library added beyond GSAP and framer-motion already in the repo.

---

## 4. Image system

### 4.1 Art direction (applies to every image)

**"Warm cinema, real Hyderabad."** Images should feel like a still from a
well-shot Telugu film or a premium ad shoot: golden-hour or tungsten warmth,
deep shadows, one strong key light, shallow depth of field, a touch of film
grain. People are South Indian, mostly 18 to 35, with natural skin texture,
real clothing (kurtas, sarees, denim, streetwear, crew T-shirts) and
believable settings (studio floors, rooftops in Hyderabad, Old City lanes,
Hitech City offices, a dubbing booth, a makeup chair).

| Do | Do not |
| --- | --- |
| Natural expressions, mid-action (rehearsing, filming a reel, checking a phone) | Stock-photo grins at the camera, thumbs up |
| Warm palette that sits next to Premiere Red and Spotlight Gold | Cold blue office light, neon, purple |
| Real Hyderabad cues: Charminar silhouette far in background, Durgam Cheruvu bridge, auto-rickshaws, tea stalls | Generic Western cities, skyscraper clichés |
| Equipment: cinema cameras, ring lights, boom mics, clapperboards, reflectors | Fake brand logos, readable trademarks, celebrity look-alikes |
| Space for text (clean negative area on one side) | Busy frames edge to edge |
| Diverse body types, skin tones, ages (including a guardian with a teen) | Over-retouched plastic skin |

**Rule for AI-generated people:** they are illustrative only. Never caption
them with a name, a quote, a city-and-age line or anything implying they are
real users. Never use them in a testimonial layout.

### 4.2 Three image types

| Type | Code | How to produce | Where |
| --- | --- | --- | --- |
| **Photo** (realistic) | `P` | Generate (Midjourney / Imagen / Flux / etc.) or shoot | Heroes, audience pages, about |
| **Illustration** (cinema screen print) | `I` | Generate using the pricing illustration as the style reference. Use red, warm gold, ivory and deep plum, with bold silhouettes, fine halftone and transparent edges | Safety mechanisms, steps, and 404 |
| **Product UI** | `UI` | **Build in code** inside `PhoneMockup` (or design in Figma and export SVG). Do not generate UI with an image model: text comes out garbled and it will not match the real app | Every "this is the product" moment |

### 4.3 Technical spec

| Item | Spec |
| --- | --- |
| Folder | `public/images/landing/<page>/<id>-<slug>.<ext>` e.g. `public/images/landing/home/home-01-hero-talent.webp` |
| Master export | The original generated PNGs are kept outside the repo. The [image log](assets/image-log.md) records native sizes and final WebP export sizes |
| Delivered format | WebP photo sources for `next/image`, transparent WebP illustrations, PNG social share image |
| Max file size | Hero up to 250 KB, section images and larger illustrations up to 160 KB, small illustrations up to 80 KB |
| Ratios used | 16:9 (wide hero), 4:5 (portrait card), 3:2 (split feature), 1:1 (tiles), 9:19.5 (phone content) |
| Alt text | Use the alt text supplied with each image. Use empty alt text when the image is decorative and the adjacent copy conveys its meaning |
| Dark mode | Use the same transparent illustration in both themes. Check each asset against warm ivory and dark velvet |
| Faces | Eyes in the upper third; leave 40 % negative space on the text side |
| Provenance | See the [image log](assets/image-log.md) for generation prompts and source terms |

The previews below use repository-relative paths. In the app, use the same
paths starting at `/images/landing/`. For wide heroes with copy on the left,
anchor the crop toward the subject on the right and check it at mobile widths.

### 4.4 Prompt template (photos)

```
Cinematic photograph, [SUBJECT AND ACTION], [SETTING] in Hyderabad, India.
Warm tungsten and golden-hour light, single soft key light from [LEFT/RIGHT],
deep warm shadows, shallow depth of field, 35mm lens, subtle film grain,
color palette of deep crimson, warm gold, ivory and charcoal.
Natural skin texture, authentic South Indian features and styling,
candid moment, not looking at camera. Negative space on the [LEFT/RIGHT]
for text. No logos, no text, no watermarks. Aspect ratio [RATIO].
```

Negative prompt (where supported): `plastic skin, oversaturated, blue tint, neon, logos, text, watermark, extra fingers, distorted hands, celebrity likeness, stock photo smile, western city`.

### 4.5 Prompt template (illustrations)

```
Cinema screen-print illustration of [SUBJECT] in [RATIO]. Use the pricing artwork
as the style reference. Draw bold silhouettes in cinema red, warm gold, ivory
and deep plum, with fine halftone and paper grain. Keep the art legible at small
sizes on warm ivory and dark velvet. Use a transparent background with clear
margins. Avoid typography, logos and watermarks.
```

---

## 5. Global components

### 5.1 Navbar

See §2.2. Logo: `project.logos.wordmarkLight/Dark`. CTA copy: **Get the app**.

### 5.2 Footer

Layout: velvet background, top row = brand block (wordmark, tagline, one-line
mission, store badges) + six link columns (§2.4); bottom row = copyright,
social icons (only those filled in `project.social`), and the
existing "Ask AI about {name}" links (keep, they help AI discoverability).

**Brand block copy**

> **{project.name}**
> Brand collabs and casting calls in one place.
> Made in Hyderabad for Telugu talent and the people who hire them.

**Bottom row copy**

> © {year} {project.legalName}. All rights reserved. · Available in English, తెలుగు and हिन्दी.

### 5.3 Final CTA band (reused at the end of most pages)

Velvet band, background image `IMG-CTA-01` at 30 % opacity with a red-to-black
vignette.

> **Your next role is one profile away.**
> Free for talent. Free to post for companies. Verified where it matters.
>
> [Create your free profile] [Post an opportunity free]
>
> App Store · Google Play badges

Variants:
- Talent pages: "Your next role is one profile away." + `Create your free profile` only.
- Company pages: "Find the right face by Friday." / "Post your first opportunity in minutes. You only pay when you want to talk." + `Post an opportunity free` + `See pricing`.

### 5.4 App badges and pre-launch state

Until store links exist, `StoreBadges` shows both official badges, unlinked and
unmodified, with a "Coming soon" caption, and the primary CTA routes to `/auth/signup/user`
(web sign-up). Add `appStore` and `playStore` URLs to `config/project.ts`
(`project.apps`) so the switch is one config change. See §14.

### 5.5 Image: CTA band

**`IMG-CTA-01`** · Photo · 16:9 · 2400 × 1350
Empty film set at night after a wrap: a single tungsten fresnel light on a
stand pointing at an empty director's chair, haze in the air, warm pool of
light on a concrete floor, deep shadows everywhere else.
Prompt: *Cinematic photograph of an empty film set at night in Hyderabad, a single tungsten fresnel spotlight on a stand lighting an empty wooden director's chair, light haze, warm pool of golden light on a dark concrete floor, deep crimson and black shadows, 35mm, film grain, centered composition with wide negative space, no text, no logos, 16:9.*
Alt: "An empty director's chair under a single spotlight on a dark film set."

![An empty director's chair under a single spotlight on a dark film set.](../public/images/landing/shared/01-directors-chair.webp)

### 5.6 Image: nav menu card

**`IMG-NAV-01`** · Photo · 4:3 · 800 × 600
Close-up of hands holding a phone vertically, filming a dancer slightly out
of focus in the background on a rooftop at golden hour.
Alt: "A phone recording a dancer on a rooftop at sunset."

![A phone recording a dancer on a rooftop at sunset.](../public/images/landing/navigation/01-rooftop-dancer.webp)

---

## 6. Page: Home `/`

**Goal:** in 5 seconds a visitor knows what this is, that it is for them, and
that it is safe. Route talent to sign-up and companies to `/companies`.

**SEO**
- Title: `{name}: Brand collabs and casting calls in Hyderabad`
- Description: `Find paid brand collabs and casting calls from verified companies in Hyderabad. Free for talent. Free to post for brands and production houses. English, Telugu and Hindi.`
- Schema: `Organization`, `WebSite`, `MobileApplication` (once store links exist), `FAQPage` for the FAQ preview.

**Section order**

| # | Section | Background | Purpose |
| --- | --- | --- | --- |
| 1 | Hero | `.tc-stage` light spotlight | Promise + both CTAs + product |
| 2 | Audience split | Light | "I'm talent / I'm hiring" doors |
| 3 | Two ways to get work | Light | Brand Collabs vs Casting Calls |
| 4 | The problem | Light, dotted pattern | Why this exists |
| 5 | How it works | Light | Steps with Talent/Companies switch |
| 6 | Safety | **Velvet** | The trust mechanisms |
| 7 | Product tour (bento) | Light | Feature highlights |
| 8 | Who it is for | Light | Category chips with photos |
| 9 | Credits explained | Light card | Company fairness |
| 10 | Made for Hyderabad | Light, image right | Market + languages |
| 11 | FAQ preview | Light | 6 questions |
| 12 | Final CTA | **Velvet** | Convert |

### 6.1 Hero

Layout: left 6 columns text; right 6 columns a collage of one portrait photo
(`IMG-HOME-01`) with two floating `PhoneMockup` cards over it (a Casting Call
card and an application status card). On mobile: text, then the photo with one
card overlapping its bottom edge.

**Copy**

- Badge pill: `Now launching in Hyderabad · English, తెలుగు, हिन्दी`
- H1 (Display XL): **Get cast. Get collabs.** / *Get noticed.* (the last line in Fraunces italic with the gold underline, as today)
- Intro (Body L): `One profile for brand collaborations and casting calls. Apply free to opportunities from verified brands, agencies and production houses, and track every application from "Applied" to "Selected".`
- Primary CTA: `Create your free profile` → `/download` (pre-launch: `/auth/signup/user`)
- Secondary CTA: `I'm hiring talent` → `/companies`
- Note line (Caption, below CTAs, with a check icon each): `Free for talent` · `Verified companies` · `Your number stays private`

**Floating UI cards (built in code, each with `SampleTag`)**

Card A, Casting Call:
```
CASTING CALL · Verified company ✓
Lead role, Telugu web series
OTT production house · Hyderabad
Age 22–28 · Female · Telugu
Audition video required
[Apply]
```
Card B, application status:
```
My applications
Skincare launch reel          ● Shortlisted
Lead role, Telugu web series  ● Applied
Festive ad, jewellery brand   ● Selected
```

**`IMG-HOME-01`** · Photo · 4:5 · 1600 × 2000
A young Telugu actress (about 24) in a simple maroon kurta, sitting on a
wooden apple box in a studio, holding a printed script and reading lines
under one warm key light from the left; a blurred cinema camera and a C-stand
in the background; she is mid-line, focused, not looking at camera.
Prompt: *Cinematic portrait photograph of a young South Indian Telugu actress around 24, simple maroon cotton kurta, sitting on a wooden apple box in a film studio, holding a printed script and rehearsing lines, single warm tungsten key light from the left, blurred cinema camera and C-stand in background, deep warm shadows, shallow depth of field, 50mm, subtle film grain, palette of crimson, gold, ivory and charcoal, natural skin texture, candid, not looking at camera, negative space on the right, no text, no logos, 4:5.*
Alt: "A young actress rehearsing lines from a script in a film studio."

![A young actress rehearsing lines from a script in a film studio.](../public/images/landing/home/01-hero-talent.webp)

**Alternate hero image `IMG-HOME-02`** (optional A/B test or rotation)
· Photo · 4:5 · 1600 × 2000
A male creator (about 26) filming a reel on a Hyderabad rooftop at golden
hour with a phone on a small gimbal, ring light off to the side, city
skyline soft in the background.
Alt: "A creator filming a short video on a rooftop at sunset."

![A creator filming a short video on a rooftop at sunset.](../public/images/landing/home/02-rooftop-creator.webp)

### 6.2 Audience split ("Which one are you?")

Two large cards side by side (stacked on mobile), each 50 %, image fills the
top 60 % of the card.

- Eyebrow: `Start here`
- H2: **Two sides. One stage.**

Card 1 (Talent), image `IMG-HOME-03`
- Title: `I'm talent`
- Body: `Actors, creators, models, dancers, anchors, voice artists and crew. Build one free profile and apply to paid collabs and casting calls.`
- Link: `Explore for talent →` → `/talent`

Card 2 (Companies), image `IMG-HOME-04`
- Title: `I'm hiring`
- Body: `Brands, agencies, production houses, OTT teams and casting directors. Post free, review applicants free and pay only to start a conversation.`
- Link: `Explore for companies →` → `/companies`

**`IMG-HOME-03`** · Photo · 3:2 · 1800 × 1200
A group of four young performers in a rehearsal room (a dancer mid-stretch,
an actor reading a script, a woman recording a voice line into a phone, a
man adjusting a camera), warm window light.
Alt: "Performers warming up and rehearsing in a studio."

![Performers warming up and rehearsing in a studio.](../public/images/landing/home/03-performer-rehearsal.webp)

**`IMG-HOME-04`** · Photo · 3:2 · 1800 × 1200
A casting director (woman, about 38, glasses, cotton saree) and a brand
manager (man, about 32) at a table in a warm-lit office, looking at a laptop
of headshots, sticky notes and a printed brief on the table.
Alt: "A casting director and a brand manager reviewing headshots on a laptop."

![A casting director and a brand manager reviewing headshots on a laptop.](../public/images/landing/home/04-reviewing-headshots.webp)

### 6.3 Two ways to get work

Two-column `SplitFeature` pair, each with a phone mockup of the feed.

- Eyebrow: `Opportunities`
- H2: **Brand collabs and casting calls, in one feed.**
- Intro: `Switch between the two with one tap. Your profile already has everything both sides need.`

Column A: **Brand Collabs**
- Body: `Paid, barter, affiliate and reimbursement work with brands that want your audience. Every collab shows the #ad disclosure up front, so you always know what you are signing up for.`
- Bullets: `Filter by pay type, platform, city and language` · `Quote your rate and pitch in one tap` · `Share the live post link in chat when it is done`
- Link: `How Brand Collabs work →` → `/brand-collabs`

Column B: **Casting Calls**
- Body: `Film, OTT and ad roles posted only by companies we have verified. See the role, the scene requirements and any content disclosures before you apply.`
- Bullets: `Filter by role, age, gender and language` · `Upload or record your audition video in the app` · `Child roles carry an on-set guardian notice`
- Link: `How Casting Calls work →` → `/casting-calls`

Media: `UI` phone mockups `UI-HOME-01` (Collabs feed with filter chips "Paid", "Instagram", "Hyderabad") and `UI-HOME-02` (Casting Calls feed with a "Verified" badge on every card). Build in code, label `Sample`.

### 6.4 The problem

Keep the current structure (pitch left, 2×2 pain points right), refine copy.

- Eyebrow: `Why {name}`
- H2: **Talent is everywhere. Finding it safely is not.**
- Intro: `Hyderabad's film, OTT and creator economy runs on WhatsApp forwards and word of mouth. That works until you need the right face by Friday, or until you are new and nobody knows your name yet.`

| # | Title | Body |
| --- | --- | --- |
| 01 | Opportunities are scattered | Casting calls and brand briefs live in WhatsApp groups, DMs and Instagram stories. Talent misses roles. Companies miss talent. |
| 02 | Fake calls are common | Anyone can post "audition tomorrow, send photos". Talent, especially young talent, cannot tell real from fake. |
| 03 | Silence after applying | You send your profile and hear nothing. No status, no timeline, no way to follow up. |
| 04 | Hiring takes five tools | Forms, spreadsheets, calls and chats just to compare applicants, agree a rate and lock dates. |

Closing line under the grid (Body L, centered): **{name} puts all of it in one place, with verification and safety built in.**

No image (typographic section). Optional: `IMG-HOME-05` illustration below the grid on mobile only.

**`IMG-HOME-05`** · Illustration · 16:9 · WebP
A tangle of chat bubbles, phone numbers and paper flyers (shapes only, no
readable text) on the left, flowing through a single spotlight beam into one
neat card on the right.
Alt: "Scattered messages turning into one organised listing."

![Scattered messages turning into one organised listing.](../public/images/landing/home/05-messages-to-listing.webp)

### 6.5 How it works

`AudienceSwitch` with two tabs: `For talent` (default) / `For companies`. Each
tab is a 4-step `StepTimeline` with a phone mockup that changes per step on
desktop (sticky on the right while the steps scroll).

- Anchor: `#how-it-works`
- Eyebrow: `How it works`
- H2: **From profile to "You're selected" in four steps.**

**Tab: For talent**

| Step | Title | Body | UI |
| --- | --- | --- | --- |
| 1 | Build one profile | Add your photos, categories and languages. Influencers connect Instagram, YouTube or Facebook and add sample reels. Actors and crew add physical details, three photos and a showreel. | `UI-HOME-03` profile with Creator and Casting tabs |
| 2 | Apply in one tap | Your profile attaches itself. Add your quote and a short pitch. For casting calls, upload or record your audition video. | `UI-HOME-04` apply sheet |
| 3 | Negotiate if you need to | Not happy with the budget? Send your preferred amount with a reason. The company accepts or declines. | `UI-HOME-05` negotiation card |
| 4 | Track it to "Selected" | See every application move from Applied to Shortlisted to Selected. When a company wants to talk, they open the chat and you agree the terms. | `UI-HOME-06` timeline |

**Tab: For companies**

| Step | Title | Body | UI |
| --- | --- | --- | --- |
| 1 | Get verified | Sign up with your mobile number, verify your work email and upload your GSTIN and business proof. We review it, usually within 24 hours. | `UI-HOME-07` verification status |
| 2 | Post in three steps | Basics, requirements, budget. Our team reviews every listing before it goes live, then matching talent are notified. | `UI-HOME-08` 3-step form |
| 3 | Review applicants free | Profiles, reels, photos, audition videos, quotes and pitches, all free to view. Shortlist or decline in one tap. | `UI-HOME-09` applicant list |
| 4 | Unlock chat and hire | Spend one credit to start a chat with a talent. Agree the amount, deliverables and dates, then mark them selected. | `UI-HOME-10` chat with agreed-terms card |

CTA under the switch: talent tab `Create your free profile`; company tab `Post an opportunity free`.

### 6.6 Safety (velvet band)

Layout: H2 left with image `IMG-HOME-06` below it; right side a 2×3 grid of
mechanism cards with line icons in gold.

- Eyebrow: `Trust & safety`
- H2: **Safety isn't a feature. It's how the app works.**
- Intro: `Every rule below is built into the product, not written in a policy nobody reads.`

| Icon | Title | Body |
| --- | --- | --- |
| BadgeCheck | Verified companies | Companies verify their work email and business documents. Only verified companies can post casting calls. |
| EyeOff | Your contact stays private | Phone numbers, emails, social handles and links are hidden in chat until you are booked. |
| MessageSquareLock | Companies start the chat | No cold messages. You hear from a company only when it is serious enough to spend a credit on you. |
| Flag | Offensive messages are flagged | Our filter flags abusive language to the safety team automatically, with the context they need to act. |
| Users | Minors, guardian-run | Child artists' accounts belong to a parent or guardian. Their profiles stay hidden until consent is approved. |
| ShieldAlert | Report and block anywhere | Report a profile, a listing or a chat in two taps. Our moderators review every report. |

Link: `Read how we keep {name} safe →` → `/safety`

**`IMG-HOME-06`** · Photo · 3:2 · 1600 × 1067
Over-the-shoulder shot of a young woman on a sofa at home in the evening,
looking at her phone with a calm, relaxed expression; the phone screen is
glowing but blurred (no readable content); warm lamp light.
Alt: "A young woman calmly reading a message on her phone at home."

![A young woman calmly reading a message on her phone at home.](../public/images/landing/home/06-reading-at-home.webp)

### 6.7 Product tour (bento)

`BentoGrid`: 2 large tiles (each spans 2 columns) + 4 small tiles.

- Eyebrow: `Inside the app`
- H2: **Everything you need between the brief and the booking.**

| Tile | Size | Title | Body | Media |
| --- | --- | --- | --- | --- |
| A | Large | One profile, two tabs | A Creator tab for your platforms, niche and rate card. A Casting tab for your look, showreel and day rate. | `UI-HOME-03` |
| B | Large | Audition from your phone | Record or upload your audition video. Watch it go from Uploading to Submitted to Viewed by the casting team. | `UI-HOME-11` upload progress |
| C | Small | Status you can see | Applied, Shortlisted, Selected or Declined, with a timeline. | `StatusPill` stack |
| D | Small | Negotiate fairly | Counter with an amount and a reason. | Mini card |
| E | Small | Agreed terms, in writing | Amount, deliverables and dates logged in the chat. | Mini card |
| F | Small | Three languages | English, తెలుగు and हिन्दी. | Large type "అ · अ · A" |

### 6.8 Who it is for

Horizontally scrolling chip rail with photo thumbnails (desktop: two rows of
chips that drift slowly on hover only; reduced motion: static).

- Eyebrow: `Who it's for`
- H2: **If you're in front of the camera, behind it, or hiring for it.**

Talent chips (each with a 1:1 photo `IMG-CAT-01` … `IMG-CAT-12`):
`Influencers` · `Actors` · `Models` · `Dancers` · `Anchors` · `Voice artists` · `Directors` · `Musicians` · `DOPs` · `Editors` · `Makeup artists` · `Crew`

Company chips (text only, outline): `D2C brands` · `Ad agencies` · `Production houses` · `OTT teams` · `Casting directors`

**`IMG-CAT-01` to `IMG-CAT-12`** · Photo · 1:1 · 800 × 800 each. Same lighting
and grade across all twelve so the rail looks like one shoot. Single person,
mid-action, chest-up, warm background.

| ID | Category | Scene | Photo preview |
| --- | --- | --- | --- |
| CAT-01 | Influencer | Woman filming a skincare reel at a vanity with a ring light | <img src="../public/images/landing/categories/01-influencer.webp" width="96" height="96" alt="An influencer recording a skincare video at a vanity." /> |
| CAT-02 | Actor | Man in a white shirt mid-dialogue in front of a dark backdrop | <img src="../public/images/landing/categories/02-actor.webp" width="96" height="96" alt="An actor delivering dialogue on a dark stage." /> |
| CAT-03 | Model | Woman in a silk saree on a studio cyclorama, strobe light | <img src="../public/images/landing/categories/03-model.webp" width="96" height="96" alt="A model in a silk saree posing in a studio." /> |
| CAT-04 | Dancer | Male Kuchipudi or contemporary dancer mid-movement, motion blur on hands | <img src="../public/images/landing/categories/04-dancer.webp" width="96" height="96" alt="A Kuchipudi dancer practising a hand movement." /> |
| CAT-05 | Anchor | Woman holding a handheld mic at an event stage, warm stage lights | <img src="../public/images/landing/categories/05-anchor.webp" width="96" height="96" alt="An anchor speaking into a microphone on stage." /> |
| CAT-06 | Voice artist | Man in a dubbing booth wearing headphones, pop filter in front | <img src="../public/images/landing/categories/06-voice-artist.webp" width="96" height="96" alt="A voice artist recording in a dubbing booth." /> |
| CAT-07 | Director | Woman looking at a field monitor, headphones round her neck | <img src="../public/images/landing/categories/07-director.webp" width="96" height="96" alt="A director viewing footage on a field monitor." /> |
| CAT-08 | Musician | Man with a veena or acoustic guitar in a small studio | <img src="../public/images/landing/categories/08-musician.webp" width="96" height="96" alt="A musician playing an acoustic guitar in a studio." /> |
| CAT-09 | DOP | Man looking through a cinema camera viewfinder | <img src="../public/images/landing/categories/09-cinematographer.webp" width="96" height="96" alt="A cinematographer looking through a cinema camera viewfinder." /> |
| CAT-10 | Editor | Woman at a two-monitor editing desk, timeline glow on her face (no readable UI) | <img src="../public/images/landing/categories/10-editor.webp" width="96" height="96" alt="An editor working at a two-monitor editing desk." /> |
| CAT-11 | Makeup artist | Woman applying makeup to an actor in a mirror lit with bulbs | <img src="../public/images/landing/categories/11-makeup-artist.webp" width="96" height="96" alt="A makeup artist preparing an actor in a bulb-lit dressing room." /> |
| CAT-12 | Crew | Grip adjusting a C-stand and flag on set | <img src="../public/images/landing/categories/12-crew.webp" width="96" height="96" alt="A grip adjusting a flag and C-stand on set." /> |

Use the alt text attached to each photo preview.

### 6.9 Credits explained (for companies)

A single wide card on ivory with a simple diagram on the right.

- Eyebrow: `For companies`
- H2: **Post free. Pay only to talk.**
- Body: `Creating an account, posting a listing, getting applications and viewing profiles, reels and pitches cost nothing. When you find someone you want to talk to, one credit opens a chat with that talent for that post, and it stays open at no extra cost.`
- Highlight callout (gold left border): **No reply in 72 hours? Your credit comes back.**
- Links: `See pricing →` → `/pricing` · `For companies →` → `/companies`

**`IMG-HOME-07`** · Illustration · 4:3 · WebP
A gold credit token, open cinema door and chat bubble with a return arrow and
analog clock. The refund window appears in the pricing page copy.
Alt: "A gold credit token, an open cinema door and a chat bubble, with an arrow looping back past a clock."

![A gold credit token, an open cinema door and a chat bubble, with an arrow looping back past a clock.](../public/images/landing/home/07-credit-opens-chat.webp)

### 6.10 Made for Hyderabad

`SplitFeature`, image right.

- Eyebrow: `Made here`
- H2: **Built in Hyderabad, for Telugu cinema and the creators around it.**
- Body: `We are starting where the work is: Telugu film, OTT and a fast-growing creator scene. The app speaks English, Telugu and Hindi from day one, and every listing shows its city and language, so you only see what you can actually take.`
- Bullets: `English, తెలుగు and हिन्दी` · `Listings filtered by city and language` · `More cities and languages next`

**`IMG-HOME-08`** · Photo · 3:2 · 1800 × 1200
A small film crew shooting a scene in a Hyderabad Old City lane at dusk:
camera on a slider, an actor walking toward camera, string lights and a tea
stall in the background, Charminar faintly visible far away.
Alt: "A film crew shooting a scene in an Old City lane in Hyderabad at dusk."

![A film crew shooting a scene in an Old City lane in Hyderabad at dusk.](../public/images/landing/home/08-hyderabad-film-crew.webp)

### 6.11 FAQ preview

Six questions from `seed/demo/content/faq-data.ts` (the first six of §11.4) +
link `See all questions →` → `/faq`. Two-column layout on desktop: H2 left
(**Questions, answered.**), accordion right.

### 6.12 Final CTA

Default variant of §5.3.

---

## 7. Page: For Talent `/talent`

**Goal:** convert talent to sign-up. Answer "is it real, is it free, is it
safe, will anyone see me?"

**SEO**
- Title: `Find casting calls and brand collabs in Hyderabad | {name} for talent`
- Description: `Create one free profile and apply to paid brand collabs and casting calls from verified companies. Track every application. Your number stays private.`

**Section order**

| # | Section |
| --- | --- |
| 1 | Hero |
| 2 | Free, really (pledge strip) |
| 3 | One profile, two worlds |
| 4 | Apply your way |
| 5 | Know where you stand |
| 6 | Safety for talent (velvet) |
| 7 | Who can join (categories) |
| 8 | Child artists → guardians |
| 9 | Talent FAQ |
| 10 | Final CTA (talent variant) |

### 7.1 Hero

Layout: full-bleed image `IMG-TAL-01` with a dark-left gradient; text on the left.

- Eyebrow: `For talent`
- H1: **Your next role is already looking for you.**
- Intro: `Brand collabs and casting calls from verified companies, in one free app. Build your profile once, apply in a tap and always know where you stand.`
- Primary CTA: `Create your free profile`
- Secondary CTA: `See how it works` (scrolls to §7.3)
- Note line: `No joining fee · No application fee · No commission on your pay`

**`IMG-TAL-01`** · Photo · 16:9 · 2400 × 1350
A young man (about 23) on a film set, sitting in a makeup chair while a
makeup artist finishes his look, he is reading his scene on his phone, warm
bulb mirror light, crew blurred behind. Subject on the right third; left 45 %
falls into soft shadow for text.
Alt: "An actor reading his scene on his phone while getting makeup on set."

![An actor reading his scene on his phone while getting makeup on set.](../public/images/landing/talent/01-makeup-chair.webp)

### 7.2 Free, really

Thin strip with three items separated by hairlines.

| Title | Body |
| --- | --- |
| Free to join | Create your account and profile at no cost. |
| Free to apply | Apply to as many collabs and casting calls as you like. |
| Your pay is yours | Payment is agreed between you and the company. We take nothing from it. |

> Implementation note: "We take nothing from it" is true for this version
> (payments happen outside the app, PRD §6). Revisit if escrow ships.

### 7.3 One profile, two worlds

`SplitFeature`, phone mockup `UI-TAL-01` (profile with tab switcher) left.

- Eyebrow: `Your profile`
- H2: **One profile. Ready for brands and casting teams.**
- Intro: `Pick every category that fits you (influencer, actor, model, dancer, anchor and more) and your profile shows the right details to the right company.`

Two sub-cards:

**Creator tab**
`Connect Instagram, YouTube or Facebook, add your niche and two sample reels, and set your rate card. Brands see your audience at a glance.`

**Casting tab**
`Add your height, body type and screen age, three photos and a showreel, the scenes you are comfortable with and your day rate. Casting teams see exactly what they need.`

Footnote (Caption): `We suggest a rate based on your profile. You always set the final number.`

### 7.4 Apply your way

Three `FeatureCard`s with small UI fragments.

- H2: **Apply in seconds. Stand out in the pitch.**

| Title | Body |
| --- | --- |
| One-tap apply | Your profile attaches itself. Add your quote and a short pitch about why you fit. |
| Audition from your phone | For casting calls, record or upload your audition video right in the app and follow it until the casting team has watched it. |
| Negotiate in the open | If the budget is low, send your preferred amount and a reason. The company accepts or declines, and you both see the outcome. |

**`IMG-TAL-02`** · Photo · 3:2 · 1600 × 1067
A young woman at home recording a self-tape audition: phone on a tripod, a
small LED panel, a plain wall behind her, she is mid-emotion in the scene.
Alt: "A young woman recording a self-tape audition at home."

![A young woman recording a self-tape audition at home.](../public/images/landing/talent/02-self-tape.webp)

### 7.5 Know where you stand

Large `StepTimeline` styled as an application tracker, with status pills.

- H2: **No more applying into silence.**
- Intro: `Every application has a status and a timeline. You get notified the moment something changes.`
- Steps: `Applied` → `Shortlisted` → `Selected` (with a side branch `Declined`, shown muted)
- Under the timeline: `When a company wants to talk, they open a chat with you. You reply, agree the amount, deliverables and dates, and it is all logged in one card.`

Media: `UI-TAL-02` My Applications screen.

### 7.6 Safety for talent (velvet)

- Eyebrow: `Your safety`
- H2: **Built so you never have to share your number with a stranger.**

| Title | Body |
| --- | --- |
| Only verified companies post casting calls | We check business documents before a company can publish a casting call. |
| Read the disclosures first | Scene requirements and content disclosures are shown before you apply. Brand collabs show the #ad rule. |
| Contacts hidden until booking | Phone numbers, emails, handles and links are masked in chat. |
| You are never cold-messaged | Only companies can start a chat, and only after spending a credit on you. |
| One tap to report or block | Report a listing, profile or message. Our moderators review it. |
| ID check before paid work | We verify your ID (Aadhaar or PAN with a selfie) before final selection on paid work, so companies know you are you. |

Link: `How we keep talent safe →` → `/safety`

**`IMG-TAL-03`** · Illustration · 1:1 · WebP
A phone with a chat bubble where the phone number is replaced by a row of
gold dots, a small lock beside it.
Alt: "A chat message with the phone number hidden."

![A chat message with the phone number hidden.](../public/images/landing/talent/03-masked-chat.webp)

### 7.7 Who can join

Grid of the 12 [category photos](#68-who-it-is-for) at 1:1, 4 columns desktop, 2 mobile.

- H2: **In front of the camera or behind it, there's a place for you.**
- Intro: `Pick as many as fit. A dancer who also creates reels can show both.`

### 7.8 Child artists

Single wide card linking to `/guardians`, with [IMG-GRD-02](../public/images/landing/guardians/02-on-set-with-parent.webp) on the left.

- H3: **Under 18? Your parent or guardian runs the account.**
- Body: `Child artists join through a parent or guardian, who completes the ID check and consent. The profile stays hidden until that is approved, and every chat goes to the guardian.`
- Link: `For parents and guardians →`

### 7.9 Talent FAQ

Eight questions from the "Talent" and "Safety" groups (§11.4).

### 7.10 Final CTA

Talent variant (§5.3).

---

## 8. Page: For Companies `/companies`

**Goal:** get brands and production houses to sign up and post. Answer "is the
talent real, how fast, what does it cost?"

**SEO**
- Title: `Hire actors, influencers and crew in Hyderabad | {name} for companies`
- Description: `Post brand collabs and casting calls free. Review profiles, reels and audition videos free. Pay one credit only to start a chat, refunded if there's no reply in 72 hours.`

**Section order**

| # | Section |
| --- | --- |
| 1 | Hero |
| 2 | Built for (company types) |
| 3 | Without vs with {name} |
| 4 | Post in three steps |
| 5 | Review applicants your way |
| 6 | Talent search and shortlists |
| 7 | Chat, terms and hiring |
| 8 | Verification (velvet) |
| 9 | Pricing teaser |
| 10 | Web access note |
| 11 | Company FAQ |
| 12 | Final CTA (company variant) |

### 8.1 Hero

Layout: text left; right a large desktop-browser mockup `UI-COM-01` (applicant
list for a casting call) with a phone mockup overlapping its corner.

- Eyebrow: `For companies`
- H1: **Find the right face, voice or creator. By Friday.**
- Intro: `Post brand collabs and casting calls for free, compare applicants with their reels and audition videos, and talk only to the people you want to hire.`
- Primary CTA: `Post an opportunity free`
- Secondary CTA: `See pricing`
- Note line: `Free to post · Free to view profiles · Pay one credit only to chat`

Background image behind the mockups, heavily blurred: `IMG-COM-01`.

**`IMG-COM-01`** · Photo · 16:9 · 2400 × 1350
A casting session in a warm office: a casting director and an assistant
seated at a table, a monitor showing an out-of-focus video, an actor standing
on a taped mark in the foreground slightly blurred.
Alt: "A casting team watching an audition in their office."

![A casting team watching an audition in their office.](../public/images/landing/companies/01-casting-session.webp)

### 8.2 Built for

Five cards in a row (scroll on mobile), each a short line.

- H2: **Built for the people who hire talent in Hyderabad.**

| Type | Line |
| --- | --- |
| D2C brands | Find creators who already speak to your customers. |
| Ad agencies | Cast faces and voices for client campaigns without the chaos. |
| Production houses | Fill lead, supporting and background roles from one list. |
| OTT teams | Cast web series and promos with audition videos up front. |
| Casting directors | Run every call, shortlist and audition in one place. |

### 8.3 Without vs with {name}

`CompareTable`, two columns.

- H2: **Less chasing. More casting.**

| Without | With {name} |
| --- | --- |
| Posting in WhatsApp groups and hoping the right people see it | Your listing reaches matching talent by category, city and language |
| Hundreds of DMs with no profile, no reel, no rate | Every application arrives with a profile, reels or photos, a quote and a pitch |
| Asking each actor to send an audition video | Audition videos come attached to casting applications |
| Spreadsheets to track who you liked | Shortlist, decline and select with a status for each applicant |
| Sharing your number with everyone who applies | Contacts stay masked until booking, for both sides |
| Paying for leads that never answer | One credit per chat, refunded if there's no reply in 72 hours |

### 8.4 Post in three steps

`StepTimeline` (horizontal) + `UI-COM-02` form mockup.

- Eyebrow: `Post an opportunity`
- H2: **A clear brief in three steps.**

| Step | Title | Body |
| --- | --- | --- |
| 1 | Basics | Choose Brand Collab or Casting Call, add a title, city, language and dates. |
| 2 | Requirements | Who you need: categories, age, gender, platforms, physical details or audience size. Add scene and content disclosures for casting calls. |
| 3 | Budget and publish | Pay type and budget, the #ad disclosure for collabs, then preview and submit. |

After the steps: `Our team reviews every listing before it goes live, then matching talent are notified. Want more reach? Make it a Featured listing.`

### 8.5 Review applicants your way

`SplitFeature` with `UI-COM-03` applicant profile view.

- H2: **Everything you need to decide, free to view.**
- Bullets:
  - `Full profiles with social stats, rates, reels and photos`
  - `Audition videos and pitches attached to each application`
  - `Search, filter and see counts per status for every post`
  - `Accept or decline negotiation requests in one tap`

### 8.6 Talent search and shortlists

`SplitFeature` reversed, `UI-COM-04` search with filters.

- H2: **Don't wait for applications. Go find them.**
- Body: `Search every talent profile with filters for category, city, language, age, gender and platform, and save the people you like to a shortlist for your next project.`

### 8.7 Chat, terms and hiring

Three cards in a row with UI fragments.

- H2: **From "hello" to "booked" in one chat.**

| Title | Body |
| --- | --- |
| Unlock with one credit | Start a text chat with a talent for a specific post. It stays open for that post at no extra cost. |
| Agree terms on record | Log the amount, deliverables and dates in an agreed-terms card both sides can see. |
| Select and wrap | Mark the talent as selected, decline the rest in bulk, and mark the post completed when the work is done. |

Footnote (Caption): `Payments to talent are agreed in chat and made outside the app in this version.`

### 8.8 Verification (velvet)

- Eyebrow: `Verification`
- H2: **Verified companies get the best talent's attention.**
- Body: `Talent know that a verified badge means we have checked who you are. It is also what lets you post casting calls.`
- Steps (inline, gold numerals):
  1. `Verify your work email with a code`
  2. `Upload your GSTIN and business proof`
  3. `We review it, usually within 24 hours`
  4. `Get your verified badge and free sign-up credits`
- Note: `You can use the app while verification is pending. Casting calls unlock once you're verified. If we can't verify you, we'll tell you why and you can upload again.`

**`IMG-COM-02`** · Illustration · 4:3 · WebP
A document with a seal, a magnifying glass and a large gold check badge
overlapping it.
Alt: "A business document being checked and receiving a verified badge."

![A business document being checked and receiving a verified badge.](../public/images/landing/companies/02-document-verification.webp)

### 8.9 Pricing teaser

Card linking to `/pricing`: H3 **Post free. Pay only to talk.** + the three
free items + the 72-hour refund callout + `See pricing →`.

### 8.10 Web access note

Thin band with a laptop icon.
- `Hiring from a desk? Post, review applicants, search talent, chat and manage credits from your browser as well as the app.`
- Link: `Sign in on the web →` → `/auth/sign-in`

> Show this band only once company web access (PROJECT_SPEC §7.1) is live.

### 8.11 Company FAQ

Eight questions from "Companies" and "Credits" groups (§11.4).

### 8.12 Final CTA

Company variant (§5.3).

---

## 9. Product pages

### 9.1 Brand Collabs `/brand-collabs`

**SEO**
- Title: `Brand collabs for creators in Hyderabad | {name}`
- Description: `Find paid, barter and affiliate brand collaborations in Telugu, English and Hindi. Clear #ad disclosures, your rate, your pitch. Free for creators.`

**Sections**

**1. Hero.** Image `IMG-BC-01` right, phone mockup `UI-BC-01` (collab detail page) overlapping.
- Eyebrow: `Brand Collabs`
- H1: **Get paid to make what you already love making.**
- Intro: `Brands in Hyderabad and beyond are looking for creators who speak Telugu, Hindi and English. Find their briefs, pitch your rate and get to work.`
- CTAs: `Find brand collabs` (talent) · `Post a collab free` (companies)

**`IMG-BC-01`** · Photo · 4:5 · 1600 × 2000
A female creator (about 25) in a bright, warm apartment unboxing a skincare
product in front of a phone on a mini tripod; the product packaging is plain
and unbranded; soft window light plus a warm practical lamp.
Alt: "A creator filming a product unboxing for a brand collab."

![A creator filming a product unboxing for a brand collab.](../public/images/landing/brand-collabs/01-skincare-unboxing.webp)

**2. Four ways to collaborate.** Four cards with gold numerals.
- H2: **Paid, barter, affiliate or reimbursed. You'll always know which.**

| Pay type | Body |
| --- | --- |
| Paid | A fixed fee for agreed deliverables. |
| Barter | Products or services in exchange for content. |
| Affiliate | Earn a commission on the sales you drive. |
| Reimbursement | The brand covers your costs, such as a meal or a stay, in return for content. |

**3. What's in every brief.** `SplitFeature` with `UI-BC-01`.
- H2: **Every brief tells you what you need to know.**
- Bullets: `Brand, product and goal` · `Platform and format: Reel, Short, story or post` · `Deliverables and dates` · `Pay type and budget` · `The #ad disclosure you'll accept when applying`

**4. How it works (talent).** `StepTimeline`: `Browse and filter` → `Apply with quote and pitch` → `Negotiate if needed` → `Chat and agree terms` → `Post and share the live link`.

**5. #ad, done right.** Callout card with a gold border.
- H3: **Clear disclosure protects you and the brand.**
- Body: `Every Brand Collab shows the ASCI #ad disclosure, and you accept it when you apply. Your audience knows it's a partnership, and you stay on the right side of the advertising rules.`

**6. For brands.** Short band: `Looking for creators? Post a Brand Collab free. You can post right after sign-up, no verification needed.` · CTA `Post a collab free`

> Check: PRD lets companies post Brand Collabs before verification ("Free to post Brand Collabs; Casting Calls only once verified"). Keep this line in sync with the rule.

**7. FAQ** (4 collab questions) · **8. Final CTA**.

**`IMG-BC-02`** (optional section 3 background) · Photo · 3:2 · 1600 × 1067
Flat-lay of a creator's desk: phone, ring light clip, notebook with sketches
(no readable text), unbranded product bottles, coffee, warm side light.
Alt: "A creator's desk set up for filming."

![A creator's desk set up for filming.](../public/images/landing/brand-collabs/02-creator-desk.webp)

### 9.2 Casting Calls `/casting-calls`

**SEO**
- Title: `Casting calls in Hyderabad for film, OTT and ads | {name}`
- Description: `Audition for film, OTT and ad roles from verified production houses and casting directors. Read disclosures before you apply and send your audition video from your phone.`

**Sections**

**1. Hero.** Full-bleed image `IMG-CC-01`, text left, a casting-call card UI `UI-CC-01` floating bottom right.
- Eyebrow: `Casting Calls`
- H1: **Real roles. Verified casting teams. Your audition, from your phone.**
- Intro: `Film, OTT and ad roles from production houses and casting directors we have verified. Read the full brief, send your audition video and follow it until the team has watched it.`
- CTAs: `Find casting calls` · `Post a casting call`

**`IMG-CC-01`** · Photo · 16:9 · 2400 × 1350
A clapperboard (blank, no text) held in front of a young actor's face on a
dim set, the clapper just about to snap shut, a warm backlight rimming the
actor's hair, a monitor glow in the background.
Alt: "A clapperboard about to snap in front of an actor on set."

![A clapperboard about to snap in front of an actor on set.](../public/images/landing/casting-calls/01-clapperboard.webp)

**2. Verified only.** Centered statement section.
- H2: **Every casting call comes from a company we've checked.**
- Body: `Companies verify their work email and upload their GSTIN and business documents before they can post a casting call. If a company isn't verified, its casting calls don't go live. Simple as that.`
- Visual: large `Verified` badge illustration `IMG-CC-02`.

**`IMG-CC-02`** · Illustration · 1:1 · WebP · A director's clapper with a gold verified badge stamped on it.
Alt: "A clapperboard with a verified badge."

![A clapperboard with a verified badge.](../public/images/landing/casting-calls/02-verified-clapper.webp)

**3. Read before you apply.** `SplitFeature` with `UI-CC-02` (role detail page with disclosure block).
- H2: **No surprises on set.**
- Body: `Each casting call lists the role, age range, look, language and dates, plus scene and content disclosures, before you apply. Child roles carry an on-set guardian notice.`

**4. Your audition, tracked.** Horizontal status line: `Uploading` → `Uploaded` → `Submitted` → `Viewed by casting team` (with `Failed → Retry` as a muted branch).
- H2: **Know when your audition has been watched.**
- Body: `Record in the app or upload a take you already have. If the upload fails, retry in one tap. You'll see the moment the casting team views it.`

**`IMG-CC-03`** · Photo · 3:2 · 1600 × 1067
A young man in a small room recording an audition on a phone propped on
books, a reading lamp as his key light, script pages on the bed.
Alt: "An actor recording an audition on his phone in his room."

![An actor recording an audition on his phone in his room.](../public/images/landing/casting-calls/03-bedroom-audition.webp)

**5. For casting teams.** Three cards: `Audition videos attached to every application` · `Filter by role, age, gender and language` · `Free or Featured listings`. CTA `Post a casting call` + small note `Requires a verified company account.`

**6. FAQ** (4 casting questions) · **7. Final CTA**.

---

## 10. Trust pages

### 10.1 Trust & Safety `/safety`

**Goal:** the most important page for adoption by talent and guardians, and
for press. Every claim is a mechanism.

**SEO**
- Title: `Trust & safety | {name}`
- Description: `How {name} keeps talent safe: verified companies, masked contacts, company-started chats, offensive-language flagging, guardian-run accounts for minors and human moderation.`

**Sections**

**1. Hero (velvet).** Image `IMG-SAF-01` full-bleed with dark overlay.
- Eyebrow: `Trust & safety`
- H1: **Safe isn't a promise. It's the way {name} is built.**
- Intro: `Fake casting calls and unwanted messages are the biggest reason talent stay away from online platforms. So we designed the rules into the product.`

**`IMG-SAF-01`** · Photo · 16:9 · 2400 × 1350
A young woman stands backstage in soft darkness, a warm strip of stage light
falling across her, she looks calm and composed, eyes toward the light.
Alt: "A performer standing calmly backstage in a strip of warm light."

![A performer standing calmly backstage in a strip of warm light.](../public/images/landing/safety/01-backstage-performer.webp)

**2. Our five safety rules.** Large numbered list, one row per rule, illustration on the right of each row (alternating).

| # | Rule | How it works | Image |
| --- | --- | --- | --- |
| 1 | We verify companies | Work email verified by code. GSTIN and business proof reviewed by our team. Only verified companies can publish casting calls, and a badge shows who is verified. | `IMG-SAF-02` |
| 2 | We hide contact details | Phone numbers, emails, social handles and links are automatically masked in chat until a booking is agreed. | `IMG-SAF-03` |
| 3 | Companies start the chat | Talent can't be cold-messaged. A company has to spend a credit to open a chat about a specific post. Chats are text only: no images or files. | `IMG-SAF-04` |
| 4 | We flag abuse automatically | Offensive language is flagged to our safety team in real time, with the surrounding messages, so they can act fast. | `IMG-SAF-05` |
| 5 | We protect minors | A parent or guardian owns every child artist's account. Their profile is hidden until guardian ID and consent are approved, hidden from unverified companies, and every chat goes to the guardian. | `IMG-SAF-06` |

Illustrations (all 4:3 WebP, same style):
- `IMG-SAF-02`: a building icon with a gold verified seal. Alt "A company receiving a verified badge." [WebP](../public/images/landing/safety/02-verified-company.webp)
- `IMG-SAF-03`: chat bubbles with privacy dots and a padlock. Alt "Contact details masked in a chat." [WebP](../public/images/landing/safety/03-masked-contact.webp)
- `IMG-SAF-04`: a cinema door with a gold credit token and a chat bubble. Alt "A chat that opens only with a credit." [WebP](../public/images/landing/safety/04-credit-door.webp)
- `IMG-SAF-05`: a chat bubble with a red flag and magnifier. Alt "A flagged message being reviewed." [WebP](../public/images/landing/safety/05-flagged-message.webp)
- `IMG-SAF-06`: an adult's hand holding a child's hand, a shield outline around both. Alt "A guardian holding a child's hand inside a shield." [WebP](../public/images/landing/safety/06-guardian-shield.webp)

<img src="../public/images/landing/safety/02-verified-company.webp" width="128" height="96" alt="A company receiving a verified badge." />
<img src="../public/images/landing/safety/03-masked-contact.webp" width="128" height="96" alt="Contact details masked in a chat." />
<img src="../public/images/landing/safety/04-credit-door.webp" width="128" height="96" alt="A chat that opens only with a credit." />
<img src="../public/images/landing/safety/05-flagged-message.webp" width="128" height="96" alt="A flagged message being reviewed." />
<img src="../public/images/landing/safety/06-guardian-shield.webp" width="128" height="96" alt="A guardian holding a child's hand inside a shield." />

**3. ID verification.** `SplitFeature`.
- H2: **Real people on both sides.**
- Body: `Talent verify their ID with Aadhaar or PAN and a selfie before final selection on paid work. Companies verify their business. Verification documents are stored privately and only our verification team can see them.`

**4. Disclosures.** Two cards.
- `Casting call disclosures`: `Scene requirements and content disclosures appear before you apply, so you can decide with full information.`
- `#ad on every collab`: `Brand Collabs show the ASCI #ad disclosure, and talent accept it when applying.`

**5. Report and block.** `StepTimeline` (3 steps) + `UI-SAF-01` report sheet.
- H2: **See something wrong? Two taps.**
- Steps: `Report from any chat, profile or listing and pick a reason` → `Our moderators review it with the full context` → `We act: dismiss, warn, suspend, block or remove the listing`
- Body: `Block anyone at any time. They won't be able to contact you again.`

**6. What we will never do.** Plain list, red cross icons.
- H2: **What {name} will never do.**
  - `Charge talent to join or apply.`
  - `Show your phone number or email to a company before you're booked.`
  - `Let an unverified company post a casting call.`
  - `Show a child's profile before their guardian has consented.`
  - `Sell your personal data.`

> Legal check: "Sell your personal data" must match the privacy policy before launch.

**7. Safety tips for talent.** Accordion of six tips:
1. `Never pay anyone to audition. Real casting calls on {name} are free to apply to.`
2. `Keep the conversation in the app until you're booked.`
3. `Check the verified badge before you apply.`
4. `Take a friend or guardian to in-person auditions, and choose public or studio locations.`
5. `Read the scene and content disclosures before you apply.`
6. `Report anything that feels wrong. You don't need proof to report.`

**8. Contact the safety team.** Card: `Need to report something urgent? Email {project.supportEmail} with "Safety" in the subject, or report it from the app.` Add a line: `If someone is in immediate danger, call 112.`

### 10.2 Parents & Guardians `/guardians`

**SEO**
- Title: `Child artists and guardians | {name}`
- Description: `How child artists join {name}: guardian-owned accounts, ID and consent checks, hidden profiles until approval, chats routed to the guardian and on-set guardian notices.`

**Sections**

**1. Hero.** Image `IMG-GRD-01` right.
- Eyebrow: `Parents & guardians`
- H1: **Your child's talent. Your account. Your call.**
- Intro: `Child artists can join {name} only through a parent or guardian. You own the account, you approve what happens, and every conversation comes to you.`
- CTA: `Create a guardian account`

**`IMG-GRD-01`** · Photo · 4:5 · 1600 × 2000
A mother (about 38) and her daughter (about 11) in a bright, warm living
room; the girl is practising a dance step while the mother watches, smiling,
holding a phone at her side. Natural, candid, joyful but calm.
Alt: "A mother watching her daughter practise a dance at home."

![A mother watching her daughter practise a dance at home.](../public/images/landing/guardians/01-dance-practice.webp)

**2. How it works for minors.** `StepTimeline` (5 steps):
1. `You create the account as the parent or guardian.`
2. `You add your child's details to the talent profile.`
3. `You upload your ID, your child's ID, proof of relationship and your consent.`
4. `Our team reviews it. Until it's approved, your child's profile stays hidden.`
5. `Once approved, your child can apply, and every chat comes to you.`

**3. Protections.** Four cards:

| Title | Body |
| --- | --- |
| Hidden until approved | Your child's profile is invisible until guardian ID and consent are approved. |
| Hidden from unverified companies | Only verified companies can see child profiles. |
| Chats go to you | Companies talk to the guardian, never directly to the child. |
| On-set guardian notice | Every child role shows a notice that a guardian must be present on set. |

**4. Image band.** `IMG-GRD-02`.

**`IMG-GRD-02`** · Photo · 16:9 · 2400 × 1350
On a bright film set, a father (about 40) stands beside his son (about 9)
who is in costume, while a friendly crew member kneels to explain the scene;
warm practical lights, everyone at the child's eye level.
Alt: "A father beside his son on set while a crew member explains the scene."

![A father beside his son on set while a crew member explains the scene.](../public/images/landing/guardians/02-on-set-with-parent.webp)

**5. Guardian FAQ** (from the "Minors" group, §11.4). **6. Contact** card: `Questions before you sign up? Write to {project.supportEmail}.`

### 10.3 Community Guidelines `/community-guidelines`

Long-form legal-style page using `LegalLayout`.

- H1: **Community guidelines**
- Intro: `{name} works when everyone can trust each other. These guidelines apply to every talent, guardian and company on the platform. Breaking them can lead to a warning, suspension, a permanent block or removal of a listing.`

Sections (H2 + 2 to 4 bullets each):
1. **Be who you say you are.** Real names or stage names on profiles; real company details; no impersonation.
2. **Post real opportunities.** Listings must describe real work, real pay type and real dates. No "pay to audition", no fees for talent.
3. **Disclose honestly.** Scene and content disclosures for casting calls; #ad for collabs.
4. **Keep it respectful.** No harassment, hate, sexual content or threats. Offensive language is auto-flagged.
5. **Keep contact in the app until booking.** Do not try to get around masking with spelled-out numbers or codes.
6. **Protect minors.** Guardians only; no direct contact with child artists; guardian presence on set.
7. **Pay what you agreed.** Agreed terms in chat are a commitment.
8. **Report, don't retaliate.** Use report and block.
9. **What happens when rules are broken.** Dismiss, warn, suspend, block, remove listing; reasons are always shared with the user.

> Legal review required before launch.

---

## 11. Remaining pages

### 11.1 Pricing & Credits `/pricing`

**Goal:** make the credit model feel fair and simple. Prices are **not yet
confirmed**; the page is built so numbers come from config/API later.

**SEO**
- Title: `Pricing and credits | {name}`
- Description: `Free for talent. Free for companies to post, get applications and view profiles. One credit unlocks a chat with a talent, refunded if there's no reply in 72 hours.`

**Sections**

**1. Hero (centered, no image).**
- Eyebrow: `Pricing`
- H1: **Free to start. Pay only to talk.**
- Intro: `Talent never pay. Companies post, receive applications and review profiles for free, and use credits only when they want to start a conversation.`

**2. Two plan columns.**

| Talent | Companies |
| --- | --- |
| **Free** | **Free to start** |
| Create your profile | Create your company account |
| Apply to unlimited collabs and casting calls | Post Brand Collabs (and Casting Calls once verified) |
| Negotiate and send audition videos | Receive applications |
| Chat with companies once they reach out | View profiles, reels, photos, pitches and audition videos |
| Track every application | Search talent and build shortlists |
| `Create your free profile` | Free sign-up credits when you're verified · `Post an opportunity free` |

**3. How credits work.** Three-step diagram with [IMG-HOME-07](../public/images/landing/home/07-credit-opens-chat.webp).
- `1 credit = 1 chat` · `Unlocks a text chat with one talent for one post, and it stays open at no extra cost.`
- `72-hour refund` · `If the talent doesn't reply within 72 hours, the credit goes back to your wallet automatically.`
- `Wallet and invoices` · `See your balance, every credit spent or refunded, and your payment history with GST invoices.`

**4. Credit packs and plans.** Grid of 3 pack cards + 1 plan card, **driven by data** (`CreditPack`, `Plan`). Until prices are confirmed, render a single card:
- H3: `Credit packs and plans`
- Body: `Pricing is being finalised for launch. Verified companies get free sign-up credits to start hiring right away.`
- CTA: `Get notified about pricing` → `/contact?topic=pricing`

> Do not publish placeholder prices. When confirmed, each pack card shows:
> name, credits, price incl. GST, price per credit, and a "Most popular"
> label only if the client chooses one.

**5. Featured listings.** Card: `Want more eyes on your post? Featured listings appear at the top of the feed for matching talent.` (price from data).

**6. Pricing FAQ.** Credits group (§11.4) plus:
- `Do credits expire?` → **Client to confirm.**
- `Can I get a refund on unused credits?` → **Client to confirm.**
- `Which payment methods do you accept?` → `UPI, cards and net banking through our payment partner.` **Only once a gateway is confirmed.**

**7. Final CTA** (company variant).

### 11.2 All Features `/features`

**Goal:** the complete feature directory for comparison shoppers and SEO.

**SEO**
- Title: `Features | {name}`
- Description: `Profiles, brand collabs, casting calls, one-tap apply, negotiation, audition videos, talent search, safe chat, credits, verification and three languages.`

**Sections**
1. **Hero.** Eyebrow `Features` · H1 **Everything between the brief and the booking.** · Intro `Here's every part of {name}, for talent and for companies.`
2. **Direct-answer block** (keep for AI/SEO): H2 `What is {name}?` + one paragraph: `{name} is a mobile app and website for Hyderabad and the Telugu market where talent (influencers, actors, models, dancers, anchors, voice artists and crew) find brand collaborations and casting calls, and where verified brands, agencies and production houses post them and hire. It is free for talent. Companies post for free and use credits to start chats. It works in English, Telugu and Hindi.`
3. **Sticky sub-nav**: `Profiles` · `Opportunities` · `Applying` · `Hiring` · `Chat & credits` · `Safety` · `Languages`
4. **Feature groups**, each a `SectionHeader` + 3-column `FeatureCard` grid:

| Group | Features (title: one-line body) |
| --- | --- |
| Profiles | Multi-category profile: pick every role that fits · Creator tab: platforms, stats, niche, sample reels, rate card · Casting tab: physical details, three photos, showreel, scene comfort, day rate · Interest badges: shown on your profile and used to personalise your feed · Suggested rates: a starting point you can change |
| Opportunities | Brand Collabs: paid, barter, affiliate, reimbursement · Casting Calls: from verified companies only · Search and filters: pay type, city, language, role, age, gender, platform · Detail pages with disclosures · Featured listings |
| Applying | One-tap apply with auto-attached profile · Quote and pitch · Negotiation requests · Audition video upload or record · Application timeline |
| Hiring | Three-step posting · Listing review before going live · Applicant management with status counts · Talent search and shortlists · Select, decline and mark completed |
| Chat & credits | Company-started text chat · Contact masking · Agreed-terms card · 1 credit per chat · 72-hour refund · Wallet and GST invoices |
| Safety | Company verification · Talent ID KYC · Guardian-run minor accounts · Offensive-language flagging · Report and block · Human moderation |
| Languages | English, Telugu and Hindi · City and language on every listing |

5. **Coming later** (honest roadmap, muted card): `In-app payments to talent, ratings and reviews, and more languages (Tamil, Kannada, Malayalam) are on our list. We'll announce them here when they're ready.`

> Only list "Coming later" items the client is happy to mention publicly (PRD §8).

6. **Features FAQ** (existing `features-faq-data.ts`) · 7. **Final CTA**.

### 11.3 About `/about`

**SEO**
- Title: `About | {name}`
- Description: `{name} is building a safer, fairer way for Telugu talent and the companies who hire them to find each other, starting in Hyderabad.`

**Sections**

**1. Hero.** Large Fraunces statement over `IMG-ABT-01`.
- Eyebrow: `About us`
- H1: **Every great performance starts with someone getting a chance.**

**`IMG-ABT-01`** · Photo · 21:9 · 2800 × 1200
Wide shot of a Hyderabad film studio floor at dawn: a lit set in the
distance, crew silhouettes, haze, a single figure walking toward the light.
Alt: "Crew silhouettes on a hazy film studio floor at dawn."

![Crew silhouettes on a hazy film studio floor at dawn.](../public/images/landing/about/01-studio-at-dawn.webp)

**2. Mission.** Two columns.
- H2: **Our mission**
- Body: `To give every talented person in front of or behind the camera a fair, safe shot at paid work, and to give the brands and production houses who hire them one trusted place to find them.`
- Second paragraph: `Today that work moves through WhatsApp forwards, unverified posts and personal numbers shared with strangers. It leaves new talent out and puts young talent at risk. We think that's fixable with good product and clear rules.`

**3. What we believe** (principles, four cards):

| Title | Body |
| --- | --- |
| Talent should never pay to be seen | Joining, building a profile and applying are free. |
| Trust has to be checked, not assumed | We verify companies before they cast, and talent before paid work. |
| Safety is a product decision | Masked contacts, company-started chats and guardian accounts are built in, not bolted on. |
| Local first | Built for Hyderabad and the Telugu market, in the languages people actually use. |

**4. Where we're starting.** `SplitFeature` with [IMG-HOME-08](../public/images/landing/home/08-hyderabad-film-crew.webp) or the [IMG-ABT-02](../public/images/landing/about/02-durgam-cheruvu.webp) bridge photo.
- H2: **Hyderabad first, for a reason.**
- Body: `Hyderabad is home to one of India's biggest film industries, a growing OTT scene and thousands of creators making content in Telugu. We're starting here, getting it right, then growing to more cities and languages.`

**`IMG-ABT-02`** · Photo · 3:2 · 1800 × 1200 · Durgam Cheruvu cable bridge at dusk, blurred
traffic light trails, a creator in the foreground filming the skyline on a phone.
Alt: "A creator filming the Hyderabad skyline at dusk."

![A creator filming the Hyderabad skyline at dusk.](../public/images/landing/about/02-durgam-cheruvu.webp)

**5. Team** (only if the client provides real names, roles and photos; otherwise omit the section entirely). Grid of 1:1 photos with name and role.

**6. Built by.** Optional line: `{name} is built with MegaViz Technologies.` (**client to confirm** whether to show).

**7. Press and partnerships.** Card: `Writing about us or want to partner? Write to {project.supportEmail}.`

**8. Final CTA.**

### 11.4 FAQ `/faq`

Layout: hero with a search field (client-side filter over questions), category
tabs, accordion per category, "Still need help?" card. Keep `FAQPage` schema.

- H1: **How can we help?**
- Intro: `Answers for talent, companies and guardians. Can't find yours? Write to us.`
- Tabs: `General` · `Talent` · `Companies` · `Credits` · `Safety` · `Minors`

**Final FAQ copy** (replace `seed/demo/content/faq-data.ts`; use `{project.name}` in code):

**General**
1. **What is {name}?** One app for brand collaborations and casting calls. Talent build one free profile and apply to opportunities; brands, agencies, production houses and casting directors post them and hire.
2. **Where is {name} available?** We're launching in Hyderabad and the Telugu market first. The app works in English, Telugu and Hindi, and we'll add more cities and languages over time.
3. **Is there an app?** Yes, on Android and iOS. Companies can also post and manage opportunities on the web.
4. **Which languages are supported?** English, Telugu and Hindi. You can change the language in the app at any time.

**Talent**
5. **Is {name} free for talent?** Yes. Joining, building your profile and applying are free. We don't take a cut of what you're paid.
6. **Who can join as talent?** Influencers, actors, models, dancers, anchors, voice artists, directors, musicians, DOPs, editors, makeup artists and crew. Child artists join through a parent or guardian.
7. **Do I need separate profiles for collabs and casting calls?** No. One profile has a Creator tab and a Casting tab. Pick every category that fits you.
8. **Can I negotiate the budget?** Yes. Send your preferred amount with a reason. The company accepts or declines, and you'll see the result.
9. **How do I know where my application stands?** My Applications shows each one as Applied, Shortlisted, Selected or Declined, with a timeline. You'll be notified when it changes.
10. **Can I message a company first?** No. Only companies can start a chat, which protects you from spam. Once they do, you can reply.
11. **Do I need to verify my ID?** Before final selection on paid work, yes: Aadhaar or PAN with a selfie. It shows companies you're real.
12. **How do I get paid?** You and the company agree the amount, deliverables and dates in chat. Payment happens directly between you, outside the app, in this version.

**Companies**
13. **What does it cost to use {name}?** Creating an account, posting a basic listing, getting applications and viewing profiles, reels and pitches are free. You use credits only to start a chat.
14. **Why do I need to verify my company?** Verification protects talent and lets you post casting calls. Verify your work email, then upload your GSTIN and business proof. We review it, usually within 24 hours.
15. **Can I post before I'm verified?** You can post Brand Collabs and use the app while verification is pending. Casting Calls unlock once you're verified.
16. **Are listings reviewed?** Yes. Every listing is reviewed before it goes live. If we reject one, we tell you why so you can edit and resubmit.
17. **Can I search for talent instead of waiting for applications?** Yes. Search all talent with filters and save people to shortlists.
18. **What's a Featured listing?** A listing that appears at the top of the feed for matching talent, for more reach.

**Credits**
19. **How do credits work?** One credit unlocks a chat with one talent for one post. The chat stays open for that post at no extra cost.
20. **What if the talent doesn't reply?** If they don't reply within 72 hours, your credit is refunded automatically.
21. **How do I get credits?** Verified companies get free sign-up credits. After that, buy a credit pack or a plan in the wallet. You'll get a GST invoice for every purchase.

**Safety**
22. **How is my contact information protected?** Phone numbers, emails, social handles and links are hidden in chat until a booking is agreed.
23. **What happens to offensive messages?** They are flagged to our safety team automatically, who review them and can warn, suspend or block the sender.
24. **How do I report someone?** Tap Report on any chat, profile or listing, choose a reason and add details. You can block anyone at any time.
25. **Can I share photos or files in chat?** Not in this version. Chat is text only, which keeps conversations safer.
26. **What does the #ad disclosure mean?** Brand Collabs follow the ASCI rule that sponsored content must be labelled. You accept the #ad disclosure when you apply.

**Minors**
27. **Can children use {name}?** Yes, through a parent or guardian, who owns and runs the account.
28. **What does a guardian need to submit?** Their ID, the child's ID, proof of relationship and consent. The child's profile stays hidden until this is approved.
29. **Who can see my child's profile?** Only verified companies, and only after guardian consent is approved. Every chat about your child goes to you.

"Still need help?" card: `Write to {project.supportEmail}. We reply within two working days.` (**client to confirm** the response time, or drop the second sentence).

Image: `IMG-FAQ-01` · Illustration · 1:1 · WebP · a friendly question mark made of a
film strip, gold and red. Alt "A question mark made from a film strip."

![A question mark made from a film strip.](../public/images/landing/faq/01-film-question-mark.webp)

### 11.5 Contact `/contact`

Layout: left column three contact route cards; right column the form.

- Eyebrow: `Contact`
- H1: **Talk to us.**
- Intro: `Pick the route that fits and we'll get it to the right person.`

Route cards:

| Title | Body | Action |
| --- | --- | --- |
| Help with the app | Account, profile, applications or credits. | `Email support` → `mailto:{supportEmail}?subject=Help` |
| Hiring and partnerships | Agencies, production houses and brands planning larger campaigns. | `Email us` → `?subject=Partnership` |
| Report a safety concern | Something wrong in a chat, profile or listing. | `Report now` → `?subject=Safety` + line `In the app, use Report for the fastest response.` |

Form fields: Name · Email · I am a (`Talent` / `Guardian` / `Company` / `Press` / `Other`) · Topic (`Help`, `Partnership`, `Pricing`, `Safety`, `Other`; prefill from `?topic=`) · Message · consent checkbox `I agree to the Privacy Policy`. Submit: `Send message`. Success: `Thanks, we've got it. We'll reply to {email} soon.` Keep the current "not available" state until `/api/v1/contact` exists (PROJECT_SPEC §11.1).

Image: none (keep it fast). Optional small `IMG-CON-01` illustration: a
paper plane shaped like a ticket stub. Alt "A paper plane made from a ticket."

![A paper plane made from a ticket.](../public/images/landing/contact/01-ticket-plane.webp)

### 11.6 Get the App `/download`

**SEO**
- Title: `Get the {name} app for Android and iOS`
- Description: `Download {name} to build your free talent profile, apply to brand collabs and casting calls, and track every application.`

**Sections**
1. **Hero.** Two phones (`UI-DL-01` feed, `UI-DL-02` profile) over a gold spotlight.
   - H1: **Your casting desk, in your pocket.**
   - Intro: `Build your profile, apply, send audition videos and chat with companies, all from your phone.`
   - Store badges (large). Desktop: a QR code that resolves to a smart link (Play on Android, App Store on iOS).
   - Pre-launch: H1 stays; badges show "Coming soon"; button `Create your account on the web` → `/auth/signup/user`.
2. **Three reasons** (icons): `Notifications the moment your status changes` · `Record auditions in the app` · `In English, తెలుగు and हिन्दी`.
3. **Requirements** (Caption): `Android 8.0 or later. iOS 15 or later.` (**dev team to confirm** against the Flutter build targets.)

### 11.7 Legal pages `/privacy`, `/terms`, `/cookies`

Keep the content (pending legal review) and `LegalLayout`. Restyle only:
- Hero: H1, "Last updated" date, one-line summary.
- Sticky table of contents on the left (desktop), collapsible on mobile.
- Body max width 720 px, Body size 17 px.
- Add to the privacy page a short **"In plain words"** box at the top: `We collect what we need to run {name}: your account, profile and the content you upload. We don't show your contact details to companies before booking, and we don't sell your personal data.` (legal to approve).

### 11.8 404

- Illustration `IMG-404-01` · WebP · 4:3 · an empty spotlight circle on a stage
  with a fallen clapperboard. Alt "An empty spotlight on a stage beside a fallen clapperboard."

  ![An empty spotlight on a stage beside a fallen clapperboard.](../public/images/landing/not-found/01-empty-spotlight.webp)

- H1: **This scene didn't make the final cut.**
- Body: `The page you're looking for has moved or never existed.`
- Buttons: `Back to home` · `Browse FAQ`

---

## 12. SEO, schema and analytics

### 12.1 Technical SEO

- Every page exports `metadata` with title, description, canonical, Open Graph and Twitter values from the tables above. Titles ≤ 60 characters, descriptions ≤ 155.
- Open Graph images: one per page at 1200 × 630, generated with `next/og` using the page H1 on a velvet background with the star mark (no photos needed). Home uses the supplied `IMG-OG-01` PNG.
- `app/sitemap.ts`: add all new routes with the priorities in §2.1.
- Hreflang `en-IN`, later `te-IN`, `hi-IN` when i18n ships.
- One H1 per page; headings in order; FAQ answers as real text (not images).
- Keep `public/llms.txt` and `llms-full.txt` in sync with the new pages and FAQ.

**`IMG-OG-01`** · Composite · 1200 × 630 · velvet background, the hero headline
"Get cast. Get collabs. Get noticed." in Fraunces ivory with the gold
underline, wordmark bottom left, a cropped `IMG-HOME-01` on the right third.

![Get cast. Get collabs. Get noticed. An actress rehearses on set beside the True Casting wordmark.](../public/images/landing/shared/01-home-social.png)

### 12.2 Structured data

| Page | Schema |
| --- | --- |
| All | `Organization` (name, url, logo, sameAs from `project.social`) |
| Home | `WebSite`, `MobileApplication` (once in stores; no `aggregateRating` until real) |
| FAQ, Home, Talent, Companies, Pricing, Guardians | `FAQPage` for the questions shown |
| Pricing | `Offer` per pack, only once prices are confirmed |
| All non-home | `BreadcrumbList` |

### 12.3 Analytics events (wire once the analytics provider is confirmed)

`cta_click` (label, page, section) · `audience_select` (talent | company) · `how_it_works_tab` · `faq_open` (question id) · `store_badge_click` (store) · `contact_submit` (topic). No personal data in events.

---

## 13. Build order and acceptance checklist

### 13.1 Order

1. **Images**: use the delivered assets in §15 and the placement previews in each section. Prompts and source sizes are in the [image log](assets/image-log.md).
2. **Tokens and kit**: extend `marketing-kit.tsx` with the components in §3.4; build `PhoneMockup` and the `UI-*` screens as code.
3. **Global**: navbar with Product menu, footer, CTA band, store badges, redirects.
4. **Home** (§6).
5. **For Talent** and **For Companies** (§7, §8).
6. **Safety**, **Guardians** (§10).
7. **Brand Collabs**, **Casting Calls** (§9).
8. **Pricing**, **Features**, **FAQ** (with new FAQ data), **About**, **Contact**, **Download**.
9. **Community guidelines**, legal restyle, 404.
10. SEO pass: metadata, OG images, sitemap, JSON-LD, `llms.txt`.
11. QA: checks in `AI_CONTEXT.md`, Lighthouse, accessibility, Telugu text-length test.

### 13.2 Acceptance checklist (every page)

- [ ] Copy matches this document; brand name from `project.name`; no hardcoded colors.
- [ ] No invented testimonials, logos, ratings or usage numbers; every sample UI carries `SampleTag`.
- [ ] Every claim maps to a PRD business rule (§1.3).
- [ ] Works at 360, 768, 1024, 1440 px with no horizontal scroll; 16 px minimum side gutter on mobile.
- [ ] Illustrations checked against light and dark backgrounds.
- [ ] Lighthouse mobile: Performance ≥ 90, Accessibility 100, SEO 100. LCP < 2.5 s, CLS < 0.05.
- [ ] WCAG 2.2 AA contrast; focus visible on every interactive element; keyboard-operable menus, tabs and accordions; `prefers-reduced-motion` respected.
- [ ] Use `next/image` for inline photos with intrinsic dimensions, accurate `sizes` and the supplied alt text. Preload the primary above-the-fold photo when it is the LCP image.
- [ ] Metadata, canonical, OG image and schema present.
- [ ] `npm run type-check; npm run lint; npm test; npm run build; npm run check:project` all pass.

---

## 14. Open decisions for the client

| # | Decision | Default until confirmed |
| --- | --- | --- |
| 1 | App Store / Play Store links and launch date | Badges show "Coming soon"; CTAs go to web sign-up |
| 2 | Credit pack and plan prices, Featured listing price, number of free sign-up credits | Pricing shows the "being finalised" card; copy says "free sign-up credits" without a number |
| 3 | Credit expiry and refund policy for unused credits | Not mentioned |
| 4 | Payment gateway (Razorpay or Cashfree) | Payment methods not mentioned |
| 5 | Support response time | Not promised |
| 6 | Show "Built with MegaViz Technologies" on About | Hidden |
| 7 | Team section with real people | Omitted |
| 8 | Public roadmap ("Coming later") items | Section hidden |
| 9 | Final logo and brand colors from Figma | Current Spotlight tokens |
| 10 | Whether push and WhatsApp alerts can be mentioned at launch (providers deferred) | Say "you'll be notified", without naming WhatsApp |
| 11 | Legal sign-off on privacy, terms, cookies, community guidelines and the "never sell your data" line | Template copy, marked for review |
| 12 | Real testimonials and partner logos after launch (with written consent) | None shown |

---

## 15. Master image list

Priority: **P0** = needed for launch, **P1** = needed for the full redesign, **P2** = optional polish.
Type: **P** photo, **I** illustration, **UI** built in code (not generated).

| ID | Page / section | Type | Ratio | Size (px) | Priority | Subject (short) | Asset |
| --- | --- | --- | --- | --- | --- | --- | --- |
| IMG-HOME-01 | Home hero | P | 4:5 | 1600×2000 | P0 | Actress rehearsing a script on set | [WebP](../public/images/landing/home/01-hero-talent.webp) |
| IMG-HOME-02 | Home hero (alt) | P | 4:5 | 1600×2000 | P2 | Creator filming a reel on a rooftop | [WebP](../public/images/landing/home/02-rooftop-creator.webp) |
| IMG-HOME-03 | Home audience split, talent | P | 3:2 | 1800×1200 | P0 | Performers rehearsing together | [WebP](../public/images/landing/home/03-performer-rehearsal.webp) |
| IMG-HOME-04 | Home audience split, companies | P | 3:2 | 1800×1200 | P0 | Casting director and brand manager at laptop | [WebP](../public/images/landing/home/04-reviewing-headshots.webp) |
| IMG-HOME-05 | Home problem (mobile) | I | 16:9 | WebP | P2 | Chaos to one card through a spotlight | [WebP](../public/images/landing/home/05-messages-to-listing.webp) |
| IMG-HOME-06 | Home safety | P | 3:2 | 1600×1067 | P0 | Woman calmly reading her phone at home | [WebP](../public/images/landing/home/06-reading-at-home.webp) |
| IMG-HOME-07 | Home credits / Pricing | I | 4:3 | WebP | P0 | Credit through a cinema door into chat, with a clock and return arrow | [Both themes](../public/images/landing/home/07-credit-opens-chat.webp) |
| IMG-HOME-08 | Home Hyderabad / About | P | 3:2 | 1800×1200 | P0 | Crew shooting in an Old City lane at dusk | [WebP](../public/images/landing/home/08-hyderabad-film-crew.webp) |
| IMG-CAT-01…12 | Home + Talent categories | P | 1:1 | 800×800 | P1 | One per talent category (table in §6.8) | [01](../public/images/landing/categories/01-influencer.webp) · [02](../public/images/landing/categories/02-actor.webp) · [03](../public/images/landing/categories/03-model.webp) · [04](../public/images/landing/categories/04-dancer.webp) · [05](../public/images/landing/categories/05-anchor.webp) · [06](../public/images/landing/categories/06-voice-artist.webp) · [07](../public/images/landing/categories/07-director.webp) · [08](../public/images/landing/categories/08-musician.webp) · [09](../public/images/landing/categories/09-cinematographer.webp) · [10](../public/images/landing/categories/10-editor.webp) · [11](../public/images/landing/categories/11-makeup-artist.webp) · [12](../public/images/landing/categories/12-crew.webp) |
| IMG-CTA-01 | Final CTA band | P | 16:9 | 2400×1350 | P0 | Empty director's chair under a spotlight | [WebP](../public/images/landing/shared/01-directors-chair.webp) |
| IMG-NAV-01 | Product mega menu | P | 4:3 | 800×600 | P2 | Phone filming a dancer at golden hour | [WebP](../public/images/landing/navigation/01-rooftop-dancer.webp) |
| IMG-TAL-01 | Talent hero | P | 16:9 | 2400×1350 | P0 | Actor reading his scene in the makeup chair | [WebP](../public/images/landing/talent/01-makeup-chair.webp) |
| IMG-TAL-02 | Talent apply | P | 3:2 | 1600×1067 | P1 | Self-tape audition at home | [WebP](../public/images/landing/talent/02-self-tape.webp) |
| IMG-TAL-03 | Talent safety | I | 1:1 | WebP | P1 | Chat with masked phone number | [WebP](../public/images/landing/talent/03-masked-chat.webp) |
| IMG-COM-01 | Companies hero | P | 16:9 | 2400×1350 | P0 | Casting team watching an audition | [WebP](../public/images/landing/companies/01-casting-session.webp) |
| IMG-COM-02 | Companies verification | I | 4:3 | WebP | P1 | Document with verified badge | [WebP](../public/images/landing/companies/02-document-verification.webp) |
| IMG-BC-01 | Brand Collabs hero | P | 4:5 | 1600×2000 | P0 | Creator filming an unboxing | [WebP](../public/images/landing/brand-collabs/01-skincare-unboxing.webp) |
| IMG-BC-02 | Brand Collabs brief | P | 3:2 | 1600×1067 | P2 | Creator desk flat-lay | [WebP](../public/images/landing/brand-collabs/02-creator-desk.webp) |
| IMG-CC-01 | Casting Calls hero | P | 16:9 | 2400×1350 | P0 | Clapperboard in front of an actor | [WebP](../public/images/landing/casting-calls/01-clapperboard.webp) |
| IMG-CC-02 | Casting Calls verified | I | 1:1 | WebP | P1 | Clapper with verified badge | [WebP](../public/images/landing/casting-calls/02-verified-clapper.webp) |
| IMG-CC-03 | Casting Calls audition | P | 3:2 | 1600×1067 | P1 | Actor recording an audition in his room | [WebP](../public/images/landing/casting-calls/03-bedroom-audition.webp) |
| IMG-SAF-01 | Safety hero | P | 16:9 | 2400×1350 | P0 | Performer calm backstage in a strip of light | [WebP](../public/images/landing/safety/01-backstage-performer.webp) |
| IMG-SAF-02…06 | Safety rules | I | 4:3 | WebP | P0 | Verified company, masking, credit door, flag, guardian shield | [02](../public/images/landing/safety/02-verified-company.webp) · [03](../public/images/landing/safety/03-masked-contact.webp) · [04](../public/images/landing/safety/04-credit-door.webp) · [05](../public/images/landing/safety/05-flagged-message.webp) · [06](../public/images/landing/safety/06-guardian-shield.webp) |
| IMG-GRD-01 | Guardians hero | P | 4:5 | 1600×2000 | P0 | Mother watching daughter practise a dance | [WebP](../public/images/landing/guardians/01-dance-practice.webp) |
| IMG-GRD-02 | Guardians band / Talent minors | P | 16:9 | 2400×1350 | P1 | Father with son on set, crew at eye level | [WebP](../public/images/landing/guardians/02-on-set-with-parent.webp) |
| IMG-ABT-01 | About hero | P | 21:9 | 2800×1200 | P1 | Studio floor at dawn, crew silhouettes | [WebP](../public/images/landing/about/01-studio-at-dawn.webp) |
| IMG-ABT-02 | About Hyderabad | P | 3:2 | 1800×1200 | P2 | Creator filming skyline from Durgam Cheruvu | [WebP](../public/images/landing/about/02-durgam-cheruvu.webp) |
| IMG-FAQ-01 | FAQ | I | 1:1 | WebP | P2 | Question mark made of film strip | [WebP](../public/images/landing/faq/01-film-question-mark.webp) |
| IMG-CON-01 | Contact | I | 1:1 | WebP | P2 | Paper plane made from a ticket | [WebP](../public/images/landing/contact/01-ticket-plane.webp) |
| IMG-404-01 | 404 | I | 4:3 | WebP | P1 | Empty spotlight, fallen clapper | [WebP](../public/images/landing/not-found/01-empty-spotlight.webp) |
| IMG-OG-01 | Social share | Composite | 1.91:1 | 1200×630 | P0 | Headline on velvet + cropped hero | [PNG](../public/images/landing/shared/01-home-social.png) |

**Product UI screens to build in code** (`PhoneMockup` / browser frame, all marked `Sample`):

| ID | Screen |
| --- | --- |
| UI-HOME-01 | Brand Collabs feed with filter chips |
| UI-HOME-02 | Casting Calls feed with verified badges |
| UI-HOME-03 / UI-TAL-01 | Talent profile with Creator / Casting tabs |
| UI-HOME-04 | Apply sheet (quote, pitch, disclosures) |
| UI-HOME-05 | Negotiation card (amount, reason, Pending) |
| UI-HOME-06 / UI-TAL-02 | My Applications with timeline |
| UI-HOME-07 | Company verification status |
| UI-HOME-08 / UI-COM-02 | Three-step post form |
| UI-HOME-09 | Applicant list with status counts |
| UI-HOME-10 | Chat with masked number and agreed-terms card |
| UI-HOME-11 | Audition upload progress |
| UI-COM-01 | Desktop applicants view (browser frame) |
| UI-COM-03 | Applicant profile view |
| UI-COM-04 | Talent search with filters |
| UI-BC-01 | Brand Collab detail page with #ad disclosure |
| UI-CC-01 / UI-CC-02 | Casting call card and detail with disclosures |
| UI-SAF-01 | Report sheet with reasons |
| UI-DL-01 / UI-DL-02 | Download page feed and profile |

Delivered visuals: **32 WebP photos** (including 12 category portraits), **13 illustrations** in transparent WebP for both themes, and **1 home social share PNG**. Generation prompts and source details are in the [image log](assets/image-log.md). The product UI screens remain part of the page implementation.
