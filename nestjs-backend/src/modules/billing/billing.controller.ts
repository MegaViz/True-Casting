/**
 * Billing surfaces: company purchases, public pricing, provider webhooks,
 * the fake checkout page (non-production only) and admin payment tools.
 */
import crypto from "node:crypto";
import {
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Req,
  Res,
} from "@nestjs/common";
import { z } from "zod";
import type { AuthUser } from "../../common/auth/auth-user";
import {
  AccountType,
  CompanyOwner,
  Permission,
} from "../../common/decorators/access.decorators";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Public } from "../../common/decorators/public.decorator";
import { RateLimit } from "../../common/decorators/rate-limit.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { RequireTrustedOrigin } from "../../common/decorators/trusted-origin.decorator";
import {
  ApiDoc,
  Idempotent,
  ZBody,
  ZParam,
  ZQuery,
} from "../../common/decorators/validation.decorators";
import { adminCursorQuery, uuid } from "../../common/dto/common.dto";
import { auditActor } from "../../common/http/audit-actor";
import type { HttpReply, HttpRequest } from "../../common/http/http-adapter";
import { sendPublicCached } from "../../common/http/http-cache";
import { envConfig } from "../../config/env.validation";
import { DomainError } from "../../core/errors/domain-error";
import { resolveLocale } from "../../core/i18n/i18n.service";
import { signFakeWebhook } from "../../integrations/payments-fake";
import { BillingService } from "./billing.service";
import {
  type AdminLedgerQuery,
  type AdminOrdersQuery,
  adminAdjustSchema,
  adminLedgerQuery,
  adminOrdersQuery,
  adminSummaryQuery,
  type BillingDetails,
  type CreateOrderDto,
  createOrderSchema,
  featureListingSchema,
  ordersQuery,
  promoteSchema,
  subscriptionSchema,
} from "./dto/billing.dto";

const idempotencyKey = (req: HttpRequest): string =>
  String(req.headers["idempotency-key"]);

@AccountType("COMPANY")
@Controller("api/v1")
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  @ApiDoc({
    summary: "Packs, plans and featured price with GST",
    tags: ["billing"],
  })
  @Get("billing/catalog")
  async catalog(@CurrentUser() user: AuthUser) {
    return { success: true, data: await this.billing.catalog(user.locale) };
  }

  @RequireTrustedOrigin()
  @RateLimit("purchase")
  @Idempotent()
  @HttpCode(201)
  @ApiDoc({
    summary: "Create an order (403 PURCHASES_DISABLED while payments are off)",
    tags: ["billing"],
  })
  @CompanyOwner()
  @Post("billing/orders")
  async createOrder(
    @CurrentUser() user: AuthUser,
    @ZBody(createOrderSchema) body: CreateOrderDto,
    @Req() req: HttpRequest,
  ) {
    return {
      success: true,
      data: await this.billing.createOrder(user, body, idempotencyKey(req)),
    };
  }

  @Get("billing/orders")
  async orders(
    @CurrentUser() user: AuthUser,
    @ZQuery(ordersQuery) query: z.infer<typeof ordersQuery>,
  ) {
    return {
      success: true,
      data: await this.billing.orders(user, query.cursor, query.limit),
    };
  }

  @Get("billing/orders/:id")
  async order(@CurrentUser() user: AuthUser, @ZParam("id", uuid) id: string) {
    return { success: true, data: await this.billing.order(user, id) };
  }

  @ApiDoc({
    summary: "Five-minute download link for an invoice PDF",
    tags: ["billing"],
  })
  @CompanyOwner()
  @Get("billing/invoices/:id/pdf")
  async invoice(@CurrentUser() user: AuthUser, @ZParam("id", uuid) id: string) {
    return { success: true, data: await this.billing.invoicePdf(user, id) };
  }

  @RequireTrustedOrigin()
  @RateLimit("purchase")
  @Idempotent()
  @HttpCode(201)
  @CompanyOwner()
  @Post("billing/subscriptions")
  async subscribe(
    @CurrentUser() user: AuthUser,
    @ZBody(subscriptionSchema) body: {
      planId: string;
      billing?: BillingDetails;
    },
    @Req() req: HttpRequest,
  ) {
    return {
      success: true,
      data: await this.billing.subscribe(
        user,
        body.planId,
        body.billing,
        idempotencyKey(req),
      ),
    };
  }

  @ApiDoc({ summary: "Current plan and what it includes", tags: ["billing"] })
  @Get("billing/subscriptions/current")
  async currentSubscription(@CurrentUser() user: AuthUser) {
    return {
      success: true,
      data: await this.billing.currentSubscription(user),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @CompanyOwner()
  @Delete("billing/subscriptions/current")
  async cancel(@CurrentUser() user: AuthUser) {
    return { success: true, data: await this.billing.cancelSubscription(user) };
  }

  @RequireTrustedOrigin()
  @RateLimit("purchase")
  @Idempotent()
  @HttpCode(201)
  @ApiDoc({
    summary:
      "Feature a live listing (uses a plan perk when available, else creates an order)",
    tags: ["billing"],
  })
  @CompanyOwner()
  @Post("listings/:id/feature")
  async feature(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
    @ZBody(featureListingSchema) body: {
      days?: number;
      billing?: BillingDetails;
    },
    @Req() req: HttpRequest,
  ) {
    return {
      success: true,
      data: await this.billing.promoteListing(
        user,
        id,
        "FEATURED_7D",
        body.billing,
        idempotencyKey(req),
      ),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("purchase")
  @Idempotent()
  @HttpCode(201)
  @ApiDoc({
    summary:
      "Promote a live listing (a free plan slot, otherwise an order to pay)",
    tags: ["billing"],
  })
  @CompanyOwner()
  @Post("listings/:id/promote")
  async promote(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
    @ZBody(promoteSchema) body: {
      productCode: string;
      billing?: BillingDetails;
    },
    @Req() req: HttpRequest,
  ) {
    return {
      success: true,
      data: await this.billing.promoteListing(
        user,
        id,
        body.productCode,
        body.billing,
        idempotencyKey(req),
      ),
    };
  }
}

@Public()
@Controller("api/v1")
export class BillingPublicController {
  constructor(private readonly billing: BillingService) {}

  @RateLimit("publicRead")
  @ApiDoc({
    summary: "Pricing for the landing page (CDN-cacheable)",
    tags: ["public"],
  })
  @Get("public/pricing")
  async pricing(
    @Req() req: HttpRequest,
    @Res({ passthrough: true }) reply: HttpReply,
  ) {
    const locale = resolveLocale(undefined, req.headers["accept-language"]);
    return sendPublicCached(
      req,
      reply,
      { success: true, data: await this.billing.catalog(locale) },
      { maxAge: 300, sMaxAge: 600 },
    );
  }

  /** Signature-verified on the raw body; no origin check, no app rate limit. */
  @HttpCode(200)
  @ApiDoc({ summary: "Payment provider webhook", tags: ["webhooks"] })
  @Post("webhooks/payments")
  async webhook(@Req() req: HttpRequest) {
    if (!req.rawBody) throw new DomainError("WEBHOOK_SIGNATURE_INVALID");
    return {
      success: true,
      data: await this.billing.handleWebhook(req.rawBody, req.headers),
    };
  }
}

/** Simulated checkout for the `fake` payments adapter. The runtime guard denies it in production. */
@Public()
@Controller("api/v1/dev/fake-checkout")
export class FakeCheckoutController {
  constructor(private readonly billing: BillingService) {}

  private assertAvailable(): void {
    if (
      envConfig.PAYMENTS_PROVIDER !== "fake" ||
      envConfig.DEPLOY_ENV === "production"
    )
      throw new DomainError("NOT_FOUND");
  }

  private sendOutcomeHtml(
    reply: HttpReply,
    title: string,
    detail: string,
  ): void {
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title></head>
<body style="font-family:sans-serif;max-width:420px;margin:60px auto">
<h1>${title}</h1><p>${detail}</p>
<p style="color:#555">You can close this tab and return to True Casting.</p>
</body></html>`;
    reply.header(
      "Content-Security-Policy",
      "default-src 'none'; style-src 'unsafe-inline'",
    );
    reply.code(200).type("text/html").send(html);
  }

  @RateLimit("publicRead")
  @Get(":orderId")
  async page(
    @ZParam("orderId", uuid) orderId: string,
    @Res() reply: HttpReply,
  ) {
    this.assertAvailable();
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Fake checkout</title></head>
<body style="font-family:sans-serif;max-width:420px;margin:60px auto">
<h1>Fake checkout</h1><p>Order <code>${orderId}</code></p>
<form method="post" action="/api/v1/dev/fake-checkout/${orderId}/pay"><button type="submit">Pay</button></form>
<form method="post" action="/api/v1/dev/fake-checkout/${orderId}/fail" style="margin-top:12px"><button type="submit">Fail</button></form>
</body></html>`;
    reply.header(
      "Content-Security-Policy",
      "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'",
    );
    reply.type("text/html").send(html);
  }

  @RateLimit("publicRead")
  @Get("subscriptions/:id")
  async subscriptionPage(
    @ZParam("id", uuid) id: string,
    @Res() reply: HttpReply,
  ) {
    this.assertAvailable();
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Fake checkout</title></head>
<body style="font-family:sans-serif;max-width:420px;margin:60px auto">
<h1>Fake subscription</h1><p>Subscription <code>${id}</code></p>
<form method="post" action="/api/v1/dev/fake-checkout/subscriptions/${id}/charge"><button type="submit">Pay this period</button></form>
</body></html>`;
    reply.header(
      "Content-Security-Policy",
      "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'",
    );
    reply.type("text/html").send(html);
  }

  /** Signs a `subscription.charged` event like a gateway would. */
  @RateLimit("publicRead")
  @HttpCode(200)
  @Post("subscriptions/:id/charge")
  async chargeSubscription(
    @ZParam("id", uuid) id: string,
    @Headers() headers: Record<string, string>,
    @Res() reply: HttpReply,
  ) {
    this.assertAvailable();
    const { providerSubscriptionId, totalPaise } =
      await this.billing.subscriptionForFakeCheckout(id);
    const charge = crypto.randomUUID();
    const raw = Buffer.from(
      JSON.stringify({
        eventId: `fake_evt_sub_${charge}`,
        type: "subscription.charged",
        providerSubscriptionId,
        providerPaymentId: `fake_pay_${charge}`,
        amountPaise: totalPaise.toString(),
      }),
    );
    const result = await this.billing.handleWebhook(raw, {
      "x-fake-signature": signFakeWebhook(
        envConfig.PAYMENTS_WEBHOOK_SECRET,
        raw,
      ),
    });
    if (headers.accept?.includes("text/html")) {
      this.sendOutcomeHtml(
        reply,
        "Subscription payment recorded",
        `Subscription <code>${id}</code>`,
      );
      return;
    }
    reply.code(200).send({ success: true, data: result });
  }

  /** Builds and signs a webhook exactly like a gateway would, then runs the real handler. */
  @RateLimit("publicRead")
  @HttpCode(200)
  @Post(":orderId/:outcome")
  async outcome(
    @ZParam("orderId", uuid) orderId: string,
    @Param("outcome") outcome: string,
    @Headers() headers: Record<string, string>,
    @Res() reply: HttpReply,
  ) {
    this.assertAvailable();
    if (outcome !== "pay" && outcome !== "fail")
      throw new DomainError("NOT_FOUND");
    const order = await this.billing.orderForFakeCheckout(orderId);
    const body = JSON.stringify({
      eventId: `fake_evt_${orderId}_${outcome}`,
      type: outcome === "pay" ? "payment.captured" : "payment.failed",
      providerOrderId: order.providerOrderId,
      providerPaymentId: `fake_pay_${orderId.replace(/-/g, "")}`,
      amountPaise: order.totalPaise.toString(),
    });
    const raw = Buffer.from(body);
    const result = await this.billing.handleWebhook(raw, {
      ...headers,
      "x-fake-signature": signFakeWebhook(
        envConfig.PAYMENTS_WEBHOOK_SECRET,
        raw,
      ),
    });
    if (headers.accept?.includes("text/html")) {
      this.sendOutcomeHtml(
        reply,
        outcome === "pay" ? "Payment recorded" : "Payment failed",
        `Order <code>${orderId}</code>`,
      );
      return;
    }
    reply.code(200).send({ success: true, data: { outcome, ...result } });
  }
}

@Roles("Admin", "Support")
@Permission("payments.manage")
@Controller("api/v1/admin")
export class BillingAdminController {
  constructor(private readonly billing: BillingService) {}

  @Get("orders")
  async orders(@ZQuery(adminOrdersQuery) query: AdminOrdersQuery) {
    return { success: true, data: await this.billing.adminOrders(query) };
  }

  @Get("payments")
  async payments(
    @ZQuery(z.object(adminCursorQuery).strict()) query: {
      cursor?: string;
      limit: number;
    },
  ) {
    return {
      success: true,
      data: await this.billing.adminPayments(query.cursor, query.limit),
    };
  }

  @Get("billing/summary")
  async summary(
    @ZQuery(adminSummaryQuery) query: { from: string; to: string },
  ) {
    return {
      success: true,
      data: await this.billing.adminSummary(query.from, query.to),
    };
  }

  @Get("invoices/:id/pdf")
  async invoice(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
  ) {
    return {
      success: true,
      data: await this.billing.adminInvoicePdf(auditActor(user, req), id),
    };
  }

  @ApiDoc({
    summary: "Credit movements of every company, or of one",
    tags: ["admin"],
  })
  @Get("credits/ledger")
  async ledger(@ZQuery(adminLedgerQuery) query: AdminLedgerQuery) {
    return { success: true, data: await this.billing.adminLedger(query) };
  }

  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @ApiDoc({
    summary: "Manual credit grant or debit (audited)",
    tags: ["admin"],
  })
  @Post("credits/adjust")
  async adjust(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZBody(adminAdjustSchema) body: {
      companyId: string;
      delta: number;
      reason: string;
    },
  ) {
    const result = await this.billing.adjustCredits(
      auditActor(user, req),
      body,
    );
    return {
      success: true,
      data: {
        balance: result.balance,
        ledgerId: result.ledgerId?.toString() ?? null,
      },
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @Post("orders/:id/refund")
  async refund(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
  ) {
    return {
      success: true,
      data: await this.billing.adminRefund(auditActor(user, req), id),
    };
  }
}
