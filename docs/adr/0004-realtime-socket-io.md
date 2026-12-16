# 0004 Realtime over Socket.io

Status: Accepted (27 Nov 2026)

## Context
Chat, unread counts, notifications and media status must reach web and React Native clients in
real time and work across several API instances.

## Decision
One Socket.io namespace (`/chat`) with the Redis adapter; the worker publishes through the Redis
emitter. The handshake reuses the REST access token and session snapshot; revocations are broadcast
and disconnect sockets immediately. REST stays the source of truth (`after=` resync on reconnect),
and `message.send` is idempotent by `clientMsgId`. Contract: [`../REALTIME.md`](../REALTIME.md).

## Consequences
Clients use the websocket transport only, so no sticky sessions are needed. Global HTTP guards and
interceptors skip non-HTTP contexts; the gateway validates and rate-limits on its own.
