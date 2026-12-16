import { createHmac } from "node:crypto";
import { createRazorpay } from "./index";

const gateway = createRazorpay({
  keyId: "rzp_test_unit",
  keySecret: "unused",
  webhookSecret: "local-test-secret",
});
const validHeaders = (body: Buffer) => ({
  "x-razorpay-event-id": "evt_test",
  "x-razorpay-signature": createHmac("sha256", "local-test-secret")
    .update(body)
    .digest("hex"),
});
const body = (event: string, entities: Record<string, unknown> = {}) =>
  Buffer.from(
    JSON.stringify({
      event,
      payload: Object.fromEntries(
        Object.entries(entities).map(([key, entity]) => [key, { entity }]),
      ),
    }),
  );
const payment = {
  id: "pay_test",
  order_id: "order_test",
  amount: 19999,
  currency: "INR",
  method: "upi",
  email: "test@example.test",
};

it("requires a valid raw signature and a provider event id", () => {
  const payload = body("payment.captured", { payment });
  const headers = validHeaders(payload);
  expect(gateway.verifyWebhook(payload, headers)).toBe(true);
  expect(
    gateway.verifyWebhook(Buffer.concat([payload, Buffer.from(" ")]), headers),
  ).toBe(false);
  expect(
    gateway.verifyWebhook(payload, {
      ...headers,
      "x-razorpay-event-id": undefined,
    }),
  ).toBe(false);
  expect(
    gateway.verifyWebhook(payload, { "x-razorpay-event-id": "evt_test" }),
  ).toBe(false);
});

it.each(["payment.captured", "payment.failed"])(
  "maps %s without contact details",
  (event) => {
    const payload = body(event, { payment });
    expect(gateway.parseEvent(payload, validHeaders(payload))).toMatchObject({
      type: event,
      kind: "payment",
      providerOrderId: "order_test",
      providerPaymentId: "pay_test",
      amountPaise: 19999n,
      raw: { event, paymentId: "pay_test" },
    });
    expect(
      gateway.parseEvent(payload, validHeaders(payload)).raw,
    ).not.toHaveProperty("email");
  },
);

it.each([
  ["subscription.charged", "subscription.charged"],
  ["subscription.pending", "subscription.pending"],
  ["subscription.halted", "subscription.halted"],
  ["subscription.cancelled", "subscription.ended"],
  ["subscription.completed", "subscription.ended"],
])("maps %s", (event, expected) => {
  const payload = body(event, { subscription: { id: "sub_test" }, payment });
  expect(gateway.parseEvent(payload, validHeaders(payload))).toMatchObject({
    type: expected,
    kind: "subscription",
    providerSubscriptionId: "sub_test",
    providerPaymentId: event === "subscription.charged" ? "pay_test" : null,
  });
});

it("maps refunds by payment id and acknowledges unrecognized events", () => {
  const payload = body("refund.processed", {
    refund: {
      id: "rfnd_test",
      amount: 19999,
      currency: "INR",
      payment_id: "pay_test",
    },
  });
  expect(gateway.parseEvent(payload, validHeaders(payload))).toMatchObject({
    kind: "refund",
    providerOrderId: null,
    providerPaymentId: "pay_test",
    amountPaise: 19999n,
  });
  const other = body("payment.authorized", { payment });
  expect(gateway.parseEvent(other, validHeaders(other))).toMatchObject({
    kind: "ignored",
  });
});

it("passes integer paise to checkout and propagates gateway failures for retry", async () => {
  const fetch = jest.spyOn(globalThis, "fetch");
  try {
    fetch
      .mockResolvedValueOnce(Response.json({ id: "order_test" }))
      .mockResolvedValueOnce(Response.json({}, { status: 503 }))
      .mockRejectedValueOnce(new DOMException("Timeout", "TimeoutError"));
    const order = {
      orderId: "test-order",
      amountPaise: 19999n,
      description: "Credit pack",
    };
    await expect(gateway.createOrder(order)).resolves.toMatchObject({
      providerOrderId: "order_test",
      checkout: { amount: 19999 },
    });
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/orders$/),
      expect.objectContaining({
        body: expect.stringContaining('"receipt":"test-order"'),
      }),
    );
    await expect(gateway.createOrder(order)).rejects.toThrow("503");
    await expect(gateway.createOrder(order)).rejects.toThrow("Timeout");
  } finally {
    fetch.mockRestore();
  }
});
