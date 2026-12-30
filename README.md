<div align="center">

# 🎬 True Casting Web

**One marketplace for brand collaborations and casting calls: the marketing site, talent and company workspaces, and the admin panel.**

[![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=next.js&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Node.js](https://img.shields.io/badge/Node.js-24-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Biome](https://img.shields.io/badge/Biome-lint_%26_format-60A5FA?logo=biome&logoColor=white)](https://biomejs.dev/)
[![Status](https://img.shields.io/badge/status-active_development-F59E0B)](#)
[![License: ISC](https://img.shields.io/badge/License-ISC-F2A93B)](./LICENSE)

</div>

## 📑 Table of Contents

- [About](#-about)
- [Key Features](#-key-features)
- [Tech Stack](#-tech-stack)
- [Folder Structure](#️-folder-structure)
- [Prerequisites](#-prerequisites)
- [Getting Started](#-getting-started)
- [Environment Variables](#-environment-variables)
- [Third-Party Services](#-third-party-services)
- [Available Scripts](#️-available-scripts)
- [Styling Conventions](#-styling-conventions)
- [Main Surfaces](#-main-surfaces)
- [Deployment](#-deployment)
- [How It Connects](#-how-it-connects)
- [Docs](#-docs)

## 📖 About

The Next.js app for True Casting (port `3000`). Talent join and apply for free; verified companies post opportunities and spend credits to unlock chat; staff verify companies and moderate content. Launching in Hyderabad in English, Telugu and Hindi.

This repository is a monorepo. The web app lives at the root:

| Codebase | Path | README |
| --- | --- | --- |
| 🎬 Web app (this one) | `/` (`src/`) | you are here |
| ⚙️ API + worker | `nestjs-backend/` | [README](./nestjs-backend/README.md) |
| 📱 Mobile app (Expo) | `my-expo-app/` | [README](./my-expo-app/README.md) |
| ✅ Shared validation | `packages/validation/` | Source-only (`@truecasting/validation`) |
| 🔁 Shared helpers & E2EE | `packages/shared/` | Source-only (`@truecasting/shared/*`) |
| 🎨 Shared UI tokens | `packages/ui-tokens/` | CSS custom properties (`tokens.css`) |

## ✨ Key Features

- 🌐 **Marketing site**: landing, pricing, safety, FAQ and legal pages with OpenGraph images, sitemap and structured data.
- 🔐 **Auth**: email/username + password, phone OTP, Google, 2FA (authenticator or email code), re-authentication and password reset.
- 🎭 **Talent workspace**: profile and onboarding, opportunity feed, applications, chat.
- 🏢 **Company workspace**: listings editor, applicant review, talent search and shortlists, team seats, credits wallet, chat.
- 🛡️ **Admin panel**: verifications, moderation, users, billing, support inbox, insights, audit logs and role-based permissions (own host in production).
- ⚡ **Realtime**: Socket.io for chat, receipts, presence and notifications, with opt-in end-to-end encrypted chat (MLS via `ts-mls`).
- 🧱 **Same-origin BFF**: the browser never calls the API directly; route handlers proxy `/api/auth/*` and `/api/v1/*`, handle cookies, CSRF origin checks and signed client IPs.
- 🔗 **App links**: `/.well-known/assetlinks.json` and `apple-app-site-association` open `/l/<slug>` links in the mobile app.

## 🧱 Tech Stack

| Technology | Purpose |
| --- | --- |
| Next.js 16 (App Router, React Compiler) | Routing, SSR, BFF route handlers, `proxy.ts` (host routing, CSP) |
| React 19 + TypeScript 6 (strict) | UI and types |
| Tailwind CSS 4, Radix UI, Framer Motion, lucide-react | Styling, accessible primitives, motion, icons |
| TanStack Query 5, TanStack Table 8 | Server state, admin tables |
| Zustand 5 | Client state |
| React Hook Form 7 + Zod 4 | Forms and validation |
| socket.io-client 4 | Realtime chat and notifications |
| `@noble/*`, `@hpke/*`, `ts-mls` | End-to-end encrypted chat |
| libphonenumber-js, zxcvbn, qrcode | Phone parsing, password strength, 2FA QR codes |
| Biome 2, Jest 30, Playwright | Lint/format, unit tests, browser e2e |

## 🗂️ Folder Structure

```text
.
├─ src/                    Web app
│  ├─ app/                 Routes only; page.tsx / layout.tsx stay thin
│  │  ├─ (landing)/        Public marketing site (own root layout)
│  │  ├─ (app)/            auth/, (talent)/home, (company)/company, (admin)/admin
│  │  ├─ api/              BFF route handlers (/api/auth, /api/v1, /api/health)
│  │  └─ .well-known/      Android / iOS app-link files
│  ├─ components/          Shared by 2+ surfaces: ui/, layout/, common/
│  ├─ styles/              CSS: theme.css (all tokens), base, vendor-overrides, components, utilities, landing
│  ├─ services/            One module per API domain: typed calls + TanStack Query hooks
│  ├─ lib/                 API client, auth, e2ee, realtime, server-only BFF code (lib/server)
│  ├─ providers/ hooks/ store/ types/
│  ├─ config/              project.ts (brand source of truth), feature flags
│  └─ proxy.ts             Next 16 proxy: host routing, CSP, security headers
├─ packages/               Source-only shared code (validation, shared, ui-tokens)
├─ nestjs-backend/         API + worker (own README)
├─ my-expo-app/            Mobile app (own README)
├─ e2e/                    Playwright specs
├─ scripts/                Anti-slop check, bundle budget, project config sync
├─ public/                 Static assets, llms.txt, humans.txt
├─ docs/                   API contract, errors, realtime events, ADRs, runbooks, Postman
└─ context/                Feature/plan/schema notes for AI agents (see AGENTS.md)
```

**Where does new code go?** Into the *nearest route folder that contains every page using it*:

1. One page → `that-page/components/` (also `hooks/`, `utils/`, `content/`, `types.ts`).
2. Several pages of one surface → that surface's root, e.g. `src/app/(app)/(company)/company/components/`.
3. 2+ surfaces → `src/components/common/` (or `ui/` for a primitive, `layout/` for shell pieces).
4. When a page-local file gains a second user, `git mv` it up one level.

**Rules**
- Import with `@/…` (maps to `src/`); no `../` across folders. Kebab-case files; PascalCase components; hooks `use-x.ts` → `useX`.
- Tests sit beside their subject: `*.test.ts` (node) and `*.test.tsx` (jsdom).
- Never name a non-route file `page`, `layout`, `loading`, `error`, `not-found`, `template`, `default`, `route`, `icon`, `opengraph-image`, `sitemap`, `robots` or `manifest` inside `src/app/`.
- There is deliberately no `src/app/layout.tsx`: each route group owns its `<html>`.
- API calls go through `src/services/*` hooks, never `fetch` in components.

## ✅ Prerequisites

| Tool | Version |
| --- | --- |
| Node.js | `>=24.0.0 <26.0.0` |
| npm | `>=9.0.0` |
| True Casting API | running on `http://localhost:5003` ([setup](./nestjs-backend/README.md#-getting-started)) |

## 🚀 Getting Started

1. **Clone**
   ```bash
   git clone <repo-url> true-casting
   cd true-casting
   ```
2. **Install**
   ```bash
   npm install
   ```
3. **Configure env**
   ```bash
   cp .env.example .env.local
   ```
   Locally the defaults work as-is. Set `BFF_SHARED_SECRET` to the same value as the API's.
4. **Start the API** (see [`nestjs-backend/README.md`](./nestjs-backend/README.md)).
5. **Run in development**
   ```bash
   npm run dev
   ```
   Open http://localhost:3000. With `ADMIN_ON_MAIN_HOST=true` the admin panel is at http://localhost:3000/admin.
6. **Build and run for production**
   ```bash
   npm run build
   npm start
   ```

## 🔑 Environment Variables

Copy [`.env.example`](./.env.example) to `.env.local`. `NEXT_PUBLIC_*` values are inlined at build time, so set them before `npm run build`.

| Variable | Description | Required | Example |
| --- | --- | --- | --- |
| `NODE_ENV` | Runtime mode | Required | `development` |
| `NEXT_PUBLIC_DEPLOY_ENV` | Environment badge in the admin panel | Optional | `staging` |
| `NEXT_PUBLIC_FRONTEND_URL` | Public origin of the main site | Required | `http://localhost:3000` |
| `FRONTEND_URL` | Server-side copy of the main origin (BFF loop guard) | Required | `http://localhost:3000` |
| `NEXT_PUBLIC_ADMIN_URL` | Admin host; empty serves admin on the main host | Optional | `https://admin.example.com` |
| `ADMIN_ON_MAIN_HOST` | Also serve `/admin` on the main host | Optional | `true` |
| `BFF_ALLOWED_ORIGINS` | Extra origins allowed for mutating BFF requests | Optional | `https://preview.example.com` |
| `BACKEND_URL` | Server-only API origin the BFF proxies to | Required | `http://localhost:5003` |
| `NEXT_PUBLIC_BACKEND_URL` / `NEXT_PUBLIC_API_URL` | Fallback API origin when `BACKEND_URL` is empty | Optional | `http://localhost:5003` |
| `BFF_SHARED_SECRET` | Signs `X-TC-Client-IP`; must equal the API's value | Required in prod | `<48+ random chars>` |
| `TRUSTED_CLIENT_IP_HEADER` | Edge header carrying the real client IP (self-hosting) | Optional | `x-real-ip` |
| `NEXT_PUBLIC_API_WS_URL` | Socket.io origin for the browser | Required | `ws://localhost:5003` |
| `NEXT_PUBLIC_MEDIA_URL` | Public media CDN origin (CSP) | Optional | `https://media.example.com` |
| `NEXT_PUBLIC_UPLOAD_ORIGINS` | Storage origin(s) for presigned uploads (CSP) | Optional | `https://s3.eu-central-003.backblazeb2.com` |
| `NEXT_PUBLIC_B2_S3_ENDPOINT` | Single B2 endpoint added to the CSP | Optional | `https://s3.eu-central-003.backblazeb2.com` |
| `CORS_ALLOWED_ORIGINS` | Extra CSP `connect-src` origins | Optional | `https://api.example.com` |
| `CSP_FRAME_ORIGINS` | Origins allowed in `frame-src` | Optional | `https://www.youtube.com` |
| `NEXT_PUBLIC_FEATURE_MARKETING_SITE` | Show the marketing site (default `true`) | Optional | `true` |
| `NEXT_PUBLIC_FEATURE_COMPANY_WEB_ACCESS` | Company workspace on web (default `false`) | Optional | `true` |
| `NEXT_PUBLIC_FEATURE_PUBLIC_ROADMAP` | Public roadmap page (default `false`) | Optional | `false` |
| `NEXT_PUBLIC_GOOGLE_VERIFICATION` | Google Search Console meta tag | Optional | `<token>` |
| `NEXT_PUBLIC_YANDEX_VERIFICATION` | Yandex Webmaster meta tag | Optional | `<token>` |
| `NEXT_PUBLIC_DEV_OTP_CODE` | Prefilled OTP for the API's test numbers; ignored in production | Optional | `123456` |
| `ANDROID_APP_PACKAGE` / `ANDROID_CERT_SHA256` | Android app-link verification | Optional | `in.truecasting.app` / `AB:CD:…` |
| `APPLE_TEAM_ID` / `IOS_BUNDLE_ID` | iOS universal-link verification | Optional | `ABCDE12345` / `in.truecasting.app` |
| `E2E_BASE_URL` | Playwright target | Optional | `http://localhost:3000` |

> Google sign-in needs no web variable: the client ID comes from the API (`GET /auth/config`).

## 🔌 Third-Party Services

| Service | Website | Used for | Keys from |
| --- | --- | --- | --- |
| True Casting API | [nestjs-backend](./nestjs-backend/README.md) | All data, auth, chat (via BFF + Socket.io) | Your own deployment |
| Google Identity Services | [developers.google.com/identity](https://developers.google.com/identity/gsi/web) | "Sign in with Google" button | Client ID is configured on the API |
| Backblaze B2 | [backblaze.com/cloud-storage](https://www.backblaze.com/cloud-storage) | Media CDN and presigned uploads (CSP origins only) | API side; see [B2 runbook](./docs/runbooks/b2-setup.md) |
| Vercel | [vercel.com](https://vercel.com/) | Hosting option (`vercel.json`, region `bom1`) | Vercel dashboard |
| Coolify / Nixpacks | [coolify.io](https://coolify.io/) | Self-hosting option (`nixpacks.toml`) | Your Coolify instance |
| Google Search Console / Yandex Webmaster | [search.google.com/search-console](https://search.google.com/search-console) · [webmaster.yandex.com](https://webmaster.yandex.com/) | Site ownership meta tags | Each console's HTML-tag verification |

## 🛠️ Available Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server on port 3000 |
| `npm run build` / `npm start` | Production build and server |
| `npm run check` | Type check, lint, format check, anti-slop check and tests in parallel |
| `npm run type-check` | `tsc --noEmit` |
| `npm run lint` / `npm run format` / `npm run format:check` | Biome |
| `npm run check:slop` | Flags banned UI patterns (`scripts/check-anti-slop.mjs`) |
| `npm test` | Jest unit tests |
| `npm run test:e2e` | Playwright browser tests (`e2e/`) |
| `npm run test:e2ee` | E2EE engine self-tests (WebCrypto, noble, Hermes providers) |
| `npm run bundle:budget` | Per-route JS budget check (after a build) |
| `npm run build:production` | Build the web app, then the API |
| `npm run sync:project` / `check:project` | Copy or verify `src/config/project.ts` in the API |

## 🎨 Styling Conventions

Tailwind CSS 4 (CSS-first, no `tailwind.config`). **Before writing any new style, check `src/components/ui/` and `src/styles/theme.css`**: the component or token you need usually exists.

| File | Holds |
| --- | --- |
| `src/app/globals.css` | Entry only: `@import "tailwindcss"`, `@source` paths, then the files below in cascade order |
| `src/styles/theme.css` | Every token: `@theme inline` (what Tailwind utilities resolve to), light values in `:root`, dark values in `.dark`. Density tokens come from `packages/ui-tokens` |
| `src/styles/base.css` | Element defaults: resets, focus ring, selection, scrollbars, view transitions, reduced motion |
| `src/styles/vendor-overrides.css` | Radix floating layers and scroll lock, NProgress |
| `src/styles/components.css` | Class-based styles that can't be a React component (skeleton, spinner, dialog motion, app sidebar/panel, `.tc-stage`), each with its keyframes and reduced-motion fallback |
| `src/styles/utilities.css` | Small helpers (`scrollbar-hide`, animation helpers) |
| `src/styles/landing.css` | Marketing-only motion, imported by the `(landing)` layout so app pages don't load it |

- **Add a token:** add the raw value to `:root` and `.dark` in `theme.css` (semantic name, e.g. `--surface-raised`), then expose it in `@theme inline` (`--color-surface-raised: var(--surface-raised);`) to get `bg-surface-raised`, `text-…` etc. Components never need `dark:` for colors.
- **Add a variant:** edit the `cva` map in the component (`src/components/ui/button.tsx` is the reference). Every primitive accepts `className`, merged with `cn()` from `src/lib/utils.ts`.
- **Pick the right home** for a repeated style: a component if it has structure or behavior → an `@utility` / class in `src/styles/` if it is pure style on markup you can't wrap → inline utilities if used once. Don't copy a class string into a second place.
- Plain CSS only for keyframes, scrollbars, third-party overrides, complex selectors, `@font-face`, print. No inline `style={{}}` for static values; no dynamic class names (`text-${x}`), use a lookup map or `cva`.
- Import order in `globals.css` is cascade order: unlayered rules in later files win ties.

## 🧭 Main Surfaces

| Surface | Route | Who |
| --- | --- | --- |
| Marketing site | `/` (`(landing)`) | Public |
| Auth | `/auth/*` (staff: `/auth/staff`) | Everyone |
| Talent workspace | `/home/*` | Talent |
| Company workspace | `/company/*` | Companies |
| Admin panel | `/admin/*` (admin host in production) | Staff, by role and permission |
| BFF | `/api/auth/*`, `/api/v1/*`, `/api/health` | Browser → API |

## ☁️ Deployment

- **Vercel**: `vercel.json` sets `npm ci` + `npm run build`, region `bom1`, 30 s functions, no-store on `/api/*` and long caching on static assets. `/health` rewrites to `/api/health`.
- **Coolify (Nixpacks)**: `nixpacks.toml` builds on Node 24 and starts with `npm run start`.
- Set every `NEXT_PUBLIC_*` value **before** the build. In production set `NEXT_PUBLIC_ADMIN_URL` and leave `ADMIN_ON_MAIN_HOST` unset, and add both origins to the API's `CORS_ALLOWED_ORIGINS`.

## 🔗 How It Connects

```text
Browser ──HTTPS──▶ Next.js BFF (/api/auth, /api/v1) ──▶ nestjs-backend :5003 (REST /api/v1)
Browser ──WSS────▶ nestjs-backend Socket.io (/chat)        ▲
Browser ──PUT────▶ Backblaze B2 (presigned upload URL) ────┘ issued by the API
Mobile app ──────▶ nestjs-backend directly (X-Client: mobile)
```

- `BACKEND_URL` points the BFF at the API; `BFF_SHARED_SECRET` must match on both sides.
- The API's `FRONTEND_URL`, `ADMIN_URL` and `CORS_ALLOWED_ORIGINS` must list this app's origins.
- `packages/validation` gives web and mobile the same form rules; `packages/shared` shares catalog fallbacks and the MLS E2EE engine; `packages/ui-tokens` holds the web's density tokens.
- `src/config/project.ts` is the brand source of truth; `npm run sync:project` copies it to the API.

## 📚 Docs

- [`docs/API.md`](./docs/API.md) HTTP contract · [`docs/ERRORS.md`](./docs/ERRORS.md) error codes · [`docs/REALTIME.md`](./docs/REALTIME.md) socket events
- [`docs/postman/`](./docs/postman/) Postman collection · [`docs/runbooks/`](./docs/runbooks/) deploy, rollback, B2, Razorpay, worker
- [`SECURITY.md`](./SECURITY.md) reporting vulnerabilities · [`AGENTS.md`](./AGENTS.md) rules for AI agents

## 📄 License

[ISC](./LICENSE)
