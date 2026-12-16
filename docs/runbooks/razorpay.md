# Razorpay checkout

Use a separate Razorpay test account configuration on staging. Enable automatic capture and Razorpay Subscriptions. Set `PAYMENTS_PROVIDER=razorpay` and inject `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` through the API and worker secret stores. Production accepts `rzp_live_` keys. Use different webhook secrets in staging and production.

Register `<BACKEND_URL>/api/v1/webhooks/payments` with these events.

- `payment.captured` and `payment.failed`
- `refund.processed`
- `subscription.charged`, `subscription.pending`, `subscription.halted`, `subscription.cancelled`, and `subscription.completed`

Configure the business GSTIN, seller state, and invoice details in the app's billing configuration. Run a test pack purchase, subscription and renewal, promotion, cancellation, and full refund. Compare the provider payment with the order, credit ledger, and GST invoice. Check webhook retries and duplicate delivery against the same order. The verified webhook or a captured payment found during reconciliation grants the entitlement. [Razorpay webhook validation](https://razorpay.com/docs/webhooks/validate-test)

Monitor failed webhook deliveries and orders that remain in `CREATED`. Reconciliation checks one-off orders every 15 minutes. Subscription renewal depends on `subscription.charged` delivery. Handle external partial refunds through the finance reconciliation process. The automated credit-note path applies to full order refunds.
