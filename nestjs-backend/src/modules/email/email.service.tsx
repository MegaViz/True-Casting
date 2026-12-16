/**
 * Transactional email service: the single choke point for outbound mail.
 * The provider is an optional integration (src/integrations/email-resend)
 * behind shared/lib/email-transport.ts. Never logs recipients or content.
 */
import { project } from "../../config/project";
import type { Locale } from "@prisma/client";
import { metrics } from "../../core/observability/metrics";
import {
  type EmailTemplate,
  type EmailTemplateProps,
  renderEmail,
} from "../../shared/emails";
import {
  type EmailTransport,
  loadEmailTransport,
} from "../../shared/lib/email-transport";
import Logger from "../../shared/utils/logger.util";

// Provider SDKs have no built-in timeout; bound each send so a blocked egress
// path becomes a handled failure instead of a hung request.
const EMAIL_SEND_TIMEOUT_MS = 10_000;

interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  text: string;
  attachments?: { filename: string; content: Buffer }[];
  headers?: Record<string, string>;
  replyTo?: string;
}

let transport: EmailTransport | null = null;

/** Test hook: replace the provider (e.g. with a recording fake). */
export function setEmailTransportForTests(fake: EmailTransport | null): void {
  transport = fake;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Email send timed out after ${ms}ms`)),
      ms,
    );
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** EMAIL_FROM_ADDRESS may be a bare address or a full "Name <address>" mailbox. */
function resolveFrom(): string {
  const configured = process.env.EMAIL_FROM_ADDRESS?.trim();
  if (configured) {
    return configured.includes("<")
      ? configured
      : `${process.env.COMPANY_NAME || project.name} <${configured}>`;
  }
  return transport?.defaultFrom ?? project.emailFrom;
}

/** Sends one email. Returns false on any failure (callers decide on retries). */
export async function sendEmail(options: EmailOptions): Promise<boolean> {
  try {
    transport ??= loadEmailTransport();
    const result = await withTimeout(
      transport.send({ from: resolveFrom(), ...options }),
      EMAIL_SEND_TIMEOUT_MS,
    );
    if (!result.ok) {
      Logger.error("Email send failed", { error: result.errorName });
      return false;
    }
    return true;
  } catch (error) {
    Logger.error("Email send failed", {
      error: error instanceof Error ? error.message : "unknown",
    });
    return false;
  }
}

/** Renders a registry template and sends it; metrics carry the template name only. */
export async function sendTemplatedEmail<K extends EmailTemplate>(
  to: string,
  template: K,
  props: EmailTemplateProps[K],
  options: {
    locale?: Locale;
    unsubscribeUrl?: string;
    /** One-click endpoint for List-Unsubscribe-Post (RFC 8058). */
    unsubscribePostUrl?: string;
    attachments?: { filename: string; content: Buffer }[];
    replyTo?: string;
  } = {},
): Promise<boolean> {
  const stop = metrics.emailRender.startTimer({ template });
  const rendered = await renderEmail(template, props, options);
  stop();
  const ok = await sendEmail({
    to,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    attachments: options.attachments,
    replyTo: options.replyTo,
    ...(options.unsubscribePostUrl
      ? {
          headers: {
            "List-Unsubscribe": `<${options.unsubscribePostUrl}>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          },
        }
      : {}),
  });
  metrics.emailSent.inc({ template, result: ok ? "sent" : "failed" });
  return ok;
}
