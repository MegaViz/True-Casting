# 0006 Integration adapters for unsigned providers

Status: Accepted (27 Nov 2026)

## Context
SMS, push, WhatsApp, payments, KYC, social verification and captcha providers are not contracted
yet, but Phase 1 must ship the complete flows.

## Decision
Each provider sits behind an interface in `src/core/adapters`, selected by an env variable
(`OTP_PROVIDER`, `PAYMENTS_PROVIDER`, `KYC_PROVIDER`, ...). Phase 1 ships safe implementations:
console OTP, no-op push/WhatsApp/captcha, `disabled` and `fake` payments, manual KYC and social
review, local GSTIN/PAN/Aadhaar checksum validation, and B2 or in-memory storage. Production boot
refuses the unsafe ones (console OTP with phone login on, fake payments, memory storage).

## Consequences
Every flow is tested end to end today; adding a real provider is a new adapter plus env values, with
no contract or schema change. Until then payments are off (`403 PURCHASES_DISABLED`) and credits are
granted by Admin.
