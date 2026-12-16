# True Casting: Marketing Blueprint (Landing Page, Site Architecture, Discoverability)

> Written: 28 Nov 2026 · Scope: `app/(landing)/`, `components/landing/`, `public/llms*.txt`, SEO/schema.
> Every product claim below was checked against the code (`nestjs-backend/src/modules/*`, `prisma/schema.prisma`, `AI_CONTEXT.md`). Where the current site says something the code does not do, §0 lists the fix. This file supersedes the positioning and home-page parts of `docs/LANDING_REDESIGN.md`; that file's design system (§3) and image list (§15) still apply.

---

## 0. Fix these before anything else (claims vs. code)

| # | Current site says | What the code does | Change to |
| --- | --- | --- | --- |
| 1 | "English, తెలుగు, हिन्दी" in the hero, bento, Made-for-Hyderabad and `llms.txt` | `my-expo-app/src/i18n/te.json` and `hi.json` are empty; API `te`/`hi` catalogs fall back to English; web has no i18n | "In English. Telugu and Hindi coming soon." Restore the three-language claim the day translations ship. |
| 2 | Talent page: "We verify your ID … before final selection on paid work" | Every talent account is approved by hand after an Aadhaar/PAN + selfie review, and the API refuses applications until approval | "Everyone on True Casting is ID-checked before they can apply." |
| 3 | "Only verified companies can post casting calls" | Every company (brand collabs too) needs business-proof approval before it can publish anything | "Every company is verified before it can post anything." Stronger and true. |
| 4 | "We review it, usually within 24 hours" (`/companies`) | No SLA exists in code; review is manual | Remove, or keep only if ops commits to it in writing. |
| 5 | Hero CTA "Create your free profile" links to `/auth/sign-in` | Sign-up lives at `/auth/signup` | Link to `/auth/signup`. Label and destination must match. |
| 6 | "Get the app" is the primary nav CTA | `project.apps.appStore` / `playStore` are empty → `/download` shows "Coming soon" | Primary CTA = **web sign-up** until store links exist. "Get the app" becomes secondary. |
| 7 | "Contacts hidden until booking" | Contacts are revealed when the talent is marked **Selected** for that listing | Say "until you're selected". "Booking" is vague. |
| 8 | Pricing shows credit packs | Payments are off in production (ADR 0006); companies get free credits on verification (`signupFreeCredits`, default 5, admin-editable) | Read every number from `GET /api/v1/…` public pricing (`BillingPublicController`). Never hardcode 5, ₹499/day, or pack prices. Hide "Buy credits" while payments are off. |

Rule for all copy: if you can't point to the code or an ops commitment behind a sentence, cut it.

---

## 1. Product clarity

### 1.1 One sentence (use everywhere, word for word)

**True Casting is a free app where actors, creators and film crew in Hyderabad find casting calls and brand collaborations from verified companies, and where those companies find and hire them safely.**

### 1.2 The problem (plain language)

- **For talent:** casting calls and brand deals are scattered across WhatsApp groups, Instagram DMs and word of mouth. Many are fake or exploitative. You send your photos and phone number to strangers and never hear back.
- **For companies:** finding the right face, voice or creator means chasing people across chats and spreadsheets, with no way to compare them side by side or know who is genuine.

### 1.3 Who it's for

| Audience | Who exactly | They pay? |
| --- | --- | --- |
| **Talent** | Actors, influencers, models, dancers, anchors, voice artists, directors, musicians, cinematographers, editors, makeup artists, crew. Child artists through a parent or guardian. | Never |
| **Companies** | D2C brands, ad agencies, production houses, OTT teams, casting directors | Free to post and review; 1 credit to start a chat |
| **Parents & guardians** | Parents of child artists | Never |

### 1.4 What it delivers (the two products)

| | **Brand Collabs** | **Casting Calls** |
| --- | --- | --- |
| What it is | Paid or barter work promoting a brand on social media | Roles in films, OTT shows and ads |
| Who posts | Brands, agencies | Production houses, OTT teams, casting directors, ad agencies |
| How talent is paid | Paid (budget range shown), barter (item + value shown), affiliate (terms shown), reimbursement (cap shown) | Paid or unpaid, stated up front |
| What talent submits | Profile + quote + pitch | Profile + quote + pitch + audition video when the role asks for one |
| Special rules | `#ad` disclosure shown on every collab | Scene/content disclosures shown before applying; child roles carry an on-set guardian notice |

Shared by both: one profile (Creator tab + Casting tab), status tracking (Applied → Shortlisted → Selected / Declined), budget counter-offers with a reason, text chat that only the company can start, agreed terms (amount, deliverables, dates) logged in chat.

### 1.5 Why it matters (the four proofs, all real mechanisms)

1. **Everyone is checked.** Talent: ID + selfie. Companies: business proof. Every listing is reviewed by a person before it goes live.
2. **Your number stays private.** Phone numbers, emails, handles and links are masked in chat until you're selected.
3. **No cold messages, no spam.** Only a company can start a chat, and it costs them a credit. If you don't reply in 72 hours, they get the credit back. That keeps companies serious.
4. **You always know where you stand.** Every application shows its status and a timeline.

### 1.6 What we do not claim (until true)

No user counts, no testimonials, no logos, no ratings, no "Telugu and Hindi" (see §0.1), no "in-app payments" (payment is agreed in chat and made outside the app in this version), no turnaround times.

---

## 2. Landing page blueprint (`/`)

**Goal of the page:** in 30 seconds, a visitor knows what this is, picks "I want work" or "I'm hiring", and clicks a sign-up button. Current page has 12 sections; the new one has 9.

### Section order

#### S1. Hero
- **Eyebrow:** `Now open in Hyderabad`
- **H1:** `Find acting roles and brand deals. Free.`
- **Sub (one sentence, ≤ 30 words):** `True Casting is where actors, creators and crew apply to casting calls and brand collaborations from verified companies, and track every application from Applied to Selected.`
- **Primary CTA:** `Create your free profile` → `/auth/signup`
- **Secondary CTA:** `I'm hiring talent` → `/companies`
- **Three checks under the buttons:** `Free for talent` · `Every company verified` · `Your number stays private`
- **Visual:** one real photo (IMG-HOME-01) + one labelled "Sample" casting-call card. Drop the second card and the slide toggle.
- Keep "Get cast. Get collabs." as the brand line in the footer and social images, not as the H1: it's catchy but doesn't say what the product is.

#### S2. Answer block: "What is True Casting?" (AEO anchor)
Visible text, not hidden. 50–60 words. This is the passage AI answer engines quote.
> **What is True Casting?** True Casting is a free app for finding casting calls and brand collaborations in Hyderabad. Actors, influencers, models and film crew build one profile and apply to roles from verified companies. Companies post for free, review applicants for free, and pay one credit only to start a chat. Contact details stay hidden until the talent is selected.

#### S3. Choose your side (audience split)
Two large cards, equal weight.
- **I'm looking for work** — `Actors, creators, models, dancers, anchors, voice artists and crew. One free profile. Apply to as many casting calls and brand collabs as you like.` → `For talent` (`/talent`)
- **I'm hiring** — `Brands, agencies, production houses, OTT teams and casting directors. Post free, review applicants free, pay only to start a conversation.` → `For companies` (`/companies`)

#### S4. Before and after (the problem, solved)
Three rows, left "Today", right "With True Casting":

| Today | With True Casting |
| --- | --- |
| Casting calls buried in WhatsApp groups and DMs | Every opportunity in one feed, filtered by role, city and pay |
| Fake calls asking for your number and money | Every company is verified; your number stays hidden |
| You apply and hear nothing | Every application shows Applied, Shortlisted, Selected or Declined |

#### S5. Two ways to get work (the two products)
Two columns, one product each, using the §1.4 table content. Each column: one-line definition, three bullets, a sample card, a link (`How Brand Collabs work` → `/brand-collabs`, `How Casting Calls work` → `/casting-calls`).

#### S6. How it works (tabs: For talent / For companies)
- **Talent, 4 steps:** `1. Create your profile` (photos, categories, languages; creators add platforms and reels, actors add look and showreel) → `2. Get verified` (ID + selfie, reviewed by our team) → `3. Apply` (quote, short pitch, audition video if asked) → `4. Track and get selected` (see status change; the company opens a chat and you agree terms).
- **Companies, 4 steps:** `1. Sign up and get verified` (business proof) → `2. Post an opportunity` (3 steps: basics, requirements, budget; reviewed before it goes live) → `3. Review applicants free` (profiles, reels, auditions, quotes; or search talent yourself) → `4. Spend 1 credit to chat` (agree terms, mark selected).

#### S7. Safety (the one dark "velvet" band)
H2: `Safe because of how it works, not because we say so.` Five mechanism tiles, one line each:
- `Every company and every talent is verified by a person.`
- `Phone numbers, emails, handles and links are hidden in chat until you're selected.`
- `Only companies can start a chat, and it costs them a credit.`
- `Abusive messages are flagged to our safety team automatically.`
- `Child artists' accounts are run by a parent or guardian.`
Link: `How we keep you safe` → `/safety`.

#### S8. Pricing in one line
Two cells, no table:
- **Talent:** `Free. Always free to join, build a profile and apply. We take nothing from your pay.`
- **Companies:** `Post and review for free. 1 credit opens a chat with one talent for one post. No reply in 72 hours? The credit comes back.` Show "X free credits when you're verified" from the pricing API.
Link: `See pricing` → `/pricing`.

#### S9. FAQ (6 questions, FAQPage schema) + final CTA band
Questions (answers in §4.4):
1. Is True Casting free for talent?
2. How do I know a casting call is real?
3. Who can see my phone number?
4. How do companies pay to use True Casting?
5. Can child artists join?
6. Is there an app?

Final CTA band: `Your next role could be one tap away.` → `Create your free profile` + `Post an opportunity free`.

### Sections to remove from the current home page

| Remove | Why |
| --- | --- |
| `ProductTourBentoSection` (6-tile bento) | Feature detail for people already convinced. Move to `/features`. On home it delays the CTA and repeats S5/S6. |
| `WhoItIsForSection` (category chip wall) | 12 chips + photo avatars is a scan cost with no decision attached. The list fits in one line of S3. Move the full wall to `/talent`. |
| `CreditsExplainedSection` (full card) | Replaced by S8 (one line). Full explanation lives on `/pricing`. |
| `MadeForHyderabadSection` | Repeats the hero eyebrow and makes the unverified three-language claim. Move the "why Hyderabad" story to `/about`. |
| Hero slide toggle (IMG-HOME-01 / 02) and the second floating card | A choice nobody asked for; adds motion and weight above the fold. |
| `TwoWaysSection` + `ProblemSection` as separate long blocks | Merged into S4 and S5, shorter. |
| Gradient text + animated underline on "Get noticed." | "Get noticed" says nothing concrete; the effect draws the eye to the vaguest words on the page. |

---

## 3. Site architecture

### 3.1 Navigation

```
[Logo]  For talent  For companies  Brand Collabs  Casting Calls  Safety  Pricing    Sign in   [Create free profile]
```
Drop the "Product ▾" mega menu: six top-level links fit and nothing hides behind a click. Companies see `Post free` in place of `Create free profile` on `/companies` and `/pricing`.

Footer columns: **Talent** (For talent, Create a profile, Parents & guardians, Get the app) · **Companies** (For companies, Post an opportunity, Pricing) · **Opportunities** (Brand Collabs, Casting Calls) · **Trust** (Safety, Community guidelines, Report a problem) · **Company** (About, Contact, FAQ) · **Legal** (Privacy, Terms, Cookies).

### 3.2 Page list

| Route | Page | Audience | Primary CTA | Status |
| --- | --- | --- | --- | --- |
| `/` | Home | Both | Create your free profile | Rebuild per §2 |
| `/talent` | For talent | Talent | Create your free profile | Edit copy (§0) |
| `/companies` | For companies | Companies | Post an opportunity free | Edit copy (§0) |
| `/brand-collabs` | Brand Collabs (product 1) | Both | Split CTA | Edit |
| `/casting-calls` | Casting Calls (product 2) | Both | Split CTA | Edit |
| `/safety` | Trust & safety | Both | Create your free profile | Edit |
| `/guardians` | Parents & guardians | Guardians | Create a profile for your child | Keep |
| `/pricing` | Pricing & credits | Companies | Post an opportunity free | Rebuild on live API values |
| `/features` | All features | Both | Split CTA | Absorbs the bento |
| `/faq` | FAQ | Both | — | Restructure into 5 groups |
| `/about` | About | Both, press | — | Absorbs "Made in Hyderabad" |
| `/contact` | Contact | Both | — | Keep |
| `/download` | Get the app | Talent | Store badges or "Use it on the web now" | Edit while stores are empty |
| `/community-guidelines` | Rules | Both | — | Keep |
| `/l/[slug]` | Public listing share page | Talent | Apply on True Casting | Add JobPosting schema (§4.3) |
| `/privacy` `/terms` `/cookies` | Legal | — | — | Legal review pending |

Later, only once there is real inventory (thin pages hurt rankings): `/opportunities` (public index of live listings; needs a new public list endpoint, only `public/listings/:slug` exists today), then `/casting-calls/hyderabad`, `/brand-collabs/telugu-creators`-style city/category pages generated from live listings. `/te` and `/hi` with `hreflang` once translations exist. Optional `/guides` (e.g. "How to spot a fake casting call") is the highest-value AEO content, but it's new content outside the Figma scope, so confirm with the client first.

### 3.3 Page contents

#### `/talent` — For talent
1. **Hero.** H1 `Get cast and get collabs, without sharing your number with strangers.` Sub: `One free profile. Apply to casting calls and brand collaborations from verified companies, and always know where you stand.` CTA `Create your free profile`.
2. **What you can apply to:** Brand Collabs vs Casting Calls (two cards, link to each product page).
3. **One profile, two tabs:** Creator tab (platforms, niche, rate card, sample reels) · Casting tab (height, look, screen age, showreel, day rate).
4. **Apply in a tap:** quote + pitch; audition video recorded or uploaded in the app; follow it from Uploading to Viewed.
5. **Negotiate in the open:** counter-offer with an amount and a reason; company accepts or declines.
6. **Status you can see:** Applied → Shortlisted → Selected / Declined, with notifications.
7. **Safety for talent:** ID check, masked contacts, no cold messages, report/block in two taps.
8. **Who can join:** the full category wall moved from home.
9. **Your pay is yours:** we take no cut; payment is agreed in chat and paid outside the app.
10. **FAQ (talent, 6)** + CTA.

#### `/companies` — For companies
1. **Hero.** H1 `Find the right face, voice or creator, and only pay to talk.` Sub: `Post casting calls and brand collaborations for free, compare applicants with their reels and auditions, and start a chat only with the people you want.` CTA `Post an opportunity free`.
2. **Why teams switch:** before/after (WhatsApp groups and spreadsheets → one shortlist with reels, quotes and status).
3. **Get verified:** what we need (business proof), why (talent trust you before you've said a word), what you get (free credits on approval, value from API).
4. **Post in three steps:** basics, requirements, budget; reviewed before going live; matching talent notified.
5. **Review for free:** profiles, reels, audition videos, quotes, pitches; shortlist or decline in one tap.
6. **Search talent yourself:** filters (category, city, language, age, gender, platform), saved shortlists.
7. **Pay only to talk:** 1 credit = 1 chat for one post; 72-hour no-reply refund.
8. **Agree and wrap:** agreed-terms card, mark selected, decline the rest in bulk, mark completed.
9. **Wallet and GST invoices.**
10. **Web access note** (behind `features.companyWebAccess`) + FAQ (companies, 6) + CTA.

#### `/brand-collabs` — Product 1
1. H1 `Brand collaborations for creators in Hyderabad.` Definition paragraph (40–60 words, answer-ready).
2. Four ways brands pay: Paid (budget range), Barter (item + value), Affiliate (terms), Reimbursement (cap). Each shown on the listing before you apply.
3. How a collab works, start to finish (5 steps: find → apply with quote → shortlisted → chat and agree deliverables → post goes live, share link in chat).
4. The `#ad` disclosure: what it means and why every collab shows it.
5. For brands: what you can ask for (platforms, deliverables, dates).
6. Sample listing card (labelled "Sample").
7. FAQ (4) + split CTA.

#### `/casting-calls` — Product 2
1. H1 `Casting calls for film, OTT and ads, from verified companies.` Definition paragraph.
2. What every casting call shows: role, age range, language, shoot dates, paid/unpaid, scene and content disclosures.
3. Audition from your phone.
4. Child roles: on-set guardian notice; child profiles hidden until guardian consent is approved.
5. How to tell this call is real: verified company badge, human-reviewed listing, nobody asks for money or your number.
6. For casting teams: roles per listing, audition instructions, shortlists.
7. FAQ (4) + split CTA.

#### `/safety`
1. H1 `How True Casting keeps you safe.` Sub: `Every rule here is built into the app.`
2. Verification (talent ID + selfie; company business proof; listings reviewed).
3. Contact masking (what's hidden, when it's revealed: on selection).
4. Chat rules (company starts, text only, credit cost, abuse flagging).
5. Minors (guardian-run, consent review, hidden from unverified companies).
6. Reporting and what moderators can do (dismiss, warn, suspend, block, remove listing).
7. Red flags checklist for talent (anyone asking for fees, off-app contact before selection).
8. Report a problem (link to contact/safety email) + FAQ (safety, 5).

#### `/guardians`
What a guardian submits, who sees the child's profile, how chats route to the guardian, on-set guardian notice, FAQ, CTA.

#### `/pricing`
1. H1 `Free for talent. Free to post. Pay only to talk.`
2. Two columns: Talent (₹0, everything) · Companies (post, review, search: free; chat: 1 credit).
3. How credits work (unlock, stays open for that post, 72-hour refund, wallet, GST invoices).
4. Free credits on verification (live value).
5. Featured listings (live price per day, max days) — hide if the admin hasn't enabled them.
6. Credit packs/plans — render only when payments are live.
7. FAQ (credits, 5) with FAQPage schema.

#### `/features`
Grouped feature list: Profiles · Opportunities · Applying · Auditions · Negotiation · Chat · Safety · Company tools · Admin review. Absorbs the home bento tiles. Keep the "What is True Casting?" answer block at the top.

#### `/faq`
Five groups with anchors: `#talent`, `#companies`, `#credits`, `#safety`, `#guardians`. One FAQPage schema for the page. Every answer starts with a direct answer in the first sentence.

#### `/about`
Mission (one paragraph), why Hyderabad and Telugu cinema first, principles (free for talent, verified companies, safety by mechanism, honest proof), what's next (more cities, Telugu and Hindi), legal entity and contact. No team photos or numbers until real.

#### `/download`
While store links are empty: H1 `The app is coming soon. You can start on the web today.` CTA `Create your free profile`. Once live: store badges, QR code, `MobileApplication` schema.

#### `/l/[slug]` — Listing share page
Title, company (verified badge), type, city, language, apply-by date, roles, disclosures, `Apply on True Casting` CTA. No budget (the API omits it on purpose). Add JobPosting schema for paid casting calls (§4.3), and a "What is True Casting?" footer block so every shared link also explains the product.

---

## 4. Discoverability: SEO, GEO, AEO, LLM optimisation

### 4.1 Entity clarity (the same facts, in the same words, everywhere)

| Fact | Canonical wording |
| --- | --- |
| Name | True Casting (never "TrueCasting", "True-Casting") |
| Category | "casting and brand collaboration marketplace" / plain: "app for finding casting calls and brand deals" |
| Location | Hyderabad, India; Telugu film, OTT and creator industry |
| Audiences | talent (actors, influencers, models, crew) · companies (brands, agencies, production houses, OTT teams, casting directors) |
| Products | Brand Collabs · Casting Calls |
| Price | Free for talent; companies post free and pay 1 credit per chat; 72-hour no-reply refund |
| Trust | Every company and talent verified; contacts hidden until selected |

Put the §1.1 sentence in: home S2, `/about` first paragraph, `/features` top, the `Organization.description` schema, `project.description`, `public/llms.txt` first line, and every social bio. Consistency across sources is what lets search engines and LLMs resolve the entity.

### 4.2 Headings and on-page rules

- One H1 per page, containing the page's main query in plain words (e.g. "casting calls", "brand collaborations", "Hyderabad").
- H2s phrased as the question a visitor would type ("How do credits work?", "Is my number safe?") where natural.
- First paragraph under each H2 = a 40–60-word direct answer. Details come after.
- Titles ≤ 60 chars, descriptions ≤ 155 chars, each unique. Suggested:

| Page | `<title>` | Meta description |
| --- | --- | --- |
| `/` | True Casting: casting calls and brand deals in Hyderabad | Find casting calls and brand collaborations from verified companies in Hyderabad. Free for talent. Companies post free and pay only to chat. |
| `/talent` | Find casting calls and brand collabs, free · True Casting | One free profile for actors, creators and crew. Apply to verified casting calls and brand deals and track every application. |
| `/companies` | Hire actors, creators and crew in Hyderabad · True Casting | Post casting calls and brand collabs free, review applicants with reels and auditions, and pay one credit only to start a chat. |
| `/brand-collabs` | Brand collaborations for Hyderabad creators · True Casting | Paid, barter, affiliate and reimbursement collabs from verified brands. See the pay and #ad disclosure before you apply. |
| `/casting-calls` | Casting calls in Hyderabad: film, OTT, ads · True Casting | Auditions for Telugu film, OTT and ads from verified production houses. Apply with your profile and audition video. |
| `/safety` | How True Casting keeps talent safe | Verified companies, hidden phone numbers, company-only chat, abuse flagging and guardian-run child accounts. |
| `/pricing` | Pricing: free for talent, 1 credit per chat · True Casting | Talent never pay. Companies post and review free, spend one credit to start a chat, and get it back if there's no reply in 72 hours. |

- Internal links: every product page links to both audience pages and `/safety`; every audience page links to both product pages and `/pricing`.
- Images: descriptive `alt` ("Actor recording a self-tape audition on a phone"), not "hero image".
- Keep `sitemap.ts` in step with §3.2; add `/l/[slug]` URLs for LIVE listings once there's a public list endpoint.

### 4.3 Structured data (JSON-LD) per page

| Page | Schema | Notes |
| --- | --- | --- |
| All | `Organization` (name, url, logo, description = §1.1, areaServed Hyderabad, `sameAs` socials once filled), `WebSite` | Already in `components/seo/site-schema.tsx`; update `description`. |
| All | `MobileApplication` | **Remove until store links exist.** Schema for an app that can't be installed is a false claim. |
| All except home | `BreadcrumbList` | `components/seo/breadcrumbs.tsx`. |
| `/`, `/faq`, `/pricing`, `/talent`, `/companies`, `/safety`, `/guardians`, product pages | `FAQPage` | Only for FAQs visibly on that page; no duplicate question across pages' schema. |
| `/brand-collabs`, `/casting-calls` | `Service` (serviceType, provider = Organization, areaServed, `offers` price 0 for talent) | |
| `/pricing` | `Offer`s (talent: 0 INR; company chat unlock: 1 credit) | Read values from the pricing API. |
| `/l/[slug]` (paid casting calls) | `JobPosting` (title, description, datePosted, `validThrough` = applyBy, hiringOrganization = company, jobLocation city, `employmentType: CONTRACTOR`) | Only LIVE, paid casting calls; leave out brand collabs and unpaid calls (Google's job guidelines). Biggest organic opportunity on the site. |

### 4.4 Answer-ready snippets (use verbatim in FAQs, schema, `llms.txt`)

- **What is True Casting?** True Casting is a free app for finding casting calls and brand collaborations in Hyderabad. Talent build one profile and apply to roles from verified companies. Companies post for free and pay one credit only to start a chat.
- **Is True Casting free for talent?** Yes. Joining, building a profile and applying are free. True Casting takes nothing from your pay.
- **How do I know a casting call is real?** Every company on True Casting is verified with business proof, and every listing is reviewed by a person before it goes live. No genuine casting call asks you to pay or share your number first.
- **Who can see my phone number?** Nobody, until you're selected. Phone numbers, emails, social handles and links are hidden in chat until a company marks you selected for that role.
- **How do companies pay?** Posting, receiving applications, viewing profiles and searching talent are free. One credit opens a chat with one talent for one post. If the talent doesn't reply within 72 hours, the credit is refunded automatically.
- **Can child artists join?** Yes, through a parent or guardian, who owns the account. A child's profile stays hidden until the guardian's ID and consent are approved, and all chats go to the guardian.
- **What's the difference between a brand collab and a casting call?** A brand collab is paid or barter work promoting a brand on social media. A casting call is a role in a film, OTT show or ad, and may ask for an audition video.
- **Can a company message me without applying?** Only companies can start a chat, and each one costs them a credit, so you only hear from companies that are serious.
- **How do I get paid?** You agree the amount, deliverables and dates with the company in chat; payment is made directly between you, outside the app.

### 4.5 GEO / LLM optimisation

- **`public/llms.txt`:** rewrite the first line to §1.1; fix the language and verification facts per §0; keep the page list in step with §3.2. Regenerate `llms-full.txt` from the §4.4 snippets plus each page's definition paragraph.
- **`public/ai.txt`:** state allowed use (indexing and citation allowed).
- **`robots.ts`:** allow `GPTBot`, `ClaudeBot`, `PerplexityBot`, `Google-Extended` on marketing routes; keep `/auth`, `/member`, `/company`, `/admin`, `/api` disallowed.
- **Server-render all marketing copy.** Text inside client-only animations (GSAP word spans, framer `initial` opacity 0) must exist in the HTML; keep the `sr-only` H1 pattern or render text visibly first.
- **Quote-friendly facts:** short declarative sentences with the brand name in them ("True Casting refunds the credit if…") survive being lifted out of context; "we" and "it" don't.
- **Off-site consistency:** same one-liner on Google Business Profile (Hyderabad), app-store listings, LinkedIn, Instagram, Crunchbase-style directories. LLMs weight agreement between sources.
- **Freshness:** show "Last updated" on `/pricing`, `/safety`, `/faq`.

---

## 5. The 30-second test

### 5.1 What a first-time visitor must know, and where they learn it

| Time | Must understand | Delivered by |
| --- | --- | --- |
| 0–5 s | This is about finding acting roles and brand deals | H1 `Find acting roles and brand deals. Free.` |
| 5–15 s | Who it's for (me as talent, or me as a hirer), and that it's in Hyderabad | Sub-line + eyebrow + the two CTAs |
| 15–30 s | Why it's safe and what it costs | Three checks under the CTAs + S2 answer block + S3 split |

### 5.2 Jargon to remove or explain

| Avoid on first view | Say instead |
| --- | --- |
| Marketplace, platform | app |
| Credits (unexplained) | "pay only to start a chat" (explain credits on `/pricing`) |
| Unlock | start a chat |
| KYC | ID check |
| Listing | opportunity, casting call, brand collab |
| OTT (alone) | streaming shows (OTT) |
| Booking | selected |
| "Get noticed", "two sides, one stage" | concrete outcome words |

### 5.3 How to run it

1. Show the new home page on a phone to 5 people who've never heard of True Casting: at least 2 talent (an aspiring actor, a creator), 2 hiring-side (brand marketer, casting assistant), 1 parent.
2. 30 seconds, then hide the screen. Ask:
   - What is this?
   - Who is it for?
   - What problem does it solve?
   - What does it cost you?
   - What would you click?
3. **Pass:** 4 of 5 answer all five correctly in their own words, with no "it's a platform for…" vagueness. Any wrong answer points to the section to rewrite.
4. Re-run after every hero change.

### 5.4 Launch checklist

- [ ] All §0 fixes shipped.
- [ ] Home has 9 sections in §2 order; removed sections moved, not deleted, where §2 says so.
- [ ] Every CTA label matches its destination.
- [ ] No number on the site is hardcoded that the pricing API owns.
- [ ] Schema validates (Rich Results Test); `MobileApplication` removed until store links exist.
- [ ] `llms.txt`, `project.description`, `Organization.description` and home S2 use the same sentence.
- [ ] 30-second test passed with 5 people.
- [ ] No testimonials, logos, counts or language claims that aren't true today.
