import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type {
  PaymentEvent,
  PaymentProvider,
} from "../../core/adapters/adapters";
import { DomainError } from "../../core/errors/domain-error";
import { project } from "../../config/project";
import { httpJson } from "../http";

const API = "https://api.razorpay.com/v1";
const id = z.string().regex(/^[A-Za-z0-9_]{1,80}$/);
const amount = z
  .number()
  .int()
  .nonnegative()
  .max(Number.MAX_SAFE_INTEGER)
  .transform(BigInt);
const payment = z.object({
  id,
  order_id: id.nullish(),
  amount,
  currency: z.literal("INR"),
  method: z.string().max(40).optional(),
});
const refund = z.object({
  id,
  payment_id: id,
  amount,
  currency: z.literal("INR"),
});
const snapshot = z.object({
  event: z.string().min(1).max(80),
  payload: z.record(z.string(), z.object({ entity: z.unknown() })).default({}),
});
const subscriptionTypes = {
  "subscription.charged": "subscription.charged",
  "subscription.pending": "subscription.pending",
  "subscription.halted": "subscription.halted",
  "subscription.cancelled": "subscription.ended",
  "subscription.completed": "subscription.ended",
} as const;

type Headers = Record<string, string | string[] | undefined>;
const eventHeader = (headers: Headers) => {
  const event = headers["x-razorpay-event-id"];
  return typeof event === "string" && /^[A-Za-z0-9_-]{1,160}$/.test(event)
    ? event
    : null;
};

function parseEvent(body: Buffer, headers: Headers): PaymentEvent {
  const eventId = eventHeader(headers);
  if (!eventId) throw new DomainError("WEBHOOK_SIGNATURE_INVALID");
  const { event, payload } = snapshot.parse(JSON.parse(body.toString("utf8")));
  // Keep reconciliation identifiers and event type without provider contact/card fields.
  const raw: Record<string, unknown> = { event };
  const base = { eventId, raw };
  if (event === "payment.captured" || event === "payment.failed") {
    const row = payment.parse(payload.payment?.entity);
    raw.paymentId = row.id;
    return {
      ...base,
      kind: "payment",
      type: event,
      providerOrderId: row.order_id ?? null,
      providerPaymentId: row.id,
      amountPaise: row.amount,
      method: row.method,
    };
  }
  if (event === "refund.processed") {
    const row = refund.parse(payload.refund?.entity);
    raw.refundId = row.id;
    return {
      ...base,
      kind: "refund",
      type: event,
      providerOrderId: null,
      providerPaymentId: row.payment_id,
      amountPaise: row.amount,
    };
  }
  if (Object.hasOwn(subscriptionTypes, event)) {
    const type = subscriptionTypes[event as keyof typeof subscriptionTypes];
    const subscription = z.object({ id }).parse(payload.subscription?.entity);
    const row =
      type === "subscription.charged"
        ? payment.parse(payload.payment?.entity)
        : null;
    raw.subscriptionId = subscription.id;
    return {
      ...base,
      kind: "subscription",
      type,
      providerSubscriptionId: subscription.id,
      providerPaymentId: row?.id ?? null,
      amountPaise: row?.amount ?? null,
    };
  }
  return { ...base, kind: "ignored", type: event };
}

function wireAmount(paise: bigint) {
  if (paise <= 0n || paise > BigInt(Number.MAX_SAFE_INTEGER))
    throw new Error("Unsupported Razorpay amount");
  return Number(paise);
}

export function createRazorpay(options: {
  keyId: string;
  keySecret: string;
  webhookSecret: string;
}): PaymentProvider {
  const auth = `Basic ${Buffer.from(`${options.keyId}:${options.keySecret}`).toString("base64")}`;
  const base = {
    provider: "razorpay",
    keyId: options.keyId,
    name: project.name,
  };
  const intervals = {
    MONTH: { period: "monthly", interval: 1, count: 120 },
    QUARTER: { period: "monthly", interval: 3, count: 40 },
    YEAR: { period: "yearly", interval: 1, count: 10 },
  } as const;
  async function request(path: string, body?: Record<string, unknown>) {
    const result = await httpJson(`${API}${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        authorization: auth,
        ...(body ? { "content-type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!result.ok)
      throw new Error(`Razorpay request failed (${result.status})`);
    return result.body;
  }
  const providerId = (value: unknown) => z.object({ id }).parse(value).id;
  return {
    provider: "razorpay",
    enabled: true,
    async createOrder(order) {
      const paise = wireAmount(order.amountPaise);
      const providerOrderId = providerId(
        await request("/orders", {
          amount: paise,
          currency: "INR",
          receipt: order.orderId,
          notes: { orderId: order.orderId },
        }),
      );
      return {
        providerOrderId,
        checkout: {
          ...base,
          orderId: providerOrderId,
          amount: paise,
          currency: "INR",
          description: order.description,
        },
      };
    },
    async ensurePlan(input) {
      const { period, interval } = intervals[input.interval];
      const providerPlanId = providerId(
        await request("/plans", {
          period,
          interval,
          item: {
            name: input.label,
            amount: wireAmount(input.amountPaise),
            currency: "INR",
          },
        }),
      );
      return { providerPlanId };
    },
    async createSubscription(input) {
      const providerSubscriptionId = providerId(
        await request("/subscriptions", {
          plan_id: input.providerPlanId,
          total_count: intervals[input.interval].count,
          customer_notify: 1,
          notes: { subscriptionId: input.subscriptionId },
        }),
      );
      return {
        providerSubscriptionId,
        checkout: {
          ...base,
          subscriptionId: providerSubscriptionId,
          description: "True Casting subscription",
        },
      };
    },
    async cancelSubscription(providerSubscriptionId, atPeriodEnd) {
      await request(
        `/subscriptions/${id.parse(providerSubscriptionId)}/cancel`,
        { cancel_at_cycle_end: atPeriodEnd ? 1 : 0 },
      );
    },
    verifyWebhook(body, headers) {
      const signature = headers["x-razorpay-signature"];
      if (
        !eventHeader(headers) ||
        typeof signature !== "string" ||
        !/^[\da-f]{64}$/i.test(signature)
      )
        return false;
      const expected = createHmac("sha256", options.webhookSecret)
        .update(body)
        .digest();
      return timingSafeEqual(Buffer.from(signature, "hex"), expected);
    },
    parseEvent,
    async refund(providerPaymentId, amountPaise) {
      return {
        providerRefundId: providerId(
          await request(`/payments/${id.parse(providerPaymentId)}/refund`, {
            amount: wireAmount(amountPaise),
          }),
        ),
      };
    },
    async fetchOrderPayment(providerOrderId) {
      const { items } = z
        .object({
          items: z.array(z.object({ status: z.string() }).passthrough()),
        })
        .parse(await request(`/orders/${id.parse(providerOrderId)}/payments`));
      const captured = items.find((item) => item.status === "captured");
      if (!captured) return { status: "PENDING" };
      const row = payment.parse(captured);
      return {
        status: "PAID",
        providerPaymentId: row.id,
        amountPaise: row.amount,
        method: row.method,
      };
    },
  };
}
