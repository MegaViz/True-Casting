# Realtime (Socket.io)

Chat, notifications, unread counts, receipts, presence, media status and E2EE handshakes are pushed
over one Socket.io namespace, `/chat`, on the API origin (`path: /socket.io`). Every API instance
uses the Redis adapter, and the worker publishes through the Redis emitter, so any process can
reach any socket. The namespace name stays `/chat` (installed mobile builds depend on it).

The REST endpoints remain the source of truth: on reconnect, rejoin open threads, fetch
`GET /chat/threads/{id}/messages?after=<lastMessageId>` and `GET /notifications/unread-count`, and
send one `delivered` per thread for what arrived.

## Connecting

```ts
import { io } from "socket.io-client";
const socket = io(`${API}/chat`, {
  transports: ["websocket"],
  // Same JWT as the REST Authorization header; e2eeDeviceId only when E2EE is on.
  auth: (cb) => cb({ token: accessToken, e2eeDeviceId }),
});
socket.on("connect_error", (err) => {
  const code = err.data?.code ?? err.message;
  // AUTH_REQUIRED / SESSION_INVALID: refresh the access token, then socket.connect()
  // TOO_MANY_CONNECTIONS: back off (30 s), then socket.connect()
  // ACCOUNT_BLOCKED: stay disconnected
});
```

A rejected handshake is final for socket.io (no automatic retry): clients reconnect by hand after
handling the code.

| `connect_error` code (`err.message` and `err.data.code`) | Meaning |
| --- | --- |
| `AUTH_REQUIRED` | no token in `auth.token` |
| `SESSION_INVALID` | bad or expired token, revoked session, stale session version |
| `ACCOUNT_BLOCKED` | the member is blocked or deleted |
| `TOO_MANY_CONNECTIONS` | the member already holds 10 live sockets (all instances) |

- The handshake validates the token exactly like the REST guard (signature, session snapshot,
  The socket joins `member:{id}`; company members also join `company:{companyId}`; staff with `support.manage` and completed 2FA join `staff:support`; staff with `verifications.review` or `reports.resolve` join `staff:queues`; a registered, unrevoked E2EE device also joins `device:{id}`.
- Sessions are re-validated every 15 minutes. Sign-out, suspension, block, password reset or an
  admin revocation emits `session.revoked` and disconnects the socket immediately.
- **Presence v2**: every socket keeps an entry in `presence:v2:{memberId}` (and, while a thread is
  open, in `presence:v2:thread:{threadId}`) refreshed every 25 s with a 60 s expiry, so a crashed
  process stops counting within a minute. A chat message creates an offline notification (in-app +
  push) unless the recipient has a **mobile** socket (an open web tab does not stop the push).

## Client → server (all acknowledge)

Acks are `{ ok: true, ... }` or `{ ok: false, error: { code, message } }` with the codes in
[`ERRORS.md`](ERRORS.md). Every event re-checks authorization on the server; room membership alone
is never trusted for writes.

| Event | Payload | Ack |
| --- | --- | --- |
| `thread.join` | `{ threadId }` | `{ ok, threadId }`; participants only; 60 joins per minute per member (`RATE_LIMITED`) |
| `thread.leave` | `{ threadId }` | `{ ok, threadId }` |
| `message.send` | `{ threadId, clientMsgId (uuid), text }`, or in an encrypted thread `{ threadId, clientMsgId, ciphertext, epoch }` | `{ ok, message }`; `clientMsgId` makes retries idempotent |
| `typing` | `{ threadId }` | `{ ok }`; join first; throttled to one per 2 s |
| `read` | `{ threadId, lastReadMessageId }` | `{ ok, threadId, unread }`; also emits `receipt.updated` |
| `delivered` | `{ threadId, lastDeliveredMessageId }` | `{ ok, threadId, advanced }`; monotonic, capped at the thread's last message; clients coalesce to one per thread per second |
| `presence.query` | `{ threadId }` | `{ ok, peers: [{ memberId, online }] }`; join first; the other side only |

Messages go through the same rules as `POST /chat/threads/{id}/messages`: the company sends first,
blocked members cannot message, contact details are masked until revealed (plaintext threads only),
and the per-member `chatSend` rate limit applies. An encrypted thread refuses plaintext
(`E2EE_REQUIRED`) and a stale epoch (`E2EE_EPOCH_CONFLICT`).

## Server → client

| Event | Room | Payload |
| --- | --- | --- |
| `message.new` | thread | the message DTO (masked body or `encrypted` + `ciphertext`, sender, `clientMsgId`, `createdAt`) |
| `message.updated` | thread | `{ id, threadId, ... }` after moderation removes or edits a message |
| `thread.updated` | thread / member | thread state changes (unlock, close, block, contact reveal, agreed terms, refund, encryption); to recipients' member rooms with `lastMessageId` |
| `typing` | thread (not the sender) | `{ threadId, memberId }` |
| `receipt.updated` | thread | `{ threadId, side: "COMPANY" \| "TALENT", lastDeliveredMessageId, lastReadMessageId \| null }`: side-level pointers ("read by the company" when any teammate read); `lastReadMessageId` is null when the talent hides activity |
| `presence.updated` | thread | `{ threadId, memberId, side, online }` when a member opens or leaves the conversation (never for members who hide activity) |
| `unread.count` | member | unread totals (chat and notifications) |
| `notification.new` | member | the notification DTO, rendered in the member's locale |
| `media.status` | member | `{ id, status, ... }` when processing finishes or fails |
| `support.message`, `support.updated` | member + `staff:support` | support DTO / `{ threadId }` |
| `company.activity` | `company:{companyId}` | `{ listingId? }` when applications/listings/unlocks change company feeds or dashboard |
| `admin.queue` | `staff:queues` | `{ queue: "verifications" \| "reports" }` when verification/report queues change |
| `e2ee.handshake` | device | `{ threadId, epoch }`: a welcome or commit waits in `GET /e2ee/inbox` |
| `e2ee.devices.changed` | member | `{ threadId }`: a participant added or removed a device; any group member reconciles |
| `e2ee.keypackages.low` | device | `{ available }`: upload more key packages |
| `session.revoked`, `workspace.changed` | socket | `{}`; the server disconnects right after |

Receipts and presence are behind the `chatReceipts` and `chatPresence` feature flags (default on).
Talents choose whether companies see read receipts and "online" (`PATCH /me { chatActivityVisible }`;
default off for minors). Typing indicators are unchanged.

When a thread is blocked or closed the server removes every socket from `thread:{id}` at once.

## Scaling notes

Company teammates join conversations through the company ID. Each member keeps an independent unread count. A seat or owner-status change emits `workspace.changed` to affected clients and disconnects their sockets. Clients reload `/me` and reconnect with the refreshed workspace permissions. Removing a teammate revokes the session and emits `session.revoked`.

- Nginx must pass `Upgrade`/`Connection` headers for `/socket.io/` and keep `proxy_read_timeout`
  above the ping interval (25 s).
- Use `transports: ["websocket"]` everywhere; long polling across several API instances would need
  sticky sessions.
- The emitter's publishes are guarded: a Redis blip logs instead of crashing the process.
- Load scenario: `nestjs-backend/test/load/flows.js` (`socketFlow`: send → `message.new` latency
  p95 < 500 ms, coalesced `delivered`).
