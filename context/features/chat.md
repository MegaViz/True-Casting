---
last_updated: 2026-12-20
status: stable
---
## Purpose
Text-only, real-time chat between a company and a talent, opened by a paid unlock. Contact details are masked until the talent is selected; agreed terms are recorded as a card; unreplied unlocks refund automatically.

## User Flow

Talent and company web inboxes pin the private Team Broadcasting thread above listing chats after staff send the first message. The verified blue badge comes only from the authenticated team summary. Search, unread counts and the `/home/chat/team` and `/company/chat/team` views include this thread. Replies use support messaging, without unlocks, listing terms or credit charges.
1. Company (verified) unlocks chat from an applicant/talent card (`POST /chat/unlock` with listing + talent): debits `unlockCost` credits (default 1) once per (company, talent, listing); repeating returns the existing thread free. Idempotent and race-safe.
2. Only the company can send first. The talent can reply only after the company's first message (`CHAT_NOT_STARTED`). The talent's first reply cancels the pending refund.
3. Messages go through socket `message.send` or REST `POST /chat/threads/:id/messages` (same rules, `clientMsgId` for idempotent retries, per-member `chatSend` rate limit). Bodies are masked (emails, links, handles, phone numbers incl. Telugu/Devanagari digits and spelled-out numbers) unless contacts are revealed; the original is encrypted at rest for moderation; `chat.moderation` job scans against offensive terms and may flag/report.
4. Company proposes agreed terms (amount, deliverables, dates, notes; versioned); talent confirms (`POST /agreed-terms/:id/confirm`). Rendered as an `AGREED_TERMS` message.
5. After the talent is SELECTED the thread reveals contacts (`chat.reveal`), and the talent may post a social link (`/post-link`, allowed social-post URLs only).
6. If the talent has not replied within `refundWindowHours` (default 72) the `refund.check` / `refund.sweep` jobs refund the credit (`NO_REPLY_REFUND`, `refundStatus=REFUNDED`).
7. Either side can report or block from the thread ([safety-and-moderation](safety-and-moderation.md)); blocked members cannot message each other (`MEMBER_BLOCKED`).

## API Endpoints Touched

`GET /support/threads/team/summary`, `GET|POST /admin/support/threads/team/:memberId/messages`.
`POST /chat/unlock`, `GET /chat/threads`, `GET /chat/threads/:id`, `GET|POST /chat/threads/:id/messages`, `POST /chat/threads/:id/read`, `GET|POST /chat/threads/:id/agreed-terms`, `POST /agreed-terms/:id/confirm`, `POST /chat/threads/:id/post-link`; admin `GET|POST|DELETE /admin/offensive-terms`; Socket.io `/chat`: `thread.join|leave`, `message.send`, `typing`, `read` ↔ `message.new|updated`, `thread.updated`, `typing`, `unread.count` (see `docs/REALTIME.md`).

## DB Models/Tables Touched
`ChatThread`, `ChatMessage`, `ChatReadState`, `AgreedTerms`, `OffensiveTerm`, `Wallet`, `CreditLedger` (UNLOCK, NO_REPLY_REFUND), `Application`, `Report` (auto-flag), `Block`, `Notification`, `OutboxEvent`.

## Plan/Tier Gating Logic (if applicable)
Unlock cost and refund window come from `pricing_settings` (`unlock_cost`, `refund_window_hours`). Unlock requires COMPANY account, `COMPANY_NOT_VERIFIED` check, live listing (`LISTING_NOT_LIVE`) and sufficient credits. Plan perks may add credits ([credits-and-billing](credits-and-billing.md)). Talent chat is free.

## Related File Paths

`src/components/common/support/team-chat.tsx`, `src/services/support.ts`, `src/components/common/chat/chat-workspace.tsx`, `nestjs-backend/src/modules/support/`.
- API: `nestjs-backend/src/modules/chat/` (`chat.service.ts`, `chat.controller.ts`, `chat.gateway.ts`, `chat.processor.ts`, `offensive-terms.admin.ts`, `dto/`), `src/core/text/contact-masker.ts`, `src/core/realtime/`, `src/core/crypto/field-encryption.ts`.
- Web: `src/components/company/chat/` (`chat-workspace.tsx`, conversation, agreed-terms panel), `src/components/common/chat/unlock-chat-dialog.tsx`, `src/app/(app)/(company)/company/chat/**`, `src/app/(app)/(talent)/member/chat/**`, `src/services/chat.ts`, `src/lib/realtime/socket.ts`, `src/providers/realtime-provider.tsx`.
- Mobile: `my-expo-app/app/chat/[threadId].tsx`, `src/app/(talent)/chats.tsx`, `src/app/company/(tabs)/chats.tsx`, `src/features/chat/`, `src/features/company/UnlockChat.tsx`, `src/realtime/socket.ts`, `src/api/chat.ts`.
- Tests: `nestjs-backend/test/chat-billing.e2e.test.ts`, `test/realtime.e2e.test.ts`, `src/core/core-utils.test.ts`.

## Known Issues / Edge Cases

- Socket acknowledgements keep stable error codes and localize Hindi and Telugu catalogue text using member locale.
- Message ids are bigint; they are serialized as strings over the wire (see `toWire`).
- Reconnect: refetch `GET /chat/threads/:id/messages?after=<lastId>` and `GET /notifications/unread-count`.
- Masking is deliberately aggressive (prices and dates are preserved); tune in `contact-masker.ts` with tests.
- Offensive-term matching covers en/te/hi and transliterated terms; the list is admin-managed.
- Offline notifications use in-app delivery and available channels subject to preferences. Configured push goes through FCM or APNs.

## Figma gap implementation

Conversation access follows the active company workspace. `companyMemberId` remains the unlock actor. Read states and offline notices are per member. Applicant and direct outreach prices are configurable and quoted before the debit. Blocks apply across active teammates. Removing a teammate revokes sessions and keeps the company's threads.

## Receipts, presence and end-to-end encryption (2026-11-29)

- **Receipts** (flag `chatReceipts`): `chat_read_state.last_delivered_message_id` (monotonic) next to the read pointer. Clients emit socket `delivered` (coalesced 1/s per thread, also after an `?after=` resync) and the server emits `receipt.updated` with side-level pointers: the talent sees "read by the company" when any teammate read; per-teammate state never leaves the server. Thread DTOs carry `peerReceipt`. Talents can hide read receipts and "online" (`PATCH /me { chatActivityVisible }`, column `Member.chat_activity_visible`, null = default, off for minors); delivered ticks still show.
- **Presence** (flag `chatPresence`): "online" means the other side has the conversation open (`presence:v2:thread:{id}`); `presence.query` / `presence.updated`; no last-seen.
- **Block/close**: the thread room is cleared at once (`RealtimeService.clearRoom`).
- **Offline notifications**: suppressed only while the recipient has a live mobile socket.
- **E2EE** (flag `e2eeChat`, default off; [ADR 0008](../../docs/adr/0008-chat-e2ee.md)): once contacts are revealed and every participant has a device, a client creates the MLS group (`POST /e2ee/threads/:id/commits` at epoch 0) and the thread becomes `encryption = MLS` for good. TEXT messages then carry `ciphertext`/`epoch`/`senderDeviceId`; `body_masked` and `last_message_preview` stay empty; masking, offensive-term scan and contact auto-flag do not run; offline notifications are generic (`chat.message_encrypted`); reports carry reporter-submitted plaintext (`Report.evidence_enc`); export is metadata only. Agreed terms, system messages and post links stay server-readable. Clients: `src/lib/e2ee/` (web), `my-expo-app/src/e2ee/` (mobile); backup UI in web account settings and mobile `src/app/settings/chat-backup.tsx`.
- Tests: `test/realtime.e2e.test.ts` (receipts, privacy, presence, room cleanup, handshake codes), `test/e2ee-email.e2e.test.ts`, `npm run test:e2ee` (web root, three crypto modes).
- **Performance (2026-12-05):** `chat.service.ts` batches `photosByIds` into `Promise.all` inside `threadDtos` and executes `markRead` as a single `INSERT ... ON CONFLICT DO UPDATE ... RETURNING unread_count`; web `realtime-provider.tsx` + `src/services/chat.ts` patch cached threads on `message.new`/`thread.updated`/`unread.count` with a 1 s debounced fallback; web and mobile `useMarkRead` update cached `unread` optimistically.
