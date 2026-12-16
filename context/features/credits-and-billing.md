---
last_updated: 2026-12-14
status: stable
---
## Purpose
Company-side monetization: a credit wallet (spent to unlock chats), purchasable credit packs, recurring plans, paid featured listings, GST-compliant invoices and credit notes, plus admin tools for pricing, refunds and credit adjustments. Talent never pays.

## User Flow
1. Wallet (`GET /credits/wallet`, `/credits/ledger`): balance and the append-only ledger (SIGNUP_GRANT, PURCHASE, PLAN_GRANT, UNLOCK, NO_REPLY_REFUND, ADMIN_GRANT/DEBIT, EXPIRY, CHARGEBACK).
2. Buy: `GET /billing/catalog` (packs, plans, pricing) → `POST /billing/orders` (idempotent; GST computed from billing state vs seller state) → payment through the provider adapter → webhook (`POST /webhooks/payments`, signature verified) is authoritative for fulfilment → credits granted, `invoice.generate` job issues a gap-free invoice + PDF (`GET /billing/invoices/:id/pdf`). On staging/dev the `fake` provider serves `/dev/fake-checkout/:orderId`.
3. Plans: `POST /billing/subscriptions`, cancel at period end via `DELETE /billing/subscriptions/current`; `subscriptions.grant` (hourly) grants period credits and featured slots.
4. Featured listing: `POST /listings/:id/feature` pays per day or consumes a plan's `featuredRemaining`.
5. Unlock refund: unreplied chats refund automatically after the window ([chat](chat.md)).
6. Admin: manage packs and plans, view orders/payments/ledger, adjust credits, refund orders (issues a credit note), edit pricing settings ([catalog-and-config](catalog-and-config.md)).

## API Endpoints Touched
`GET /credits/wallet|ledger`; `GET /billing/catalog|orders|orders/:id|invoices/:id/pdf`; `POST /billing/orders`; `POST /billing/subscriptions`; `DELETE /billing/subscriptions/current`; `POST /listings/:id/feature`; `GET /public/pricing`; `POST /webhooks/payments`; `GET|POST /dev/fake-checkout/...`; admin: `GET /admin/orders|payments|credits/ledger`, `POST /admin/credits/adjust`, `POST /admin/orders/:id/refund`, `/admin/credit-packs`, `/admin/plans`.

## DB Models/Tables Touched
`Wallet`, `CreditLedger`, `CreditPack`, `Plan`, `Subscription`, `Order`, `Payment`, `PaymentWebhookEvent`, `Invoice`, `InvoiceSequence`, `CreditNote`, `PricingSetting`, `MediaAsset` (INVOICE_PDF), `AuditLog`.

## Plan/Tier Gating Logic (if applicable)
- Pricing defaults (`catalog/pricing.service.ts`, overridable in `pricing_settings`): unlock cost 1 credit, refund window 72 h, signup free credits 5 (granted once when the business verification is approved), featured price 49,900 paise/day (max 30 days), GST 1800 bps. Seller state `SELLER_STATE_CODE` (default 36).
- Plans: `Plan.audience` COMPANY, interval MONTH|QUARTER|YEAR, `creditsPerPeriod`, `featuredListingsPerPeriod`.
- `PAYMENTS_PROVIDER` selects `razorpay`, `disabled`, or the local/staging `fake` adapter. Featuring also requires `FEATURE_FEATURED_LISTINGS`.

## Related File Paths
- API: `nestjs-backend/src/modules/credits/`, `src/modules/billing/` (`billing.service.ts`, `billing.controller.ts`, `billing.admin.ts`, `billing.processor.ts`, `gst.ts`, `invoice-pdf.ts`, `dto/`), `src/modules/catalog/{pricing.service,catalog.admin}.ts`, `src/integrations/{payments-disabled,payments-fake}/`, `src/core/adapters/adapters.ts`.
- Web: `app/(app)/(company)/company/wallet/**`, `components/company/{wallet-nav,billing-details,unlock-chat-dialog,feature-listing-dialog}.tsx`, `app/(app)/(admin)/admin/{payments,pricing}/`, `lib/api/billing.ts`.
- Mobile: `my-expo-app/app/company/wallet.tsx`, `src/features/company/UnlockChat.tsx`.
- Tests: `nestjs-backend/test/chat-billing.e2e.test.ts`, `src/modules/billing/gst.test.ts`.

## Known Issues / Edge Cases

- Staff credit adjustments and their audit row commit in the same service transaction. The integration suite covers one credit grant and one ledger row for simultaneous duplicate payment deliveries.
- No real gateway or Apple/Google IAP yet (ADR 0006); `OrderChannel` already models WEB, IN_APP_GATEWAY, APPLE_IAP, GOOGLE_PLAY.
- Web has no "current subscription" read view (cancel exists only).
- Money is integer paise (`bigint`), GST lines rounded half-up independently; never use floats.
- Ledger and invoices are append-only/gap-free: correct with adjustments or credit notes, never edits/deletes.
- `payments.reconcile` runs daily at 04:00 IST; webhook events are deduplicated by `eventId`.
- Wallet changes are serialized per company (`version`), and `balance` can never go negative (DB CHECK).

## Figma gap implementation

Razorpay supports orders, subscriptions, promotion checkout, and refunds. Capture is confirmed by signed webhook or reconciliation. Plans enforce seats, featured slots, exports, client badge, and support priority. The owner manages billing. Android and iOS open the web checkout with the local app session kept separate.

## December 12 retest

When no packs are on sale, non-production fake checkout creates or reactivates `QA_SANDBOX_10`. Other gateways and production exclude this code from catalog and order selection. Catalog cache keys include environment and provider. Web `openCheckout` rewrites `fake` provider `/api/v1/dev/fake-checkout/...` paths to same-origin BFF URLs, `FakeCheckoutController` serves HTML confirmations on `Accept: text/html` form submissions (while keeping JSON for API callers), and `useOrder` invalidates wallet, ledger, orders, and current subscription queries once status transitions to `PAID`.
