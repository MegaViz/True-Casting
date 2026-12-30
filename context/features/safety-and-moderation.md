---
last_updated: 2026-12-30
status: stable
---
## Purpose
Keep the marketplace safe: member reports, blocking, staff review queue with assignment and resolution, offensive-term auto-flagging in chat, and account actions (warn, timed suspend, block, reactivate) with an audit trail.

## User Flow
- **Report:** any member reports a member, listing, chat message or thread (`POST /reports`) with a reason (SPAM, HARASSMENT, ABUSIVE_LANGUAGE, FAKE_PROFILE, SCAM, NUDITY_SEXUAL, MINOR_SAFETY, CONTACT_SHARING, PAYMENT_DISPUTE, OTHER) and details; they can view their own (`/reports/mine`). The chat moderation job also files `AUTO_FLAG` reports.
- **Block:** `POST /blocks` hides each side from the other in feeds, search and applicant lists and prevents new applications and messages either way (enforced by the modules that call `isBlockedEitherWay`). `GET /blocks`, `DELETE /blocks/:memberId`.
- **Staff queue:** reports ordered by priority then age; `GET /admin/reports` returns open counts per tab (`counts.autoFlag`, `counts.user`), and the admin Reports page shows tab counts and opens on User reports when Auto-flagged chats is empty and user reports are waiting. `GET /admin/reports/:id` includes `reporter` (`id`, `name`, `accountType`), `report.reporterMemberId`, `report.targetMemberId`, and current `member.name` (profile/company name). Staff assign (`/assign`), start (`/start`, IN_REVIEW) and resolve (`/resolve`) with a resolution (DISMISSED, WARNED, SUSPENDED, BLOCKED, LISTING_REMOVED, MESSAGE_REMOVED) and note. Resolution applies the action, records a `ModerationAction`, notifies the reporter (`report.resolved`).
- **Direct user actions** from the admin Users page: warn, suspend (optionally timed; `suspensions.lift` auto-lifts), block, reactivate, revoke sessions; each notifies the member and writes `audit_logs`.
- **Offensive terms:** staff manage terms per language (en, te, hi, transliterated) with match type and severity.

## API Endpoints Touched
`POST /reports`, `GET /reports/mine`, `POST|GET /blocks`, `DELETE /blocks/:memberId`; admin: `GET /admin/reports[/:id]`, `POST /admin/reports/:id/{assign,start,resolve}`, `POST /admin/users/:id/{warn,suspend,block,reactivate,revoke-sessions}`, `GET|POST|DELETE /admin/offensive-terms`.

## DB Models/Tables Touched
`Report`, `Block`, `ModerationAction`, `OffensiveTerm`, `ChatMessage.moderation`, `Member` (`status`, `suspendedUntil`, status reason), `AuditLog`, `Notification`.

## Plan/Tier Gating Logic (if applicable)
Reporting/blocking is free for every signed-in member (also allowed while suspended where marked). Staff actions need section permissions: `reports.resolve`, `reports.context.read`, `offensive_terms.manage`, `users.moderate`; `Support` (Trust & Safety) can moderate, `Admin` can do everything.

## Related File Paths
- API: `nestjs-backend/src/modules/safety/` (`safety.controller.ts`, `safety.service.ts`, `member-moderation.service.ts`, `dto/`), `src/modules/blocks/`, `src/modules/reports/`, `src/modules/chat/{offensive-terms.admin,chat.processor}.ts`, `src/core/text/offensive-matcher.ts`, `src/modules/admin/admin.controller.ts`.
- Web: `components/shared/report-dialog.tsx`, `app/(app)/(admin)/admin/{reports,users}/**`, `lib/api/safety.ts`, `lib/moderation/terms.ts`.
- Mobile: `my-expo-app/src/components/safety/`, `app/settings/blocked.tsx`.
- Tests: `nestjs-backend/test/admin-platform.e2e.test.ts`, `test/chat-billing.e2e.test.ts`.

## Known Issues / Edge Cases
- Resolution actions must stay consistent with member status transitions (`SUSPENDED`/`BLOCKED` revoke sessions and emit `session.revoked` to live sockets).
- A report row is never deleted; resolution is recorded, not erased.
- Staff cannot act on their own account (`CANNOT_MODIFY_SELF`); `Support` cannot act on staff accounts (only `Admin` can; team changes use the team endpoints).
- Nudity/minor-safety content review is manual; no automated image moderation exists.

## Figma gap implementation

Company-targeted reports route to the owner. Blocking a talent or active company member affects the whole workspace.

## Support and appeals

Private, text-only support threads and account appeals between marketplace members and eligible platform staff (`docs/REALTIME.md`).
- **Flow:** Staff with `users.read` + `support.manage` can start Team Broadcasting from Admin Users for active or suspended members (one `OTHER` thread keyed by recipient member UUID; excluded from the unresolved ticket quota). Ordinary tickets use generated UUIDs. Suspended members can appeal from their account notice; blocked users cannot sign in. Staff assign, resolve, reopen, or reactivate (`users.moderate`).
- **API:** `GET /support/threads/team/summary`, `GET|POST /admin/support/threads/team/:memberId/messages`, `GET|POST /support/threads`, `GET /support/threads/:id`, `GET|POST /support/threads/:id/messages`, `POST /support/threads/:id/read`, and `/admin/support` actions.
- **Models:** `SupportThread`, `SupportMessage`, `Notification`, `AuditLog`, `OutboxEvent`.
- **Limits & paths:** Per-member conversation/message limits with client message ID idempotency. Paths: `nestjs-backend/src/modules/support/`, `src/components/common/support/`, `src/services/support.ts`, `src/app/(app)/(admin)/admin/support/`, `my-expo-app/src/app/support/`.
