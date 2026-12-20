/**
 * Phone + one-time code helpers shared by web sign-in and sign-up.
 */
import type { CountryCode } from "libphonenumber-js";
import { toE164Phone } from "@/app/(app)/auth/utils/phone";
import { api } from "@/lib/api/client";
import type { Catalog } from "@/lib/api/types";

/**
 * Local development only: the API accepts this fixed code for the numbers in
 * its OTP_TEST_NUMBERS (refused in production), so signing in needs no SMS
 * provider. Ignored in production builds.
 */
export const DEV_OTP_CODE =
  process.env.NODE_ENV === "production"
    ? undefined
    : process.env.NEXT_PUBLIC_DEV_OTP_CODE;

export function normalizePhone(
  raw: string,
  country: CountryCode = "IN",
): string {
  return toE164Phone(raw, country);
}

/** Terms and privacy versions the new member accepts (from the public catalog). */
export async function consentVersions() {
  const catalog = await api.get<Catalog>("/public/catalog", { auth: false });
  const version = (code: string) =>
    String(catalog.disclosures.find((d) => d.code === code)?.version ?? 1);
  return { termsVersion: version("TERMS"), privacyVersion: version("PRIVACY") };
}
