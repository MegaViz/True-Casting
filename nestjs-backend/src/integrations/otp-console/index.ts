/**
 * Development OTP "delivery": logs a masked phone with the code. Production
 * boot refuses this adapter while phone login is enabled (env.validation.ts).
 */
import type { OtpSender } from "../../core/adapters/adapters";
import Logger from "../../shared/utils/logger.util";

const maskPhone = (phone: string) =>
  `${phone.slice(0, 3)}******${phone.slice(-4)}`;

export function createConsoleOtpSender(): OtpSender {
  return {
    provider: "console",
    async send(phoneE164, code) {
      // Intentionally bypasses redaction: this adapter exists to show the code locally.
      // biome-ignore lint/suspicious/noConsole: development-only OTP delivery
      console.info(`[otp-console] OTP for ${maskPhone(phoneE164)}: ${code}`);
      Logger.debug("OTP delivered via console adapter");
      return {};
    },
  };
}
