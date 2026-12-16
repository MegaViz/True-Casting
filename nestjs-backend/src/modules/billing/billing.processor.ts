/**
 * Billing worker handlers: invoice PDF (private bucket + email with the PDF
 * attached), reconciliation and subscription lapses.
 */
import { templateEmail } from "../../shared/emails/job";
import { Injectable, type OnModuleInit } from "@nestjs/common";
import { envConfig } from "../../config/env.validation";
import { OutboxWriter } from "../../core/events/outbox.writer";
import {
  PrismaService,
  runInTransaction,
} from "../../core/prisma/prisma.service";
import { JobRegistry } from "../../core/queue/job-registry";
import { QueueService } from "../../core/queue/queue.service";
import { CompanyService } from "../company/company.service";
import { MediaService } from "../media/media.service";
import { MemberStateService } from "../members/member-state.service";
import { DEEP_LINKS, notify } from "../notifications/notification-types";
import { BillingService } from "./billing.service";
import { renderInvoicePdf } from "./invoice-pdf";

@Injectable()
export class BillingProcessor implements OnModuleInit {
  constructor(
    private readonly db: PrismaService,
    private readonly billing: BillingService,
    private readonly media: MediaService,
    private readonly company: CompanyService,
    private readonly members: MemberStateService,
    private readonly queues: QueueService,
    private readonly outbox: OutboxWriter,
    private readonly registry: JobRegistry,
  ) {}

  onModuleInit(): void {
    this.registry.register("invoice.generate", (data) =>
      this.generate(String(data.invoiceId)),
    );
    this.registry.register("promotion.apply", (data) =>
      this.billing.applyChosenPromotion(String(data.listingId)),
    );
    this.registry.register("payments.reconcile", () =>
      this.billing.reconcile(),
    );
    this.registry.register("subscriptions.grant", () =>
      this.billing.lapseSubscriptions(),
    );
  }

  /** Idempotent: an invoice that already has a PDF is skipped. */
  async generate(invoiceId: string): Promise<void> {
    const invoice = await this.db.invoice.findUnique({
      where: { id: invoiceId },
    });
    if (!invoice || invoice.pdfMediaId) return;
    const company = await this.company.byId(invoice.companyId);
    if (!company) return;
    const order = await this.db.order.findUniqueOrThrow({
      where: { id: invoice.orderId },
    });
    const billing = order.billingSnapshot as {
      address?: { line1: string; city: string; pincode: string } | null;
    };
    const lines = (
      invoice.lineItems as {
        description: string;
        quantity: number;
        taxablePaise: string;
        sac: string;
      }[]
    ).map((line) => ({
      ...line,
      taxablePaise: BigInt(line.taxablePaise),
    }));
    const pdf = await renderInvoicePdf({
      invoiceNumber: invoice.invoiceNumber,
      issuedAt: invoice.issuedAt,
      seller: {
        name: envConfig.SELLER_LEGAL_NAME,
        gstin: invoice.sellerGstin,
        address: envConfig.SELLER_ADDRESS,
        stateCode: envConfig.SELLER_STATE_CODE,
      },
      buyer: {
        name: invoice.buyerName,
        gstin: invoice.buyerGstin,
        stateCode: invoice.placeOfSupply,
        address: billing.address
          ? `${billing.address.line1}, ${billing.address.city} ${billing.address.pincode}`
          : undefined,
      },
      lines,
      taxablePaise: invoice.taxablePaise,
      cgstPaise: invoice.cgstPaise,
      sgstPaise: invoice.sgstPaise,
      igstPaise: invoice.igstPaise,
      totalPaise: invoice.totalPaise,
    });
    const file = await this.media.storeSystemFile({
      ownerMemberId: company.memberId,
      kind: "INVOICE_PDF",
      mime: "application/pdf",
      body: pdf,
      fileName: `${invoice.invoiceNumber.replace(/\//g, "-")}.pdf`,
    });
    const claimed = await this.db.invoice.updateMany({
      where: { id: invoiceId, pdfMediaId: null },
      data: { pdfMediaId: file.id },
    });
    if (claimed.count !== 1) {
      await this.media.purge([file.id]);
      return;
    }
    const contact = await this.members.contact(company.memberId);
    const to = company.workEmailVerifiedAt ? company.workEmail : contact?.email;
    if (to) {
      await this.queues.add(
        "email.send",
        templateEmail(
          "invoice",
          to,
          {
            invoiceNumber: invoice.invoiceNumber,
            amount: new Intl.NumberFormat("en-IN", {
              style: "currency",
              currency: "INR",
            }).format(Number(invoice.totalPaise) / 100),
          },
          {
            locale: contact?.locale,
            attachmentMediaId: file.id,
            attachmentName: file.fileName ?? "invoice.pdf",
          },
        ),
        { jobId: `email:invoice:${invoiceId}` },
      );
    }
    await runInTransaction(async (tx) => {
      await this.outbox.add(tx, {
        type: "invoice.ready",
        aggregateType: "invoice",
        aggregateId: invoiceId,
        notify: [
          notify(
            company.memberId,
            "invoice.ready",
            { invoiceNumber: invoice.invoiceNumber },
            DEEP_LINKS.invoice(invoiceId),
          ),
        ],
      });
    });
  }
}
