# True Casting: Phase Plans

| Phase | Plan | Delivers | Runs on |
| --- | --- | --- | --- |
| 1 | [PHASE_1_BACKEND.md](PHASE_1_BACKEND.md) | production-ready NestJS + Fastify + PostgreSQL + Redis backend for web and mobile: auth, profiles, media (B2), verification, listings, applications, chat and notifications over Socket.io, credits, billing pipeline, admin APIs, deployment | Hostinger KVM 2 |
| 2 | [PHASE_2_WEB.md](PHASE_2_WEB.md) | landing site (en/te/hi), company web portal, admin panel with Super Admin and Moderator views | Vercel |
| 3 | [PHASE_3_MOBILE.md](PHASE_3_MOBILE.md) | React Native app (Talent and Company sides) for Android and iOS | App Store, Google Play |

Design rationale for all phases: [`docs/BACKEND_ARCHITECTURE.md`](../BACKEND_ARCHITECTURE.md).
Performance work across the API, web and mobile app: [`PERFORMANCE_OPTIMIZATION.md`](PERFORMANCE_OPTIMIZATION.md).

## How the phases overlap

| Weeks (indicative) | Phase 1 Backend | Phase 2 Web | Phase 3 Mobile |
| --- | --- | --- | --- |
| 1–4 | M0–M2: repository, core platform, auth | | |
| 5–10 | M3–M5: profiles, media, verification, listings, applications | W0–W2 from week 7: foundations, landing, company onboarding | |
| 11–16 | M6–M9: chat, notifications, credits, billing, admin APIs, compliance | W3–W6: company portal; W7 admin part 1 | R0–R2 from week 15: foundations, onboarding |
| 17–19 | M10: hardening, load test, production deploy | W8–W9: admin part 2, launch | R3–R4: marketplace flows |
| 20–23 | (support Phases 2–3, start integrations) | (support) | R5–R7: chat, settings, store release |

Weeks are indicative: one senior backend developer for Phase 1, two developers each for Phases 2 and 3. Each web or mobile milestone starts only once the backend milestones it depends on are on staging (dependency columns in each plan). A second backend developer shortens Phase 1 to about 10–11 weeks and pulls everything else forward.

## Integration track (after the three phases)

Phase 1 integrates only **Resend** (email) and **Backblaze B2** (storage). Every other provider sits behind an interface with a local adapter, so adding it is a new adapter plus environment variables, with no business-code change.

| Integration | Needed before public launch? | Lead time to start early |
| --- | --- | --- |
| SMS OTP (MSG91 / Firebase) | **Yes**: phone login is off in production without it | TRAI DLT entity, header and template registration |
| Push notifications (FCM / APNs) | **Strongly recommended**: without it users only see notifications when the app is open, or by email | Firebase project, APNs key |
| Payment gateway (Razorpay / Cashfree) | for paid credits; admin grants work without it | merchant onboarding, store-billing decision for mobile purchases |
| WhatsApp Business | optional at launch | business verification, template approval per language |
| KYC provider (Digio / Signzy / IDfy) | optional (manual review works) | contract, sandbox keys |
| Instagram / YouTube / Meta stats | optional (manual stats work) | Meta app review, Google API quota |
| Cloudflare Turnstile, product analytics | optional | — |
