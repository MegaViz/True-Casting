# True Casting: Performance Optimization Plan

> Review of `main` at `e4eb063` plus the working tree, 2026-11-28. Covers the API (`nestjs-backend/`), the web app (landing site, talent and company dashboards, Super Admin panel) and the Expo app (`my-expo-app/`).
> Stack confirmed in code: NestJS 12 + Fastify 5, Prisma 7 on PostgreSQL 16 (`@prisma/adapter-pg`), two Redis 7 instances (cache and queue), BullMQ worker with a transactional outbox, Socket.io with the Redis adapter, Next.js 16 (App Router, React 19, Turbopack), Expo SDK 58 / React Native 0.88 (Hermes, New Architecture).

**Conclusion:** the stack is the right one and no part of it needs replacing. The backend is already well built (session snapshot cache, stampede-safe read-through cache, GCRA rate limits, keyset pagination, partial GIN indexes, outbox). Most of the remaining cost comes from a small number of concrete defects:

1. **Mobile downloads full-size originals for every avatar and card.** The app asks for media variants named `thumb` / `medium` / `large`; the API only produces `w320` / `w720` / `w1280`, so every lookup falls back to the original upload.
2. **Every web route ships GSAP and framer-motion**, including the admin panel and both dashboards. The root `not-found.tsx` renders the marketing shell (which loads GSAP), and the root layout's toast, cookie and offline widgets load framer-motion. That is about 95 KB of gzipped JS on every page.
3. **The marketing site can't be cached at the edge.** The root layout uses `force-dynamic` so the CSP nonce works, which means every landing-page view is a server render.
4. **The chat inbox makes about 100 DB queries for a page of 20 threads** and sorts on a column with no index. With a pool of 12 connections, one inbox load can block the API process's pool.
5. **The mobile JS bundle includes every Lucide icon (about 2,400 modules) when it uses 64.** Metro doesn't tree-shake, and 71 files import from the barrel.
6. **The password-reset page loads 402 KB of gzipped `zxcvbn`** up front.

Fixing these is mostly small, local diffs. They are in Phase 1.

---

## How to read this plan

| Priority | Meaning |
| --- | --- |
| **P0** | Bug or large waste visible to users. Do it now. |
| **P1** | High impact. This phase. |
| **P2** | Medium impact. Schedule within the phase. |
| **P3** | Do it when the stated trigger happens; not worth it before. |

Effort: **XS** ≤ 2 h · **S** ≤ 1 day · **M** 2–3 days · **L** about 1 week.

Numbers marked *measured* come from the production build in `.next/` (gzip level 6) or from counting queries in the code. Everything else is an estimate to confirm against the Phase 0 baseline.

### Measured baseline: web client JS per route (first load, gzip)

| Route | Files | Raw | Gzip | Heavy chunks loaded |
| --- | --- | --- | --- | --- |
| `/` (home) | 21 | 846 KB | 282 KB | framer-motion, GSAP |
| `/about` | 21 | 718 KB | 249 KB | framer-motion, GSAP |
| `/auth/sign-in` | 26 | 972 KB | 323 KB | framer-motion, GSAP, libphonenumber |
| `/admin` | 26 | 877 KB | 299 KB | framer-motion, **GSAP** |
| `/member` (talent) | 28 | 999 KB | 338 KB | framer-motion, **GSAP** |
| `/company` | 26 | 933 KB | 315 KB | framer-motion, **GSAP** |
| `/auth/reset-password` | 25 | 1,737 KB | **702 KB** | framer-motion, GSAP, zod, **zxcvbn** |

Chunks: zxcvbn 831 KB / 402 KB gz · framer-motion 147 KB / 50 KB gz · GSAP + ScrollTrigger 115 KB / 45 KB gz · global CSS 338 KB / **52 KB gz, render-blocking on every route**.

### Measured baseline: backend hot paths (queries per request, from the code)

| Endpoint | DB queries today | Notes |
| --- | --- | --- |
| Chat thread list (20 threads) | about 100 | five per thread, plus a sort on `updated_at` with no index |
| Notification dispatch (one notification) | 8–11, run one after another | includes a `SOCKET` delivery row on every notification |
| Admin dashboard (cache miss) | 19 at once | the API pool has 12 connections |
| Listing feed page (cold DTO cache, 20 cards) | about 60–80 | 3–4 per listing card |
| Match fan-out (10k matching talents) | about 30k Redis round trips, one after another | incr + expire + queue add per talent |

---

## Phase 0: Measure first (1–2 days)

Every later task is checked against these numbers.

| ID | Area | Task | Priority | Effort |
| --- | --- | --- | --- | --- |
| 0.1 | Backend | Production DB and pool observability | P0 | XS |
| 0.2 | Backend | k6 load script for the five hottest flows | P1 | S |
| 0.3 | Web | Per-route bundle and Core Web Vitals baseline | P1 | XS |
| 0.4 | Mobile | APK size, JS bundle size and cold-start baseline | P1 | XS |

**0.1 Production DB and pool observability.** `pg_stat_statements` is already preloaded ([docker-compose.yml](../../docker-compose.yml)) and the API exports `pgPool` for metrics ([db.config.ts](../../nestjs-backend/src/config/db.config.ts)). Add three Grafana panels: the top 20 statements by `total_exec_time`, pool `waitingCount` per process, and `nodejs_eventloop_lag_p99` (already collected by `collectDefaultMetrics`). Alert when pool waiting is above 0 for 1 minute. This turns "the API feels slow" into a named query.

**0.2 k6 script.** AI_CONTEXT lists k6 as missing. Script these flows at 50 → 200 virtual users against staging: feed (`/listings/feed`), talent search, chat thread list + messages, company applicants list, notifications list, plus a Socket.io connect + `message.send` loop. Record p50/p95/p99 and pool waiting. Keep the script in `nestjs-backend/test/load/`.

**0.3 Web baseline.** Save the per-route table above as a budget (a script that reads `entryJSFiles` from `.next/server/app/**/page_client-reference-manifest.js` reproduces it). Run Lighthouse (mobile, Slow 4G) on `/`, `/l/<slug>`, `/auth/sign-in`, `/company`, `/admin`. Record LCP, INP, CLS and TTFB.

**0.4 Mobile baseline.** On a low-end Android device (3–4 GB RAM), record: release APK size per ABI, `npx expo export -p android --source-maps` bundle size, cold start (`adb shell am start -W …` TotalTime, median of 10), and memory after scrolling the home feed and the company talent tab.

---

## Phase 1: Quick wins (week 1)

| ID | Area | Task | Priority | Effort |
| --- | --- | --- | --- | --- |
| B1.1 | Backend | Confirm production Postgres tuning is applied | P0 | XS |
| B1.2 | Backend | Chat thread list: remove N+1, add an index for the sort | P0 | S–M |
| B1.3 | Backend | Return the right image variants in DTOs; document variant names | P0 | XS |
| B1.4 | Backend | Cache `company.summary` | P1 | XS |
| B1.5 | Backend | Match the worker DB pool to job concurrency | P1 | XS |
| B1.6 | Backend | Missing indexes: member list, admin search | P1 | S |
| B1.7 | Backend | Admin dashboard: 19 counts → 4–5 aggregate queries | P1 | S |
| B1.8 | Backend | Batch match fan-out and outbox enqueues | P1 | S |
| L1.1 | Landing (all web) | Take GSAP out of the root `not-found`; lazy-load it on landing | P0 | XS |
| L1.2 | Landing | Move the LCP image from `priority` to `preload`; one preload per page | P2 | XS |
| U1.1 | User dashboard | Lazy-load `zxcvbn` on the password pages | P0 | XS |
| U1.2 | User dashboard | Use `w320` variants for avatars and logos | P1 | XS |
| A1.1 | Admin panel | Gains come from L1.1, B1.6 and B1.7 | n/a | n/a |
| M1.1 | Mobile | Fix the media variant names | P0 | XS |
| M1.2 | Mobile | Import Lucide icons per file, not from the barrel | P0 | S |
| M1.3 | Mobile | Release build config: ABIs, R8, resource shrinking | P0 | XS |
| M1.4 | Mobile | Strip `console.*` from release bundles | P3 | XS |

### Backend

**B1.1 Confirm production Postgres tuning is applied (P0 · XS)**
- *Problem:* [docker-compose.yml](../../docker-compose.yml) starts `postgres:16` with only `shared_preload_libraries` set, so it runs on defaults (`shared_buffers=128MB`, `random_page_cost=4`, JIT on). [BACKEND_ARCHITECTURE.md §6.2](../BACKEND_ARCHITECTURE.md) specifies a tuned config (1.5 GB shared buffers, `random_page_cost=1.1`, `jit=off`, `idle_in_transaction_session_timeout`, and so on). The repo doesn't show whether production applies it.
- *Fix:* run `SHOW shared_buffers; SHOW random_page_cost; SHOW jit;` on production. If any differ from §6.2, mount a `postgresql.conf` (or `-c` flags) in the production compose file and keep it in the repo. Also check the `ALTER ROLE … SET statement_timeout` for the API and worker roles.
- *Impact:* if production is on defaults, this is the largest single gain in the plan: the working set fits in memory, and planners pick index scans on NVMe. If it's already tuned, this is a 10-minute check.

**B1.2 Chat thread list: remove N+1, add an index for the sort (P0 · S–M)**
- *Problem:* [chat.service.ts `threads()`](../../nestjs-backend/src/modules/chat/chat.service.ts) orders by `(updated_at DESC, id DESC)`, but the only indexes are `(company_member_id, last_message_at DESC)` and `(talent_member_id, last_message_at DESC)`, so Postgres sorts every thread the member has. `threadDto()` then runs per thread: `listings.cachedDto` (which builds a full listing DTO just to read title and type), `company.summary` (company row + logo media), `talent.byId` (full talent row, used for a name), and `unreadFor` (read state + `count(*)`). That's about 5 queries per thread, or about 100 for a 20-thread page, all started together through `Promise.all`. It takes the whole pool of 12 connections, so every other request on that process waits.
- *Fix:*
  1. Add `@@index([companyMemberId, updatedAt(sort: Desc), id(sort: Desc)])` and the talent equivalent to `ChatThread`, or switch the sort and cursor to `last_message_at` if that's the intended inbox order. Pick one and drop the unused pair of indexes.
  2. Build the page with batched lookups: one `listing.findMany({ where: { id: { in } }, select: { id, title, type } })`, one company-summary batch (cached by B1.4), one `talentProfile.findMany({ select: { id, displayName, stageName } })`, and one unread query for every thread on the page:
     ```sql
     SELECT m.thread_id, count(*)::int AS unread
       FROM chat_messages m
       LEFT JOIN chat_read_state r ON r.thread_id = m.thread_id AND r.member_id = $1
      WHERE m.thread_id = ANY($2::uuid[])
        AND m.id > COALESCE(r.last_read_message_id, 0)
        AND m.sender_member_id IS DISTINCT FROM $1
      GROUP BY m.thread_id;
     ```
  3. Keep `threadDto(user, thread)` for the single-thread endpoint and have it call the same batch helper with one id.
- *Impact:* about 100 queries → 5 per page; p95 of the inbox is expected to drop by an order of magnitude under load, and pool starvation on that process goes away. This screen opens on every app launch for both talent and companies.

**B1.3 Return the right image variants in DTOs; document variant names (P0 · XS)**
- *Problem:* [media.processor.ts](../../nestjs-backend/src/modules/media/media.processor.ts) writes `w320` / `w720` / `w1280` WebP variants. Callers then hand out the original: [company.service.ts `summary()`](../../nestjs-backend/src/modules/company/company.service.ts) returns `logoUrl: logo?.url`, which is the full re-encoded original at quality 88, and that summary is embedded in every listing card and chat thread. `docs/API.md` doesn't name the variants, which is how the mobile mismatch (M1.1) happened.
- *Fix:* `logoUrl: logo?.variants.w320 ?? logo?.url ?? null`. Document the variant keys and widths in `docs/API.md` as part of the contract, and export them as a shared constant (`VARIANT_WIDTHS`) that clients mirror.
- *Impact:* a logo is about 10–25 KB instead of a multi-MB original. Pairs with M1.1 and U1.2.

**B1.4 Cache `company.summary` (P1 · XS)**
- *Problem:* `summary()` runs two queries (company + logo media) and isn't cached, yet it's called for every listing DTO build and every chat thread row.
- *Fix:* `cache.getOrSet(\`company:summary:${id}\`, 300, …)` with a `company:${id}` tag. Call `delByTag` in the company profile update, logo change and verification decision paths (the same places that already call `sessions.refreshMember`).
- *Impact:* removes two queries per thread row and per cold listing DTO; small, safe change.

**B1.5 Match the worker DB pool to job concurrency (P1 · XS)**
- *Problem:* [queues.ts](../../nestjs-backend/src/core/queue/queues.ts) allows 34 jobs at once (notify 8, sms 8, email 4, moderation 4, credits 4, …) but the worker pool is `DB_POOL_MAX=10`, and the outbox relay takes one more connection for its transaction. Under a burst (match fan-out → 1,000s of `notify.dispatch`), jobs queue for connections and hit `connectionTimeoutMillis: 10_000`, so they fail and retry. Retries add load at the worst possible moment.
- *Fix:* lower `notify` to 6 and `sms` to 4 (the SMS adapter is a no-op today), and raise the worker `DB_POOL_MAX` to 16. That stays inside `max_connections = 60`: API 2×12 + worker 16 + ops 6 = 46. Update §6.2 of the architecture doc to match.
- *Impact:* no pool-timeout retries during fan-out; notification latency becomes predictable.

**B1.6 Missing indexes: member list, admin search (P1 · S)**
- *Problem:*
  - `Member` has no index on `"createdAt"`, but the admin member list does keyset pagination on `("createdAt" DESC, id DESC)` ([admin.service.ts](../../nestjs-backend/src/modules/admin/admin.service.ts)), and the dashboard counts `created_at >= today`. Both are sequential scans plus a sort.
  - Admin search runs `contains` (`LIKE '%q%'`) over `username`, `email`, `phone_e164` and `firstName` with no trigram index, ORed with joins into talent and company names.
- *Fix:* in a new raw-SQL migration (one `CREATE INDEX CONCURRENTLY` per migration file, outside a transaction; mirror each one in `schema.prisma` so `prisma migrate diff` stays empty). On `Member`, `createdAt` and `firstName` are unmapped camelCase columns and `email` is `citext`, which `gin_trgm_ops` can't index directly, so the index uses `email::text`:
  ```sql
  CREATE INDEX CONCURRENTLY members_created_idx ON "Member" ("createdAt" DESC, id DESC);
  CREATE INDEX CONCURRENTLY members_search_trgm ON "Member"
    USING gin (username gin_trgm_ops, (email::text) gin_trgm_ops, phone_e164 gin_trgm_ops, "firstName" gin_trgm_ops);
  CREATE INDEX CONCURRENTLY applications_created_brin ON applications USING brin (created_at);
  CREATE INDEX CONCURRENTLY listings_created_brin ON listings USING brin (created_at);
  ```
  The `email` filter has to match the expression (`email::text ILIKE …`, via a raw `WHERE` fragment), or that branch won't use the index. If the OR across three tables still plans badly at size, split it into a `UNION` of three id lookups.
- *Impact:* admin Users page and search stay flat as members grow; the dashboard "today" counts become index scans.

**B1.7 Admin dashboard: 19 counts → 4–5 aggregate queries (P1 · S)**
- *Problem:* [admin.service.ts](../../nestjs-backend/src/modules/admin/admin.service.ts) runs 19 `count`/`aggregate` queries in one `Promise.all` on every 30-second cache miss. That's more than the pool of 12, so for that moment the process has no free connections.
- *Fix:* one query per table using `FILTER`:
  ```sql
  SELECT count(*) FILTER (WHERE account_type='TALENT'  AND "createdAt" >= $1) AS talent_today,
         count(*) FILTER (WHERE account_type='COMPANY' AND "createdAt" >= $1) AS company_today,
         count(*) FILTER (WHERE account_type='TALENT'  AND status <> 'DELETED') AS talent_total,
         count(*) FILTER (WHERE account_type='COMPANY' AND status <> 'DELETED') AS company_total,
         count(*) FILTER (WHERE status IN ('SUSPENDED','BLOCKED')) AS restricted
    FROM "Member";
  ```
  The same goes for listings, applications and queue counts (KYC, verifications, guardian consents, reports, flagged messages). For historical totals, read `daily_metrics` (already rolled up every 15 minutes) instead of counting live.
- *Impact:* 19 → about 5 queries, without pool spikes. The cache TTL can stay at 30 s.

**B1.8 Batch match fan-out and outbox enqueues (P1 · S)**
- *Problem:* [listings.processor.ts `fanOut()`](../../nestjs-backend/src/modules/listings/listings.processor.ts) runs `INCR`, then `EXPIRE`, then `queue.add` for each matching talent, one after another. That's about 3 round trips per talent, or about 30k for 10k matches. [outbox.relay.ts](../../nestjs-backend/src/core/events/outbox.relay.ts) also calls `queue.add` one at a time inside the DB transaction, holding a Postgres connection while it waits on Redis.
- *Fix:* per page of 1,000: one pipeline of `INCR` + `EXPIRE … NX` for the daily caps, then one `Queue.addBulk()` for the members under the cap. Add an `addBulk(jobs)` method to `QueueService` that keeps the deterministic `jobId`s. In the relay, collect all jobs for the batch and call `addBulk` per queue.
- *Impact:* fan-out for 10k talents goes from minutes to seconds. Relay transactions get much shorter, so the connection they hold comes back sooner.

### Landing page

**L1.1 Take GSAP out of the root `not-found`; lazy-load it on landing (P0 · XS)**
- *Problem (measured):* [app/not-found.tsx](../../app/not-found.tsx) renders `LandingShell` → `LandingLayoutWrapper`, which imports `ScrollTrigger` from [lib/shared/utils/gsap.ts](../../lib/shared/utils/gsap.ts). The root not-found boundary belongs to the root segment, so the GSAP chunk (115 KB / 45 KB gz) is in the entry files of **every** route: admin, dashboards and auth included.
- *Fix:*
  1. Make `app/not-found.tsx` self-contained: a plain section with the same copy and links, using `marketing-kit` primitives but no `LandingShell`.
  2. In `LandingLayoutWrapper`, load GSAP inside the effect (`const { ScrollTrigger } = await import("@/lib/shared/utils/gsap")`), after first paint and only when `prefers-reduced-motion` is not set.
- *Impact:* −45 KB gzip JS on every non-landing route. On landing pages GSAP moves off the critical path, which improves LCP and TBT on mid-range Android phones.

**L1.2 Move the LCP image from `priority` to `preload`; one preload per page (P2 · XS)**
- *Problem:* Next 16 deprecates `priority` on `next/image` in favour of `preload` (`node_modules/next/dist/docs/01-app/03-api-reference/02-components/image.md`). [landing-media.tsx](../../components/landing/landing-media.tsx) passes `priority` through to several images. When more than one image per page is marked, they compete with the hero for bandwidth.
- *Fix:* rename the prop to `preload`; audit the pages so only the above-the-fold hero sets it, with an accurate `sizes`. Also check that `images.qualities` covers the values in use (the Next 16 default is `[75]`).
- *Impact:* LCP image starts downloading first; removes the deprecation warning.

### User dashboard (talent `/member`, company `/company`)

**U1.1 Lazy-load `zxcvbn` on the password pages (P0 · XS)**
- *Problem (measured):* [password-strength.ts](../../lib/shared/utils/password-strength.ts) imports `zxcvbn` statically. That's an 831 KB / 402 KB gz chunk, and it makes `/auth/reset-password` 702 KB gz of JS, 2.5× any other page.
- *Fix:* `const { default: zxcvbn } = await import("zxcvbn")` on the first keystroke in the password field (or on focus), showing a neutral meter until it resolves. Use the same pattern anywhere else the meter is used (staff invite accept).
- *Impact:* reset-password first load 702 → about 300 KB gz; the dictionary downloads while the user types.

**U1.2 Use `w320` variants for avatars and logos (P1 · XS)**
- *Problem:* the applicants table ([applicants/page.tsx](../../app/(company)/company/listings/%5Bid%5D/applicants/page.tsx)), [talent-profile-view.tsx](../../components/company/talent-profile-view.tsx) and [company-profile-form.tsx](../../components/company/company-profile-form.tsx) render `profilePhoto.url` / `logo.url`, the full original, as a 40–96 px image. [media-viewer.tsx](../../components/ui/media-viewer.tsx) already shows the right pattern (`variants.w320 ?? url`).
- *Fix:* add a `mediaSrc(media, "w320" | "w720" | "w1280")` helper in `lib/` and use it everywhere a `MediaView` becomes an `<img>`.
- *Impact:* an applicants page of 20 rows goes from up to tens of MB of images to well under 1 MB.

### Admin panel

**A1.1 (no separate frontend task)** The admin panel benefits from L1.1 (−45 KB gz on every admin page), B1.6 (users list and search) and B1.7 (dashboard). Check the Users and Dashboard pages against the Phase 0 numbers when those tasks land.

### Mobile app

**M1.1 Fix the media variant names (P0 · XS)**
- *Problem (bug):* [Media.tsx](../../my-expo-app/src/components/ui/Media.tsx) and its callers ask for `thumb`, `medium` and `large`. Those keys don't exist; the API returns `w320` / `w720` / `w1280`. `mediaUrl()` falls back to `media.url`, so **every avatar (52 px), card and profile photo downloads and decodes the full-resolution original**. On low-end Android this costs bandwidth, disk cache and decoded-bitmap memory (a 12 MP photo is about 48 MB decoded).
- *Fix:* `thumb → w320`, `medium → w720`, `large → w1280` in `Media.tsx`, `TalentProfileView.tsx` and `onboarding/talent/basic.tsx`. Type the variant parameter as a union of the documented keys (B1.3) so a typo fails `tsc`. On `expo-image` set `cachePolicy="memory-disk"` and, inside lists, `recyclingKey={media.id}`.
- *Impact:* image bytes on feed, chat and profile screens drop by about 90%. This is also the largest memory win, so expect fewer low-memory kills on 3–4 GB devices.

**M1.2 Import Lucide icons per file, not from the barrel (P0 · S)**
- *Problem (measured):* 71 files `import { … } from 'lucide-react-native'`. Metro has no tree shaking unless Expo's experimental flag is on, so the bundle carries every icon module (2,437 `.mjs` files, about 1.5 MB of source) for **64** icons actually used. That's more Hermes bytecode to ship, load and initialise at startup.
- *Fix:* create `src/components/icons.ts` that re-exports only the 64 icons via deep imports, which the package `exports` map supports:
  ```ts
  export { default as Play } from 'lucide-react-native/icons/play';
  export { default as ChevronRight } from 'lucide-react-native/icons/chevron-right';
  // … one line per icon in use
  ```
  Point the 71 imports at `@/components/icons`, then add an ESLint `no-restricted-imports` rule for the bare `lucide-react-native` specifier. Confirm the change with `npx expo export -p android --source-maps` + `npx source-map-explorer`.
- *Impact:* likely the largest JS-bundle reduction available (an estimated 0.5–1 MB of bytecode). It shortens cold start and shrinks the APK.

**M1.3 Release build config: ABIs, R8, resource shrinking (P0 · XS)**
- *Problem:* `android/` is generated by `expo prebuild` and gitignored, so hand edits to Gradle are lost. The generated [gradle.properties](../../my-expo-app/android/gradle.properties) builds four ABIs (`armeabi-v7a,arm64-v8a,x86,x86_64`) into every APK, and `enableShrinkResourcesInReleaseBuilds` is unset (false). `app.config.ts` has no `expo-build-properties` entry.
- *Fix:* add `expo-build-properties` (see [Building the optimized Android release](#building-the-optimized-android-release) for the exact config): R8 minify + resource shrinking on, `buildArchs: ["arm64-v8a", "armeabi-v7a"]`, Hermes kept on, bundle compression kept off (uncompressed Hermes bytecode is memory-mapped, which is faster to start).
- *Impact:* dropping the x86 ABIs and turning on shrinking typically cuts a universal APK by 40–60% (estimate; confirm with 0.4). Play Store AAB downloads shrink further because Play serves one ABI per device.

**M1.4 Strip `console.*` from release bundles (P3 · XS)**
- *Fix:* `babel-plugin-transform-remove-console` (excluding `error` and `warn`) in the production `babel.config.js` env.
- *Impact:* small. Log calls on the JS thread add up in chat and socket handlers.

---

## Phase 2: Structural improvements (weeks 2–3)

| ID | Area | Task | Priority | Effort |
| --- | --- | --- | --- | --- |
| B2.1 | Backend | Batch DTO loaders (feed, shortlists, chat) with MGET | P1 | M |
| B2.2 | Backend | Stable media URLs + `Cache-Control` on stored objects | P1 | S |
| B2.3 | Backend | Slim the notification dispatch path | P1 | M |
| B2.4 | Backend | Stored unread counters for chat | P2 | M |
| B2.5 | Backend | Talent search: parallel count, cached block list, sort index | P2 | S |
| B2.6 | Backend | Explicit `select` on hot reads | P2 | S |
| B2.7 | Backend | In-process memo for feature flags | P3 | XS |
| L2.1 | Landing | Statically render the marketing site: split root layouts + SRI CSP | P1 | L |
| L2.2 | Landing (all web) | Split `globals.css`: marketing CSS only on landing | P1 | M |
| L2.3 | Landing (all web) | framer-motion out of the global widgets | P1 | S |
| U2.1 | User dashboard | Remove the boot waterfall; prefetch first screen and details | P2 | M |
| A2.1 | Admin panel | Gains come from L2.2 and L2.3 | n/a | n/a |
| M2.1 | Mobile | Open from cache on cold start, refresh in the background | P1 | S |
| M2.2 | Mobile | Embed fonts at build time | P1 | S |
| M2.3 | Mobile | Trim the persisted query cache | P2 | S |
| M2.4 | Mobile | FlashList everywhere; image recycling and prefetch | P2 | S |

### Backend

**B2.1 Batch DTO loaders (feed, shortlists, chat) with MGET (P1 · M)**
- *Problem:* the feed ([listings-feed.service.ts](../../nestjs-backend/src/modules/listings/listings-feed.service.ts)) calls `cachedDto(id)` per card. On a miss each runs `load` (listing + roles + media) + `company.summary` + `media.viewsByIds`, so 3–4 queries per card. Cards expire every 120 s, so cold pages are common. [shortlists.service.ts `get()`](../../nestjs-backend/src/modules/talent-search/shortlists.service.ts) calls `viewAsCompany` for each item (profile query + block check + cache), up to `MAX_ITEMS` times. This is the N+1 that §6.3 of the architecture doc rules out.
- *Fix:* add `ListingsService.cachedDtos(ids)`: one `MGET` for the keys; for the misses, one `listing.findMany({ where: { id: { in: misses } }, include })`, one batched company summary (B1.4 cache, MGET), and one `media.viewsByIds` over all media ids; then a pipelined `SET … EX` for the new entries. Do the same for talent public DTOs (`viewAsCompany` batch: one profile query, one block query, MGET on `publicTalentCacheKey`). Use them in feed, chat (B1.2), shortlists and applications lists.
- *Impact:* a cold feed page goes from about 60–80 queries to about 4, warm pages need 1 Redis round trip instead of 20, and pool pressure stays flat while listings churn.

**B2.2 Stable media URLs + `Cache-Control` on stored objects (P1 · S)**
- *Problem:* private media gets a fresh presigned URL on every response (`getSignedUrl` with `expiresIn` only), so the URL is different on every refetch. Browser, `next/image` and `expo-image` caches key on URL, so the same photo downloads again after every list refetch. [storage-b2 `putObject`](../../nestjs-backend/src/integrations/storage-b2/index.ts) also stores variants without `Cache-Control`, so CDN and browser caching rely on defaults.
- *Fix:*
  1. Make presigned URLs deterministic within a time window: pass `signingDate` floored to a 5-minute bucket (and `expiresIn` = TTL + bucket), or cache `(bucket, key) → url` in Redis for `TTL − 60 s`. Either way the same image gets the same URL for the whole window.
  2. On mobile, set `expo-image` `cacheKey` to `${media.id}:${variant}` so the disk cache survives URL changes. On web, use the same key in `media-viewer`.
  3. Set `CacheControl: "public, max-age=31536000, immutable"` when writing variants and posters (each upload gets a random object key, so a key's content never changes). Then check which media kinds are private by policy and must stay presigned (KYC and business documents must stay private). Profile photos of `VISIBLE` talent and company logos may belong in `PUBLIC_MEDIA` behind `MEDIA_PUBLIC_BASE_URL`; that's a product and privacy decision, so flag it for review rather than changing it here.
- *Impact:* repeat image downloads disappear on every list refetch, and less signing CPU per list response.

**B2.3 Slim the notification dispatch path (P1 · M)**
- *Problem:* [notifications.service.ts `dispatch()`](../../nestjs-backend/src/modules/notifications/notifications.service.ts) runs 8–11 round trips per notification, one after another: member lookup, insert, cache delete followed by an immediate `count(*)` for the unread badge, preference lookup per channel, devices, WhatsApp consent, and an upsert per delivery channel, including a `SOCKET` delivery row on **every** notification.
- *Fix:*
  1. One member query with `notificationPreferences`, `devices (revokedAt null, pushToken not null)` and the WhatsApp consent included.
  2. Maintain the unread count in Redis: `INCR` on insert, `DECRBY`/`SET 0` in `markRead`, rebuilt from `count(*)` on a miss. Stop deleting it and recounting.
  3. Drop the `SOCKET` delivery row (socket emits are fire-and-forget through the Redis emitter and the row records nothing useful), or write delivery rows only for `FAILED`.
  4. For fan-out events (B1.8), add `notify.dispatchMany` that inserts with one `createManyAndReturn` per batch.
- *Impact:* an estimated 3–5× notification throughput per worker slot and about half the writes on the `notification_deliveries` table.

**B2.4 Stored unread counters for chat (P2 · M)**
- *Problem:* even after B1.2, unread counts are a `count(*)` over messages, and `markRead` recounts right after the update.
- *Fix:* add `unread_count int NOT NULL DEFAULT 0` to `chat_read_state`. In the `send` transaction, upsert the peer's row with `unread_count = unread_count + 1`. `markRead` sets it to the number of messages after the new pointer (normally 0). Emit the stored number on `unread.count`.
- *Impact:* inbox and badge reads become a single row lookup, whatever the thread length.

**B2.5 Talent search: parallel count, cached block list, sort index (P2 · S)**
- *Problem:* [talent-search.service.ts](../../nestjs-backend/src/modules/talent/talent-search.service.ts) runs `blockedPeers` → page query → count query → media, one after another. The default relevance sort `(completeness * 1e10 + followers_total)` is an expression with no index, so every first page sorts every matching visible profile.
- *Fix:* run the page and count queries with `Promise.all`. Cache `blockedPeers(memberId)` in Redis (`blocks:{memberId}`, invalidated in block/unblock for both members). Add an expression index that matches the sort and keyset exactly:
  ```sql
  CREATE INDEX CONCURRENTLY talent_search_relevance_idx ON talent_profiles
    (((completeness * 1e10 + followers_total)::double precision) DESC, id DESC)
    WHERE visibility = 'VISIBLE';
  ```
- *Impact:* one less round trip in sequence. With few filters set, the first page becomes an index scan instead of a full sort.

**B2.6 Explicit `select` on hot reads (P2 · S)**
- *Problem:* §6.3 of the architecture doc says "never full Prisma rows", but `talent.byId` (full row, used for a name), `chatThread.findMany` and `participantThread` (full rows), and `load()` with `include` for listing DTOs read every column, including long text and JSONB.
- *Fix:* add `select` to these hot paths; keep full reads only where the DTO needs them.
- *Impact:* less data off the wire, less Prisma mapping, smaller cached JSON.

**B2.7 In-process memo for feature flags (P3 · XS)**
- *Problem:* `AccessGuard` calls `flags.isEnabled("maintenance")` on every authenticated non-staff request, which costs one Redis `GET` + `JSON.parse`.
- *Fix:* keep the parsed flags in memory for 5 s, cleared by a new `CHANNELS.appConfigChanged` pub/sub message (published by `invalidate()`).
- *Impact:* small while Redis is on the same host (about 0.2 ms); worth doing alongside B3.1 if Redis ever moves off-box.

### Landing page

**L2.1 Statically render the marketing site: split root layouts + SRI CSP (P1 · L)**
- *Problem:* [app/layout.tsx](../../app/layout.tsx) sets `export const dynamic = "force-dynamic"` (needed for the per-request CSP nonce from [proxy.ts](../../proxy.ts)) and reads `headers()` for `data-surface`. Every public page, including `/`, the feature pages, the FAQ and `/l/[slug]` share pages, is a server render on Vercel per request: no CDN HTML cache, function cold starts, and TTFB in the hundreds of milliseconds. The Next 16 CSP guide notes that nonces disable static rendering and ISR.
- *Fix:*
  1. Split the app into two root layouts with route groups (`node_modules/next/dist/docs/01-app/01-getting-started/02-project-structure.md`, "Creating multiple root layouts"): `app/(landing)/layout.tsx` becomes a root layout (`<html data-surface="public">`, a light provider stack: theme, cookie consent, toasts), and a new `app/(app)/layout.tsx` wraps `auth`, `(talent)`, `(company)` and `(admin)` with the full stack (Query, Auth, Offline) and keeps the nonce. URLs don't change.
  2. For public paths, use hash-based CSP via `experimental.sri` (same guide, "Without Nonces") and have `proxy.ts` send the non-nonce policy there. Keep the nonce policy on app paths.
  3. Remove `force-dynamic` from the public root. Add `export const revalidate = 300` to pages that read [public-api.ts](../../lib/server/public-api.ts) (it already uses `next: { revalidate }`), including `/l/[slug]`.
  4. Replace `app/not-found.tsx` with `global-not-found.tsx` (`experimental.globalNotFound`, documented in `03-file-conventions/not-found.md`), since there is no shared root layout any more.
  5. Accept the trade-off: moving between the two root layouts (landing → sign-in) is a full page load.
- *Review needed:* this changes the CSP model. Have it reviewed against [SECURITY.md](../../SECURITY.md) before merging.
- *Impact:* landing HTML served from the edge cache (TTFB tens of ms instead of hundreds); expected LCP gain of 300–800 ms on Indian 4G. Landing pages also stop shipping the TanStack Query and auth runtime.

**L2.2 Split `globals.css`: marketing CSS only on landing (P1 · M)**
- *Problem (measured):* [globals.css](../../app/globals.css) is 180 KB of source with 86 `@keyframes`, compiled into one 338 KB / 52 KB gz stylesheet that blocks render on every route. The admin panel and dashboards download and parse the marketing effects (`.tc-stage`, `.tc-velvet`, `.tc-grain-layer`, landing animations).
- *Fix:* move the landing-only rules into `app/(landing)/landing.css`, imported from the landing layout (Next splits CSS per layout). Keep tokens, base styles and shared components in `globals.css`. Check for unused rules with Chrome Coverage on `/admin` and `/company`.
- *Impact:* an estimated −25 to −40 KB gz of render-blocking CSS on app surfaces, which means faster FCP and less style-recalc work on large admin tables.

**L2.3 framer-motion out of the global widgets (P1 · S)**
- *Problem (measured):* the root layout renders `ToastProvider`, `CookieConsentBanner` and `OfflineIndicator`, and all three use framer-motion (147 KB / 50 KB gz) on every route. [page-transition.tsx](../../components/shared/page-transition.tsx), the desktop sidebar and the tab bar use it as well.
- *Fix:* in the global widgets, swap `motion.*` for CSS transitions plus `data-state` attributes (Radix toasts already expose them), or use `LazyMotion` with `m.*` and load `domAnimation` asynchronously. Keep framer-motion only where it does layout animation (FAQ accordion, hero) and load it per route.
- *Impact:* about −35 to −45 KB gz on every route; landing keeps its effects.

### User dashboard

**U2.1 Remove the boot waterfall; prefetch first screen and details (P2 · M)**
- *Problem:* every dashboard screen fetches on the client after hydration. The chain is HTML → JS → `refreshAccessToken` (in an `AuthProvider` effect) → `me` → the screen's list. That's four round trips in sequence through the BFF before content shows.
- *Fix:*
  1. Start the refresh at module load in `lib/bff-api-client.ts` (a promise shared with `AuthProvider`) instead of in an effect.
  2. On each dashboard layout, kick off its primary query (`prefetchQuery`) as soon as the token promise resolves, in parallel with `me`.
  3. Prefetch detail data on hover and focus of list rows (listing → applicants, thread → messages) with `queryClient.prefetchQuery`.
  4. Use `placeholderData: keepPreviousData` on paginated and filtered lists so filter changes don't flash an empty state.
- *Impact:* an estimated 1–2 round trips less before first content on every dashboard load; detail pages feel instant.

### Admin panel

**A2.1 (no separate frontend task)** L2.2 and L2.3 give the admin panel the largest gains in this phase (less render-blocking CSS, less JS). The admin's 60-second `refetchInterval` queries already pause in background tabs (TanStack's default `refetchIntervalInBackground: false`).

### Mobile app

**M2.1 Open from cache on cold start, refresh in the background (P1 · S)**
- *Problem:* [app/_layout.tsx](../../my-expo-app/app/_layout.tsx) keeps the splash screen up until `bootstrapSession()` has awaited a network refresh. The persisted query cache restores only after that, because `PersistQueryClientProvider` mounts once `booted` is set. On a slow network the user stares at the splash for the length of the refresh round trip, even though cached data is on the device. The offline path already shows that opening from cache works.
- *Fix:* when a refresh token and the cached `PublicMember` both exist, set `signedIn` from the cache immediately, mount the provider (restoring the cache), hide the splash, and run `refreshSession()` in the background. On a 401, call `wipeLocal()` and route to sign-in, as today. Server-side session checks don't change.
- *Impact:* cold start to first content no longer depends on the network; expect 1–3 s saved on 3G and poor 4G.

**M2.2 Embed fonts at build time (P1 · S)**
- *Problem:* eight TTFs (four Bricolage Grotesque weights, four Plus Jakarta Sans weights) load at runtime through `useFonts`, and nothing renders until they're done.
- *Fix:* list the files in the `expo-font` config plugin (`["expo-font", { fonts: [...] }]`) so they are bundled natively, and drop the `useFonts` gate. Check the family names on both platforms (Android uses the file name, iOS the PostScript name; the plugin README for the installed version shows the mapping). Also check whether all eight weights are used: `displayItalic` already maps to Bold.
- *Impact:* no font-loading step before first frame; a smaller JS-side asset map.

**M2.3 Trim the persisted query cache (P2 · S)**
- *Problem:* [queryClient.ts](../../my-expo-app/src/api/queryClient.ts) persists the whole cache for roots like `feed`, `chat`, `notifications` and `listings` with a sync MMKV persister throttled to 2 s. Every write serialises every cached page of every infinite query to one JSON string on the JS thread. In long chat or feed sessions that string grows into the MBs and causes dropped frames.
- *Fix:* persist only the first page of infinite queries (strip `pages`/`pageParams` beyond index 0 in `dehydrateOptions` with a custom serialise, or set `maxPages`), exclude message lists (chat history is refetched by `after` cursor), and raise `throttleTime` to 5–10 s.
- *Impact:* fewer frame drops while scrolling feeds and chats; faster cache restore on cold start.

**M2.4 FlashList everywhere; image recycling and prefetch (P2 · S)**
- *Problem:* FlashList is used in five places, but two screens still use `FlatList`, and the company dashboard, company talent tab, talent home, company listings and applicants screens render with `ScrollView` + `.map`. That mounts every row and every image at once.
- *Fix:* convert them to FlashList v2 (`getItemType` for mixed rows). Set `recyclingKey` on images in rows. When a page loads, `Image.prefetch()` the `w320` URLs of the next page.
- *Impact:* constant memory while scrolling, smoother scrolling on low-end devices, and images ready when rows appear.

---

## Phase 3: Scale readiness (weeks 4–6, triggered by measurements)

Do each task when its trigger appears in the Phase 0 dashboards, not before.

| ID | Area | Task | Trigger | Priority | Effort |
| --- | --- | --- | --- | --- | --- |
| B3.1 | Backend | One Lua call for all rate-limit windows | Redis moves off the API host, or guard time > 2 ms p95 | P3 | S |
| B3.2 | Backend | PgBouncer (transaction mode) | Second app host joins | P3 | M |
| B3.3 | Backend | Read replica for admin analytics and exports | Admin or export queries show in the top 10 of `pg_stat_statements` | P3 | L |
| B3.4 | Backend | Socket.io sharded Redis adapter | More than 2 API processes, or Redis CPU > 50% from pub/sub | P3 | S |
| B3.5 | Backend | Shared feed candidate set | LIVE listings > about 20k, or cold feed p95 > 150 ms | P3 | M |
| B3.6 | Backend | Outbox wake-up via `LISTEN/NOTIFY` | Outbox latency p95 > 1 s, or idle polling is visible in `pg_stat_statements` | P3 | S |
| L3.1 | Landing | Trim font axes and weights | After L2.1, if fonts are still on the LCP path | P3 | XS |
| U3.1 | User dashboard / admin | Virtualise large tables | Any table renders > 100 rows | P3 | S |
| M3.1 | Mobile | Coalesce socket-reconnect invalidations | Refetch bursts on app foreground | P3 | XS |
| M3.2 | Mobile | Expo tree shaking | After M1.2, if the bundle is still above budget | P3 | S |

**B3.1** [rate-limiter.service.ts](../../nestjs-backend/src/core/rate-limit/rate-limiter.service.ts) awaits one Lua call per window per policy, and the guards await each policy in turn: about 2–4 Redis round trips in sequence per request (IP global + route policies, then member global). Pass all keys and windows to one script that returns the tightest result, all or nothing, so a request rejected by one window doesn't consume from the others. Small win on a single box, real one once Redis has network latency.

**B3.2** When a second app host joins (as §6.2 of the architecture doc already says), put PgBouncer in transaction mode in front of Postgres. `pg` uses unnamed prepared statements by default, which works in transaction mode; the outbox relay's `FOR UPDATE SKIP LOCKED` transaction is fine; anything that relies on `LISTEN` (B3.6) needs a direct connection.

**B3.3** Point `admin` list, export and analytics reads at a streaming replica through a second Prisma client (`DATABASE_REPLICA_URL`). Keep anything followed by a write on the primary.

**B3.4** `@socket.io/redis-adapter` publishes every room emit to every API process. On Redis 7, `createShardedAdapter` (SPUBLISH) only reaches processes with subscribers to that room. Both the emitter and the adapter must switch together.

**B3.5** The feed caches ranked ids per member and filter set, so each member's first open scans all LIVE listings. At scale, cache the filtered candidate set per (type, filter hash) for all viewers and apply per-viewer scoring and block filtering in SQL over those candidate ids (`= ANY($ids)`) or in memory.

**B3.6** The relay polls every 500 ms. Add a statement trigger on `outbox_events` that runs `pg_notify('outbox', '')`; the relay waits on `LISTEN outbox` with the poll as a 5 s fallback. Latency drops to milliseconds and idle queries disappear.

**L3.1** Bricolage Grotesque loads with `opsz` and `wdth` axes. If the design doesn't vary width, drop `wdth` for a smaller font file. Check `font-stretch` usage first.

**U3.1** Use `@tanstack/react-virtual` with the existing `@tanstack/react-table` in [data-table.tsx](../../components/ui/data-table.tsx), only if page sizes grow. Keyset pages of 20–50 rows don't need it.

**M3.1** [socket.ts](../../my-expo-app/src/realtime/socket.ts) invalidates several query roots on reconnect and on each event. Debounce invalidations per key (about 300 ms) so a foreground reconnect plus a burst of `message.new` events triggers one refetch per list.

**M3.2** If the bundle is still above budget after M1.2, try Expo's Metro tree shaking for production exports (check the flag name and status in the SDK 58 docs) and compare with source-map-explorer.

---

## Building the optimized Android release

`android/` is generated (`expo prebuild`) and gitignored, so all native build settings go in [app.config.ts](../../my-expo-app/app.config.ts).

**1. Install the build-properties plugin**

```powershell
cd my-expo-app
npx expo install expo-build-properties
```

**2. Add it to `plugins` in `app.config.ts`.** Option names are those of recent Expo SDKs; check them against the installed package's README.

```ts
[
  'expo-build-properties',
  {
    android: {
      enableMinifyInReleaseBuilds: true,          // R8 code shrinking + obfuscation
      enableShrinkResourcesInReleaseBuilds: true, // drop unused resources (needs minify)
      enablePngCrunchInReleaseBuilds: true,
      enableBundleCompression: false,             // keep Hermes bytecode uncompressed: mmap = faster start
      buildArchs: ['arm64-v8a', 'armeabi-v7a'],   // no x86/x86_64 in device builds
      useLegacyPackaging: false,                  // uncompressed native libs, loaded in place
      // extraProguardRules: '-keep class <lib>.** { *; }',  // only if R8 breaks a library
    },
  },
],
```

Hermes and the New Architecture are already on (`hermesEnabled=true`, `newArchEnabled=true`); keep them.

**3. Regenerate the native project and build**

```powershell
npx expo prebuild --clean -p android
cd android
# Universal release APK (arm64 + armv7):
.\gradlew.bat assembleRelease
# Single-ABI APK for a quick device test:
.\gradlew.bat assembleRelease -PreactNativeArchitectures=arm64-v8a
# Play Store bundle (Play serves per-ABI, per-density splits):
.\gradlew.bat bundleRelease
```

Outputs: `android/app/build/outputs/apk/release/app-release.apk` and `android/app/build/outputs/bundle/release/app-release.aab`.

**4. Signing.** The generated `release` build type signs with `debug.keystore`. That's fine for local testing, never for distribution. For store builds, use EAS (credentials managed remotely):

```powershell
eas build -p android --profile preview      # internal APK (eas.json already sets buildType apk)
eas build -p android --profile production   # AAB for Play, auto-incremented versionCode
```

For local distributable builds, keep the upload keystore outside the repo (`*.jks` is already gitignored) and inject it through a small config plugin or `~/.gradle/gradle.properties`. Never commit it.

**5. Per-ABI APKs for side-loading (optional).** Use them if you distribute APKs outside Play. ABI `splits` must be added through a config plugin (`withAppBuildGradle`) because `android/` is regenerated:

```groovy
splits { abi { enable true; reset(); include 'arm64-v8a', 'armeabi-v7a'; universalApk false } }
```

**6. Verify size and startup**

```powershell
# JS bundle composition (after M1.2):
npx expo export -p android --source-maps --output-dir dist-android
npx source-map-explorer dist-android/_expo/static/js/android/*.hbc.map
# Real download size per device from the AAB:
bundletool build-apks --bundle=app-release.aab --output=app.apks --connected-device
bundletool get-size total --apks=app.apks
# Cold start (median of 10 runs):
adb shell am force-stop in.truecasting.app
adb shell am start -W -n in.truecasting.app/.MainActivity
```

Also open the APK in Android Studio's APK Analyzer to confirm only `lib/arm64-v8a` and `lib/armeabi-v7a` remain and `classes*.dex` shrank after R8. Smoke-test sign-in, upload, video playback, push and chat on the release build: R8 problems only show up there.

**iOS.** No change needed for size: App Store thinning already delivers per-device slices, and Hermes is the default. M1.1, M1.2, M2.1 and M2.2 apply to both platforms.

---

## Deliberately not in this plan

- **Caching session snapshots in process memory.** It would save one Redis `GET` per request but delay revocation (sign-out, suspension, password reset) on other processes, which goes against AI_CONTEXT rule 1. The 60 s Redis snapshot with synchronous deletion stays.
- **Response compression in Node.** §6.1 of the architecture doc puts compression at Cloudflare/Nginx, and the API box has 2 vCPU. Instead, confirm that `api.truecasting.in` is proxied through Cloudflare with Brotli on, and that responses show `content-encoding` for the web and the app.
- **Calling the API directly from the browser to skip the BFF.** The BFF owns the HttpOnly refresh cookie, origin checks and signed client IPs. Its proxy already streams non-auth responses without buffering ([backend-proxy.ts](../../lib/server/backend-proxy.ts)).
- **Stack changes** (GraphQL, Elasticsearch, a separate realtime service). Nothing measured here needs them. Postgres trigram + GIN covers search at the current scale, and the modular monolith keeps that option open.

---

## Done criteria per phase

Run the checks from [AI_CONTEXT.md](../../AI_CONTEXT.md#checks) on every change. On top of that:

| Phase | Must show |
| --- | --- |
| 1 | No route except `/auth/reset-password` ships GSAP; reset-password ≤ 320 KB gz. Chat inbox ≤ 6 queries per page (log Prisma queries in a test). Mobile avatar requests hit `*.w320.webp`. The release APK contains two ABIs. The mobile JS bundle shrinks by ≥ 0.5 MB in source-map-explorer. |
| 2 | Landing HTML served with `x-vercel-cache: HIT` (or `cf-cache-status: HIT`). App-surface CSS ≤ 30 KB gz. Feed cold page ≤ 6 queries. Notification dispatch ≤ 4 round trips. Mobile cold start with cached session doesn't wait on the network. |
| 3 | Each task closes only with a before/after measurement of its trigger metric. |

Each schema change ships as its own migration (`CREATE INDEX CONCURRENTLY` one per file), keeps `prisma migrate diff` empty, and runs in staging under the k6 script before production. The API contract changes in B1.3 (documented variant keys) and any new batch endpoints update [docs/API.md](../API.md).
