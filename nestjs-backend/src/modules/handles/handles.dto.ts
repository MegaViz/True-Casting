import { z } from "zod";

/** Format rules are checked by HandlesService so clients get HANDLE_* codes. */
export const handleBodySchema = z
  .object({ handle: z.string().trim().min(1).max(40) })
  .strict();

export const handleCheckQuery = z
  .object({ handle: z.string().trim().min(1).max(40) })
  .strict();

export const handleSuggestQuery = z
  .object({ name: z.string().trim().min(1).max(120) })
  .strict();
