import { z } from "zod";
import { adminCursorQuery, cursorQuery } from "../../../common/dto/common.dto";

const category = z.enum([
  "ACCOUNT",
  "PAYMENT",
  "VERIFICATION",
  "TECHNICAL",
  "APPEAL",
  "OTHER",
]);
/** Kept exactly as typed; only an all-blank message is refused. */
const text = z
  .string()
  .max(4000)
  .refine((value) => value.trim().length > 0, "Write a message");

export const openSchema = z
  .object({
    category,
    subject: z.string().trim().min(3).max(120),
    text,
    clientMsgId: z.uuid(),
  })
  .strict();
export type OpenDto = z.infer<typeof openSchema>;

export const sendSchema = z.object({ text, clientMsgId: z.uuid() }).strict();
export type SupportSendDto = z.infer<typeof sendSchema>;

export const threadsQuery = z.object(cursorQuery).strict();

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
export type SupportMessagesQuery = z.infer<typeof messagesQuery>;

export const inboxQuery = z
  .object({
    status: z.enum(["OPEN", "WAITING_USER", "RESOLVED"]).optional(),
    category: category.optional(),
    priority: z.enum(["true", "false"]).optional(),
    assigned: z.enum(["me", "none"]).optional(),
    /** Subject, member or company name. */
    q: z.string().trim().min(2).max(80).optional(),
    ...adminCursorQuery,
  })
  .strict();
export type InboxQuery = z.infer<typeof inboxQuery>;
