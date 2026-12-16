# Web Prompts (websites and web apps)

Copy-paste prompts for websites and web apps. They work with any stack; framework-specific prompts mention Next.js/React but adapt to Vue, Svelte, Astro and others.

- **Part A, one prompt:** audits, plans, implements and verifies in a single run.
- **Part B, two prompts:** large work only. Prompt 1 writes an implementation plan to a file; you review it; prompt 2 implements it.

Replace every `{{placeholder}}`. Use the same plan file path in both prompts of a pair. For general work (features, bugs, code review, tests, full security audit), see [common-prompts.md](./common-prompts.md).

---

# Part A: One prompt

## 1. SEO (technical, metadata, structured data, content)

```text
Audit and improve the SEO of {{whole site / pages}}. Framework: {{e.g. Next.js}}. Brand: {{brand}}. Audience: {{audience}}. Target keywords per page: {{list, or "infer from the content"}}.

Audit every public route in scope, fix what you find, then audit again.

Technical:
- Exactly one <h1> and a logical heading order.
- Canonical URLs; no duplicate content across URL variants (trailing slash, www, query params, http/https).
- robots.txt and robots meta: nothing important blocked. noindex on auth, dashboard, admin, search-result and thank-you pages, which must stay crawlable for noindex to be seen.
- sitemap.xml generated with every indexable page including dynamic routes, excluding noindex and redirect pages, with a real lastmod; referenced from robots.txt.
- Main content is in the server HTML without JavaScript.
- No orphan pages or broken links; descriptive anchor text.
- Image alt text and descriptive file names.
- Clean URLs, correct 301 redirects and a real 404 status. Do not change a live URL without a redirect.
- hreflang if the site has multiple languages.

Metadata, through the framework's built-in API:
- Shared defaults: site name, title template, description and OG image.
- Unique title (50-60 chars) and description (140-160 chars) per page; dynamic pages build them from their data.
- Canonical, Open Graph and Twitter tags with a 1200x630 image. Absolute URLs from one env variable. No tags duplicated between layout and page.

Structured data (JSON-LD):
- Organization and WebSite on the home page (SearchAction only if site search exists).
- BreadcrumbList on nested pages, and Article, Product, FAQPage, LocalBusiness, JobPosting, Event or SoftwareApplication where they match.
- One small reusable component, built from real visible content, with the JSON escaped against XSS.

Content:
- The main keyword appears naturally in the title, h1, first paragraph, URL and description.
- The page answers the searcher's real question. Add related h2/h3 sections, a 4-6 question FAQ and internal links only where they help readers.
- Never invent facts, numbers, reviews or ratings. No keyword stuffing. Keep the design and brand voice.

Report a table (page, issue, severity, fix, status), the rendered <head> of 2 sample pages, and what I must check in Search Console and Google's Rich Results Test.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 2. Page load speed (Core Web Vitals, bundle, images, fonts)

```text
Improve the load speed of {{page / whole site}}. Targets: LCP < 2.5s, INP < 200ms, CLS < 0.1. Do not change features or visual design.

Measure first on a production build (Lighthouse, a bundle analyzer, the 15 largest modules per route). Rank the problems by impact, fix them, and measure again.

LCP:
- The LCP element is in the server HTML, not lazy-loaded, has fetchpriority="high", and is a correctly sized AVIF/WebP.
- No render-blocking CSS/JS; preconnect to critical origins; lower TTFB.

INP:
- Break up long tasks, defer non-urgent updates (startTransition, requestIdleCallback), debounce inputs.
- Reduce hydration cost and third-party scripts on the main thread.

CLS:
- Width/height or aspect-ratio on images, videos, iframes and ads; reserved space for banners, embeds and late content.

JavaScript:
- Replace heavy libraries with built-ins or ones already installed. Fix whole-library imports, duplicate package versions, unneeded polyfills and server-only code in the client.
- Lazy-load routes, modals, charts, editors, maps and below-the-fold code.
- Move non-interactive components to the server where the framework supports it.
- Load third-party scripts (analytics, chat, ads) after the page is interactive.

Images:
- The framework's image component (or <picture> with srcset/sizes), correct sizes per breakpoint, lazy below the fold.
- Compress public assets, replace PNG photos, use SVG for small icons.

Fonts:
- Self-host or use the framework's font loader; WOFF2, subset, only the weights used.
- Preload the 1-2 critical fonts; font-display: swap with size-adjusted fallbacks.

Report for each fix: file, change, metric improved. Include before/after metrics, size per route and bytes saved.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 3. Rendering strategy and caching

```text
Review and improve the rendering strategy and caching of {{every route / named routes}} in this app. Read the framework docs for the installed version before using any API.

Rendering: work out how each route renders now (static, ISR/revalidate, per-request, client-only) and what it should be.
- Marketing and content pages: static or ISR.
- Personalized pages: server-rendered with streaming/Suspense, or a static shell plus client data.
- No accidentally dynamic pages (cookies/headers in a shared layout, uncached fetches).
- No duplicate requests or waterfalls that could run in parallel; caching and revalidation tags present.
- "use client" boundaries pushed as far down as possible.

Caching:
- Hashed static assets: Cache-Control: public, max-age=31536000, immutable.
- HTML: correct for static vs dynamic; stale-while-revalidate where safe.
- API responses: what is safe to cache, for how long, at which layer; ETag/Last-Modified.
- Personalized or authenticated responses are never cached publicly (private / no-store). Verify this for every route you change.
- Brotli/gzip compression; HTTP/2 or HTTP/3.
- Client data cache: stale times, deduplication, invalidation after mutations.

Implement the improvements in order of gain. Report a table (route or response, before, after, reason, gain) and prove it with build output and response headers.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 4. React re-render performance

```text
Find and fix unnecessary re-renders and slow components in {{folder / screen}}.

Look for:
- Context providers whose value changes every render.
- State kept too high in the tree, or stored when it could be derived.
- New objects/arrays/functions passed to memoized children.
- useEffect chains that cause extra renders; effects that should be event handlers.
- Large lists without virtualization.
- Expensive calculations in render.
- Components subscribing to a whole store when they need one field.

Fix only what you can show is slow with the React Profiler, render counts or a clear trace. Do not wrap everything in memo/useMemo/useCallback. Report before/after numbers, or exact steps to measure them.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 5. Accessibility (WCAG 2.2 AA)

```text
Audit {{page / component library / whole app}} for WCAG 2.2 AA and fix the issues. Fix shared components first.

Check:
- Semantic HTML: real <button>, <a>, <nav>, <main>, <label>; landmarks; heading order.
- Keyboard: everything usable with Tab/Shift+Tab/Enter/Space/Esc/arrows; visible focus ring; no traps; logical order; skip link.
- Modals, menus, tabs, comboboxes: correct ARIA roles and states, focus moved in and returned on close.
- Forms: every input labeled; errors announced and linked with aria-describedby; required fields marked.
- Contrast: 4.5:1 text, 3:1 large text and UI controls; nothing shown by color alone.
- Images: meaningful alt text; decorative images alt="".
- Dynamic loading/success/error messages announced with aria-live.
- Touch targets at least 24x24px (44x44 recommended); works at 200% zoom and 320px width.
- prefers-reduced-motion respected.

Report each issue: element/file, WCAG criterion, user impact, fix, status. Run axe before and after if available, and list what needs a manual screen reader test.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 6. UI quality (responsive, states, consistency)

```text
Audit and fix the UI of {{page / whole app}}. Use existing tokens, breakpoints and components. Do not redesign.

Responsive, at 320, 375, 768, 1024, 1440 and 1920px:
- Horizontal scrolling, text overflow, cut-off buttons, tiny tap targets, stretched images, tables that do not fit, fixed heights that clip content, modals taller than the screen, sticky headers covering content, hover-only interactions, and inputs that zoom on iOS (font-size < 16px).

States, for every page and data-driven component:
- Loading: skeletons that match the final layout.
- Empty: a helpful message and a next action.
- Error: a human message, retry and a support reference; error boundaries so one widget cannot crash the page.
- Partial/offline: one request failing or the network dropping.
- Custom 404 and 500 pages with navigation back.

Consistency:
- Colors, font sizes, spacing, radii and shadows outside the tokens; rebuilt instead of shared components; inconsistent buttons, icon sizes, alignment, capitalization or tone; missing hover/focus/active/disabled states; dark-mode issues.

List the gaps per page, fix them, then recheck every width in a browser. If you have no browser, say the visual check was not done.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 7. Forms UX and validation

```text
Review and fix {{all forms / named form}} in this app.

- Client validation matches server validation (one shared schema if possible); the server always validates.
- Inline errors on blur or submit, saying how to fix the problem.
- Correct input types, inputmode and autocomplete (email, tel, one-time-code, new-password, address).
- Submit shows loading and is protected against double submits.
- Values are kept after a failed submit; focus moves to the first error.
- Success feedback and the next step are clear.
- Password fields: show/hide toggle, paste allowed, strength hint.

Report the gaps and fixes per form, and test valid, invalid and failed-request submits.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 8. Landing page conversion

```text
Review and improve the landing page {{URL / file}} for conversion. Audience: {{audience}}. Main goal: {{signup / purchase / demo / download}}.

Check:
- A visitor understands what it is, who it is for and why it matters within 5 seconds.
- One clear primary call to action, repeated at logical points.
- Social proof, trust signals, pricing clarity and objection handling (FAQ).
- Friction: too many form fields, slow load, distracting links, weak mobile layout.
- Copy: specific benefits instead of vague claims; scannable headings.

Rank the top 10 changes by expected impact. Give 3 options each for the hero headline, subheadline and CTA, pick the strongest and implement it with the other changes. Keep the design system and brand voice. Never invent testimonials, customers, numbers or guarantees; list any real proof I need to supply.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 9. Web security (headers, frontend, auth and sessions)

For a full audit including the backend, use B3 in the common prompts.

```text
Audit the browser, frontend and session security of {{this web app / scope}} and fix the confirmed issues, critical first. Review code and local config only.

Browser and headers:
- Content-Security-Policy: no unsafe-inline/unsafe-eval for scripts (nonces or hashes), every needed third-party origin listed, report-only first.
- Strict-Transport-Security. Leave includeSubDomains and preload for my decision unless every subdomain is known to support HTTPS.
- X-Content-Type-Options: nosniff; Referrer-Policy: strict-origin-when-cross-origin; Permissions-Policy limited to what is used.
- frame-ancestors (or X-Frame-Options); COOP/CORP where they do not break features.
- No X-Powered-By or server version headers. Set all headers in one place.

Frontend:
- XSS: dangerouslySetInnerHTML / v-html / innerHTML with user or CMS content, user input in href/src (block javascript: URLs), unescaped JSON in script tags.
- Auth tokens in localStorage/sessionStorage, URLs or logs.
- Secrets in client code, public env variables (NEXT_PUBLIC_*, VITE_*) or the built bundle. Report locations, never values, and tell me which to rotate.
- Authorization done only in the UI.
- Open redirects in login/return URLs.
- target="_blank" without rel="noopener noreferrer".
- postMessage handlers that do not check origin.
- Third-party scripts from untrusted sources or without integrity checks.

Auth and sessions:
- Cookies: HttpOnly, Secure, SameSite, correct domain/path, sensible expiry.
- CSRF protection on state-changing requests when cookies carry auth.
- Session rotation on login and privilege change; invalidation on logout and password change (all devices).
- Login, signup, OTP and reset: rate limits, no user enumeration, single-use expiring tokens.
- Routes protected on the server, not only by client redirects.
- OAuth: state and PKCE checks, exact redirect URI allow-list.

Report each finding: severity, file:line, exploit scenario, fix, status. Add tests for the auth and authorization fixes. Any change that would log out existing users or alter the login flow needs my decision. Tell me how to verify the headers.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 10. Privacy, cookies and compliance

```text
Review the privacy compliance of this website ({{GDPR / CCPA / DPDP / other}}) and fix the technical gaps.

- Non-essential cookies and scripts load only after consent; consent can be changed later; choices are stored.
- Privacy policy and terms exist, are linked in the footer, and match what the code collects.
- Forms collect the minimum PII; users can delete their account and export their data.
- No PII sent to analytics or third parties in URLs or events.

Implement the consent, tracking, link and data-minimization fixes. For legal text, list the mismatches and suggest wording, but do not edit the published policy. Adding a deletion or export flow, or changing stored data, needs my decision. This is a technical review, not legal advice.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 11. End-to-end tests (Playwright)

```text
Review the existing end-to-end coverage, then set up or extend Playwright tests for the most important journeys: {{e.g. signup, login, checkout, create item, search}}.

- Adding Playwright and axe as dev dependencies is approved if they are missing.
- Role and label locators (getByRole, getByLabel), not CSS classes.
- Seed and clean up data through the API, against a local or test environment only.
- Reuse login state with storage state.
- Chromium plus one mobile viewport.
- No fixed sleeps; web-first assertions.
- An axe check on each key page.
- A CI job that runs them and uploads traces on failure.

Run the suite twice to catch flaky tests. If a test finds an app bug, report it; do not weaken the test.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 12. PWA and offline support

```text
Check whether a PWA fits this product. If it does not, explain why and stop. If it does, make this web app installable:

- Web app manifest (name, icons in all sizes including maskable, theme color, start_url, display).
- A service worker that caches the app shell and static assets, with a sensible strategy for API data (network-first or stale-while-revalidate).
- An offline fallback page.
- An update flow that tells users when a new version is available.
- Authenticated API responses must not leak between users: do not cache them, or scope and clear them on logout.
- A documented way to unregister a bad service worker in production.

Test install, offline, update and logout on a production build.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## 13. Pre-launch check and fix

```text
Run a pre-launch check on this website, then fix the failures that are small or medium and safe to fix in code. Give pass / fail / unknown with evidence:

SEO: titles, descriptions, canonical tags, sitemap, robots.txt, OG images, structured data, no staging noindex left on, analytics installed.
Performance: Lighthouse mobile score, LCP/INP/CLS, image sizes, bundle size, caching headers, compression.
Accessibility: keyboard navigation, contrast, alt text, form labels, axe scan with zero critical issues.
Security: HTTPS everywhere, security headers, no secrets in the bundle, rate-limited forms, clean dependency audit.
Reliability: custom 404/500 pages, error tracking, uptime monitoring, backups.
Legal: privacy policy, terms, cookie consent.
Content: no lorem ipsum, broken links, placeholder images or console errors; favicon and app icons present.
Cross-browser: Chrome, Safari, Firefox, Edge; iOS Safari and Android Chrome.

Fix launch blockers first. End with the updated checklist and the blockers that still need me, with exact steps. Never mark an item "pass" without checking it.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Audit, plan and implement in this same run. Do not stop after the audit or wait for approval.
- Do not do any of these unless this prompt explicitly approves it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: what you found and fixed, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

---

# Part B: Two prompts (large work)

Run prompt 1, review and edit the plan file, then run prompt 2.

## B1. Frontend architecture and code quality

### B1, prompt 1: Audit and plan

```text
Audit the frontend architecture and code quality of {{app}} and write a refactoring plan.

- Folder structure: organized by feature or by type, and consistent?
- Data fetching: one consistent pattern (server components / React Query / SWR / loaders).
- State: server, UI and URL state separated; no duplicate state; filters, tabs and pagination in the URL.
- Components: oversized (>300 lines), prop drilling, duplicates, business logic inside UI.
- Styling: one approach, design tokens used, no dead CSS.
- Dead code, weak types, inconsistent error handling, and risky code with no tests.

Rank the findings by payoff and risk. Define the target structure from the best patterns already in the code, and split the migration into small PR-sized steps that break nothing.

Write the plan to {{plan file, e.g. docs/plans/frontend-refactor.md}}. If the repo has its own plans folder or format, follow that format and tell me the path.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options.
- Change nothing except the plan file. Do not implement anything yet.
- The plan must stand alone, so a new chat can implement it without this conversation. Include: goal and scope, what is out of scope, baseline check results, ranked findings with file:line evidence, decisions already made, and open questions each with a recommended answer.
- Split the work into ordered phases that each leave the code working. Give every task an ID, a checkbox, the exact files, the change, its dependencies, the risk, the tests, and a clear "done when" condition. Give every phase a rollback.
- Mark destructive, breaking or production-affecting tasks as "NEEDS APPROVAL".
- End your reply with a short summary, the top risks and the questions I must answer.
```

### B1, prompt 2: Implement the plan

```text
Implement the frontend refactoring plan in {{plan file, e.g. docs/plans/frontend-refactor.md}}.

How to work:
1. Read the whole plan file, the repo's instruction files and the affected code. Running this prompt approves the plan, except tasks still marked "NEEDS APPROVAL" and tasks blocked by an unanswered question that has no recommended answer. Where a question has a recommended answer, use it.
2. Run the checks and compare with the baseline. If code has changed since the plan was written, update the affected tasks and note why. If the plan is wrong about something important, stop that task and report it.
3. Implement phase by phase, in order. After each phase run the checks, fix what you broke, then tick the finished tasks in the plan file with a one-line result. Never tick a task whose "done when" condition is not met.
4. Continue through all phases without waiting for me. Skip tasks that depend on a blocked one. If you must stop early, leave the code working and the plan file up to date. If some tasks are already ticked, verify them and continue from the first open one.
5. Do not add work that is not in the plan. Record new findings under "Follow-ups".

Refactor rules:
- Behavior, visual design, public URLs, SEO output and accessibility stay the same unless the plan says otherwise.
- Write characterization tests before touching untested logic.
- Before deleting anything, search again for imports, dynamic usage and string references.
- Keep moves, logic changes and deletions in separate phases.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Do not do any of these unless this prompt or an approved plan task explicitly covers it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: phases and tasks done or left open, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```

## B2. Internationalization

### B2, prompt 1: Audit and plan

```text
Audit {{app}} and write a plan to support these languages: {{languages}}.

- Every hard-coded user-facing string, by module (including errors, emails, metadata and alt text).
- The i18n library: the project's own, or one recommendation that fits the framework version.
- Dates, numbers, currencies and plurals to format by locale with Intl.
- RTL support with logical CSS properties (margin-inline-start etc.).
- Layouts that break with text 30-40% longer than English.
- Localized URLs, hreflang and metadata, with redirects so existing URLs keep working.

Include the affected files, an estimate per module, and a module-by-module order.

Write the plan to {{plan file, e.g. docs/plans/i18n.md}}. If the repo has its own plans folder or format, follow that format and tell me the path.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options.
- Change nothing except the plan file. Do not implement anything yet.
- The plan must stand alone, so a new chat can implement it without this conversation. Include: goal and scope, what is out of scope, baseline check results, ranked findings with file:line evidence, decisions already made, and open questions each with a recommended answer.
- Split the work into ordered phases that each leave the code working. Give every task an ID, a checkbox, the exact files, the change, its dependencies, the risk, the tests, and a clear "done when" condition. Give every phase a rollback.
- Mark destructive, breaking or production-affecting tasks as "NEEDS APPROVAL".
- End your reply with a short summary, the top risks and the questions I must answer.
```

### B2, prompt 2: Implement the plan

```text
Implement the internationalization plan in {{plan file, e.g. docs/plans/i18n.md}}.

How to work:
1. Read the whole plan file, the repo's instruction files and the affected code. Running this prompt approves the plan, except tasks still marked "NEEDS APPROVAL" and tasks blocked by an unanswered question that has no recommended answer. Where a question has a recommended answer, use it.
2. Run the checks and compare with the baseline. If code has changed since the plan was written, update the affected tasks and note why. If the plan is wrong about something important, stop that task and report it.
3. Implement phase by phase, in order. After each phase run the checks, fix what you broke, then tick the finished tasks in the plan file with a one-line result. Never tick a task whose "done when" condition is not met.
4. Continue through all phases without waiting for me. Skip tasks that depend on a blocked one. If you must stop early, leave the code working and the plan file up to date. If some tasks are already ticked, verify them and continue from the first open one.
5. Do not add work that is not in the plan. Record new findings under "Follow-ups".

Internationalization rules:
- The default language must look and read exactly as before. The i18n library named in the plan is approved.
- Use whole translatable sentences with variables; never join fragments.
- Mark machine translations as needing human review; do not invent legal translations.
- Check for missing keys, long text and RTL in every migrated module.

Rules:
- Read the repo's instruction files (AGENTS.md, CLAUDE.md, CONTRIBUTING) and the real code first. Do not invent files, APIs or library options; check the installed version.
- Do not do any of these unless this prompt or an approved plan task explicitly covers it: delete or migrate real data, touch production, break a public API, add a dependency, change secrets, commit, push or deploy. Skip that item, finish everything else, and list it under "Needs your decision".
- Make the smallest complete change. No extra features or abstractions. Do not overwrite uncommitted work that is not yours.
- Fix only issues you confirmed in the code. Mark the rest "needs verification".
- Run lint, type check, tests and build. Fix what you broke and report real results, including failures that existed before.
- End with: phases and tasks done or left open, files changed, what you verified and how, what you did not verify, needs your decision, and risks.
```
