/**
 * Email integration (Resend).
 *
 * Remove or swap: delete this folder, `npm uninstall resend`, drop RESEND_API_KEY.
 * Without a transport the core email service reports every send as failed
 * (the same behaviour as a missing API key). To use another provider, add
 * `src/integrations/email-<provider>/index.ts` exporting `createEmailTransport`
 * and point `shared/lib/email-transport.ts` at it.
 */
import { Resend } from "resend";
import type {
  EmailTransport,
  OutboundEmail,
  SendResult,
} from "../../shared/lib/email-transport";

export function createEmailTransport(apiKey: string): EmailTransport {
  const client = new Resend(apiKey);
  return {
    provider: "resend",
    // Resend's sandbox sender works without a verified domain.
    defaultFrom: "onboarding@resend.dev",
    async send(message: OutboundEmail): Promise<SendResult> {
      const { data, error } = await client.emails.send({
        from: message.from,
        to: message.to,
        subject: message.subject,
        html: message.html,
        text: message.text,
        ...(message.headers ? { headers: message.headers } : {}),
        ...(message.replyTo ? { replyTo: message.replyTo } : {}),
        ...(message.attachments && message.attachments.length > 0
          ? {
              attachments: message.attachments.map((a) => ({
                filename: a.filename,
                content: a.content,
              })),
            }
          : {}),
      });
      if (error) {
        return {
          ok: false,
          errorName: (error as { name?: string }).name ?? "ResendError",
          errorMessage: (error as { message?: string }).message ?? "rejected",
        };
      }
      return { ok: true, providerId: data?.id };
    },
  };
}
