---
last_updated: 2026-12-17
status: stable
---

## Purpose

Private, text-only support and account appeals between marketplace members and eligible platform staff.

## User Flow

Staff can start Team Broadcasting from Admin Users for active or suspended members. The first send upserts an OTHER thread keyed by the recipient member UUID. Ordinary tickets use generated UUIDs and cannot acquire the verified identity by subject. The team thread is excluded from the unresolved request quota. Staff see replies in Support, and members can also use the web Messages inbox. Existing audit, encryption, notifications, read state, deletion and socket events apply.

Members open Support from the app or portal, start a conversation and receive replies in the same thread. A suspended member can appeal from their account notice. Staff open the support inbox, assign or resolve conversations, and can reactivate a member through the normal moderation permissions.

## API Endpoints Touched

`GET /support/threads/team/summary`, `GET|POST /admin/support/threads/team/:memberId/messages`.

`GET|POST /support/threads`, `GET /support/threads/:id`, `GET|POST /support/threads/:id/messages`, `POST /support/threads/:id/read`, and `/admin/support` inbox, reply, assignment, read, resolve and reopen actions.

## DB Models/Tables Touched

`SupportThread`, `SupportMessage`, `Notification`, `AuditLog`, and `OutboxEvent`.

## Plan/Tier Gating Logic

Any eligible marketplace member can open support. Paid plans can include priority support. Staff need `support.manage`. Account reactivation additionally requires `users.moderate`.

## Related File Paths

`components/support/team-chat.tsx`, `lib/api/support.ts`, `components/company/chat/chat-workspace.tsx`, `nestjs-backend/src/modules/support/`.

`nestjs-backend/src/modules/support/`, `components/support/`, `app/(app)/(admin)/admin/support/`, `my-expo-app/app/support/`, and `docs/REALTIME.md`.

## Known Issues / Edge Cases

Threads are scoped to the requesting member. Suspended users can access support. Blocked users cannot sign in. The API applies per-member conversation and message limits and accepts retries with the same client message ID.
