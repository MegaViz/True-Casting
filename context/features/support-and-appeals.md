---
last_updated: 2026-11-29
status: stable
---

## Purpose

Private, text-only support and account appeals between marketplace members and eligible platform staff.

## User Flow

Members open Support from the app or portal, start a conversation and receive replies in the same thread. A suspended member can appeal from their account notice. Staff open the support inbox, assign or resolve conversations, and can reactivate a member through the normal moderation permissions.

## API Endpoints Touched

`GET|POST /support/threads`, `GET /support/threads/:id`, `GET|POST /support/threads/:id/messages`, `POST /support/threads/:id/read`, and `/admin/support` inbox, reply, assignment, read, resolve and reopen actions.

## DB Models/Tables Touched

`SupportThread`, `SupportMessage`, `Notification`, `AuditLog`, and `OutboxEvent`.

## Plan/Tier Gating Logic

Any eligible marketplace member can open support. Paid plans can include priority support. Staff need `support.manage`. Account reactivation additionally requires `users.moderate`.

## Related File Paths

`nestjs-backend/src/modules/support/`, `components/support/`, `app/(app)/(admin)/admin/support/`, `my-expo-app/app/support/`, and `docs/REALTIME.md`.

## Known Issues / Edge Cases

Threads are scoped to the requesting member. Suspended users can access support. Blocked users cannot sign in. The API applies per-member conversation and message limits and accepts retries with the same client message ID.
