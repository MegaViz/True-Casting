import { z } from "zod";
import { cursorQuery, isoDate } from "../../../common/dto/common.dto";

export const unlockSchema = z
  .object({
    listingId: z.uuid(),
    talentId: z.uuid(),
    /** The price shown to the company; a different one is refused, not charged. */
    expectedCost: z.number().int().min(0).max(1000).optional(),
  })
  .strict();
export const unlockQuoteQuery = z
  .object({ listingId: z.uuid(), talentId: z.uuid() })
  .strict();
export type UnlockDto = z.infer<typeof unlockSchema>;

export const sendSchema = z
  .object({
    clientMsgId: z.uuid(),
    text: z.string().trim().min(1).max(2000),
  })
  .strict();
export type SendDto = z.infer<typeof sendSchema>;

/** MLS PrivateMessage, base64; padded by clients to size buckets (Q-X12). 2000 chars of text fit with room to spare. */
export const ciphertextField = z
  .string()
  .regex(/^[A-Za-z0-9+/]+={0,2}$/, "Expected base64")
  .min(16)
  .max(12_000);

/** Encrypted variant: only in a thread whose encryption is MLS. */
export const encryptedSendSchema = z
  .object({
    clientMsgId: z.uuid(),
    ciphertext: ciphertextField,
    epoch: z.coerce.number().int().min(1),
    /** Sending E2EE device (client id); sockets that registered one in the handshake may omit it. */
    deviceId: z.string().trim().min(8).max(64).optional(),
  })
  .strict();
export type EncryptedSendDto = z.infer<typeof encryptedSendSchema>;

export const anySendSchema = z.union([sendSchema, encryptedSendSchema]);
export type AnySendDto = SendDto | EncryptedSendDto;

export const socketSendSchema = z.union([
  sendSchema.extend({ threadId: z.uuid() }).strict(),
  encryptedSendSchema.extend({ threadId: z.uuid() }).strict(),
]);

export const deliveredSchema = z
  .object({
    threadId: z.uuid(),
    lastDeliveredMessageId: z.coerce.number().int().min(0),
  })
  .strict();

export const messagesQuery = z
  .object({
    before: z.coerce.number().int().positive().optional(),
    after: z.coerce.number().int().min(0).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict()
  .refine((v) => v.before === undefined || v.after === undefined, {
    message: "Use before or after, not both",
    path: ["before"],
  });
export type MessagesQuery = z.infer<typeof messagesQuery>;

export const threadsQuery = z.object(cursorQuery).strict();

export const readSchema = z
  .object({ lastReadMessageId: z.coerce.number().int().min(0) })
  .strict();

export const agreedTermsSchema = z
  .object({
    amountPaise: z.number().int().min(0).max(1e13),
    deliverables: z.string().trim().min(3).max(2000),
    startDate: isoDate.optional(),
    endDate: isoDate.optional(),
    dueDates: z
      .array(
        z
          .object({ label: z.string().trim().min(1).max(100), date: isoDate })
          .strict(),
      )
      .max(20)
      .optional(),
    notes: z.string().trim().max(2000).optional(),
  })
  .strict()
  .refine((v) => !v.startDate || !v.endDate || v.startDate <= v.endDate, {
    message: "End date must be after the start",
    path: ["endDate"],
  });
export type AgreedTermsDto = z.infer<typeof agreedTermsSchema>;

export const postLinkSchema = z.object({ url: z.url().max(500) }).strict();
