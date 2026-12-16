import type { WhatsAppSender } from "../../core/adapters/adapters";
import { httpJson } from "../http";
import { whatsappTemplate } from "./templates";

export function createCloudWhatsApp({
  phoneNumberId,
  accessToken,
  version,
}: {
  phoneNumberId: string;
  accessToken: string;
  version: string;
}): WhatsAppSender {
  const url = `https://graph.facebook.com/${version}/${phoneNumberId}/messages`;
  return {
    provider: "cloud",
    async send(phone, type, locale, params) {
      const template = whatsappTemplate(type, locale, params);
      if (!template) return { status: "SKIPPED" };
      if (!/^\+[1-9]\d{7,14}$/.test(phone)) return { status: "SKIPPED" };
      try {
        const result = await httpJson(url, {
          method: "POST",
          headers: {
            authorization: `Bearer ${accessToken}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to: phone.slice(1),
            type: "template",
            template,
          }),
        });
        const messageId = result.body?.messages?.[0]?.id;
        return result.ok && typeof messageId === "string"
          ? { status: "SENT", providerMessageId: messageId }
          : { status: "FAILED", error: `WhatsApp response ${result.status}` };
      } catch {
        return { status: "FAILED", error: "WhatsApp request failed" };
      }
    },
  };
}
