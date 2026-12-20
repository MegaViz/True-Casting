# Web app (Phase 2)

Next.js 16 app with three surfaces, all talking to `nestjs-backend/` through the same-origin BFF.

| Surface | Routes | Who |
| --- | --- | --- |
| Landing | `src/app/(landing)/*`, `/l/[slug]` share pages, `/.well-known/*` app links | public |
| Company portal | `src/app/(app)/(company)/company/*` | `accountType=COMPANY` members |
| Member area (talent) | `src/app/(app)/(talent)/member/*` | `accountType=TALENT` members: same accounts and features as the mobile app (home feeds, apply, applications, chat, notifications, profile setup and edit, settings) |
| Admin panel | `src/app/(app)/(admin)/admin/*` (served on `admin.<domain>` by `src/proxy.ts`) | `Admin` (Super Admin), `Support` (moderator) |
| Auth | `/auth/sign-in` (phone OTP or email for talent and companies; new numbers choose a role),  `/auth/staff` (password + TOTP), `/auth/staff/mfa-setup`, `/auth/staff/accept` | |

## Data flow

```
browser ──/api/auth/*, /api/v1/*──▶ BFF route handlers ──▶ BACKEND_URL/api/...
browser ──Socket.io /chat─────────▶ NEXT_PUBLIC_API_WS_URL (realtime only)
browser ──presigned PUT───────────▶ B2 (uploads only)
```

- **BFF** (`src/lib/server/backend-proxy.ts`, `src/lib/server/bff-security.ts`): rejects cookie-bearing mutations
  whose `Origin` is not one of the site's origins (`403 CSRF_ORIGIN_BLOCKED`), never invents an
  Origin, signs the client IP (`X-TC-Client-IP`, `X-TC-Ts`, `X-TC-Sig` with `BFF_SHARED_SECRET`), adds
  `X-Client: web`, times out after 20 s and passes API error bodies through (codes reach the UI).
- **Session** (`src/lib/bff-api-client.ts`, `src/lib/auth-context.tsx`): the access token lives in memory only;
  the HttpOnly refresh cookie is rotated through `/api/auth/refresh` under a Web Lock, and the fresh token
  is broadcast to other tabs (the API revokes a family on refresh-token replay).
- **API client** (`src/lib/api/client.ts`): typed `api` / `authApi`, retry once after refresh on 401,
  `Idempotency-Key` for flagged mutations, `Accept-Language`, `X-Request-Id`. Errors are `ApiError`
  with `code`; UI copy comes from `src/lib/api/errors.ts` (switch on codes, never on messages).
- **Types** (`src/lib/api/types.ts`): written from the backend DTO builders because the OpenAPI document
  only declares request schemas. Update them with the DTOs.
- **Query layer**: one hook module per domain in `src/lib/api/*.ts`, keys in `src/lib/api/keys.ts`, cursor lists
  via `useCursorList`.
- **Realtime** (`src/lib/realtime/socket.ts`, `src/providers/realtime-provider.tsx`): one socket per tab,
  events patch or invalidate the query cache; chat rejoins and fetches `after=<lastId>` on reconnect.
- **Uploads** (`src/lib/upload/uploader.ts`, `src/components/ui/file-upload.tsx`): policy check from
  `/public/app-config`, single PUT ≤ 8 MB, otherwise multipart (3 parallel parts, 3 retries, URL refresh),
  `complete`, then wait for `READY`. The storage bucket's CORS must allow `PUT` from the site origins and
  expose the `ETag` header.

## Access control

Layouts guard by account type and role (`src/app/(app)/(company)/company/layout.tsx`, `src/app/(app)/(talent)/member/layout.tsx`,
`src/app/(app)/(admin)/admin/layout.tsx`). Admin navigation and pages use `GET /admin/me/permissions`
(`src/app/(app)/(admin)/admin/components/admin-context.tsx`, section-based staff roles managed on Admin Team); the API enforces the same rules. Staff are signed out after 30 minutes idle (`useIdleTimeout`).

## Configuration

See `.env.example`. Production needs `BACKEND_URL`, `BFF_SHARED_SECRET` (same as the API),
`NEXT_PUBLIC_FRONTEND_URL`, `NEXT_PUBLIC_ADMIN_URL`, `NEXT_PUBLIC_API_WS_URL`, `NEXT_PUBLIC_MEDIA_URL`
and `NEXT_PUBLIC_UPLOAD_ORIGINS`. The API's `CORS_ALLOWED_ORIGINS` must include the main and admin
origins (the BFF forwards the browser Origin, and sockets connect cross-origin).

## Not done yet

- Telugu/Hindi landing routes and portal dictionaries: the portal language setting changes the API
  locale (notifications, emails); UI strings are English until translations are supplied.
- Sitemap entries for live listings (the API has no public listing index).
- Current-subscription view (the API has no read endpoint; cancel is available).
- Generated OpenAPI types and Playwright/MSW suites from the testing plan.
