---
last_updated: 2026-12-07
status: stable
---
# Web frontend standards

Conventions for the Next.js app at the repo root. "Enforced" means a check in `npm run check` or CI (`.github/workflows/ci-web.yml`) fails when the rule is broken; the rest are review rules. Background and evidence: [FRONTEND_AUDIT.md](FRONTEND_AUDIT.md).

## Gates (enforced)

Every change passes, locally and in CI:

```
npm run type-check     # tsc, strict
npm run lint           # Biome; rules below are errors
npm run format:check   # Biome formatter
npm run check:slop     # ANTI-SLOP.md patterns
npm run check:project  # src/config/project.ts synced to the API
npm test               # Jest: unit (node) + dom (jsdom + Testing Library)
npm run build
npm run bundle:budget  # first-load JS per route; dashboards 335 KB gz, marketing 250, auth 320
```

`npm run test:e2e` (Playwright, installed Chrome) runs locally against the dev server. It never signs in while the API's `.env` points at the shared remote dev database.

Format only the files you changed (`npx biome format --write <files>`), never a whole folder.

## Rendering and boundaries

- Two root layouts: `src/app/(landing)` is static/ISR (no request-time APIs, so pages stay CDN-cacheable); `src/app/(app)` is `force-dynamic` because every request needs a CSP nonce. Do not add `cookies()`/`headers()` to landing pages.
- Signed-in pages are client components: the access token lives in memory, so the server cannot fetch user data. Server Components are for public pages and shells without user data.
- Server-side reads of public API data go through `src/lib/server/public-api.ts` and pass a Zod schema from `src/lib/server/public-schemas.ts`. A schema `satisfies z.ZodType<TheType>`; enum fields accept any string. A mismatch returns `null` (logged), so ISR keeps the last good page.
- Each workspace surface (`admin/`, `company/`, `home/`) has an `error.tsx` that re-exports `src/components/common/segment-error.tsx`, so a failing page keeps the shell. New surfaces add one. Error components take `{ error: unknown; retry }` (Next 16).
- No Server Actions exist; browser mutations go through the BFF (`src/app/api/v1`, `src/app/api/auth`) with the Origin check in `src/lib/server/backend-proxy.ts`.

## React

- React Compiler is on. Do not add `useMemo`/`useCallback` for performance; remove them when you touch a file. A component the compiler skips keeps manual memos verbatim, which is how the talent search bug happened (see `src/app/(app)/(talent)/home/components/talent-header-search.tsx`).
- Never put interactive state inside a memoised object or element; give it its own component.
- Hooks rules are errors (`useExhaustiveDependencies`, `useHookAtTopLevel`). An effect that intentionally re-runs on a value it does not read carries `// biome-ignore lint/correctness/useExhaustiveDependencies: <why>`.
- Keys: stable ids. Index keys only for static, never-reordered lists (skeleton rows, OTP digits).
- Heavy UI opened on demand (drawers, dialogs, charts, libraries like `qrcode`) loads with `next/dynamic` or `import()`, started in parallel with the request that needs it.

## TypeScript

- `strict` is on; `noExplicitAny` is an error. Use `unknown` and narrow, or a precise type.
- Hrefs and router targets are `Route` (typed routes are on); cast at the boundary where a string is built.
- Validate at trust boundaries: server-side API reads (Zod), user input (`@truecasting/validation`). In-app client calls use the typed client in `src/lib/api/client.ts`.

## Security

- Access token in memory only; refresh token is an HttpOnly cookie scoped to `/api/auth`. Never store tokens in `localStorage`.
- `dangerouslySetInnerHTML` is an error. The two allowed uses (brand CSS, JSON-LD with `<` escaped) carry a reasoned ignore.
- Security headers for pages come from `src/proxy.ts`; `next.config.ts` only adds what static files need. HSTS comes from `src/lib/security-headers.ts` in both places.
- `NEXT_PUBLIC_*` holds only public values. Server secrets stay unprefixed (`BACKEND_URL`, `BFF_SHARED_SECRET`).
- Post-sign-in redirects go through `safeNextPath` and the surface prefix check in `homeFor`.

## Accessibility (WCAG 2.1 AA)

- Enforced as errors: alt text, button `type`, valid ARIA (props, roles, values, props supported by role), labels tied to controls (`Checkbox`/`Switch` count as controls), no positive `tabIndex`, no redundant roles, iframe titles, `lang`.
- Loading placeholders use `role="status"` with `aria-busy` and an `aria-label`; live message lists use `role="log"`.
- Charts: `role="img"` + `aria-labelledby` the caption, plus a visually hidden data table.
- Decorative SVGs: `aria-hidden`.
- Icon-only buttons need `aria-label`.

## Images and media

- Static and local assets: `next/image`.
- Signed media from the API (profile photos, gallery, logos): plain `<img>` with `width`/`height` and the backend's resized variant (`variants.w720` / `w320`). The URLs expire, so the Next optimizer cannot cache them usefully.

## Styling

- Colours, radii and spacing come from the tokens in `src/styles/theme.css` (`bg-brand`, `bg-accent`, `text-muted-foreground`, ...). No raw palette classes for brand colours (`check:slop` rejects purple/indigo/violet); no new `-[#hex]` classes.
- Dark mode via `next-themes`; every new colour needs its `dark:` pair or a token that already has one.
- Inline `style` only for values computed at runtime.

## Testing

- Logic in `src/lib/` → `*.test.ts` beside it (jest project `unit`).
- Components → `*.test.tsx` beside them (jest project `dom`). Query by role and accessible name; mock `next/navigation` and API modules per test.
- A bug fix lands with a test that would have caught it.
- Money, auth, permissions, state transitions and masking always need a test.
- Browser flows → `e2e/*.spec.ts`.

## Commits

Conventional Commits (`fix(web): …`, `test(web): …`, `chore(web): …`, `ci: …`, `docs(context): …`), one concern per commit, and update the matching `context/features/*.md` file in the same change.
