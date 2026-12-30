---
last_updated: 2026-12-30
status: stable
---
# Code quality

## Non-negotiable rules

1. **Do not weaken the auth layer** (token hashing, refresh rotation + reuse detection, per-request session check, lockout, anti-enumeration).
2. **Every new endpoint**: keep the default global JWT guard (no `@Public()` unless genuinely public); `@Roles(...)` for staff-only; `@AccountType(...)` for talent/company-only; a zod DTO via `ZBody/ZQuery/ZParam`; a `@RateLimit('<policy>')`; `@RequireTrustedOrigin()` on state-changing routes; `@Idempotent` on money or unlock operations. Then update [api-routes.md](api-routes.md) and `docs/API.md`.
3. Register new Nest modules **only** in `nestjs-backend/src/app.module.ts` (worker-side processors in `processors.module.ts`).
4. Change the schema only with `npm run db:migrate` in `nestjs-backend/` against a local DB; raw SQL goes in the migration; `prisma migrate diff` stays empty. Update [schema.md](schema.md).
5. Brand name/domains/colors come from `src/config/project.ts` (`project.*`) and CSS tokens, never hardcoded. After editing, `npm run sync:project`.
6. No tokens or personal data in `localStorage`/`sessionStorage`.
7. TypeScript strict; no new `any`; no dead code or unused imports; no `console` (Biome warns; the API has a logger util `shared/utils/logger.util`).
8. Marketing copy: no invented testimonials, logos or usage numbers.
9. Clients (web, mobile, admin) match `figma-designs/` exactly; no extra screens or flows.
10. UI error text is chosen by API error `code` (`src/lib/api/errors.ts`, `my-expo-app/src/api/errors.ts`), never by parsing messages.

## Naming and layout

| Area | Convention |
| --- | --- |
| Web files | kebab-case: `workspace-shell.tsx`, `use-debounce.ts`; React components PascalCase exports; hooks `useX`; tests `name.test.ts(x)` beside code |
| Web imports | `@/…` alias → `src/…`; organize imports is on (Biome) |
| Web routes | Under route groups: public in `src/app/(landing)`, signed-in in `src/app/(app)/(talent\|company\|admin)/…`; `page.tsx` thin; page-local UI in `that-page/components/`, surface-wide UI in the surface root `components/`, cross-surface UI in `src/components/common/`, API hooks in `src/services/*` |
| API files | `modules/<domain>/<domain>.{module,controller,service,processor,admin}.ts`, DTOs in `dto/`, pure rules in `*.rules.ts` / `*.policy.ts` / `*.transitions.ts`; tests `*.test.ts` (unit, in `src`) and `test/*.e2e.test.ts` |
| API data | Prisma models PascalCase mapped to snake_case tables via `@@map`; money in paise (integers); localized catalogs as `labels` JSON `{en,te,hi}` |
| Errors | Throw `DomainError(code)`; add the code to `core/errors` and `docs/ERRORS.md`; keep the response envelope |
| Mobile files | PascalCase component files (`Button.tsx`), Expo Router routes in `src/app/` are 2-line wrappers, feature code in `src/features/<name>/{screens,components,hooks,services,utils}` with `index.ts` barrel; boundaries enforced by ESLint |
| Folder-per-feature | Backend: one module folder per domain. Web: API hooks in `src/services/<domain>.ts`, cross-surface pieces in `src/components/common`, surface pieces in `<surface>/components`, page-local pieces in `<page>/components`. Mobile: `src/features/<name>` + `src/api/<domain>.ts` |

## Patterns to follow

- Smallest correct change in the right layer; reuse `src/components/ui`, `src/components/common`, `src/services` hooks and existing services before adding new ones.
- Fetch with the typed client and TanStack Query hooks (`src/lib/api/hooks.ts`, `keys.ts`, `useCursorList` for cursor lists); invalidate by key after mutations.
- Backend side effects (notifications, emails, credits) go through the outbox/queues (`core/queue`), handlers idempotent; never call providers inline in a request.
- Optimistic concurrency: profile and listing rows carry `version`.
- Append-only tables (ledger, audit, application events) are written, never updated.
- Admin actions write `audit_logs` via `core/audit`.
- Next.js 16 has breaking changes versus older versions: read the relevant guide in `node_modules/next/dist/docs/` before touching routing, `proxy.ts`, caching or rendering APIs (see the AGENTS.md block).

## Linting and formatting

- Web + API: **Biome** (`npm run lint`, `npm run format`); config at repo root `biome.json` (2-space indent; warnings for `noConsole`, `noExplicitAny`, unused imports/variables, cognitive complexity > 15; `useImportType` off in `nestjs-backend/**`).
- Mobile: ESLint + Prettier (`npm run lint` runs both).
- Web lint scope: `src next.config.ts e2e playwright.config.ts`; API lint scope: `src`.

## Platform-specific standards

- **Web (Next.js 16 + React Compiler):** Keep `src/app/(landing)` static/ISR (no `cookies()`/`headers()`); keep `src/app/(app)` `force-dynamic` for CSP nonces. Don't add manual `useMemo`/`useCallback` for perf. Heavy dialogs/charts/libs load via `next/dynamic` or `import()`. Static assets use `next/image`; expiring signed media URLs use `<img>` with backend variants (`w720`/`w320`). Use semantic tokens (`src/styles/theme.css`), WCAG 2.1 AA (alt text, button `type`, labels, valid ARIA, `role="status"` skeletons, `aria-label` on icon buttons). Anti-slop check (`scripts/check-anti-slop.mjs`) bans `href="#"`, gradient text, `radial-gradient(`, purple/indigo/violet/fuchsia classes, `"something went wrong"`, hype buzzwords, UI emojis, and placeholder names (`lorem ipsum`, `john doe`, `acme inc`).
- **API (NestJS 12 + Fastify 5):** Controllers own transport/Zod/metadata; services own business logic and Prisma transactions. Scope reads/writes to the member, company membership, or explicit staff permission; use conditional updates for racy transitions. Keyset pagination reads `limit + 1` rows with a tiebreaker. Keep migrations forward-only and backward-compatible during rollout (see `docs/runbooks/deploy.md`).
- **Mobile (Expo 58):** Routes in `src/app/` stay thin wrappers; ESLint enforces `app → features → components/lib/core`. Validate session, `/me`, and app config responses at the API boundary. Keep access tokens in memory and refresh tokens in SecureStore. Open member links through `src/lib/links.ts` (HTTP/HTTPS only). Use `FlashList` for growing lists; check 200% Android font scale and Android 15 keyboard handling.

## Commits

Conventional Commits, by convention only (no commit hooks are installed). Preferred scopes: `web, api, api-legacy, backend, frontend, nestjs, db, ci, docs, devops, context, deps`. Example: `feat(api): add chat agreed-terms confirmation`. Recent history is mixed; do not copy its non-conventional messages.

## Testing expectations

- API: unit tests for pure rules/policies (`src/**/*.test.ts`), e2e for every endpoint behavior change (`test/*.e2e.test.ts`: auth, profiles, marketplace, chat-billing, admin-platform, realtime) using the harness (real Postgres + Redis, jobs run inline).
- Web: unit tests for `lib/**` logic (`*.test.ts`, jest project `unit`, node); component tests beside the component as `*.test.tsx` (jest project `dom`, jsdom + React Testing Library, setup in `jest.setup.dom.ts`). Mock `next/navigation` per test.
- Mobile: Jest + RNTL under `__tests__` folders; Maestro flows in `my-expo-app/e2e/*.yaml`.
- Money, auth, permissions, state transitions and masking logic always need a test with the change.
- Before finishing run the checks in [setup.md](setup.md) for every package you touched.

## Docs upkeep

After a feature change update its file in `/context/features/` (AGENTS.md rule). Contract changes also update `docs/API.md`; new error codes `docs/ERRORS.md`; socket events `docs/REALTIME.md`; schema changes [schema.md](schema.md).
