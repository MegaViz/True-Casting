/** Banners for apps and the landing page, admin banner CRUD, and the contact form. */
import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Post,
  Put,
  Req,
  Res,
} from "@nestjs/common";
import { z } from "zod";
import type { AuthUser } from "../../common/auth/auth-user";
import { Permission } from "../../common/decorators/access.decorators";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Public } from "../../common/decorators/public.decorator";
import { RateLimit } from "../../common/decorators/rate-limit.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { RequireTrustedOrigin } from "../../common/decorators/trusted-origin.decorator";
import {
  ApiDoc,
  ZBody,
  ZParam,
  ZQuery,
} from "../../common/decorators/validation.decorators";
import { uuid } from "../../common/dto/common.dto";
import { auditActor } from "../../common/http/audit-actor";
import {
  clientIp,
  type HttpReply,
  type HttpRequest,
} from "../../common/http/http-adapter";
import { sendPublicCached } from "../../common/http/http-cache";
import { resolveLocale } from "../../core/i18n/i18n.service";
import { type BannerInput, ContentService } from "./content.service";

const placements = z.enum([
  "TALENT_HOME",
  "COMPANY_HOME",
  "COLLAB_FEED",
  "CASTING_FEED",
  "WEB_LANDING",
]);
const bannerSchema = z
  .object({
    title: z.string().trim().min(2).max(120),
    imageMediaId: z.uuid(),
    deepLink: z.string().trim().max(300).nullish(),
    placement: placements,
    audience: z.enum(["ALL", "TALENT", "COMPANY"]).default("ALL"),
    locales: z
      .array(z.enum(["en", "te", "hi"]))
      .max(3)
      .default([]),
    startsAt: z.iso.datetime(),
    endsAt: z.iso.datetime(),
    sort: z.number().int().min(0).max(1000).default(0),
    active: z.boolean().default(true),
  })
  .strict()
  .refine((v) => v.startsAt < v.endsAt, {
    message: "endsAt must be after startsAt",
    path: ["endsAt"],
  });
const contactSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().max(254).pipe(z.email()),
    topic: z.enum([
      "GENERAL",
      "TALENT",
      "COMPANY",
      "SAFETY",
      "BILLING",
      "PRESS",
      "GRIEVANCE",
    ]),
    message: z.string().trim().min(10).max(4000),
    captchaToken: z.string().max(2048).optional(),
  })
  .strict();

@Controller("api/v1")
export class ContentController {
  constructor(private readonly content: ContentService) {}

  @ApiDoc({
    summary: "Active banners for a placement (cached 5 minutes)",
    tags: ["content"],
  })
  @Get("banners")
  async banners(
    @CurrentUser() user: AuthUser,
    @ZQuery(z.object({ placement: placements }).strict()) query: {
      placement: z.infer<typeof placements>;
    },
  ) {
    return {
      success: true,
      data: { items: await this.content.banners(user, query.placement) },
    };
  }

  @Public()
  @RateLimit("publicRead")
  @Get("public/banners")
  async publicBanners(
    @Req() req: HttpRequest,
    @Res({ passthrough: true }) reply: HttpReply,
  ) {
    const locale = resolveLocale(undefined, req.headers["accept-language"]);
    const items = await this.content.publicBanners(
      "WEB_LANDING",
      locale,
      "ALL",
    );
    return sendPublicCached(req, reply, { success: true, data: { items } });
  }

  @Public()
  @RequireTrustedOrigin()
  @RateLimit("contact")
  @HttpCode(202)
  @ApiDoc({
    summary: "Landing-page contact form (emailed to support)",
    tags: ["public"],
  })
  @Post("public/contact")
  async contact(
    @ZBody(contactSchema) body: z.infer<typeof contactSchema>,
    @Req() req: HttpRequest,
  ) {
    return {
      success: true,
      data: await this.content.contact(body, clientIp(req)),
    };
  }
}

@Roles("Admin")
@Permission("banners.manage")
@Controller("api/v1/admin/banners")
export class BannersAdminController {
  constructor(private readonly content: ContentService) {}

  @Get()
  async list() {
    return { success: true, data: { items: await this.content.adminList() } };
  }

  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(201)
  @Post()
  async create(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZBody(bannerSchema) body: BannerInput,
  ) {
    return {
      success: true,
      data: await this.content.create(auditActor(user, req), body),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @Put(":id")
  async update(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
    @ZBody(bannerSchema) body: BannerInput,
  ) {
    return {
      success: true,
      data: await this.content.update(auditActor(user, req), id, body),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @Delete(":id")
  async remove(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
  ) {
    await this.content.remove(auditActor(user, req), id);
    return { success: true, message: "Banner deleted" };
  }
}
