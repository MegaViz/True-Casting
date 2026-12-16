import { z } from "zod";
import {
  adminCursorQuery,
  cursorQuery,
  isoDate,
} from "../../../common/dto/common.dto";

export const billingDetailsSchema = z
  .object({
    name: z.string().trim().min(2).max(200),
    gstin: z
      .string()
      .trim()
      .toUpperCase()
      .transform((v) => v.replace(/[\s-]/g, ""))
      .pipe(z.string().length(15))
      .optional(),
    stateCode: z.string().regex(/^\d{2}$/),
    address: z
      .object({
        line1: z.string().trim().min(1).max(200),
        city: z.string().trim().min(1).max(100),
        pincode: z.string().regex(/^\d{6}$/),
      })
      .strict()
      .optional(),
  })
  .strict();
export type BillingDetails = z.infer<typeof billingDetailsSchema>;

export const createOrderSchema = z
  .object({
    kind: z.enum([
      "CREDIT_PACK",
      "FEATURED_LISTING",
      "PLAN_PERIOD",
      "PROMOTION",
    ]),
    /** Credit pack id, or the listing id of a promotion. */
    itemId: z.uuid(),
    productCode: z.string().trim().max(32).optional(),
    /** Sent by older app builds; a featured listing is always the 7-day product. */
    days: z.number().int().min(1).max(90).optional(),
    billing: billingDetailsSchema.optional(),
  })
  .strict();
export type CreateOrderDto = z.infer<typeof createOrderSchema>;

export const subscriptionSchema = z
  .object({ planId: z.uuid(), billing: billingDetailsSchema.optional() })
  .strict();
export const featureListingSchema = z
  .object({
    days: z.number().int().min(1).max(90).optional(),
    billing: billingDetailsSchema.optional(),
  })
  .strict();
export const promoteSchema = z
  .object({
    productCode: z.string().trim().min(1).max(32),
    billing: billingDetailsSchema.optional(),
  })
  .strict();

export const ordersQuery = z.object(cursorQuery).strict();
export const adminOrdersQuery = z
  .object({
    status: z.enum(["CREATED", "PAID", "FAILED", "REFUNDED"]).optional(),
    companyId: z.uuid().optional(),
    /** Company name or invoice number. */
    q: z.string().trim().min(2).max(80).optional(),
    from: isoDate.optional(),
    to: isoDate.optional(),
    ...adminCursorQuery,
  })
  .strict();
export const adminSummaryQuery = z
  .object({ from: isoDate, to: isoDate })
  .strict();
export const adminLedgerQuery = z
  .object({
    companyId: z.uuid().optional(),
    q: z.string().trim().min(2).max(80).optional(),
    movement: z.enum(["IN", "OUT"]).optional(),
    reason: z
      .enum([
        "SIGNUP_GRANT",
        "PURCHASE",
        "PLAN_GRANT",
        "UNLOCK",
        "NO_REPLY_REFUND",
        "ADMIN_GRANT",
        "ADMIN_DEBIT",
        "EXPIRY",
        "CHARGEBACK",
      ])
      .optional(),
    from: isoDate.optional(),
    to: isoDate.optional(),
    ...adminCursorQuery,
  })
  .strict();
export type AdminLedgerQuery = z.infer<typeof adminLedgerQuery>;
export type AdminOrdersQuery = z.infer<typeof adminOrdersQuery>;

export const adminAdjustSchema = z
  .object({
    companyId: z.uuid(),
    delta: z
      .number()
      .int()
      .min(-10_000)
      .max(10_000)
      .refine((v) => v !== 0, "delta must not be zero"),
    reason: z.string().trim().min(3).max(500),
  })
  .strict();
