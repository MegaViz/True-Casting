/**
 * Simulated gateway for local and staging (refused in production). Checkout
 * URLs point at GET /api/v1/dev/fake-checkout/:orderId, whose Pay/Fail buttons
 * post a webhook signed exactly like a real gateway would, so the fulfilment
 * path under test is the production one.
 *
 * Signature: X-Fake-Signature = hex(HMAC-SHA256(PAYMENTS_WEBHOOK_SECRET, rawBody)).
 */
import crypto from "node:crypto";
import type {
  PaymentEvent,
  PaymentProvider,
} from "../../core/adapters/adapters";

export const FAKE_SIGNATURE_HEADER = "x-fake-signature";

export function signFakeWebhook(
  secret: string,
  rawBody: string | Buffer,
): string {
  return crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
}

export function createFakePayments(options: {
  secret: string;
  publicBaseUrl: string;
}): PaymentProvider {
  return {
    provider: "fake",
    enabled: true,
    async createOrder(order) {
      const providerOrderId = `fake_order_${order.orderId.replace(/-/g, "")}`;
      return {
        providerOrderId,
        checkout: {
          provider: "fake",
          checkoutUrl: `${options.publicBaseUrl}/api/v1/dev/fake-checkout/${order.orderId}`,
          amountPaise: order.amountPaise.toString(),
        },
      };
    },
    ensurePlan: async ({ code, amountPaise }) => ({
      providerPlanId: `fake_plan_${code}_${amountPaise}`,
    }),
    async createSubscription(input) {
      return {
        providerSubscriptionId: `fake_sub_${input.subscriptionId.replace(/-/g, "")}`,
        checkout: {
          provider: "fake",
          checkoutUrl: `${options.publicBaseUrl}/api/v1/dev/fake-checkout/subscriptions/${input.subscriptionId}`,
        },
      };
    },
    cancelSubscription: async () => undefined,
    verifyWebhook(rawBody, headers) {
      const header = headers[FAKE_SIGNATURE_HEADER];
      const given = Array.isArray(header) ? header[0] : header;
      if (!given || !/^[a-f0-9]{64}$/.test(given)) return false;
      const expected = signFakeWebhook(options.secret, rawBody);
      return crypto.timingSafeEqual(
        Buffer.from(given, "hex"),
        Buffer.from(expected, "hex"),
      );
    },
    parseEvent(rawBody): PaymentEvent {
      const raw = JSON.parse(rawBody.toString("utf8")) as Record<
        string,
        unknown
      >;
      const base = { eventId: String(raw.eventId), raw };
      const text = (value: unknown) =>
        value === undefined || value === null ? null : String(value);
      const payment = {
        providerOrderId: text(raw.providerOrderId),
        providerPaymentId: String(raw.providerPaymentId),
        amountPaise: BigInt(String(raw.amountPaise ?? 0)),
      };
      switch (raw.type) {
        case "payment.captured":
        case "payment.failed":
          return {
            ...base,
            ...payment,
            kind: "payment",
            type: raw.type,
            method: "fake",
          };
        case "refund.processed":
          return { ...base, ...payment, kind: "refund", type: raw.type };
        case "subscription.charged":
        case "subscription.pending":
        case "subscription.halted":
        case "subscription.ended":
          return {
            ...base,
            kind: "subscription",
            type: raw.type,
            providerSubscriptionId: String(raw.providerSubscriptionId),
            providerPaymentId: text(raw.providerPaymentId),
            amountPaise:
              raw.amountPaise === undefined ? null : payment.amountPaise,
          };
        default:
          return { ...base, kind: "ignored", type: String(raw.type) };
      }
    },
    refund: async (providerPaymentId) => ({
      providerRefundId: `fake_refund_${providerPaymentId}`,
    }),
    fetchOrderPayment: async () => null,
  };
}
