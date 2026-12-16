/**
 * Phase 1 placeholders for channels without a provider yet (push, WhatsApp,
 * captcha). Deliveries are recorded as SKIPPED so the notification history
 * shows what a real adapter would have sent.
 */
import type {
  CaptchaVerifier,
  PushSender,
  WhatsAppSender,
} from "../../core/adapters/adapters";

export const createNoopPushSender = (): PushSender => ({
  provider: "noop",
  send: async () => ({
    status: "SKIPPED",
    error: "push provider not configured",
    invalidTokens: [],
  }),
});

export const createNoopWhatsAppSender = (): WhatsAppSender => ({
  provider: "noop",
  send: async () => ({
    status: "SKIPPED",
    error: "whatsapp provider not configured",
  }),
});

/** Rate limits are the only bot protection until Turnstile is integrated. */
export const createNoopCaptchaVerifier = (): CaptchaVerifier => ({
  provider: "noop",
  verify: async () => true,
});
