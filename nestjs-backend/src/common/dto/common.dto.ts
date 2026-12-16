/** Shared zod building blocks for request validation. */
import { z } from "zod";

export const uuid = z.uuid();

/** http(s) URL on a real domain: z.url() alone accepts `javascript:` and `data:`. */
export const httpUrl = z
  .url({ protocol: /^https?$/, hostname: z.regexes.domain })
  .max(300);

/** Opaque keyset cursor (base64url JSON). */
export const cursorQuery = {
  cursor: z.string().max(512).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
};

export const adminCursorQuery = {
  cursor: z.string().max(512).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
};

/** Comma-separated list in a query string: "ACTOR,MODEL" → ["ACTOR", "MODEL"]. */
export const csv = (
  item: z.ZodType<string, string> = z.string().trim().min(1).max(48),
  max = 20,
) =>
  z
    .string()
    .max(1000)
    .transform((value) =>
      value
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean),
    )
    .pipe(z.array(item).max(max));

export const reasonSchema = z
  .object({ reason: z.string().trim().min(3).max(2000) })
  .strict();
export const isoDate = z.iso.date();
