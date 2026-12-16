/** Staff alerts about money. Recipients are the staff who can open Payments. */
import { Injectable } from "@nestjs/common";
import type { Order } from "@prisma/client";
import { OutboxWriter } from "../../core/events/outbox.writer";
import { runInTransaction, type Tx } from "../../core/prisma/prisma.service";
import { DEEP_LINKS, notify } from "../notifications/notification-types";
import { staffWithPermission } from "../admin/staff-directory";

/** ₹50,000 */
const LARGE_PURCHASE_PAISE = 5_000_000n;

@Injectable()
export class BillingAlerts {
  constructor(private readonly outbox: OutboxWriter) {}

  private async companyName(tx: Tx, companyId: string): Promise<string> {
    const company = await tx.companyProfile.findUnique({
      where: { id: companyId },
      select: { companyName: true },
    });
    return company?.companyName ?? "";
  }

  async paymentFailed(orderId: string, companyId: string): Promise<void> {
    await runInTransaction(async (tx) => {
      const companyName = await this.companyName(tx, companyId);
      const staff = await staffWithPermission(tx, "payments.manage");
      await this.outbox.add(tx, {
        type: "order.failed",
        aggregateType: "order",
        aggregateId: orderId,
        notify: staff.map((memberId) =>
          notify(
            memberId,
            "admin.payment_failed",
            { companyName },
            DEEP_LINKS.admin("payments"),
          ),
        ),
      });
    });
  }

  async largePurchase(tx: Tx, order: Order): Promise<void> {
    if (order.totalPaise < LARGE_PURCHASE_PAISE) return;
    const companyName = await this.companyName(tx, order.companyId);
    const staff = await staffWithPermission(tx, "payments.manage");
    await this.outbox.add(tx, {
      type: "order.paid",
      aggregateType: "order",
      aggregateId: order.id,
      notify: staff.map((memberId) =>
        notify(
          memberId,
          "admin.large_purchase",
          {
            companyName,
            amount: (Number(order.totalPaise) / 100).toLocaleString("en-IN"),
          },
          DEEP_LINKS.admin("payments"),
        ),
      ),
    });
  }
}
