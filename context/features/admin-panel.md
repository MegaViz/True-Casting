---
last_updated: 2026-12-20
status: stable
---
## Purpose
Back-office for staff and the founders' view of the platform: leadership alerts, insights (engagement, retention, funnels, marketplace, revenue, adoption, operations), system health, errors, audit and events, app controls, dashboard and analytics, user management and moderation, verification review, listing approval, reports, payments, pricing/catalog configuration, staff team and custom roles, audit log, and a JSON view of background queues.

## User Flow

Users with `users.read` and `support.manage` can open the right-side message drawer from the talent, company or suspended table and the member overview. Staff share one private thread per member. Opening an empty drawer sends nothing. Member details group profile data under Overview with shortcuts to records.
- Staff sign in at `/auth/staff` (email + password + TOTP), served on `admin.<domain>` in production (`src/proxy.ts` maps `/x` → `/admin/x`; locally `ADMIN_ON_MAIN_HOST=true`, or on `*.vercel.app` when `NEXT_PUBLIC_ADMIN_URL` is unset and `ADMIN_ON_MAIN_HOST` is not `"false"`). Sessions are short (10-min access, 12-h refresh, 30-min idle sign-out via `useIdleTimeout`).
- The UI asks `GET /admin/me/permissions` and renders only the sections the staff role holds: dashboard, verifications, listings, reports, users, payments, pricing, analytics, team, settings (account page).
- **Roles:** `Admin` (Super Admin) has every permission. `Support` is the Trust & Safety Moderator preset. Admins create **custom staff roles** (`StaffRole.sections[]`) and invite staff by email (`/admin/team/invites`, accept at `/auth/staff/accept`, MFA setup on first login). `team.manage` is never delegated through a role.
- Day-to-day: review verifications ([verification-and-kyc](verification-and-kyc.md)), approve/reject/remove listings ([listings](listings.md)), work the reports queue and act on users ([safety-and-moderation](safety-and-moderation.md)), view orders/payments/credit ledger and refund/adjust ([credits-and-billing](credits-and-billing.md)), edit pricing/catalog/banners ([catalog-and-config](catalog-and-config.md)).
- Every mutation writes `audit_logs` (actor, role, before/after, reason, IP, UA, request id); Admin can read `/admin/audit-logs`.

## API Endpoints Touched

`GET /support/threads/team/summary`, `GET|POST /admin/support/threads/team/:memberId/messages`.
`GET /admin/insights/:view`, `GET /admin/system/health|errors|events`, `POST /admin/system/errors/:fingerprint/resolve`, `GET /admin/users/:id/activity`, `GET /admin/listings/:id/performance`, `GET /admin/me/permissions|dashboard|analytics|users|users/:id|team|roles|audit-logs|queues|queues/:queue/failed`, `POST /admin/users/:id/{warn,suspend,block,reactivate,revoke-sessions}`, `POST|DELETE /admin/team/invites[/:id]`, `POST|PUT|DELETE /admin/roles[/:id]`, `PATCH /admin/team/:id`, `POST /admin/team/:id/deactivate`, `POST /admin/queues/:queue/jobs/:jobId/retry`, `GET /admin/media/:id/view`, plus the admin routes owned by other features (see [api-routes.md](../api-routes.md)).

## DB Models/Tables Touched
`Member` (role, `staffRoleId`), `StaffRole`, `AdminInvite`, `AuditLog`, `DailyMetric`, `MemberActivityDay`, `ErrorEvent`, `OutboxEvent` (read), and every table the individual review screens touch.

## Plan/Tier Gating Logic (if applicable)
Permission-based, not plan-based: `common/auth/permissions.ts` maps sections to permissions (`dashboard.read`, `verifications.review`, `documents.view`, `listings.moderate`, `reports.resolve`, `reports.context.read`, `offensive_terms.manage`, `users.read`, `users.moderate`, `payments.manage`, `pricing.manage`, `analytics.read`, `team.manage`). Controller class has `@Roles("Admin","Support")`; Admin-only routes add `@Roles("Admin")`. The API is authoritative; the web nav only mirrors it.

## Related File Paths

`src/components/common/support/team-chat.tsx`, `src/services/support.ts`, `src/components/common/chat/chat-workspace.tsx`, `nestjs-backend/src/modules/support/`.
- API: `nestjs-backend/src/modules/admin/` (`admin.controller.ts`, `admin.service.ts`, `insights.{controller,service,rules}.ts`, `system.service.ts`), `src/core/observability/telemetry.service.ts`, `src/common/auth/permissions.ts`, `src/core/audit/audit.writer.ts`, `src/modules/auth/staff-invites/`, `src/modules/platform/platform.processor.ts` (metrics rollup), `src/scripts/seed-admin.ts`.
- Web: `src/app/(app)/(admin)/admin/**` (`layout.tsx` + pages for account, analytics, app-config, audit, banners, catalog, listings, offensive-terms, payments, pricing, reports, support, system, team, users, verifications), `src/components/admin/` (`admin-ui.tsx`, `insight-views.tsx`, `insight-parts.tsx`, `alert-list.tsx`, `member-activity.tsx`, `admin-context.tsx`, `admin-header-tools.tsx`, `bar-chart.tsx`, `labels-fields.tsx`, `priority-pill.tsx`, `staff-settings.tsx`, `system/*`), `src/components/ui/{data-table,table-pagination}.tsx`, `src/lib/api/{admin,platform,hooks}.ts`, `src/app/(app)/(admin)/admin/utils/permissions.ts`, `src/app/(app)/(admin)/admin/hooks/use-idle-timeout.ts`, `src/proxy.ts`, `src/lib/auth/routes.ts`.
- Tests: `nestjs-backend/test/admin-platform.e2e.test.ts`, `test/admin-insights.e2e.test.ts`, `src/modules/admin/insights.test.ts`,
  `src/core/observability/telemetry.test.ts`, `src/app/(app)/(admin)/admin/utils/permissions.test.ts`.

## Known Issues / Edge Cases

- The open JOB filter includes `OUTBOX_PARKED` incidents with the event ID and type. Resolving an incident acknowledges it. The outbox row stays parked and its payload stays private.
- Gap list and definitions of every figure: `docs/ADMIN_PANEL_AUDIT.md`.
- Two-factor controls: the team page shows each person's method and lock, "Reset two-factor" (reason required, never your own, Super Admin only) and the "Require two-factor for Super Admins" switch (`PUT /admin/security-policy`; shown on and disabled when `STAFF_MFA_REQUIRED` forces it). The user detail page shows a member's method and lets a Super Admin reset it. Audit has a "Sign-in and security" tab over `/admin/auth-events` (180 days, CSV export). Settings uses `src/components/common/security-settings.tsx`; staff contact changes go through `useReauth`.
- Activity is measured from the first day `member_activity_days` was written; earlier usage is never estimated and unmeasurable retention cells are null, not 0.
- The Prisma pg adapter sends and reads dates as UTC wall time, so the database session must run in UTC. `system/health` raises a critical alert otherwise. Compare `Member."createdAt"` (timestamp without zone) with `${date}::timestamp`.
- Error messages are scrubbed (`scrubMessage`) before storage; never store raw messages or event payloads for the panel.
- System health, audit and events, app controls, banners and catalog are Super Admin only; offensive terms follows the Reports section.
- The banner editor stores five placements; only `COLLAB_FEED` and `CASTING_FEED` are rendered (mobile).
- System health (`/admin/system`) is an operational command deck with URL-synced tabs (`?tab=overview|errors|queues`). `Overview` presents an operational verdict & active incident triage strip (`alerts` with direct recovery/tab links), a two-zone subsystem matrix (Core infrastructure: Database + UTC check, Redis Cache/Queue, File storage B2; Async pipeline: Worker heartbeat, Notifications/outbox lag, Media uploads), 24h deliveries grouped by channel + cost, active providers & feature flags summary (linking to `/admin/app-config`), and a filterable scheduled jobs ledger. `Server errors` (`/admin/system/errors`) supports open/resolved/source filters, cursor pagination, expandable details, and error resolution (`POST /admin/system/errors/:fingerprint/resolve`). `Background queues` (`/admin/queues`, gated by `queues.read` / `queues.manage`) shows BullMQ queue counts, failed jobs inspection, and individual job retry. `services.storage` comes from a 3 s HEAD on a recent stored file.
- `Manager` role exists in the enum but is unused in v1.
- Latest migration `staff_roles_drop_team_section` removed the `team` section from custom roles; team management is Admin-only.
- Staff cannot modify their own account via moderation endpoints (`CANNOT_MODIFY_SELF`); Support cannot act on other staff.
- Admin host serves noindex pages with a stricter CSP; never expose admin routes on the main host in production.

## Figma gap implementation

The dashboard and analytics use live SQL aggregations across source tables (`signups`, `listings_*`, `applications`, `revenue_paise`, etc.) so 30-day charts and Analytics reflect live state even before background rollups run; `urgent()` bounds `verificationsDueSoon` to the `[20h, 24h)` window so overdue `slaBreaches` (>24h) are not double-counted. `AdminService.roles()` auto-seeds the default staff roles if missing, and Radix select/popover styling keeps portal dropdowns aligned without `position: fixed` overrides. `DataTable` uses responsive `table-layout: auto` and uppercase sortable headers without clipping or column overlap. Reports, verification, users, billing, and support honor staff section permissions. User records show company memberships with the current seat status. Staff use TOTP and password to change their work email.

## Admin UI conventions (2026-11-30)

- **Right-aligned actions & dirty-gated editing:** Action buttons (`Cancel` + `Save changes`, row actions, toolbar reset/export buttons, dialog footers) align on the right. Configuration and editable forms (`app-config`, `pricing` settings & revenue target, `team` role editor & invite form, `account` profile/password/contact, `payments` credit adjustment, `catalog` disclosures/benchmarks, `offensive-terms` add/bulk import) use `DirtyActionBar` (`src/app/(app)/(admin)/admin/components/admin-ui.tsx`) so `Cancel` and `Save changes` appear on the right only when unsaved edits exist.
- **Aligned toolbars & pagination:** `AdminToolbar` keeps search/filter controls on a single row (`Input.wrapperClassName` prevents `w-full` stretching). All admin data tables and large reference lists (`verifications`, `listings`, `reports`, `users`, `payments`, `support`, `audit`, `system` errors/jobs, `team`, `catalog`, `offensive-terms`, `banners`, `member-activity`, `FigureTable`) use `TablePagination` (`10 / 25 / 50 / 100` rows-per-page selector + Prev/Next) backed by `useCursorPagination` (`src/lib/api/hooks.ts`) or `DataTable` `paginate`.
- **Realtime & polling:** Verification, report, and admin dashboard lists invalidate on `admin.queue` socket events (no short-interval polling), while `/admin/system/{health,errors}` and `/admin/queues` keep a 5-minute fallback interval.
