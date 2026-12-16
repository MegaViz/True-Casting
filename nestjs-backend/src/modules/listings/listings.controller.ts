/** Company listing workflow, admin moderation and the public share view. */
import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Patch,
  Post,
  Put,
  Req,
  Res,
} from "@nestjs/common";
import { z } from "zod";
import type { AuthUser } from "../../common/auth/auth-user";
import {
  AccountType,
  Permission,
} from "../../common/decorators/access.decorators";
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
import { reasonSchema, uuid } from "../../common/dto/common.dto";
import { auditActor } from "../../common/http/audit-actor";
import type { HttpReply, HttpRequest } from "../../common/http/http-adapter";
import { sendPublicCached } from "../../common/http/http-cache";
import {
  type AdminListingsQuery,
  adminListingsQuery,
  createListingSchema,
  featureSchema,
  type MineQuery,
  mineQuery,
  type PatchListingDto,
  type PutRolesDto,
  patchListingSchema,
  putRolesSchema,
} from "./dto/listings.dto";
import { ListingsService } from "./listings.service";

@AccountType("COMPANY")
@Controller("api/v1/listings")
export class ListingsController {
  constructor(private readonly listings: ListingsService) {}

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(201)
  @ApiDoc({
    summary: "Create a DRAFT (casting calls require a verified company)",
    tags: ["listings"],
  })
  @Post()
  async create(
    @CurrentUser() user: AuthUser,
    @ZBody(createListingSchema) body: { type: "COLLAB" | "CASTING" },
  ) {
    return { success: true, data: await this.listings.create(user, body.type) };
  }

  @ApiDoc({
    summary: "Own listings, newest activity first",
    tags: ["listings"],
  })
  @Get("mine")
  async mine(
    @CurrentUser() user: AuthUser,
    @ZQuery(mineQuery) query: MineQuery,
  ) {
    return { success: true, data: await this.listings.mine(user, query) };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @ApiDoc({ summary: "Delete an unused draft listing", tags: ["listings"] })
  @Delete(":id")
  async deleteDraft(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
  ) {
    await this.listings.deleteDraft(user, id);
    return { success: true, message: "Draft deleted" };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @ApiDoc({
    summary:
      "Step save (send the current version; 409 VERSION_CONFLICT on a stale one)",
    tags: ["listings"],
  })
  @Patch(":id")
  async patch(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
    @ZBody(patchListingSchema) body: PatchListingDto,
  ) {
    return { success: true, data: await this.listings.patch(user, id, body) };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @ApiDoc({ summary: "Replace casting roles", tags: ["listings"] })
  @Put(":id/roles")
  async roles(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
    @ZBody(putRolesSchema) body: PutRolesDto,
  ) {
    return {
      success: true,
      data: await this.listings.putRoles(user, id, body),
    };
  }

  @ApiDoc({
    summary: "Owner preview with the problems that would block submission",
    tags: ["listings"],
  })
  @Get(":id/preview")
  async preview(@CurrentUser() user: AuthUser, @ZParam("id", uuid) id: string) {
    return { success: true, data: await this.listings.preview(user, id) };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @ApiDoc({
    summary: "Submit for review (DRAFT|REJECTED → UNDER_REVIEW)",
    tags: ["listings"],
  })
  @Post(":id/submit")
  async submit(@CurrentUser() user: AuthUser, @ZParam("id", uuid) id: string) {
    return { success: true, data: await this.listings.submit(user, id) };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @ApiDoc({
    summary:
      "Take a live post offline to edit it (LIVE → DRAFT); it needs approval again",
    tags: ["listings"],
  })
  @Post(":id/revise")
  async revise(@CurrentUser() user: AuthUser, @ZParam("id", uuid) id: string) {
    return { success: true, data: await this.listings.revise(user, id) };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @Post(":id/close")
  async close(@CurrentUser() user: AuthUser, @ZParam("id", uuid) id: string) {
    return { success: true, data: await this.listings.close(user, id) };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @Post(":id/complete")
  async complete(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
  ) {
    return { success: true, data: await this.listings.complete(user, id) };
  }
}

@Roles("Admin", "Support")
@Permission("listings.moderate")
@Controller("api/v1/admin/listings")
export class ListingsAdminController {
  constructor(private readonly listings: ListingsService) {}

  @ApiDoc({
    summary: "Moderation queue (UNDER_REVIEW oldest first)",
    tags: ["admin"],
  })
  @Get()
  async list(@ZQuery(adminListingsQuery) query: AdminListingsQuery) {
    return { success: true, data: await this.listings.adminList(query) };
  }

  @Get(":id")
  async detail(@ZParam("id", uuid) id: string) {
    return { success: true, data: await this.listings.adminDetail(id) };
  }

  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @Post(":id/approve")
  async approve(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
  ) {
    return {
      success: true,
      data: await this.listings.approve(auditActor(user, req), id),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @Post(":id/reject")
  async reject(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
    @ZBody(reasonSchema) body: { reason: string },
  ) {
    return {
      success: true,
      data: await this.listings.reject(auditActor(user, req), id, body.reason),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @Post(":id/remove")
  async remove(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
    @ZBody(reasonSchema) body: { reason: string },
  ) {
    return {
      success: true,
      data: await this.listings.remove(auditActor(user, req), id, body.reason),
    };
  }

  @Roles("Admin")
  @Permission("listings.feature")
  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @ApiDoc({
    summary: "Complimentary featured placement (Admin)",
    tags: ["admin"],
  })
  @Post(":id/feature")
  async feature(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
    @ZBody(featureSchema) body: { days: number; reason?: string },
  ) {
    return {
      success: true,
      data: await this.listings.adminFeature(
        auditActor(user, req),
        id,
        body.days,
        body.reason,
      ),
    };
  }
}

const publicListingSlug = z.string().regex(/^[a-z0-9-]{3,160}$/);
const publicListingIndexQuery = z
  .object({
    after: publicListingSlug.optional(),
    type: z.enum(["COLLAB", "CASTING"]).optional(),
    limit: z.coerce.number().int().min(1).max(2500).default(2500),
  })
  .strict();

@Public()
@Controller("api/v1/public/listings")
export class ListingsPublicController {
  constructor(private readonly listings: ListingsService) {}

  @RateLimit("publicRead")
  @ApiDoc({
    summary: "Index of public LIVE listing shares",
    tags: ["public"],
  })
  @Get("index/shares")
  async index(
    @ZQuery(publicListingIndexQuery)
    query: z.infer<typeof publicListingIndexQuery>,
    @Req() req: HttpRequest,
    @Res({ passthrough: true }) reply: HttpReply,
  ) {
    return sendPublicCached(req, reply, {
      success: true,
      data: await this.listings.publicShareIndex(query),
    });
  }

  @RateLimit("publicRead")
  @ApiDoc({
    summary: "Share-link preview of a LIVE listing (no budget details)",
    tags: ["public"],
  })
  @Get(":slug")
  async bySlug(
    @ZParam("slug", publicListingSlug) slug: string,
    @Req() req: HttpRequest,
    @Res({ passthrough: true }) reply: HttpReply,
  ) {
    return sendPublicCached(req, reply, {
      success: true,
      data: await this.listings.publicBySlug(slug),
    });
  }
}
