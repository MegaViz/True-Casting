<div align="center">

# 🎬 True Casting Web

**One marketplace for brand collaborations and casting calls: the marketing site, talent and company workspaces, and the admin panel.**

[![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=next.js&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Node.js](https://img.shields.io/badge/Node.js-24-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Biome](https://img.shields.io/badge/Biome-lint_%26_format-60A5FA?logo=biome&logoColor=white)](https://biomejs.dev/)
[![License: ISC](https://img.shields.io/badge/License-ISC-F2A93B)](./LICENSE)

</div>

## 📖 Overview

The Next.js app for True Casting (port `3000`). Talent join and apply for free; verified companies post opportunities and spend credits to unlock chat; staff verify companies and moderate content. Launching in Hyderabad in English, Telugu and Hindi.

The browser never calls the API directly: a same-origin BFF (`/api/auth/*`, `/api/v1/*`) proxies every request to the [**True Casting API**](./nestjs-backend/README.md) and handles cookies, CSRF origin checks and signed client IPs.

| Part | Where |
| --- | --- |
| Web app (this README) | repository root |
| API + worker | [`nestjs-backend/`](./nestjs-backend/README.md) |
| Mobile app (Expo) | [`my-expo-app/`](./my-expo-app/README.md) |

## ✨ Key Features

- 🌐 **Marketing site**: landing, pricing, safety, FAQ and legal pages with OpenGraph images, sitemap and structured data.
- 🔐 **Auth**: email/username + password, phone OTP, Google, 2FA (authenticator or email code), re-authentication and password reset.
- 🎭 **Talent workspace**: profile and onboarding, opportunity feed, applications, chat.
- 🏢 **Company workspace**: listings editor, applicant review, talent search and shortlists, team seats, credits wallet, chat.
- 🛡️ **Admin panel**: verifications, moderation, users, billing, support inbox, insights, audit logs and role-based permissions (served on its own host in production).
- ⚡ **Realtime**: Socket.io for chat, receipts, presence and notifications, with opt-in end-to-end encrypted chat (MLS).

## 🧱 Tech Stack

| Area | Tools |
| --- | --- |
| Framework | Next.js 16 (App Router, React Compiler), React 19 |
| Language | TypeScript 6 (strict), Zod 4, React Hook Form 7 |
| UI | Tailwind CSS 4, Radix UI, Framer Motion, lucide-react |
| Data | TanStack Query 5, Zustand 5, Socket.io client |
| Quality | Biome 2, Jest 30 |
| Hosting | Vercel (`vercel.json`) or Nixpacks (`nixpacks.toml`) |

## ✅ Prerequisites

- Node.js `>=24 <26` and npm `>=9`
- The [API](./nestjs-backend/README.md) running on `http://localhost:5003`

## 📦 Installation

```bash
git clone <repo-url> true-casting
cd true-casting
npm install
cp .env.example .env.local
```

## 🔑 Environment Variables

Copy [`.env.example`](./.env.example) to `.env.local`. `NEXT_PUBLIC_*` values are inlined at build time.

```dotenv
NODE_ENV=development
NEXT_PUBLIC_DEPLOY_ENV=development        # admin environment badge

NEXT_PUBLIC_FRONTEND_URL=http://localhost:3000
FRONTEND_URL=http://localhost:3000
NEXT_PUBLIC_ADMIN_URL=                    # e.g. https://admin.truecasting.in; empty locally
ADMIN_ON_MAIN_HOST=true                   # serve /admin on the main host (local, previews)

BACKEND_URL=http://localhost:5003         # where the BFF proxies /api/auth and /api/v1
BFF_SHARED_SECRET=                        # same value as the API's BFF_SHARED_SECRET
NEXT_PUBLIC_API_WS_URL=ws://localhost:5003

NEXT_PUBLIC_GOOGLE_CLIENT_ID=             # optional, Google sign-in
NEXT_PUBLIC_MEDIA_URL=                    # media CDN origin (CSP)
NEXT_PUBLIC_UPLOAD_ORIGINS=               # storage origin(s) for presigned uploads (CSP)
```

The full list (CSP origins, trusted client-IP header, app-link values) is documented inline in `.env.example`.

## 🚀 Running Locally

```bash
# 1. Start the API (see nestjs-backend/README.md)
# 2. Start the web app
npm run dev
```

Open http://localhost:3000. With `ADMIN_ON_MAIN_HOST=true` the admin panel is at http://localhost:3000/admin.

## 🛠️ Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server on port 3000 |
| `npm run build` / `npm start` | Production build and server |
| `npm run check` | Type check and lint in parallel |
| `npm run type-check` | `tsc --noEmit` |
| `npm run lint` / `npm run format` | Biome lint / format |
| `npm test` | Jest unit tests |
| `npm run test:e2ee` | E2EE engine self-tests (WebCrypto, noble, Hermes providers) |
| `npm run bundle:budget` | Per-route JS budget check (after a build) |
| `npm run sync:project` / `check:project` | Copy or verify `config/project.ts` in the API |

## 🗂️ Project Structure

```text
app/
├─ (landing)/          Marketing pages, OpenGraph images
├─ (app)/
│  ├─ auth/            Sign-in, sign-up, 2FA, reset, staff sign-in
│  ├─ (talent)/        Talent workspace
│  ├─ (company)/       Company workspace
│  └─ (admin)/         Admin panel
└─ api/                BFF proxy (/api/auth, /api/v1) and /api/health
components/            UI by surface: admin, auth, company, talent, landing, layout, ui…
lib/                   API client, auth, realtime, E2EE, validation, utilities
config/                Project and feature configuration
packages/              Shared validation schemas (web + mobile) and design tokens
proxy.ts               Host routing, security headers and CSP
public/                Static assets
```

## 📚 Docs

- [`docs/API.md`](./docs/API.md): HTTP contract · [`docs/ERRORS.md`](./docs/ERRORS.md): error codes · [`docs/REALTIME.md`](./docs/REALTIME.md): socket events
- [`docs/postman/`](./docs/postman/): Postman collection for every API endpoint
- [`SECURITY.md`](./SECURITY.md): reporting vulnerabilities

## 📄 License

[ISC](./LICENSE)
