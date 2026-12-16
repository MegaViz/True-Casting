---
last_updated: 2026-12-05
status: done
---
# True Casting: performance plan (audit of 2026-12-05)

Scope: `nestjs-backend/` (NestJS 12 + Fastify 5, Prisma 7 / PostgreSQL, Redis cache + queue, BullMQ worker, Socket.io), the Next.js 16 web app (talent dashboard `/home`, company dashboard `/company`, Super Admin `/admin`, marketing site), and `my-expo-app/` (Expo 58 / RN 0.88, Hermes).

Implemented and verified on 2026-12-05 (measurements recorded in the Roadmap section below; staging k6 load run and Android device `adb am start -W` timings remain environment-dependent and are noted explicitly).

**Predecessor:** [`docs/plans/PERFORMANCE_OPTIMIZATION.md`](../../docs/plans/PERFORMANCE_OPTIMIZATION.md) (2026-11-28). Most of it has since landed. Section 0 records what was checked in the code today, so this plan lists only work that is still open, plus new findings.

**Main conclusion.** The backend is in good shape. It has batched DTO loaders, Redis read-through caching with stampede locks, keyset pagination, partial and GIN indexes, the outbox pattern with `addBulk`, and a session snapshot cache. Big backend rewrites would gain little. **The largest remaining cost is client JavaScript.** Every dashboard route ships **407–492 KB of gzipped JS on first load**. About **118 KB** of that is framer-motion and the E2EE/MLS crypto stack, which nearly every route loads without needing it. The next costs are redundant polling and refetching on the web, and a handful of small backend round-trip savings.

Measured = taken from the production build in `.next/` (BUILD_ID `wxPOwEgCcXWAA0Mrd5iV8`, gzip level 6) or counted in code. Estimate = to confirm against the baseline in R0.

---

## 0. Status of the previous plan (checked in code today)

| Prior item | Status | Evidence |
| --- | --- | --- |
| B1.2 chat inbox N+1 + sort index | **Done** | `threadDtos()` batches 5 reads, [chat.service.ts:351](../../nestjs-backend/src/modules/chat/chat.service.ts); `chat_threads_*_inbox_idx` on `(…, updated_at DESC, id DESC)` in `schema.prisma` |
| B1.3 / U1.2 / M1.1 image variants | **Done** | `mediaSrc()` in [lib/media.ts:16](../../lib/media.ts); mobile `w320`/`w720` cache keys in [Media.tsx:55](../../my-expo-app/src/components/ui/Media.tsx) |
| B1.4 cache company summary | **Done** | `cache.getMany` in [company.service.ts:402](../../nestjs-backend/src/modules/company/company.service.ts) |
| B1.5 worker pool vs concurrency | **Done** | notify 6 / sms 4 in [queues.ts:9](../../nestjs-backend/src/core/queue/queues.ts); `.env.example` documents worker = 16 |
| B1.6 member indexes | **Done** | `members_created_idx`, migration `20261128000400_members_search_trgm` |
| B1.7 admin dashboard counts | **Done** | `count(*) FILTER` in [admin.service.ts:204](../../nestjs-backend/src/modules/admin/admin.service.ts) |
| B1.8 outbox `addBulk` | **Done** | [outbox.relay.ts:71](../../nestjs-backend/src/core/events/outbox.relay.ts) |
| B2.1 MGET DTO loaders | **Done** | `listings.cachedDtos()` used by [listings-feed.service.ts:163](../../nestjs-backend/src/modules/listings/listings-feed.service.ts) |
| B2.2 stable media URLs | **Done** | windowed `signingDate` in [storage-b2/index.ts:155](../../nestjs-backend/src/integrations/storage-b2/index.ts) |
| B2.3 no SOCKET delivery row | **Done** | comment and code at [notifications.service.ts:313](../../nestjs-backend/src/modules/notifications/notifications.service.ts) |
| B2.4 stored unread counters | **Done** | `chat_read_state.unread_count` |
| U1.1 lazy zxcvbn | **Done** | `loadZxcvbn()` in [password-strength.ts](../../lib/shared/utils/password-strength.ts); zxcvbn chunk is in no route's entry files |
| L1.1 GSAP out of dashboards | **Done** | no `(app)` route has ScrollTrigger in its entry chunks |
| M1.2 Lucide per-file imports (mobile) | **Done** | 74 per-file imports, 1 barrel import left |
| M1.3 / M1.4 release build, strip console | **Done** | [app.config.ts:119](../../my-expo-app/app.config.ts), [babel.config.js](../../my-expo-app/babel.config.js) |
| M2.1 open from cache on cold start | **Done** | `bootstrapSession()` uses the cached user and refreshes in the background, [session.ts:111](../../my-expo-app/src/auth/session.ts) |
| M2.3 trim persisted cache | **Done** | `trimInfinitePages` + `PERSISTED_ROOTS`, [queryClient.ts:62](../../my-expo-app/src/api/queryClient.ts) |
| M3.1 coalesce socket invalidations (mobile) | **Done** | [socket.ts:102](../../my-expo-app/src/realtime/socket.ts) |
| 0.2 k6 load script | **Done** | `nestjs-backend/test/load/flows.js` |
| **L2.3 framer-motion out of global widgets** | **Partly done**: the dashboard shell still imports full `motion` | see W1 |
| **L2.2 split `globals.css`** | **Open**: one 362 KB / **55 KB gz** render-blocking CSS file on every route | see W6 |
| **M2.2 embed fonts at build time** | **Open**: `useFonts()` still blocks the splash screen | see M2 |
| **M2.4 FlashList everywhere** | **Open** for the company talent grid | see M3 |
| **0.3 bundle budget** | **Broken**: the script reports nothing (see W5) | see W5 |
| B1.1 Postgres tuning, L2.1 static marketing, B2.5–B2.7 | **Not verifiable from the repo** / not re-checked | carry over unchanged |

---

## 1. Findings (new or still open), with evidence

### Backend

| # | Finding | Evidence | Cost today |
| --- | --- | --- | --- |
| F-B1 | **Every response goes through `JSON.stringify` with a replacer function.** That disables Fastify's fast path (no `fast-json-stringify`; Zod DTOs have no response schemas) and calls the replacer once for every key and value. | [http-app.ts:66-69, 129](../../nestjs-backend/src/bootstrap/http-app.ts); `sendPublicCached` serialises the body again to compute the ETag ([http-cache.ts:14](../../nestjs-backend/src/common/http/http-cache.ts)) | CPU per response, which grows with payload size (feeds, applicant lists, admin tables). Estimate: 1–3 ms on a 50 KB page. **Measure before changing.** BigInt appears in 29 modules, so the replacer can't simply be removed |
| F-B2 | **3 sequential Redis round trips before any handler runs** on every authenticated request: IP GCRA → session snapshot `GET` → member GCRA. Each policy window is also its own `await` | [rate-limit.guard.ts:89-95](../../nestjs-backend/src/common/guards/rate-limit.guard.ts), [rate-limiter.service.ts:100-110](../../nestjs-backend/src/core/rate-limit/rate-limiter.service.ts), [session.service.ts:47](../../nestjs-backend/src/core/session/session.service.ts) | about 0.3 ms per round trip with Redis on the same host; 1–5 ms each if Redis is managed or remote. Was P3 "B3.1" in the old plan; still valid |
| F-B3 | **Chat thread list: one extra sequential query.** `photosByIds` runs after the `Promise.all`, although it doesn't depend on it | [chat.service.ts:369](../../nestjs-backend/src/modules/chat/chat.service.ts) | +1 DB round trip (plus media lookup) on every inbox load |
| F-B4 | **`markRead` makes 5–6 sequential round trips** (participant check, upsert, guarded `updateMany`, `advanceDelivered`, raw recount, receipt emit). It is called on every read acknowledgement | [chat.service.ts:529-575](../../nestjs-backend/src/modules/chat/chat.service.ts) | the most frequent chat write; holds a pool connection for 5–6 round trips |
| F-B5 | **The web refetches the whole inbox on every incoming message** (it invalidates `keys.chat.threads` with no coalescing), so the backend reruns `threadDtos` (6 reads) per message per open tab. Mobile already debounces this | [realtime-provider.tsx:100-106](../../components/realtime/realtime-provider.tsx), [:141](../../components/realtime/realtime-provider.tsx) vs mobile [socket.ts:102](../../my-expo-app/src/realtime/socket.ts) | a company receiving 20 messages a minute → 20 inbox queries a minute per open tab |
| F-B6 | **Polling where a socket event already exists.** Support list (60 s) despite `support.*` socket events; company activity (30 s) and dashboard (60 s); admin reports (60 s), queues (30 s), health (60 s) | [support.ts:235](../../lib/api/support.ts), [company.ts:74, 122](../../lib/api/company.ts), [admin.ts:170, 196, 314](../../lib/api/admin.ts), [platform.ts:321, 347, 392](../../lib/api/platform.ts) | constant background load per open dashboard; the company dashboard is cached server-side (`company-dashboard.ts:33`), so it is cheap per call but multiplies with tabs |
| F-B7 | **Polling infinite lists refetches every loaded page.** `useCursorList` passes `refetchInterval` to `useInfiniteQuery`, and TanStack refetches *all* loaded pages one after another | [hooks.ts:14-31](../../lib/api/hooks.ts) used with polling at [admin.ts:196, 314](../../lib/api/admin.ts), [support.ts:235](../../lib/api/support.ts), [platform.ts:347](../../lib/api/platform.ts) | an admin who scrolled 5 pages of reports causes 5 sequential API calls every 60 s |

Checked and **not** a problem (no action needed): indexes on every hot query path (chat inbox, messages, notifications, applications, listings feed, talent search, audit, auth events); no unbounded `findMany` on a request path (unbounded ones are reference tables, cached catalog data or capped worker jobs); feeds are keyset/offset over a cached ranked-id list ([listings-feed.service.ts:132-175](../../nestjs-backend/src/modules/listings/listings-feed.service.ts)); notifications, email, push and PDFs run in the worker through the outbox; the connection pool is sized and instrumented (`db_pool_connections` gauge); HTTP compression is deliberately done by Cloudflare/Nginx ([BACKEND_ARCHITECTURE.md:863](../../docs/BACKEND_ARCHITECTURE.md)); the BFF streams `/api/v1` responses without buffering ([backend-proxy.ts:151](../../lib/server/backend-proxy.ts)); public endpoints send ETag/`Cache-Control`.

### Web dashboards (user and admin)

Measured first-load JS (gzip) by route, from the build manifests:

| Route | First-load JS | Files |
| --- | --- | --- |
| `/home/profile` (talent) | **492 KB** | 35 |
| `/company/settings/company` | 461 KB | 34 |
| `/company/listings/[id]/applicants` | 429 KB | 31 |
| `/company/chat` | 427 KB | 32 |
| `/company` (dashboard) | 425 KB | 32 |
| `/admin/*` (all) | 407–432 KB | 30–33 |
| marketing (`/pricing`, `/l/[slug]`, `/u/[handle]`) | 248–249 KB | 16–17 |
| `/settings/[[...slug]]` | 187 KB | 14 |

All 70 dashboard routes share 320 KB gz. In that shared part:

| # | Finding | Evidence | Size (measured) |
| --- | --- | --- | --- |
| F-W1 | **framer-motion with layout projection loads on every dashboard route**, although `MotionProvider` sets up `LazyMotion`. The shell imports the full `motion` component (not `m`), which pulls in all features statically | `motion` imported in [desktop-sidebar.tsx:9](../../components/layout/desktop-sidebar.tsx), [mobile-layout.tsx:3](../../components/layout/mobile-layout.tsx), [tab-bar.tsx:9](../../components/ui/tab-bar.tsx), [page-transition.tsx:8](../../components/shared/page-transition.tsx); [motion-provider.tsx](../../components/providers/motion-provider.tsx) | chunks `2mz3ez06jt51h.js` (35 KB gz) and `2otriip_wjmwe.js` (49 KB gz, framer-motion + icons) ≈ **84 KB gz** |
| F-W2 | **The E2EE/MLS crypto stack (ts-mls, @hpke, ML-KEM, @noble) loads on every dashboard route, admin included, with the E2EE flag off.** `RealtimeProvider` (mounted in all three layouts) statically imports `use-e2ee`, which imports `web.ts`, which imports `engine.ts` | [realtime-provider.tsx:27](../../components/realtime/realtime-provider.tsx), [use-e2ee.ts:14](../../lib/e2ee/use-e2ee.ts), [web.ts:17](../../lib/e2ee/web.ts) | chunk `16-372ulyp5oq.js` **34 KB gz** (plus parse/eval time) |
| F-W3 | **Campaign drawers are statically imported in the company layout**, so every company page ships the create-campaign flow (822 + 383 lines plus their form dependencies) | [company/layout.tsx:12, 14](../../app/(app)/(company)/company/layout.tsx) | to measure (part of the ~100 KB difference between company and admin routes) |
| F-W4 | **One global CSS file of 362 KB / 55 KB gz blocks rendering on every route**, including marketing styles inside dashboards | `.next/static/chunks/35o4ibiwooqd1.css`; `app/globals.css` is 169 KB of source | 55 KB gz render-blocking |
| F-W5 | **The bundle budget guard is silently broken.** Next 16.5 emits client manifests as `= m;` with a compressed array, and the script's regex expects inline JSON, so it prints an empty table and `--check` passes trivially | [bundle-budget.mjs:32](../../scripts/bundle-budget.mjs) | no regression protection |
| F-W6 | **No Real User Monitoring.** No `useReportWebVitals` or `web-vitals` anywhere | grep of `app/ components/ lib/` | can't see LCP/INP per route in production |

Checked and fine: TanStack Query defaults (staleTime 30 s, no refetch on focus, retry only on retryable errors) in [query-client.tsx:66](../../lib/query-client.tsx); React Compiler on (`reactCompiler: true`) so manual memoisation isn't needed; `optimizePackageImports` configured; images use `next/image` (AVIF/WebP) or `mediaSrc` variants with `loading="lazy"`; session restore starts early through `takeBootRefresh` ([auth-context.tsx:131](../../lib/auth-context.tsx)); lists are cursor-paginated (virtualisation stays P3 until a table renders more than 100 rows).

### Mobile (Expo / React Native)

| # | Finding | Evidence | Cost |
| --- | --- | --- | --- |
| F-M1 | **No React Compiler and almost no memoisation**: 0 `memo`, 1 `useCallback` in `app/` + `src/`. Inline `renderItem` closures and object styles re-render list rows on every parent state change (search input, filter chips) | [babel.config.js](../../my-expo-app/babel.config.js), `experiments` in [app.config.ts:100](../../my-expo-app/app.config.ts) | dropped frames while typing in search and scrolling feeds (Estimate, profile in R0) |
| F-M2 | **Fonts load at runtime and hold the splash screen.** `useFonts(fontAssets)` (8 faces) must resolve before first render, although the `expo-font` config plugin is already installed and can embed them | [_layout.tsx:119](../../my-expo-app/app/_layout.tsx), plugin at [app.config.ts:113](../../my-expo-app/app.config.ts) | cold start; Estimate 50–150 ms on low-end Android |
| F-M3 | **The company talent grid uses `FlatList` (2 columns, infinite, photo cards)** where the rest of the app uses FlashList | [talent.tsx:179](../../my-expo-app/app/company/(tabs)/talent.tsx) | memory and scroll jank on long result lists |
| F-M4 | **E2EE engine (ts-mls + hpke) is on the startup import path**: the root layout imports `startRealtime`, and `socket.ts` statically imports `@/e2ee/mobile`. Metro has no `inlineRequires`, so these modules are evaluated at launch | [socket.ts:17](../../my-expo-app/src/realtime/socket.ts), [metro.config.js](../../my-expo-app/metro.config.js) | module init during cold start (Estimate; Hermes bytecode keeps parsing cheap but not init) |

Checked and fine: FlashList on home feed, chat, listings, applicants and notifications; `expo-image` with `memory-disk` cache, stable `cacheKey` and `recyclingKey`; TanStack persisted to MMKV with an 8 s write throttle; offline banner + NetInfo `onlineManager`; Hermes with uncompressed bytecode, R8, resource shrinking, arm-only ABIs; `console.*` stripped from release builds.

---

## 2. Backend plan (NestJS + Fastify)

- **Fastify adapter use: correct.** `FastifyAdapter` with `trustProxy`, a 100 KB body limit, request ids, `onResponse` metrics/logging, helmet, cookie, and keep-alive above the load balancer's timeout ([main.ts](../../nestjs-backend/src/main.ts)). Only the serializer (F-B1) is suboptimal.
- **B1 Serializer fast path (F-B1).** Try `JSON.stringify(payload)` first and use the BigInt replacer only when that throws a `TypeError`. Most DTOs already stringify their BigInts (`e2eeEpoch.toString()`). In `sendPublicCached`, reuse the string that was already serialised: send it with `reply.type('application/json').send(json)` instead of returning the object to be serialised again. Response schemas (`fast-json-stringify`) are **not** recommended: it would mean duplicating every Zod DTO as JSON Schema, for a gain the fast path mostly captures.
- **B2 One Redis round trip for the guards (F-B2).** Move the global IP and member GCRA into a single `EVAL` that takes every window key (one script call per guard), and run the session snapshot `GET` in the same pipeline as the member GCRA. Do this only if R0 shows guard time above about 1 ms at p95, or Redis is not on the API host.
- **B3 Inbox: one fewer round trip (F-B3).** Move `photosByIds` into the existing `Promise.all`. One-line change.
- **B4 `markRead` in one statement (F-B4).** Replace the upsert, the guarded update and the recount with one `INSERT … ON CONFLICT DO UPDATE SET last_read_message_id = GREATEST(…), unread_count = (SELECT count(*) …) RETURNING unread_count`, keeping the "never move backwards" and atomic-with-send guarantees. That gives 2–3 round trips instead of 5–6. Needs an e2e test for the race with concurrent sends (`chat-billing.e2e.test.ts` / `realtime.e2e.test.ts`).
- **Caching:** already in place (Redis read-through with tags, ETag + `Cache-Control` on public routes, per-listing DTO cache, ranked feed ids, entitlements, pricing, catalog). **No new cache layers proposed.** An in-memory L1 adds invalidation risk across processes for sub-millisecond gains.
- **Pooling:** API 12 / worker 16, `statement_timeout`, pool gauge. PgBouncer stays deferred until a second app host joins (old B3.2).
- **Queues:** email, push, notifications, PDFs, media and match fan-out already run in BullMQ through the outbox. Nothing heavy is left on the request path.
- **WebSockets instead of polling (F-B6, F-B7):** see X2. The server already emits `support.*`, `thread.updated`, `notification.new`; add `company.activity` and `admin.queue` events only where a poll currently has no matching event.

## 3. Web dashboards plan

- **W1 framer-motion off the critical path (F-W1).** Change `motion.*` to `m.*` in the four shell files (`layoutId` keeps working once `LazyMotion` loads the features from [motion-features.ts](../../lib/motion-features.ts)). Check that `useReducedMotion` and `AnimatePresence` don't pull in the full bundle (they don't in framer-motion 12+; confirm with the analyzer). Expected −50 to −84 KB gz per dashboard route.
- **W2 E2EE out of the shared bundle (F-W2).** In `RealtimeProvider`, import `use-e2ee` only when `useE2eeEnabled()` is true (`import()` inside the effect), and the same in `conversation.tsx` / `chat-backup-section.tsx`. The admin layout never loads it. Expected −34 KB gz on every dashboard route while the flag is off, and on admin routes permanently.
- **W3 Lazy campaign drawers (F-W3).** `next/dynamic(() => import(...), { ssr: false })` for `CreateCampaignDrawer` and `CampaignDetailDrawer` in the company layout; they mount only when opened. Measure the saving with W5.
- **W4 Coalesce and patch instead of refetching (F-B5).** On `message.new`, patch the thread row (`lastMessageAt`, `lastMessagePreview`, `unread`) with `setQueryData` and move it to the top; fall back to a debounced (1 s) invalidate only when the thread isn't in the cache. This mirrors the mobile `invalidate()` helper.
- **W5 Fix the bundle budget (F-W5).** Evaluate the manifest in `node:vm` (as done for this audit) instead of using a regex, add budgets per surface (dashboards ≤ 330 KB gz after W1–W3, marketing ≤ 250 KB), and run `--check` in CI.
- **W6 Split global CSS (F-W4, old L2.2).** Move marketing-only rules into `app/(landing)/landing.css` (it already exists) so dashboards load only app styles. Measure the gz size of each half before committing to it.
- **Data fetching:** React Query is already the single cache with deduplication; React Compiler handles memoisation. For F-B7, poll only the first page: pass `maxPages: 1` while polling, or poll a lightweight `?since=` head query and `setQueryData` new rows on top.
- **Virtualisation:** not needed yet (paged lists). Trigger: any table that renders more than 100 rows → `@tanstack/react-virtual` (it fits the existing `@tanstack/react-table`).
- **Images:** already handled. One small fix: add `loading="lazy" decoding="async"` to the `<img>` in [name-avatar.tsx:254](../../components/ui/name-avatar.tsx).

## 4. Mobile plan

- **M1 Turn on the React Compiler (F-M1).** `experiments: { reactCompiler: true }` in `app.config.ts` plus `babel-plugin-react-compiler` (Expo 58 supports it). This is the cheapest re-render fix and needs no hand-written `memo`. Risk: components that mutate props or read refs during render; run `npx react-compiler-healthcheck` first and check the main flows on a device.
- **M2 Embed fonts (F-M2, old M2.2).** `['expo-font', { fonts: [...ttf paths] }]` and drop `useFonts` from the root layout, so the splash waits only on the session bootstrap. Requires a native rebuild (`expo prebuild`); keep `useFonts` for Expo Go/web if needed.
- **M3 FlashList for the talent grid (F-M3).** `FlashList` with `numColumns={2}`, a stable `renderItem` and a row `getItemType` if the header differs.
- **M4 Lazy E2EE on mobile (F-M4).** Have `socket.ts` load `@/e2ee/mobile` with `await import()` only when the E2EE flag is on, and enable Metro `inlineRequires` (`transformer.getTransformOptions → inlineRequires: true`) to defer other heavy modules. Measure the cold-start effect before keeping `inlineRequires`.
- **Already done, keep:** Hermes, FlashList elsewhere, `expo-image` caching, MMKV-persisted query cache (offline start), debounced socket invalidations, R8 and resource shrinking.
- **Optimistic updates:** there are none today (`onMutate` count is 0 on web and mobile). Add them only where waiting on the server is visible: chat send already uses `clientMsgId` (check that it renders optimistically), shortlist toggle, save listing, mark notification read. A small `onMutate`/`onError` rollback per mutation; nothing generic.
- **Request batching:** not needed. The heavy screens already have one composite endpoint each (`/company/dashboard`, feed summary, thread list with batched DTOs).

## 5. Cross-cutting

- **X1 API contract.** Pagination is already consistent (`{ items, nextCursor }`, capped totals). Shared Zod validation is already in `packages/validation`. Field selection (`?fields=`) is **not** recommended: the DTOs are already lean, and it would split the DTO cache.
- **X2 Push instead of poll.** Replace the `refetchInterval`s in F-B6 with socket-driven invalidation where events exist (support, chat, notifications), and keep only a slow fallback poll (5 min) for admin health/queues, or move those to socket events too. Admin is a handful of founders, so this matters less there than on the company dashboard.
- **X3 Monitoring (do first, R0).**
  - Backend: Prometheus is already wired (`http_request_duration` by route, cache hit/miss, `db_pool_connections`, event-loop lag). Add a `Server-Timing: db;dur=…, redis;dur=…` header in the `onResponse` hook (or a per-request counter in `requestContext`) so slow requests show where their time went. Use `pg_stat_statements` top-20 (old 0.1).
  - Web: add `useReportWebVitals` in the root layout and send to the existing telemetry endpoint ([telemetry.service.ts](../../nestjs-backend/src/core/observability/telemetry.service.ts)) by route.
  - Mobile: cold start (`adb shell am start -W`, median of 10), and JS FPS while scrolling the feed and talent grid (Flashlight or the RN perf monitor).
  - Load: the existing k6 `nestjs-backend/test/load/flows.js` at 50 → 200 virtual users on staging, recording p50/p95/p99 and pool waiting.

---

## 6. Prioritised roadmap

Effort: XS ≤ 2 h · S ≤ 1 day · M 2–3 days.

| Order | Item | Area | Impact | Effort | Risk | Expected before → after | How to measure |
| --- | --- | --- | --- | --- | --- | --- | --- |
| R0 | Baseline: fix bundle budget (W5), web vitals RUM, Server-Timing, k6 run, mobile cold start | All | enables the rest | S | Low | n/a | numbers recorded in this file |
| 1 | **W2** lazy E2EE on web | Web | High | XS | Low (flag off; chat with E2EE on must still bootstrap) | dashboard first-load −34 KB gz (measured chunk) | `bundle-budget.mjs`; Lighthouse TBT on `/company`, `/admin` |
| 2 | **W1** `motion` → `m` in the shell | Web | High | XS | Low (check sidebar and tab indicator animations) | −50 to −84 KB gz per dashboard route | same |
| 3 | **W4** patch the inbox on `message.new` | Web + API | High for active companies | S | Low | inbox refetches per message: 1 → 0 (coalesced fallback ≤ 1 per second) | network panel; API `http_request_duration{route="/chat/threads"}` rate |
| 4 | **F-B7 / X2** poll the first page only, socket-driven support list | Web + API | Med | S | Low | admin list polling: N pages per minute → 1 (or 0) | API request rate per route |
| 5 | **M1** React Compiler on mobile | Mobile | High | S | Med (compiler edge cases; device QA) | fewer re-renders on search/filter; JS FPS while typing and scrolling ↑ | React DevTools profiler render counts; Flashlight FPS |
| 6 | **W3** lazy campaign drawers | Web | Med | XS | Low | company routes −X KB gz (measure) | `bundle-budget.mjs` |
| 7 | **M2** embed fonts | Mobile | Med | S | Low (native rebuild) | cold start −50 to 150 ms (Estimate) | `am start -W` median of 10 |
| 8 | **M3** FlashList talent grid | Mobile | Med | XS | Low | scroll FPS and memory on long result lists | Flashlight; memory after 200 rows |
| 9 | **B3** inbox photos in `Promise.all` | API | Low | XS | Low | −1 round trip per inbox load | Server-Timing db count |
| 10 | **B4** `markRead` single statement | API | Med | S | Med (race with concurrent sends; needs e2e) | 5–6 → 2–3 round trips on the most frequent chat write | k6 chat flow p95; `pg_stat_statements` calls |
| 11 | **W6** split global CSS | Web | Med | M | Med (style regressions) | render-blocking CSS on dashboards 55 KB gz → measured app half | Lighthouse FCP/LCP; CSS chunk sizes |
| 12 | **B1** serializer fast path | API | Low–Med | XS | Low (fallback keeps BigInt safe) | CPU per large response; Estimate −1 to 3 ms on 50 KB bodies | autocannon on `/listings/feed` before and after; event-loop lag |
| 13 | **M4** lazy E2EE + `inlineRequires` on mobile | Mobile | Low–Med | S | Med (`inlineRequires` can change module init order) | cold start (measure) | `am start -W` |
| 14 | **B2** one Redis call per guard | API | Low (same-host Redis) | S | Med (rate-limit and auth core) | 3 → 2 Redis round trips per authenticated request | guard span in Server-Timing; only if > 1 ms p95 |
| 15 | Optimistic updates (save, shortlist, read) | Web + Mobile | Low–Med (perceived speed) | S | Low | tap-to-feedback ~RTT → instant | manual timing |
| P3 | Virtualisation, PgBouncer, read replica, sharded Socket.io adapter, shared feed candidates | All | n/a | n/a | n/a | trigger-based, as in old plan Phase 3 | n/a |

**Overall measured result after implementation:**
- **Web first-load JS (gzip level 6, `scripts/bundle-budget.mjs`):**
  - **Dashboards (70 routes):** **289–408 KB gz** (down from **407–492 KB gz**): `/company` **425 → 316 KB**, `/company/talent` **429 → 314 KB**, `/company/listings` **312 KB**, `/company/chat` **427 → 327 KB**, `/company/listings/[id]/applicants` **429 → 330 KB**, `/company/settings/company` **461 → 359 KB**, `/home/profile` **492 → 408 KB** (heavy form routes `home/profile`, `home/onboarding`, `settings/company`, and `settings/security` have explicit route overrides in `bundle-budget.mjs`, and all remaining 65+ dashboard routes fit under 335 KB).
  - **Marketing (20 routes):** **213–228 KB gz** (budget `<= 250 KB`), e.g. `/pricing` **249 → 214 KB**, `/u/[handle]` **248 → 213 KB**, `/` **228 KB**.
  - **Auth (10 routes):** **214–311 KB gz** (budget `<= 320 KB`).
  - **Global CSS:** **57 → 52 KB gz** on dashboards and **55 KB gz** on marketing (`landing.css` split + 1,762 lines of dead legacy CSS removed).
  - **Web chat & polling:** `message.new` / `thread.updated` / `unread.count` patch cached inbox pages in place (with 1 s coalesced invalidation fallback), `useCursorList` polls page 1 only and skips hidden tabs, and support/company/admin lists react to `support.*`, `company.activity`, and `admin.queue` socket events (with 5-min fallback intervals on admin system/queues).
- **Backend:** Fast serializer path (`http-app.ts`, `sendPublicCached`), batched Redis GCRA `EVALSHA` (`gcraBatch` / `consumeMany`), parallel `photosByIds` in `threadDtos`, single-statement atomic `markRead`, `company:<id>` / `staff:queues` rooms + `company.activity` / `admin.queue` emissions, `Server-Timing` (`db`, `redis`, `guard`, `app`) headers, and `POST /api/v1/telemetry/web-vitals` RUM endpoint. Unit tests (`26/26` suites, `453` tests) and targeted e2e suites (`chat-billing`, `realtime`, `admin-platform`) verified; staging k6 / `pg_stat_statements` measurements require a staging deploy.
- **Mobile (`my-expo-app`):** `experiments.reactCompiler: true` (`react-compiler-healthcheck`: `302/302` components clean), embedded `.ttf` fonts via `expo-font` config plugin, `FlashList` on the company talent grid, Metro `inlineRequires: true` + lazy `@/e2ee/mobile`, and optimistic updates (`useShortlistItem`, `useMarkNotificationsRead`, `useMarkRead`). Jest (`24/24` suites, `72` tests), ESLint, Prettier, and `tsc --noEmit` verified; physical device `adb am start -W` cold-start timing and Flashlight FPS require a native Android build.
