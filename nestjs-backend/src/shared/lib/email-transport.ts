/**
 * Core-side contract for the optional email provider integration.
 *
 * The Resend implementation lives in `src/integrations/email-resend/`.
 * `loadEmailTransport()` throws when the folder was removed or no API key is
 * configured; the email service then reports the send as failed.
 */
import { loadIntegration } from "../integrations/load-integration";

export interface OutboundEmail {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  attachments?: { filename: string; content: Buffer }[];
  /** Extra headers, e.g. List-Unsubscribe / List-Unsubscribe-Post (RFC 8058). */
  headers?: Record<string, string>;
  replyTo?: string;
}

export type SendResult =
  | { ok: true; providerId?: string }
  | { ok: false; errorName: string; errorMessage: string };

export interface EmailTransport {
  provider: string;
  /** Sender used when EMAIL_FROM_ADDRESS is unset (e.g. a provider sandbox address). */
  defaultFrom?: string;
  send(message: OutboundEmail): Promise<SendResult>;
}

interface EmailIntegration {
  createEmailTransport(apiKey: string): EmailTransport;
}

/** Throws when email is unavailable so callers can record the reason. */
export function loadEmailTransport(): EmailTransport {
  const integration = loadIntegration<EmailIntegration>("email-resend", () =>
    require("../../integrations/email-resend"),
  );
  if (!integration) {
    throw new Error(
      "No email integration installed (src/integrations/email-*)",
    );
  }
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    throw new Error("RESEND_API_KEY must be configured");
  }
  return integration.createEmailTransport(apiKey);
}
