/**
 * Production payments adapter until a gateway is integrated: purchases are off
 * (the `purchases` feature flag follows `enabled`), admins grant credits
 * manually, and every gateway call fails loudly if reached.
 */
import type { PaymentProvider } from "../../core/adapters/adapters";

const unavailable = (): never => {
  throw new Error("Payments are disabled (PAYMENTS_PROVIDER=disabled)");
};

export function createDisabledPayments(): PaymentProvider {
  return {
    provider: "disabled",
    enabled: false,
    createOrder: async () => unavailable(),
    ensurePlan: async () => unavailable(),
    createSubscription: async () => unavailable(),
    cancelSubscription: async () => undefined,
    verifyWebhook: () => false,
    parseEvent: () => unavailable(),
    refund: async () => unavailable(),
    fetchOrderPayment: async () => null,
  };
}
