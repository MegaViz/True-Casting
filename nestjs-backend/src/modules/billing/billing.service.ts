/**
 * Credit packs, plans, featured listings, orders, webhook-authoritative
 * fulfilment, GST invoices and credit notes (M7). Payments run through the
 * PaymentProvider adapter: `disabled` in production (purchases off),
 * `fake` locally and on staging.
 */
import { Inject, Injectable } from "@nestjs/common";
import type {
  Order,
  OrderKind,
  Plan,
  Prisma,
  Subscription,
} from "@prisma/client";
import type { AuthUser } from "../../common/auth/auth-user";
import { decodeCursor, toPage } from "../../common/pagination/cursor";
import { ensureSandboxPack, sandboxCode } from "./sandbox-pack";
import { envConfig } from "../../config/env.validation";
import {
  IDENTITY_VALIDATOR,
  type IdentityFormatValidator,
  PAYMENT_PROVIDER,
  type PaymentEvent,
  type PaymentProvider,
} from "../../core/adapters/adapters";
import { type AuditActor, AuditWriter } from "../../core/audit/audit.writer";
import { CacheService } from "../../core/cache/cache.service";
import { FeatureFlagsService } from "../../core/config/feature-flags.service";
import { DomainError } from "../../core/errors/domain-error";
import { OutboxWriter } from "../../core/events/outbox.writer";
import { label } from "../../core/i18n/i18n.service";
import {
  PrismaService,
  runInTransaction,
  type Tx,
} from "../../core/prisma/prisma.service";
import { RedisService } from "../../core/redis/redis.service";
import Logger from "../../shared/utils/logger.util";
import { PricingService } from "../catalog/pricing.service";
import { CompanyService } from "../company/company.service";
import { CreditsService } from "../credits/credits.service";
import { ListingsService } from "../listings/listings.service";
import { MediaService } from "../media/media.service";
import { DEEP_LINKS, notify } from "../notifications/notification-types";
import { BillingAlerts } from "./billing-alerts";
import type {
  AdminLedgerQuery,
  AdminOrdersQuery,
  BillingDetails,
  CreateOrderDto,
} from "./dto/billing.dto";
import { EntitlementsService } from "./entitlements.service";
import { computeGst, financialYear, formatInvoiceNumber } from "./gst";

const n = (value: bigint) => Number(value);

interface PricedItem {
  kind: OrderKind;
  itemRef: string;
  quantity: number;
  taxablePaise: bigint;
  description: string;
  /** Stored with the order, for fulfilment. */
  meta?: Record<string, string | number>;
}

const MONTHS = { MONTH: 1, QUARTER: 3, YEAR: 12 } as const;
const PAST_DUE_GRACE_MS = 3 * 86_400_000;
/** The only product plan slots and older app builds use. */
const FEATURED_CODE = "FEATURED_7D";

/** IST calendar days, both inclusive. */
const istRange = (from?: string, to?: string) => ({
  ...(from ? { gte: new Date(`${from}T00:00:00+05:30`) } : {}),
  ...(to
    ? {
        lt: new Date(new Date(`${to}T00:00:00+05:30`).getTime() + 86_400_000),
      }
    : {}),
});

@Injectable()
export class BillingService {
  constructor(
    private readonly db: PrismaService,
    private readonly pricing: PricingService,
    private readonly credits: CreditsService,
    private readonly company: CompanyService,
    private readonly listings: ListingsService,
    private readonly media: MediaService,
    private readonly flags: FeatureFlagsService,
    private readonly outbox: OutboxWriter,
    private readonly audit: AuditWriter,
    private readonly cache: CacheService,
    private readonly redis: RedisService,
    @Inject(PAYMENT_PROVIDER) private readonly payments: PaymentProvider,
    @Inject(IDENTITY_VALIDATOR)
    private readonly identity: IdentityFormatValidator,
    private readonly entitlements: EntitlementsService,
    private readonly staffAlerts: BillingAlerts,
  ) {}

  // ------------------------------------------------------------------ catalogue

  private async activePacks() {
    const now = new Date();
    const sandbox =
      envConfig.DEPLOY_ENV !== "production" &&
      this.payments.provider === "fake";
    const packs = await this.db.creditPack.findMany({
      where: {
        active: true,
        ...(!sandbox && { code: { not: sandboxCode } }),
        AND: [
          { OR: [{ validFrom: null }, { validFrom: { lte: now } }] },
          { OR: [{ validTo: null }, { validTo: { gte: now } }] },
        ],
      },
      orderBy: { sort: "asc" },
    });
    if (sandbox && packs.length === 0) {
      return [await ensureSandboxPack(this.db)];
    }
    return packs;
  }

  /** Packs, plans and featured price with GST-inclusive display amounts. */
  async catalog(locale: AuthUser["locale"] = "en", buyerState?: string) {
    return this.cache.getOrSet(
      `pricing:catalog:${envConfig.DEPLOY_ENV}:${this.payments.provider}:${locale}:${buyerState ?? "default"}`,
      600,
      async () => {
        const settings = await this.pricing.settings();
        const state = buyerState ?? settings.sellerStateCode;
        const withGst = (taxable: bigint) => {
          const gst = computeGst(
            taxable,
            settings.gstRateBps,
            settings.sellerStateCode,
            state,
          );
          return {
            pricePaise: n(taxable),
            gstPaise: n(gst.totalPaise - taxable),
            totalPaise: n(gst.totalPaise),
          };
        };
        const promotions = await this.db.promotionProduct.findMany({
          where: { active: true },
          orderBy: { sort: "asc" },
        });
        const featured = promotions.find((p) => p.code === FEATURED_CODE);
        const [packs, plans] = await Promise.all([
          this.activePacks(),
          this.db.plan.findMany({
            where: { active: true },
            orderBy: { sort: "asc" },
          }),
        ]);
        return {
          currency: "INR",
          gstRateBps: settings.gstRateBps,
          purchasesEnabled: await this.flags.isEnabled("purchases"),
          featuredListingsEnabled:
            await this.flags.isEnabled("featuredListings"),
          signupFreeCredits: settings.signupFreeCredits,
          creditPacks: packs.map((pack) => ({
            id: pack.id,
            code: pack.code,
            label: label(pack.labels, locale),
            credits: pack.credits,
            isPopular: pack.isPopular,
            ...withGst(pack.pricePaise),
          })),
          plans: plans.map((plan) => ({
            id: plan.id,
            code: plan.code,
            label: label(plan.labels, locale),
            interval: plan.interval,
            creditsPerPeriod: plan.creditsPerPeriod,
            featuredListingsPerPeriod: plan.featuredListingsPerPeriod,
            perks: plan.perks,
            ...withGst(plan.pricePaise),
          })),
          featuredListing: {
            // Older app builds show a price per day.
            perDay: withGst(
              featured
                ? featured.pricePaise / BigInt(featured.days)
                : BigInt(settings.featuredPricePaisePerDay),
            ),
            maxDays: featured?.days ?? settings.maxFeaturedDays,
          },
          promotions: promotions.map((p) => ({
            code: p.code,
            kind: p.kind,
            label: label(p.labels, locale),
            days: p.days,
            ...withGst(p.pricePaise),
          })),
          unlockCost: settings.unlockCost,
          outreachCostLow: settings.outreachCostLow,
          outreachCostHigh: settings.outreachCostHigh,
          outreachFollowerThreshold: settings.outreachFollowerThreshold,
          refundWindowHours: settings.refundWindowHours,
        };
      },
      ["pricing"],
    );
  }

  // ------------------------------------------------------------------ orders

  private async billingSnapshot(user: AuthUser, input?: BillingDetails) {
    const company = await this.company.byId(user.companyId as string);
    if (!company) throw new DomainError("PROFILE_NOT_FOUND");
    const gstin =
      input?.gstin ??
      (company.verificationStatus === "VERIFIED" ? company.gstin : null) ??
      undefined;
    if (gstin && !this.identity.isValidGstin(gstin))
      throw new DomainError("GSTIN_INVALID");
    const stateCode =
      input?.stateCode ??
      (gstin ? this.identity.gstinStateCode(gstin) : company.billingStateCode);
    if (!stateCode) throw new DomainError("BILLING_DETAILS_REQUIRED");
    return {
      name: input?.name ?? company.companyName,
      gstin: gstin ?? null,
      stateCode,
      address: input?.address ?? company.billingAddress ?? null,
      email: company.workEmail,
    };
  }

  private async price(
    user: AuthUser,
    input: CreateOrderDto,
  ): Promise<PricedItem> {
    if (input.kind === "CREDIT_PACK") {
      const pack = (await this.activePacks()).find(
        (p) => p.id === input.itemId,
      );
      if (!pack) throw new DomainError("ITEM_NOT_FOUND");
      return {
        kind: "CREDIT_PACK",
        itemRef: pack.id,
        quantity: 1,
        taxablePaise: pack.pricePaise,
        description: `${pack.credits} credits (${pack.code})`,
      };
    }
    // Plans are sold as subscriptions (POST /billing/subscriptions) only.
    if (input.kind === "PLAN_PERIOD") throw new DomainError("ITEM_NOT_FOUND");
    if (!(await this.flags.isEnabled("featuredListings")))
      throw new DomainError("FEATURE_DISABLED");
    const product = await this.db.promotionProduct.findFirst({
      where: { code: input.productCode ?? FEATURED_CODE, active: true },
    });
    if (!product) throw new DomainError("ITEM_NOT_FOUND");
    const listing = await this.listings.loadOwned(user, input.itemId);
    if (listing.status !== "LIVE") throw new DomainError("LISTING_NOT_LIVE");
    return {
      kind: "PROMOTION",
      itemRef: listing.id,
      quantity: 1,
      taxablePaise: product.pricePaise,
      description: label(product.labels, "en"),
      meta: {
        productCode: product.code,
        promotionKind: product.kind,
        days: product.days,
      },
    };
  }

  /** The CREATED order of an attempt; a retry reuses one without a provider id. */
  private async placeOrder(
    user: AuthUser,
    item: PricedItem,
    billing: Awaited<ReturnType<BillingService["billingSnapshot"]>>,
    idempotencyKey: string,
  ): Promise<Order> {
    const settings = await this.pricing.settings();
    const gst = computeGst(
      item.taxablePaise,
      settings.gstRateBps,
      settings.sellerStateCode,
      billing.stateCode,
    );
    const orderKey = `${user.id}:${idempotencyKey}`;
    const existing = await this.db.order.findUnique({
      where: { idempotencyKey: orderKey },
    });
    if (existing && !existing.providerOrderId) return existing;
    return this.db.order.create({
      data: {
        companyId: user.companyId as string,
        kind: item.kind,
        itemRef: item.itemRef,
        quantity: item.quantity,
        taxablePaise: gst.taxablePaise,
        cgstPaise: gst.cgstPaise,
        sgstPaise: gst.sgstPaise,
        igstPaise: gst.igstPaise,
        totalPaise: gst.totalPaise,
        provider: this.payments.provider,
        idempotencyKey: orderKey,
        billingSnapshot: {
          ...billing,
          description: item.description,
          ...item.meta,
        } as Prisma.InputJsonValue,
      },
    });
  }

  async createOrder(
    user: AuthUser,
    input: CreateOrderDto,
    idempotencyKey: string,
  ) {
    if (!(await this.flags.isEnabled("purchases")))
      throw new DomainError("PURCHASES_DISABLED");
    const [item, billing] = await Promise.all([
      this.price(user, input),
      this.billingSnapshot(user, input.billing),
    ]);
    const order = await this.placeOrder(user, item, billing, idempotencyKey);
    const checkout = await this.payments.createOrder({
      orderId: order.id,
      amountPaise: order.totalPaise,
      description: item.description,
    });
    const updated = await this.db.order.update({
      where: { id: order.id },
      data: { providerOrderId: checkout.providerOrderId },
    });
    return { order: this.orderDto(updated), checkout: checkout.checkout };
  }

  /** Uses one featured slot of the plan; null when there is none left. */
  private async useFeaturedSlot(
    companyId: string,
    listingId: string,
  ): Promise<Date | null> {
    const [subscription, product] = await Promise.all([
      this.db.subscription.findFirst({
        where: {
          companyId,
          status: "ACTIVE",
          featuredRemaining: { gt: 0 },
        },
      }),
      this.db.promotionProduct.findUnique({ where: { code: FEATURED_CODE } }),
    ]);
    if (!subscription || !product) return null;
    return runInTransaction(async (tx) => {
      const claimed = await tx.subscription.updateMany({
        where: { id: subscription.id, featuredRemaining: { gt: 0 } },
        data: { featuredRemaining: { decrement: 1 } },
      });
      if (claimed.count !== 1) return null;
      return this.listings.setPromotion(
        tx,
        listingId,
        "FEATURED",
        product.days,
        { requireLive: true },
      );
    });
  }

  /** Featured uses a free plan slot when there is one; otherwise an order. */
  async promoteListing(
    user: AuthUser,
    listingId: string,
    productCode: string,
    billing: BillingDetails | undefined,
    idempotencyKey: string,
  ) {
    const listing = await this.listings.loadOwned(user, listingId);
    if (listing.status !== "LIVE") throw new DomainError("LISTING_NOT_LIVE");
    if (productCode === FEATURED_CODE) {
      const until = await this.useFeaturedSlot(listing.companyId, listing.id);
      if (until) return { viaPlan: true, featuredUntil: until };
    }
    return {
      viaPlan: false,
      ...(await this.createOrder(
        user,
        { kind: "PROMOTION", itemId: listingId, productCode, billing },
        idempotencyKey,
      )),
    };
  }

  /** Job on first approval: applies the chosen promotion if the plan covers it. */
  async applyChosenPromotion(listingId: string): Promise<void> {
    const listing = await this.db.listing.findUnique({
      where: { id: listingId },
      select: { companyId: true, promotionChoice: true, status: true },
    });
    if (listing?.status === "LIVE" && listing.promotionChoice === FEATURED_CODE)
      await this.useFeaturedSlot(listing.companyId, listingId);
  }

  orderDto(order: Order) {
    return {
      id: order.id,
      kind: order.kind,
      itemRef: order.itemRef,
      quantity: order.quantity,
      status: order.status,
      currency: "INR",
      taxablePaise: n(order.taxablePaise),
      cgstPaise: n(order.cgstPaise),
      sgstPaise: n(order.sgstPaise),
      igstPaise: n(order.igstPaise),
      totalPaise: n(order.totalPaise),
      channel: order.channel,
      provider: order.provider,
      billing: order.billingSnapshot,
      fulfilledAt: order.fulfilledAt,
      createdAt: order.createdAt,
    };
  }

  async orders(user: AuthUser, cursor: string | undefined, limit: number) {
    const after = decodeCursor<{ at: string; id: string }>(cursor);
    const rows = await this.db.order.findMany({
      where: {
        companyId: user.companyId as string,
        ...(after
          ? {
              OR: [
                { createdAt: { lt: new Date(after.at) } },
                { createdAt: new Date(after.at), id: { lt: after.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      include: { invoice: { select: { id: true, invoiceNumber: true } } },
    });
    return toPage(
      rows,
      limit,
      (row) => ({ ...this.orderDto(row), invoice: row.invoice }),
      (row) => ({ at: row.createdAt.toISOString(), id: row.id }),
    );
  }

  async order(user: AuthUser, orderId: string) {
    const order = await this.db.order.findUnique({
      where: { id: orderId },
      include: { invoice: true },
    });
    if (!order || order.companyId !== user.companyId)
      throw new DomainError("ORDER_NOT_FOUND");
    return {
      ...this.orderDto(order),
      invoice: order.invoice
        ? {
            id: order.invoice.id,
            invoiceNumber: order.invoice.invoiceNumber,
            ready: order.invoice.pdfMediaId !== null,
          }
        : null,
    };
  }

  async invoicePdf(user: AuthUser, invoiceId: string) {
    const invoice = await this.db.invoice.findUnique({
      where: { id: invoiceId },
    });
    if (!invoice || invoice.companyId !== user.companyId)
      throw new DomainError("NOT_FOUND");
    if (!invoice.pdfMediaId) throw new DomainError("INVOICE_NOT_READY");
    const url = await this.media.downloadUrl(invoice.pdfMediaId, 300);
    if (!url) throw new DomainError("INVOICE_NOT_READY");
    return {
      invoiceNumber: invoice.invoiceNumber,
      url,
      expiresAt: new Date(Date.now() + 300_000).toISOString(),
    };
  }

  // ------------------------------------------------------------------ subscriptions

  /** The company's plan (null on pay as you go) and what it includes. */
  async currentSubscription(user: AuthUser) {
    const companyId = user.companyId as string;
    const [row, entitlements] = await Promise.all([
      this.db.subscription.findFirst({
        where: { companyId, status: { in: ["ACTIVE", "PAST_DUE"] } },
        include: { plan: true },
      }),
      this.entitlements.forCompany(companyId),
    ]);
    return {
      subscription: row
        ? {
            id: row.id,
            status: row.status,
            plan: {
              id: row.plan.id,
              code: row.plan.code,
              label: label(row.plan.labels, user.locale),
              interval: row.plan.interval,
              pricePaise: n(row.plan.pricePaise),
              creditsPerPeriod: row.plan.creditsPerPeriod,
              featuredListingsPerPeriod: row.plan.featuredListingsPerPeriod,
              perks: row.plan.perks,
            },
            currentPeriodEnd: row.currentPeriodEnd,
            cancelAtPeriodEnd: row.cancelAtPeriodEnd,
            featuredRemaining: row.featuredRemaining,
          }
        : null,
      entitlements,
    };
  }

  /** Provider plan for today's price; existing subscribers keep their old one. */
  private async providerPlan(plan: Plan, totalPaise: bigint): Promise<string> {
    if (plan.providerPlanId && plan.providerPlanAmountPaise === totalPaise)
      return plan.providerPlanId;
    const { providerPlanId } = await this.payments.ensurePlan({
      code: plan.code,
      label: label(plan.labels, "en"),
      amountPaise: totalPaise,
      interval: plan.interval,
    });
    await this.db.plan.update({
      where: { id: plan.id },
      data: { providerPlanId, providerPlanAmountPaise: totalPaise },
    });
    return providerPlanId;
  }

  /** An abandoned checkout must not block a new one. */
  private async dropUnpaidSubscription(companyId: string): Promise<void> {
    const open = await this.db.subscription.findFirst({
      where: { companyId, status: { in: ["CREATED", "ACTIVE", "PAST_DUE"] } },
    });
    if (!open) return;
    if (open.status !== "CREATED") throw new DomainError("SUBSCRIPTION_ACTIVE");
    if (open.providerSubscriptionId)
      await this.payments.cancelSubscription(
        open.providerSubscriptionId,
        false,
      );
    await this.db.subscription.updateMany({
      where: { id: open.id, status: "CREATED" },
      data: { status: "CANCELLED" },
    });
  }

  /**
   * Creates the subscription and its first PLAN_PERIOD order. Only the
   * provider's subscription is charged, so no provider order is created.
   */
  async subscribe(
    user: AuthUser,
    planId: string,
    billing: BillingDetails | undefined,
    idempotencyKey: string,
  ) {
    if (!(await this.flags.isEnabled("purchases")))
      throw new DomainError("PURCHASES_DISABLED");
    const companyId = user.companyId as string;
    const plan = await this.db.plan.findFirst({
      where: { id: planId, active: true },
    });
    if (!plan) throw new DomainError("ITEM_NOT_FOUND");
    // Validate and price first: a failure here must not leave a CREATED subscription behind.
    const snapshot = await this.billingSnapshot(user, billing);
    await this.dropUnpaidSubscription(companyId);
    const subscription = await this.db.subscription.create({
      data: { companyId, planId },
    });
    try {
      const order = await this.placeOrder(
        user,
        {
          kind: "PLAN_PERIOD",
          itemRef: plan.id,
          quantity: 1,
          taxablePaise: plan.pricePaise,
          description: `${plan.code} (${plan.interval})`,
          meta: { subscriptionId: subscription.id },
        },
        snapshot,
        idempotencyKey,
      );
      const { providerSubscriptionId, checkout } =
        await this.payments.createSubscription({
          subscriptionId: subscription.id,
          providerPlanId: await this.providerPlan(plan, order.totalPaise),
          interval: plan.interval,
        });
      await this.db.subscription.update({
        where: { id: subscription.id },
        data: { providerSubscriptionId },
      });
      return {
        subscriptionId: subscription.id,
        order: this.orderDto(order),
        checkout,
      };
    } catch (error) {
      await this.db.subscription
        .update({
          where: { id: subscription.id },
          data: { status: "CANCELLED" },
        })
        .catch(() => undefined);
      await this.db.order
        .deleteMany({
          where: {
            companyId,
            status: "CREATED",
            idempotencyKey: `${user.id}:${idempotencyKey}`,
          },
        })
        .catch(() => undefined);
      throw error;
    }
  }

  async cancelSubscription(user: AuthUser) {
    const subscription = await this.db.subscription.findFirst({
      where: {
        companyId: user.companyId as string,
        status: { in: ["CREATED", "ACTIVE", "PAST_DUE"] },
      },
    });
    if (!subscription) throw new DomainError("NO_ACTIVE_SUBSCRIPTION");
    const unpaid = subscription.status === "CREATED";
    if (subscription.providerSubscriptionId)
      await this.payments.cancelSubscription(
        subscription.providerSubscriptionId,
        !unpaid,
      );
    const updated = await this.db.subscription.update({
      where: { id: subscription.id },
      data: unpaid ? { status: "CANCELLED" } : { cancelAtPeriodEnd: true },
    });
    return {
      id: updated.id,
      status: updated.status,
      cancelAtPeriodEnd: updated.cancelAtPeriodEnd,
      currentPeriodEnd: updated.currentPeriodEnd,
    };
  }

  // ------------------------------------------------------------------ webhooks and fulfilment

  /** Verifies the signature over the raw body; duplicates are acknowledged and ignored. */
  async handleWebhook(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): Promise<{ duplicate: boolean }> {
    if (!this.payments.verifyWebhook(rawBody, headers))
      throw new DomainError("WEBHOOK_SIGNATURE_INVALID");
    const event = this.payments.parseEvent(rawBody, headers);
    const stored = await this.db.paymentWebhookEvent.createMany({
      data: [
        {
          provider: this.payments.provider,
          eventId: event.eventId,
          type: event.type,
          payload: event.raw as Prisma.InputJsonValue,
        },
      ],
      skipDuplicates: true,
    });
    if (stored.count === 0) {
      // A row without processedAt means an earlier run died half-way: process again
      // (fulfilment and refunds are conditional, so repeating them is safe).
      const prior = await this.db.paymentWebhookEvent.findUnique({
        where: { eventId: event.eventId },
        select: { processedAt: true },
      });
      if (prior?.processedAt) return { duplicate: true };
    }
    try {
      await this.process(event);
      await this.db.paymentWebhookEvent.updateMany({
        where: { eventId: event.eventId },
        data: { processedAt: new Date() },
      });
    } catch (error) {
      await this.db.paymentWebhookEvent.updateMany({
        where: { eventId: event.eventId },
        data: { error: (error as Error).message.slice(0, 500) },
      });
      Logger.error("Payment webhook processing failed", error, {
        eventId: event.eventId,
      });
      // Allow the provider's retry to reprocess.
      await this.db.paymentWebhookEvent.deleteMany({
        where: { eventId: event.eventId },
      });
      throw error;
    }
    return { duplicate: false };
  }

  private async process(event: PaymentEvent): Promise<void> {
    if (event.kind === "ignored") return;
    if (event.kind === "subscription") return this.processSubscription(event);
    const order = event.providerOrderId
      ? await this.db.order.findUnique({
          where: { providerOrderId: event.providerOrderId },
        })
      : event.kind === "refund"
        ? ((
            await this.db.payment.findUnique({
              where: { providerPaymentId: event.providerPaymentId },
              include: { order: true },
            })
          )?.order ?? null)
        : null;
    if (!order) {
      // Providers also report payments that are not ours (subscription charges).
      Logger.info("Payment event without an order", {
        eventId: event.eventId,
        type: event.type,
      });
      return;
    }
    if (event.type === "payment.captured") await this.fulfil(order.id, event);
    else if (event.type === "payment.failed") {
      // A late failure never undoes a paid order (out-of-order webhooks).
      const failed = await this.db.order.updateMany({
        where: { id: order.id, status: "CREATED" },
        data: { status: "FAILED", failureReason: "payment_failed" },
      });
      if (failed.count === 1)
        await this.staffAlerts.paymentFailed(order.id, order.companyId);
    } else if (
      event.kind === "refund" &&
      event.amountPaise === order.totalPaise &&
      order.status !== "REFUNDED"
    )
      // An admin refund already moved the order; the provider's echo is not an error.
      await this.recordRefund(order.id, null);
  }

  private async processSubscription(
    event: Extract<PaymentEvent, { kind: "subscription" }>,
  ): Promise<void> {
    const subscription = await this.db.subscription.findUnique({
      where: { providerSubscriptionId: event.providerSubscriptionId },
    });
    if (!subscription) {
      Logger.info("Subscription event without a subscription", {
        eventId: event.eventId,
        type: event.type,
      });
      return;
    }
    if (event.type === "subscription.charged") {
      await this.chargeSubscription(subscription, event);
    } else if (event.type === "subscription.pending") {
      await this.db.subscription.updateMany({
        where: { id: subscription.id, status: "ACTIVE" },
        data: { status: "PAST_DUE" },
      });
    } else {
      await this.db.subscription.updateMany({
        where: {
          id: subscription.id,
          status: { in: ["CREATED", "ACTIVE", "PAST_DUE"] },
        },
        data: { status: "EXPIRED", featuredRemaining: 0 },
      });
    }
    await this.subscriptionChanged(subscription.companyId);
  }

  /** First charge pays the waiting order; a renewal copies the last one. */
  private async chargeSubscription(
    subscription: Subscription,
    event: Extract<PaymentEvent, { kind: "subscription" }>,
  ): Promise<void> {
    if (!event.providerPaymentId || event.amountPaise === null)
      throw new Error("Subscription charge without a payment");
    const known = await this.db.payment.findUnique({
      where: { providerPaymentId: event.providerPaymentId },
      select: { id: true },
    });
    if (known) return;
    const own: Prisma.OrderWhereInput = {
      companyId: subscription.companyId,
      kind: "PLAN_PERIOD",
      billingSnapshot: { path: ["subscriptionId"], equals: subscription.id },
    };
    const last = await this.db.order.findFirst({
      where: own,
      orderBy: { createdAt: "desc" },
    });
    if (!last) throw new Error("Subscription has no order");
    const paid = {
      providerPaymentId: event.providerPaymentId,
      amountPaise: event.amountPaise,
      raw: event.raw,
    };
    if (last.status === "CREATED" || last.status === "FAILED") {
      await this.fulfil(last.id, paid);
      return;
    }
    // Deterministic key: a repeated event reuses the renewal order.
    const idempotencyKey = `sub:${subscription.id}:${event.providerPaymentId}`;
    const renewal = await this.db.order.upsert({
      where: { idempotencyKey },
      update: {},
      create: {
        companyId: last.companyId,
        kind: last.kind,
        itemRef: last.itemRef,
        quantity: last.quantity,
        taxablePaise: last.taxablePaise,
        cgstPaise: last.cgstPaise,
        sgstPaise: last.sgstPaise,
        igstPaise: last.igstPaise,
        totalPaise: last.totalPaise,
        provider: last.provider,
        idempotencyKey,
        billingSnapshot: last.billingSnapshot as Prisma.InputJsonValue,
      },
    });
    await this.fulfil(renewal.id, paid);
  }

  private async subscriptionChanged(companyId: string): Promise<void> {
    await this.entitlements.invalidate(companyId);
  }

  private async nextNumber(
    tx: Tx,
    series: "INV" | "CN",
    fy: string,
  ): Promise<number> {
    const [row] = await tx.$queryRaw<{ last_number: number }[]>`
      INSERT INTO invoice_sequences (series, financial_year, last_number) VALUES (${series}, ${fy}, 1)
      ON CONFLICT (series, financial_year) DO UPDATE SET last_number = invoice_sequences.last_number + 1
      RETURNING last_number`;
    return (row as { last_number: number }).last_number;
  }

  /**
   * One transaction: order → PAID (conditional, so a duplicate fulfils once),
   * payment row, entitlement (credits / plan period / featured days), a
   * gap-free invoice number and the invoice, then outbox events.
   */
  async fulfil(
    orderId: string,
    event: {
      providerPaymentId: string;
      amountPaise: bigint;
      method?: string;
      raw: Record<string, unknown>;
    },
  ): Promise<boolean> {
    const fulfilled = await runInTransaction(async (tx) => {
      const order = await tx.order.findUniqueOrThrow({
        where: { id: orderId },
      });
      if (event.amountPaise !== order.totalPaise)
        throw new Error("Captured amount does not match the order total");
      const claimed = await tx.order.updateMany({
        where: { id: orderId, status: { in: ["CREATED", "FAILED"] } },
        data: { status: "PAID", fulfilledAt: new Date(), failureReason: null },
      });
      if (claimed.count !== 1) return false;
      await tx.payment.create({
        data: {
          orderId,
          providerPaymentId: event.providerPaymentId,
          method: event.method ?? null,
          status: "CAPTURED",
          amountPaise: event.amountPaise,
          capturedAt: new Date(),
          raw: event.raw as Prisma.InputJsonValue,
        },
      });
      await this.grantEntitlement(tx, order);
      const fy = financialYear();
      const number = formatInvoiceNumber(
        "INV",
        fy,
        await this.nextNumber(tx, "INV", fy),
      );
      const billing = order.billingSnapshot as {
        name: string;
        gstin: string | null;
        stateCode: string;
        description: string;
      };
      const invoice = await tx.invoice.create({
        data: {
          invoiceNumber: number,
          financialYear: fy,
          orderId,
          companyId: order.companyId,
          sellerGstin: envConfig.SELLER_GSTIN ?? null,
          buyerGstin: billing.gstin,
          buyerName: billing.name,
          placeOfSupply: billing.stateCode,
          taxablePaise: order.taxablePaise,
          cgstPaise: order.cgstPaise,
          sgstPaise: order.sgstPaise,
          igstPaise: order.igstPaise,
          totalPaise: order.totalPaise,
          lineItems: [
            {
              description: billing.description,
              quantity: order.quantity,
              taxablePaise: order.taxablePaise.toString(),
              sac: "998365",
            },
          ],
        },
      });
      const company = await this.company.byId(order.companyId, tx);
      await this.outbox.add(tx, {
        type: "invoice.requested",
        aggregateType: "invoice",
        aggregateId: invoice.id,
        payload: { invoiceId: invoice.id },
        notify: company
          ? [
              notify(
                company.memberId,
                "payment.succeeded",
                { amount: (n(order.totalPaise) / 100).toFixed(2) },
                DEEP_LINKS.invoice(invoice.id),
              ),
            ]
          : [],
      });
      await this.staffAlerts.largePurchase(tx, order);
      return true;
    });
    if (fulfilled) {
      const order = await this.db.order.findUniqueOrThrow({
        where: { id: orderId },
        select: { companyId: true, kind: true },
      });
      if (order.kind === "PLAN_PERIOD")
        await this.subscriptionChanged(order.companyId);
    }
    return fulfilled;
  }

  private async grantEntitlement(tx: Tx, order: Order): Promise<void> {
    if (order.kind === "CREDIT_PACK") {
      const pack = await tx.creditPack.findUniqueOrThrow({
        where: { id: order.itemRef },
      });
      await this.credits.move(tx, {
        companyId: order.companyId,
        delta: pack.credits,
        reason: "PURCHASE",
        refType: "ORDER",
        refId: order.id,
      });
    } else if (order.kind === "PROMOTION") {
      const meta = order.billingSnapshot as {
        promotionKind: "FEATURED" | "BOOST";
        days: number;
      };
      await this.listings.setPromotion(
        tx,
        order.itemRef,
        meta.promotionKind,
        meta.days,
        { requireLive: false },
      );
    } else if (order.kind === "FEATURED_LISTING") {
      // Orders placed before promotions became fixed products.
      await this.listings.setPromotion(
        tx,
        order.itemRef,
        "FEATURED",
        order.quantity,
        { requireLive: false },
      );
    } else {
      const plan = await tx.plan.findUniqueOrThrow({
        where: { id: order.itemRef },
      });
      const { subscriptionId } = order.billingSnapshot as {
        subscriptionId?: string;
      };
      const subscription = await tx.subscription.findFirst({
        where: {
          ...(subscriptionId ? { id: subscriptionId } : { planId: plan.id }),
          companyId: order.companyId,
          status: { in: ["CREATED", "ACTIVE", "PAST_DUE"] },
        },
      });
      const start =
        subscription?.currentPeriodEnd &&
        subscription.currentPeriodEnd > new Date()
          ? subscription.currentPeriodEnd
          : new Date();
      const end = new Date(start);
      end.setUTCMonth(end.getUTCMonth() + MONTHS[plan.interval]);
      if (subscription) {
        await tx.subscription.update({
          where: { id: subscription.id },
          data: {
            status: "ACTIVE",
            currentPeriodStart: start,
            currentPeriodEnd: end,
            featuredRemaining: plan.featuredListingsPerPeriod,
          },
        });
      }
      if (plan.creditsPerPeriod > 0) {
        await this.credits.move(tx, {
          companyId: order.companyId,
          delta: plan.creditsPerPeriod,
          reason: "PLAN_GRANT",
          refType: "ORDER",
          refId: order.id,
        });
      }
    }
  }

  /** Refund: order → REFUNDED, credit note, and unused purchased credits are clawed back. */
  async recordRefund(
    orderId: string,
    actor: (AuditActor & { user: AuthUser }) | null,
  ): Promise<void> {
    await runInTransaction(async (tx) => {
      const order = await tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: { invoice: true },
      });
      const claimed = await tx.order.updateMany({
        where: { id: orderId, status: "PAID" },
        data: { status: "REFUNDED" },
      });
      if (claimed.count !== 1) throw new DomainError("INVALID_TRANSITION");
      if (order.kind === "CREDIT_PACK") {
        const pack = await tx.creditPack.findUniqueOrThrow({
          where: { id: order.itemRef },
        });
        const balance = await this.credits.lockWallet(tx, order.companyId);
        const clawback = Math.min(balance, pack.credits);
        if (clawback > 0) {
          await this.credits.move(tx, {
            companyId: order.companyId,
            delta: -clawback,
            reason: "CHARGEBACK",
            refType: "ORDER",
            refId: order.id,
            actorMemberId: actor?.user.id ?? null,
          });
        }
      }
      if (order.invoice) {
        const fy = financialYear();
        await tx.creditNote.create({
          data: {
            creditNoteNumber: formatInvoiceNumber(
              "CN",
              fy,
              await this.nextNumber(tx, "CN", fy),
            ),
            financialYear: fy,
            invoiceId: order.invoice.id,
            companyId: order.companyId,
            taxablePaise: order.taxablePaise,
            cgstPaise: order.cgstPaise,
            sgstPaise: order.sgstPaise,
            igstPaise: order.igstPaise,
            totalPaise: order.totalPaise,
            reason: actor
              ? "Refund issued by admin"
              : "Refund processed by the payment provider",
          },
        });
      }
      if (actor) {
        await this.audit.write(tx, actor, {
          action: "order.refund",
          entityType: "order",
          entityId: orderId,
          before: { status: "PAID" },
          after: { status: "REFUNDED" },
        });
      }
      await this.outbox.add(tx, {
        type: "order.refunded",
        aggregateType: "order",
        aggregateId: orderId,
      });
    });
  }

  async adjustCredits(
    actor: AuditActor & { user: AuthUser },
    body: {
      companyId: string;
      delta: number;
      reason: string;
    },
  ) {
    return runInTransaction(async (tx) => {
      const movement = await this.credits.move(tx, {
        companyId: body.companyId,
        delta: body.delta,
        reason: body.delta > 0 ? "ADMIN_GRANT" : "ADMIN_DEBIT",
        refType: "ADMIN",
        refId: actor.user.id,
        actorMemberId: actor.user.id,
        note: body.reason,
      });
      await this.audit.write(tx, actor, {
        action: "credits.adjust",
        entityType: "wallet",
        entityId: body.companyId,
        after: { delta: body.delta, balance: movement.balance },
        reason: body.reason,
      });
      return movement;
    });
  }

  async adminRefund(actor: AuditActor & { user: AuthUser }, orderId: string) {
    const order = await this.db.order.findUnique({
      where: { id: orderId },
      include: { payments: true },
    });
    if (!order) throw new DomainError("ORDER_NOT_FOUND");
    if (order.status !== "PAID") throw new DomainError("INVALID_TRANSITION");
    const payment = order.payments.find((p) => p.status === "CAPTURED");
    // One refund per order at a time: a second click must not reach the gateway.
    const lock = this.redis.key("refund-lock", orderId);
    if ((await this.redis.cache.set(lock, "1", "EX", 120, "NX")) !== "OK")
      throw new DomainError("REQUEST_IN_PROGRESS");
    try {
      if (payment && this.payments.enabled)
        await this.payments.refund(
          payment.providerPaymentId,
          payment.amountPaise,
        );
      await this.recordRefund(orderId, actor);
    } finally {
      await this.redis.cache.del(lock).catch(() => undefined);
    }
    return this.orderDto(
      await this.db.order.findUniqueOrThrow({ where: { id: orderId } }),
    );
  }

  /** Dev fake checkout only: the subscription's provider id and waiting total. */
  async subscriptionForFakeCheckout(subscriptionId: string) {
    const subscription = await this.db.subscription.findUnique({
      where: { id: subscriptionId },
    });
    const order = await this.db.order.findFirst({
      where: {
        billingSnapshot: { path: ["subscriptionId"], equals: subscriptionId },
        provider: "fake",
      },
      orderBy: { createdAt: "desc" },
    });
    if (!subscription?.providerSubscriptionId || !order)
      throw new DomainError("ORDER_NOT_FOUND");
    return {
      providerSubscriptionId: subscription.providerSubscriptionId,
      totalPaise: order.totalPaise,
    };
  }

  /** Dev fake checkout only: the order's provider id and total. */
  async orderForFakeCheckout(orderId: string) {
    const order = await this.db.order.findUnique({ where: { id: orderId } });
    if (!order?.providerOrderId || order.provider !== "fake")
      throw new DomainError("ORDER_NOT_FOUND");
    return {
      providerOrderId: order.providerOrderId,
      totalPaise: order.totalPaise,
    };
  }

  // ------------------------------------------------------------------ admin lists

  /** Pack, plan and promotion sales of a period. */
  async adminSummary(from: string, to: string) {
    const paid: Prisma.OrderWhereInput = {
      status: "PAID",
      fulfilledAt: istRange(from, to),
    };
    const [grouped, activePlans] = await Promise.all([
      this.db.order.groupBy({
        by: ["kind"],
        where: paid,
        _sum: { totalPaise: true },
        _count: { _all: true },
      }),
      this.db.subscription.count({
        where: { status: { in: ["ACTIVE", "PAST_DUE"] } },
      }),
    ]);
    const total = (...kinds: OrderKind[]) => {
      const rows = grouped.filter((row) => kinds.includes(row.kind));
      return {
        totalPaise: rows.reduce((t, r) => t + n(r._sum.totalPaise ?? 0n), 0),
        count: rows.reduce((t, r) => t + r._count._all, 0),
      };
    };
    return {
      packs: total("CREDIT_PACK"),
      subscriptions: { ...total("PLAN_PERIOD"), activePlans },
      promotions: total("PROMOTION", "FEATURED_LISTING"),
    };
  }

  private async companyNames(ids: string[]): Promise<Map<string, string>> {
    const rows = await this.db.companyProfile.findMany({
      where: { id: { in: [...new Set(ids)] } },
      select: { id: true, companyName: true },
    });
    return new Map(rows.map((row) => [row.id, row.companyName]));
  }

  async companyIdsByName(q: string): Promise<string[]> {
    const rows = await this.db.companyProfile.findMany({
      where: { companyName: { contains: q, mode: "insensitive" } },
      select: { id: true },
      take: 200,
    });
    return rows.map((row) => row.id);
  }

  async adminOrders(query: AdminOrdersQuery) {
    const after = decodeCursor<{ at: string; id: string }>(query.cursor);
    const and: Prisma.OrderWhereInput[] = [];
    if (query.q)
      and.push({
        OR: [
          { companyId: { in: await this.companyIdsByName(query.q) } },
          {
            invoice: {
              invoiceNumber: { contains: query.q, mode: "insensitive" },
            },
          },
        ],
      });
    if (query.from || query.to)
      and.push({ createdAt: istRange(query.from, query.to) });
    if (after)
      and.push({
        OR: [
          { createdAt: { lt: new Date(after.at) } },
          { createdAt: new Date(after.at), id: { lt: after.id } },
        ],
      });
    const rows = await this.db.order.findMany({
      where: {
        ...(query.status ? { status: query.status } : {}),
        ...(query.companyId ? { companyId: query.companyId } : {}),
        AND: and,
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: query.limit + 1,
      include: { invoice: { select: { id: true, invoiceNumber: true } } },
    });
    const names = await this.companyNames(rows.map((row) => row.companyId));
    return toPage(
      rows,
      query.limit,
      (row) => ({
        ...this.orderDto(row),
        companyId: row.companyId,
        companyName: names.get(row.companyId) ?? "",
        invoice: row.invoice,
      }),
      (row) => ({ at: row.createdAt.toISOString(), id: row.id }),
    );
  }

  async adminLedger(query: AdminLedgerQuery) {
    const companyIds = query.companyId
      ? [query.companyId]
      : query.q
        ? await this.companyIdsByName(query.q)
        : undefined;
    const page = await this.credits.ledgerPage({
      companyIds,
      movement: query.movement,
      reason: query.reason,
      createdAt:
        query.from || query.to ? istRange(query.from, query.to) : undefined,
      cursor: query.cursor,
      limit: query.limit,
    });
    const names = await this.companyNames(
      page.items.map((row) => row.companyId),
    );
    return {
      ...page,
      items: page.items.map((row) => ({
        ...row,
        companyName: names.get(row.companyId) ?? "",
      })),
    };
  }

  /** Invoice PDF link for staff (audited). */
  async adminInvoicePdf(
    actor: AuditActor & { user: AuthUser },
    invoiceId: string,
  ) {
    const invoice = await this.db.invoice.findUnique({
      where: { id: invoiceId },
    });
    if (!invoice) throw new DomainError("NOT_FOUND");
    if (!invoice.pdfMediaId) throw new DomainError("INVOICE_NOT_READY");
    const url = await this.media.downloadUrl(invoice.pdfMediaId, 300);
    if (!url) throw new DomainError("INVOICE_NOT_READY");
    await runInTransaction((tx) =>
      this.audit.write(tx, actor, {
        action: "invoice.view",
        entityType: "invoice",
        entityId: invoiceId,
      }),
    );
    return { invoiceNumber: invoice.invoiceNumber, url };
  }

  async adminPayments(cursor: string | undefined, limit: number) {
    const after = decodeCursor<{ at: string; id: string }>(cursor);
    const rows = await this.db.payment.findMany({
      where: after
        ? {
            OR: [
              { createdAt: { lt: new Date(after.at) } },
              { createdAt: new Date(after.at), id: { lt: after.id } },
            ],
          }
        : {},
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
    });
    return toPage(
      rows,
      limit,
      (row) => ({
        id: row.id,
        orderId: row.orderId,
        providerPaymentId: row.providerPaymentId,
        method: row.method,
        status: row.status,
        amountPaise: n(row.amountPaise),
        capturedAt: row.capturedAt,
      }),
      (row) => ({ at: row.createdAt.toISOString(), id: row.id }),
    );
  }

  // ------------------------------------------------------------------ schedules

  /** Resolves orders whose webhook never arrived (no-op for the disabled adapter). */
  async reconcile(): Promise<void> {
    const stale = await this.db.order.findMany({
      where: {
        status: "CREATED",
        providerOrderId: { not: null },
        createdAt: { lt: new Date(Date.now() - 30 * 60_000) },
      },
      take: 200,
    });
    for (const order of stale) {
      try {
        const state = await this.payments.fetchOrderPayment(
          order.providerOrderId as string,
        );
        if (state?.status === "FAILED") {
          await this.db.order.updateMany({
            where: { id: order.id, status: "CREATED" },
            data: { status: "FAILED", failureReason: "reconciled" },
          });
        } else if (state?.status === "PAID") {
          // The webhook never arrived: the provider's own answer is enough.
          await this.fulfil(order.id, {
            providerPaymentId: state.providerPaymentId,
            amountPaise: state.amountPaise,
            method: state.method,
            raw: { source: "reconcile" },
          });
        }
      } catch (error) {
        // One order must not stop the others.
        Logger.error("Order could not be reconciled", error, {
          orderId: order.id,
        });
      }
    }
  }

  /**
   * Ends lapsed plan periods. A plan that was not cancelled keeps its perks
   * for three days (PAST_DUE) while the provider retries the renewal.
   */
  async lapseSubscriptions(): Promise<void> {
    const now = new Date();
    const lapsed = await this.db.subscription.findMany({
      where: {
        OR: [
          { status: "ACTIVE", currentPeriodEnd: { lt: now } },
          {
            status: "PAST_DUE",
            currentPeriodEnd: {
              lt: new Date(now.getTime() - PAST_DUE_GRACE_MS),
            },
          },
        ],
      },
      take: 1000,
    });
    for (const row of lapsed) {
      const grace = row.status === "ACTIVE" && !row.cancelAtPeriodEnd;
      const updated = await this.db.subscription.updateMany({
        // Skips a row that was renewed meanwhile.
        where: { id: row.id, currentPeriodEnd: row.currentPeriodEnd },
        data: grace
          ? { status: "PAST_DUE" }
          : { status: "EXPIRED", featuredRemaining: 0 },
      });
      if (updated.count === 1) await this.subscriptionChanged(row.companyId);
    }
  }
}
