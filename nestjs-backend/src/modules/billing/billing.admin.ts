/** Admin CRUD for credit packs and plans (deactivate instead of delete; orders keep references). */
import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Injectable,
  Post,
  Put,
  Req,
} from "@nestjs/common";
import type { Plan } from "@prisma/client";
import { z } from "zod";
import type { AuthUser } from "../../common/auth/auth-user";
import { Permission } from "../../common/decorators/access.decorators";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RateLimit } from "../../common/decorators/rate-limit.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { RequireTrustedOrigin } from "../../common/decorators/trusted-origin.decorator";
import { ZBody, ZParam } from "../../common/decorators/validation.decorators";
import { uuid } from "../../common/dto/common.dto";
import { auditActor } from "../../common/http/audit-actor";
import type { HttpRequest } from "../../common/http/http-adapter";
import { type AuditActor, AuditWriter } from "../../core/audit/audit.writer";
import { DomainError } from "../../core/errors/domain-error";
import {
  PrismaService,
  runInTransaction,
} from "../../core/prisma/prisma.service";
import { PricingService } from "../catalog/pricing.service";

const labels = z
  .object({
    en: z.string().trim().min(1).max(120),
    te: z.string().max(120).optional(),
    hi: z.string().max(120).optional(),
  })
  .strict();
const codeField = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9_]{2,48}$/);

const packSchema = z
  .object({
    code: codeField,
    labels,
    credits: z.number().int().min(1).max(100_000),
    pricePaise: z.number().int().min(0).max(1e11),
    isPopular: z.boolean().default(false),
    active: z.boolean().default(true),
    sort: z.number().int().min(0).max(1000).default(0),
    validFrom: z.iso.datetime().nullish(),
    validTo: z.iso.datetime().nullish(),
  })
  .strict();
const planSchema = z
  .object({
    code: codeField,
    labels,
    pricePaise: z.number().int().min(0).max(1e11),
    interval: z.enum(["MONTH", "QUARTER", "YEAR"]),
    creditsPerPeriod: z.number().int().min(0).max(100_000),
    featuredListingsPerPeriod: z.number().int().min(0).max(1000).default(0),
    perks: z
      .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
      .default({}),
    active: z.boolean().default(true),
    sort: z.number().int().min(0).max(1000).default(0),
  })
  .strict();

type Actor = AuditActor & { user: AuthUser };
const promotionSchema = z
  .object({
    labels,
    days: z.number().int().min(1).max(90),
    pricePaise: z.number().int().min(0).max(1e11),
    active: z.boolean(),
    sort: z.number().int().min(0).max(1000).default(0),
  })
  .strict();
const promotionCode = z.string().regex(/^[A-Z0-9_]{2,32}$/);

const money = <T extends { pricePaise: bigint }>(row: T) => ({
  ...row,
  pricePaise: Number(row.pricePaise),
});
const planDto = ({ providerPlanAmountPaise: _amount, ...plan }: Plan) =>
  money(plan);

@Injectable()
export class PlansAdminService {
  constructor(
    private readonly db: PrismaService,
    private readonly audit: AuditWriter,
    private readonly pricing: PricingService,
  ) {}

  async packs() {
    return (
      await this.db.creditPack.findMany({ orderBy: { sort: "asc" } })
    ).map(money);
  }

  async savePack(actor: Actor, input: z.infer<typeof packSchema>, id?: string) {
    const data = {
      ...input,
      pricePaise: BigInt(input.pricePaise),
      validFrom: input.validFrom ? new Date(input.validFrom) : null,
      validTo: input.validTo ? new Date(input.validTo) : null,
    };
    const row = await runInTransaction(async (tx) => {
      const before = id
        ? await tx.creditPack.findUnique({ where: { id } })
        : null;
      if (id && !before) throw new DomainError("NOT_FOUND");
      const saved = id
        ? await tx.creditPack.update({ where: { id }, data })
        : await tx.creditPack.create({ data });
      await this.audit.write(tx, actor, {
        action: id ? "credit_pack.update" : "credit_pack.create",
        entityType: "credit_pack",
        entityId: saved.id,
        before,
        after: saved,
      });
      return saved;
    });
    await this.pricing.invalidate();
    return money(row);
  }

  async plans() {
    return (await this.db.plan.findMany({ orderBy: { sort: "asc" } })).map(
      planDto,
    );
  }

  async savePlan(actor: Actor, input: z.infer<typeof planSchema>, id?: string) {
    const data = { ...input, pricePaise: BigInt(input.pricePaise) };
    const row = await runInTransaction(async (tx) => {
      const before = id ? await tx.plan.findUnique({ where: { id } }) : null;
      if (id && !before) throw new DomainError("NOT_FOUND");
      const saved = id
        ? await tx.plan.update({ where: { id }, data })
        : await tx.plan.create({ data });
      await this.audit.write(tx, actor, {
        action: id ? "plan.update" : "plan.create",
        entityType: "plan",
        entityId: saved.id,
        before,
        after: saved,
      });
      return saved;
    });
    await this.pricing.invalidate();
    return planDto(row);
  }

  async promotions() {
    return (
      await this.db.promotionProduct.findMany({ orderBy: { sort: "asc" } })
    ).map(money);
  }

  async savePromotion(
    actor: Actor,
    code: string,
    input: z.infer<typeof promotionSchema>,
  ) {
    const row = await runInTransaction(async (tx) => {
      const before = await tx.promotionProduct.findUnique({ where: { code } });
      if (!before) throw new DomainError("NOT_FOUND");
      const saved = await tx.promotionProduct.update({
        where: { code },
        data: { ...input, pricePaise: BigInt(input.pricePaise) },
      });
      await this.audit.write(tx, actor, {
        action: "promotion_product.update",
        entityType: "promotion_product",
        entityId: code,
        before,
        after: saved,
      });
      return saved;
    });
    await this.pricing.invalidate();
    return money(row);
  }

  async deactivate(actor: Actor, kind: "pack" | "plan", id: string) {
    await runInTransaction(async (tx) => {
      const result =
        kind === "pack"
          ? await tx.creditPack.updateMany({
              where: { id },
              data: { active: false },
            })
          : await tx.plan.updateMany({
              where: { id },
              data: { active: false },
            });
      if (result.count === 0) throw new DomainError("NOT_FOUND");
      await this.audit.write(tx, actor, {
        action: `${kind === "pack" ? "credit_pack" : "plan"}.deactivate`,
        entityType: kind,
        entityId: id,
      });
    });
    await this.pricing.invalidate();
  }
}

@Roles("Admin", "Support")
@Permission("pricing.manage")
@Controller("api/v1/admin")
export class PlansAdminController {
  constructor(private readonly admin: PlansAdminService) {}

  @Get("credit-packs")
  async packs() {
    return { success: true, data: { items: await this.admin.packs() } };
  }

  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(201)
  @Post("credit-packs")
  async createPack(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZBody(packSchema) body: z.infer<typeof packSchema>,
  ) {
    return {
      success: true,
      data: await this.admin.savePack(auditActor(user, req), body),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @Put("credit-packs/:id")
  async updatePack(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
    @ZBody(packSchema) body: z.infer<typeof packSchema>,
  ) {
    return {
      success: true,
      data: await this.admin.savePack(auditActor(user, req), body, id),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @Delete("credit-packs/:id")
  async deletePack(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
  ) {
    await this.admin.deactivate(auditActor(user, req), "pack", id);
    return { success: true, message: "Credit pack deactivated" };
  }

  @Get("promotion-products")
  async promotions() {
    return { success: true, data: { items: await this.admin.promotions() } };
  }

  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @Put("promotion-products/:code")
  async savePromotion(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("code", promotionCode) code: string,
    @ZBody(promotionSchema) body: z.infer<typeof promotionSchema>,
  ) {
    return {
      success: true,
      data: await this.admin.savePromotion(auditActor(user, req), code, body),
    };
  }

  @Get("plans")
  async plans() {
    return { success: true, data: { items: await this.admin.plans() } };
  }

  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(201)
  @Post("plans")
  async createPlan(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZBody(planSchema) body: z.infer<typeof planSchema>,
  ) {
    return {
      success: true,
      data: await this.admin.savePlan(auditActor(user, req), body),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @Put("plans/:id")
  async updatePlan(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
    @ZBody(planSchema) body: z.infer<typeof planSchema>,
  ) {
    return {
      success: true,
      data: await this.admin.savePlan(auditActor(user, req), body, id),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @Delete("plans/:id")
  async deletePlan(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
  ) {
    await this.admin.deactivate(auditActor(user, req), "plan", id);
    return { success: true, message: "Plan deactivated" };
  }
}
