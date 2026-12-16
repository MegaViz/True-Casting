# 0008 End-to-end encrypted company ↔ talent chat (MLS)

Status: Accepted, shipped behind the `e2eeChat` flag (off) — 29 Nov 2026

## Context
Company ↔ talent chat text was server-readable (masked plaintext plus server-key originals). The
owner asked for end-to-end encryption with a standard, vetted protocol and no custom cryptography.
Support conversations and appeals stay server-readable. See
`docs/plans/PHASE_REALTIME_EMAIL_E2EE_PLAN.md` §6 for the full analysis.

## Decision
- **Protocol**: MLS (RFC 9420). Each device is a group member; the server is the Delivery Service.
- **Library**: `ts-mls` 1.6.4 (MIT, pure TypeScript) on web and mobile. No WebAssembly, so the
  production CSP is unchanged; no native module, so no Expo plugin.
- **Ciphersuite**: `MLS_128_MLKEM512_CHACHA20POLY1305_SHA256_Ed25519` (id 78). The X25519 suites go
  through `@hpke/core`'s WebCrypto KEM, which Hermes lacks; ML-KEM + ChaCha20 run in pure JS (and
  are post-quantum for key exchange). Every device of a group must use the same suite.
- **Crypto providers**: web uses ts-mls's default (WebCrypto) provider; mobile uses
  `nobleCryptoProvider` plus `src/e2ee/subtle-shim.ts`, which implements only the `crypto.subtle`
  calls still made (HMAC, HKDF, SHA-2, Ed25519) with audited `@noble/*` primitives and throws for
  anything else. Randomness comes from `expo-crypto`.
- **Engine**: `lib/e2ee/engine.ts` (copied to `my-expo-app/src/e2ee/engine.ts`): device identity,
  key-package pool (30, refill below 10), group start, reconcile (add/remove devices), inbox sync,
  encrypt/decrypt with a per-message plaintext cache, bucket padding (256/1024/4096/8192 bytes),
  and passphrase backup. `lib/e2ee/engine.selftest.mts` (`npm run test:e2ee`) runs the whole
  protocol against an in-memory twin of the server in three modes: WebCrypto, noble, and noble
  without `crypto.subtle` (Hermes), with web and mobile devices in one group.
- **Server** (`nestjs-backend/src/modules/e2ee/`): device registry bound to the registering session
  family (sign-out or revocation drops the device), one-time key packages (`FOR UPDATE SKIP LOCKED`
  claims), exactly one commit per epoch (row lock, first writer wins, `E2EE_EPOCH_CONFLICT`
  otherwise), per-device handshake inbox with ack, encrypted backups, decrypt-failure telemetry
  (coded reasons and counts only), daily cleanup job.

## Product decisions applied (plan §13)
| Question | Decision |
| --- | --- |
| Q-X1 masking | (c) a thread becomes encrypted only after contacts are revealed (talent selected); before that, masked server-readable chat as today |
| Q-X2 backup | (b) member-held passphrase; PBKDF2-SHA256 (210k) + AES-GCM on the device; server stores the sealed blob |
| Q-X3 | agreed terms, system messages and post links stay server-readable |
| Q-X4 reports | the reporter's device submits the decrypted messages (`evidence`, field-encrypted at rest, labelled reporter-supplied for staff); no franking |
| Q-X5 | new teammates read only messages sent after they join |
| Q-X6 | generic notification "New message from {name}" (`chat.message_encrypted`) |
| Q-X7 | persistent web device: IndexedDB values encrypted with a non-extractable AES-GCM key; explicit sign-out wipes it |
| Q-X8 | server export is metadata only for encrypted rows; full text lives on the device |
| Q-X9 | no safety-number verification in the first release |
| Q-X10 | MIT/Apache only (ts-mls MIT, noble MIT, hpke MIT) |
| Q-X12 | padding to fixed buckets |
| Q-X13 | no attachments in this release |
| Q-X14 | legacy plaintext kept under the existing retention runbook |

## Consequences
- One-way: encrypted messages can never become server-readable. Rollback = switch the flag off;
  new threads stay plaintext, clients keep the code that reads existing encrypted messages.
- The server can no longer mask, scan or auto-flag text in encrypted threads; moderation relies on
  reports. Notification previews are generic.
- Web E2EE is weaker than mobile: the server ships the web JavaScript.
- A device that loses group state drops the group and is re-added by peers only after it
  re-registers under a new device id (reinstall or sign-in on a fresh profile).

## Before switching the flag on (owner gates, not code)
1. Legal review (Q-X15/Q-X17: minors, intermediary rules, law-enforcement requests) and the
   explicit moderation trade-off sign-off (Q-X16).
2. External security review of the implementation (Q-X11); ts-mls itself is unaudited.
3. Device QA on a low-end Android dev build (Hermes timings) and iOS; raise
   `min_version_android` / `min_version_ios` to the first build containing this code.
4. Staged enablement: internal accounts → a share of new threads → all new threads.
