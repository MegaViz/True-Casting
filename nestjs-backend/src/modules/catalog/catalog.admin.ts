/**
 * Admin CRUD for reference data, disclosures (new versions only), rate
 * benchmarks, pricing settings and app config. Every change is audited and
 * invalidates the relevant caches.
 */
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
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import type { AuthUser } from "../../common/auth/auth-user";
import { Permission } from "../../common/decorators/access.decorators";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RateLimit } from "../../common/decorators/rate-limit.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { RequireTrustedOrigin } from "../../common/decorators/trusted-origin.decorator";
import {
  ApiDoc,
  ZBody,
  ZParam,
} from "../../common/decorators/validation.decorators";
import { uuid } from "../../common/dto/common.dto";
import { auditActor } from "../../common/http/audit-actor";
import type { HttpRequest } from "../../common/http/http-adapter";
import { envConfig } from "../../config/env.validation";
import { type AuditActor, AuditWriter } from "../../core/audit/audit.writer";
import {
  FEATURE_FLAG_NAMES,
  FeatureFlagsService,
} from "../../core/config/feature-flags.service";
import { DomainError } from "../../core/errors/domain-error";
import {
  PrismaService,
  runInTransaction,
  type Tx,
} from "../../core/prisma/prisma.service";
import { seedReferenceData } from "../../scripts/reference-data";
import { CatalogService } from "./catalog.service";
import { PRICING_KEYS, PricingService } from "./pricing.service";

type Actor = AuditActor & { user: AuthUser };

const labels = z
  .object({
    en: z.string().trim().min(1).max(120),
    te: z.string().trim().max(120).optional(),
    hi: z.string().trim().max(120).optional(),
  })
  .strict();
const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9_]{2,48}$/);

export const CATALOG_KINDS = [
  "categories",
  "interests",
  "niches",
  "languages",
  "cities",
  "scene-comfort",
  "body-types",
] as const;
type CatalogKind = (typeof CATALOG_KINDS)[number];

const catalogItemSchema = z
  .object({
    code: z.string().trim().min(2).max(48).optional(),
    labels,
    sort: z.number().int().min(0).max(10_000).default(0),
    active: z.boolean().default(true),
    kind: z.enum(["TALENT", "COMPANY"]).optional(),
    track: z.enum(["CREATOR", "CASTING", "BOTH"]).optional(),
    state: z.string().trim().max(64).optional(),
    stateCode: z
      .string()
      .regex(/^\d{2}$/)
      .optional(),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
  })
  .strict();
type CatalogItemInput = z.infer<typeof catalogItemSchema>;

const disclosureSchema = z
  .object({
    code,
    body: labels.extend({ en: z.string().trim().min(1).max(10_000) }),
  })
  .strict();
const benchmarkSchema = z
  .object({
    categoryCode: code,
    followerTier: z.enum(["NANO", "MICRO", "MID", "MACRO", "MEGA"]),
    cityId: z.number().int().positive().nullish(),
    minPaise: z.number().int().min(0).max(1e13),
    maxPaise: z.number().int().min(0).max(1e13),
  })
  .strict()
  .refine((v) => v.minPaise <= v.maxPaise, {
    message: "minPaise must not exceed maxPaise",
    path: ["minPaise"],
  });
const pricingSchema = z
  .object(
    Object.fromEntries(
      Object.keys(PRICING_KEYS).map((key) => [
        key,
        key === "seller_state_code"
          ? z
              .string()
              .regex(/^\d{2}$/)
              .optional()
          : z.number().int().min(0).max(1e9).optional(),
      ]),
    ),
  )
  .strict();
const appConfigSchema = z
  .object({
    min_version_android: z.string().max(32).nullish(),
    min_version_ios: z.string().max(32).nullish(),
    maintenance_message: z.string().max(500).nullish(),
    grievance_officer: z
      .object({ name: z.string().max(120).optional(), email: z.email() })
      .strict()
      .nullish(),
    feature_flags: z
      .object(
        Object.fromEntries(
          FEATURE_FLAG_NAMES.map((name) => [name, z.boolean().optional()]),
        ),
      )
      .strict()
      .optional(),
  })
  .strict();

@Injectable()
export class CatalogAdminService {
  constructor(
    private readonly db: PrismaService,
    private readonly catalog: CatalogService,
    private readonly pricing: PricingService,
    private readonly flags: FeatureFlagsService,
    private readonly audit: AuditWriter,
  ) {}

  private async queryKind(kind: CatalogKind) {
    switch (kind) {
      case "categories":
        return this.db.category.findMany({
          orderBy: [{ kind: "asc" }, { sort: "asc" }],
        });
      case "interests":
        return this.db.interest.findMany({ orderBy: { sort: "asc" } });
      case "niches":
        return this.db.niche.findMany({ orderBy: { sort: "asc" } });
      case "languages":
        return this.db.language.findMany({ orderBy: { sort: "asc" } });
      case "cities":
        return this.db.city.findMany({
          orderBy: [{ stateCode: "asc" }, { sort: "asc" }],
        });
      case "scene-comfort":
        return this.db.sceneComfortOption.findMany({
          orderBy: { sort: "asc" },
        });
      default:
        return this.db.bodyType.findMany({ orderBy: { sort: "asc" } });
    }
  }

  async list(kind: CatalogKind) {
    const rows = await this.queryKind(kind);
    if (rows.length > 0) return rows;
    const [categories, cities, languages] = await Promise.all([
      this.db.category.count(),
      this.db.city.count(),
      this.db.language.count(),
    ]);
    if (categories === 0 && cities === 0 && languages === 0) {
      await seedReferenceData(this.db, envConfig.SUPPORT_EMAIL);
      await this.catalog.invalidate();
      return this.queryKind(kind);
    }
    return rows;
  }

  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one branch per catalog kind
  private async write(
    tx: Tx,
    kind: CatalogKind,
    input: CatalogItemInput,
    id?: string,
  ) {
    const base = {
      labels: input.labels as Prisma.InputJsonValue,
      sort: input.sort,
      active: input.active,
    };
    if (kind === "cities") {
      if (!input.state || !input.stateCode)
        throw new DomainError("VALIDATION_ERROR", {
          stateCode: "Cities need state and stateCode",
        });
      const data = {
        ...base,
        state: input.state,
        stateCode: input.stateCode,
        lat: input.lat ?? null,
        lng: input.lng ?? null,
      };
      return id
        ? tx.city.update({ where: { id: Number(id) }, data })
        : tx.city.create({ data });
    }
    const key = (id ?? input.code)?.toUpperCase();
    if (!key || !/^[A-Z0-9_]{2,48}$/.test(key))
      throw new DomainError("VALIDATION_ERROR", {
        code: "Use 2–48 upper-case letters, digits or _",
      });
    switch (kind) {
      case "categories": {
        if (!input.kind && !id)
          throw new DomainError("VALIDATION_ERROR", {
            kind: "TALENT or COMPANY",
          });
        const data = {
          ...base,
          ...(input.kind ? { kind: input.kind } : {}),
          ...(input.track ? { track: input.track } : {}),
        };
        return tx.category.upsert({
          where: { code: key },
          create: { code: key, kind: input.kind ?? "TALENT", ...data },
          update: data,
        });
      }
      case "interests":
        return tx.interest.upsert({
          where: { code: key },
          create: { code: key, ...base },
          update: base,
        });
      case "niches":
        return tx.niche.upsert({
          where: { code: key },
          create: { code: key, ...base },
          update: base,
        });
      case "languages":
        return tx.language.upsert({
          where: { code: key.toLowerCase() },
          create: { code: key.toLowerCase(), ...base },
          update: base,
        });
      case "scene-comfort":
        return tx.sceneComfortOption.upsert({
          where: { code: key },
          create: { code: key, ...base },
          update: base,
        });
      default:
        return tx.bodyType.upsert({
          where: { code: key },
          create: { code: key, ...base },
          update: base,
        });
    }
  }

  async upsert(
    actor: Actor,
    kind: CatalogKind,
    input: CatalogItemInput,
    id?: string,
  ) {
    const row = await runInTransaction(async (tx) => {
      const saved = await this.write(tx, kind, input, id);
      await this.audit.write(tx, actor, {
        action: `catalog.${kind}.upsert`,
        entityType: "catalog",
        entityId: `${kind}:${id ?? input.code ?? "new"}`,
        after: saved,
      });
      return saved;
    });
    await this.catalog.invalidate();
    return row;
  }

  /** Soft delete: deactivating keeps historical profiles and listings valid. */
  async deactivate(actor: Actor, kind: CatalogKind, id: string) {
    const where = {
      code: kind === "languages" ? id.toLowerCase() : id.toUpperCase(),
    };
    const data = { active: false };
    // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one branch per catalog kind
    await runInTransaction(async (tx) => {
      const updated =
        kind === "cities"
          ? await tx.city.updateMany({ where: { id: Number(id) || -1 }, data })
          : kind === "categories"
            ? await tx.category.updateMany({ where, data })
            : kind === "interests"
              ? await tx.interest.updateMany({ where, data })
              : kind === "niches"
                ? await tx.niche.updateMany({ where, data })
                : kind === "languages"
                  ? await tx.language.updateMany({ where, data })
                  : kind === "scene-comfort"
                    ? await tx.sceneComfortOption.updateMany({ where, data })
                    : await tx.bodyType.updateMany({ where, data });
      if (updated.count === 0) throw new DomainError("NOT_FOUND");
      await this.audit.write(tx, actor, {
        action: `catalog.${kind}.deactivate`,
        entityType: "catalog",
        entityId: `${kind}:${id}`,
      });
    });
    await this.catalog.invalidate();
    return { kind, id, active: false };
  }

  pricingSettings() {
    return this.pricing.settings();
  }

  async newDisclosureVersion(
    actor: Actor,
    input: z.infer<typeof disclosureSchema>,
  ) {
    const row = await runInTransaction(async (tx) => {
      const latest = await tx.disclosureText.findFirst({
        where: { code: input.code },
        orderBy: { version: "desc" },
      });
      const created = await tx.disclosureText.create({
        data: {
          code: input.code,
          version: (latest?.version ?? 0) + 1,
          body: input.body,
        },
      });
      await this.audit.write(tx, actor, {
        action: "disclosure.new_version",
        entityType: "disclosure",
        entityId: `${input.code}:${created.version}`,
        after: created,
      });
      return created;
    });
    await this.catalog.invalidate();
    return row;
  }

  async benchmarks() {
    const rows = await this.db.rateBenchmark.findMany({
      orderBy: [{ categoryCode: "asc" }, { followerTier: "asc" }],
    });
    return rows.map((row) => ({
      ...row,
      minPaise: Number(row.minPaise),
      maxPaise: Number(row.maxPaise),
    }));
  }

  async upsertBenchmark(actor: Actor, input: z.infer<typeof benchmarkSchema>) {
    const row = await runInTransaction(async (tx) => {
      const existing = await tx.rateBenchmark.findFirst({
        where: {
          categoryCode: input.categoryCode,
          followerTier: input.followerTier,
          cityId: input.cityId ?? null,
        },
      });
      const data = {
        minPaise: BigInt(input.minPaise),
        maxPaise: BigInt(input.maxPaise),
      };
      const saved = existing
        ? await tx.rateBenchmark.update({ where: { id: existing.id }, data })
        : await tx.rateBenchmark.create({
            data: {
              categoryCode: input.categoryCode,
              followerTier: input.followerTier,
              cityId: input.cityId ?? null,
              ...data,
            },
          });
      await this.audit.write(tx, actor, {
        action: "rate_benchmark.upsert",
        entityType: "rate_benchmark",
        entityId: saved.id,
        before: existing,
        after: saved,
      });
      return saved;
    });
    return {
      ...row,
      minPaise: Number(row.minPaise),
      maxPaise: Number(row.maxPaise),
    };
  }

  async deleteBenchmark(actor: Actor, id: string) {
    await runInTransaction(async (tx) => {
      const before = await tx.rateBenchmark.findUnique({ where: { id } });
      if (!before) throw new DomainError("NOT_FOUND");
      await tx.rateBenchmark.delete({ where: { id } });
      await this.audit.write(tx, actor, {
        action: "rate_benchmark.delete",
        entityType: "rate_benchmark",
        entityId: id,
        before,
      });
    });
  }

  async setPricing(
    actor: Actor,
    input: Record<string, string | number | undefined>,
  ) {
    const before = await this.pricing.settings();
    await runInTransaction(async (tx) => {
      for (const [key, value] of Object.entries(input)) {
        if (value === undefined) continue;
        await tx.pricingSetting.upsert({
          where: { key },
          create: { key, value, updatedBy: actor.user.id },
          update: { value, updatedBy: actor.user.id },
        });
      }
      await this.audit.write(tx, actor, {
        action: "pricing.update",
        entityType: "pricing_settings",
        entityId: "pricing",
        before,
        after: input,
      });
    });
    await this.pricing.invalidate();
    return this.pricing.settings();
  }

  async appConfig() {
    const rows = await this.db.appConfig.findMany();
    return Object.fromEntries(rows.map((row) => [row.key, row.value]));
  }

  async setAppConfig(actor: Actor, input: z.infer<typeof appConfigSchema>) {
    const before = await this.appConfig();
    await runInTransaction(async (tx) => {
      for (const [key, value] of Object.entries(input)) {
        if (value === undefined) continue;
        if (value === null) {
          // The JSON column is NOT NULL: clearing a setting removes its row.
          await tx.appConfig.deleteMany({ where: { key } });
          continue;
        }
        const json = value as Prisma.InputJsonValue;
        await tx.appConfig.upsert({
          where: { key },
          create: { key, value: json, updatedBy: actor.user.id },
          update: { value: json, updatedBy: actor.user.id },
        });
      }
      await this.audit.write(tx, actor, {
        action: "app_config.update",
        entityType: "app_config",
        entityId: "app_config",
        before,
        after: input,
      });
    });
    await this.flags.invalidate();
    return this.appConfig();
  }
}

@Roles("Admin")
@Controller("api/v1/admin")
export class CatalogAdminController {
  constructor(private readonly admin: CatalogAdminService) {}

  @Permission("catalog.manage")
  @Get("catalog/:kind")
  async list(@ZParam("kind", z.enum(CATALOG_KINDS)) kind: CatalogKind) {
    return { success: true, data: { items: await this.admin.list(kind) } };
  }

  @Permission("catalog.manage")
  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(201)
  @ApiDoc({
    summary: "Create (or replace by code) a catalog item",
    tags: ["admin"],
  })
  @Post("catalog/:kind")
  async create(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("kind", z.enum(CATALOG_KINDS)) kind: CatalogKind,
    @ZBody(catalogItemSchema) body: CatalogItemInput,
  ) {
    return {
      success: true,
      data: await this.admin.upsert(auditActor(user, req), kind, body),
    };
  }

  @Permission("catalog.manage")
  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @Put("catalog/:kind/:id")
  async update(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("kind", z.enum(CATALOG_KINDS)) kind: CatalogKind,
    @ZParam("id", z.string().max(48)) id: string,
    @ZBody(catalogItemSchema) body: CatalogItemInput,
  ) {
    return {
      success: true,
      data: await this.admin.upsert(auditActor(user, req), kind, body, id),
    };
  }

  @Permission("catalog.manage")
  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @ApiDoc({
    summary: "Deactivate a catalog item (kept for history)",
    tags: ["admin"],
  })
  @Delete("catalog/:kind/:id")
  async remove(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("kind", z.enum(CATALOG_KINDS)) kind: CatalogKind,
    @ZParam("id", z.string().max(48)) id: string,
  ) {
    return {
      success: true,
      data: await this.admin.deactivate(auditActor(user, req), kind, id),
    };
  }

  @Permission("catalog.manage")
  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(201)
  @ApiDoc({
    summary: "Publish a new disclosure version (old versions are never edited)",
    tags: ["admin"],
  })
  @Post("disclosures")
  async disclosure(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZBody(disclosureSchema) body: z.infer<typeof disclosureSchema>,
  ) {
    return {
      success: true,
      data: await this.admin.newDisclosureVersion(auditActor(user, req), body),
    };
  }

  @Permission("catalog.manage")
  @Get("rate-benchmarks")
  async benchmarks() {
    return { success: true, data: { items: await this.admin.benchmarks() } };
  }

  @Permission("catalog.manage")
  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @Put("rate-benchmarks")
  async upsertBenchmark(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZBody(benchmarkSchema) body: z.infer<typeof benchmarkSchema>,
  ) {
    return {
      success: true,
      data: await this.admin.upsertBenchmark(auditActor(user, req), body),
    };
  }

  @Permission("catalog.manage")
  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @Delete("rate-benchmarks/:id")
  async deleteBenchmark(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
  ) {
    await this.admin.deleteBenchmark(auditActor(user, req), id);
    return { success: true, message: "Deleted" };
  }

  @Permission("pricing.manage")
  @Get("pricing-settings")
  async pricing() {
    return { success: true, data: await this.admin.pricingSettings() };
  }

  @Permission("pricing.manage")
  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @Put("pricing-settings")
  async setPricing(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZBody(pricingSchema) body: Record<string, string | number | undefined>,
  ) {
    return {
      success: true,
      data: await this.admin.setPricing(auditActor(user, req), body),
    };
  }

  @Permission("app_config.manage")
  @Get("app-config")
  async appConfig() {
    return { success: true, data: await this.admin.appConfig() };
  }

  @Permission("app_config.manage")
  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @Put("app-config")
  async setAppConfig(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZBody(appConfigSchema) body: z.infer<typeof appConfigSchema>,
  ) {
    return {
      success: true,
      data: await this.admin.setAppConfig(auditActor(user, req), body),
    };
  }
}
