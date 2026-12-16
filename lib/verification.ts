/** Labels shared by the admin verification queue and detail pages. */
import { humanize } from "@/lib/format";

const DOC_LABELS: Record<string, string> = {
  AADHAAR: "Aadhaar",
  PAN: "PAN",
  PASSPORT: "Passport",
  BIRTH_CERTIFICATE: "Birth certificate",
  SCHOOL_ID: "School ID",
};

/** "Aadhaar ••1234"; child documents have no number, so no dots. */
export const docLabel = (type: string, last4: string | null | undefined) =>
  `${DOC_LABELS[type] ?? humanize(type)}${last4 ? ` ••${last4}` : ""}`;

/** "VRF-" and the first 8 characters of the record id. */
export const verificationRef = (id: string) =>
  `VRF-${id.slice(0, 8).toUpperCase()}`;
