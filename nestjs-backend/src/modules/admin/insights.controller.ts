/** /api/v1/admin: leadership insights, system health, errors, events, member timeline. */
import { Controller, Get, HttpCode, Post, Req } from "@nestjs/common";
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
  ZQuery,
} from "../../common/decorators/validation.decorators";
import { adminCursorQuery, uuid } from "../../common/dto/common.dto";
import { auditActor } from "../../common/http/audit-actor";
import type { HttpRequest } from "../../common/http/http-adapter";
import { DOMAIN_EVENTS } from "../../core/events/domain-events";
import {
  INSIGHT_VIEWS,
  InsightsService,
  type InsightView,
} from "./insights.service";
import { SystemService } from "./system.service";

const insightQuery = z
  .object({
    days: z
      .enum(["7", "30", "90", "365"])
      .default("30")
      .transform((value) => Number(value)),
  })
  .strict();
const errorsQuery = z
  .object({
    status: z.enum(["open", "resolved"]).default("open"),
    source: z.enum(["API", "JOB"]).optional(),
    ...adminCursorQuery,
  })
  .strict();
const eventsQuery = z
  .object({
    type: z.enum(DOMAIN_EVENTS).optional(),
    aggregateId: z.string().max(64).optional(),
    ...adminCursorQuery,
  })
  .strict();
const timelineQuery = z
  .object({
    kind: z
      .enum([
        "ACCOUNT",
        "ACTIVITY",
        "VERIFICATION",
        "APPLICATION",
        "POST",
        "INVITATION",
        "CHAT",
        "CREDITS",
        "PAYMENT",
        "SAFETY",
        "SUPPORT",
      ])
      .optional(),
    ...adminCursorQuery,
  })
  .strict();

@Roles("Admin", "Support")
@Controller("api/v1/admin")
export class InsightsController {
  constructor(
    private readonly insights: InsightsService,
    private readonly system: SystemService,
  ) {}

  @Permission("analytics.read")
  @ApiDoc({
    summary: `Leadership insights: ${INSIGHT_VIEWS.join(", ")} (cached 5 minutes)`,
    tags: ["admin"],
  })
  @Get("insights/:view")
  async view(
    @ZParam("view", z.enum(INSIGHT_VIEWS)) view: InsightView,
    @ZQuery(insightQuery) query: { days: number },
  ) {
    return {
      success: true,
      data: await this.insights.view(view, query.days),
    };
  }

  @Permission("listings.moderate")
  @Get("listings/:id/performance")
  async listing(@ZParam("id", uuid) id: string) {
    return { success: true, data: await this.insights.listing(id) };
  }

  @Roles("Admin")
  @Permission("audit.read")
  @ApiDoc({
    summary: "Alerts and system health (cached 30 s)",
    tags: ["admin"],
  })
  @Get("system/health")
  async health() {
    return { success: true, data: await this.system.health() };
  }

  @Roles("Admin")
  @Permission("audit.read")
  @ApiDoc({ summary: "Server errors grouped by cause", tags: ["admin"] })
  @Get("system/errors")
  async errors(@ZQuery(errorsQuery) query: z.infer<typeof errorsQuery>) {
    return { success: true, data: await this.system.errors(query) };
  }

  @Roles("Admin")
  @Permission("audit.read")
  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @Post("system/errors/:fingerprint/resolve")
  async resolve(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("fingerprint", z.string().regex(/^[0-9a-f]{32}$/))
    fingerprint: string,
    @ZBody(z.object({}).strict()) _body: Record<string, never>,
  ) {
    return {
      success: true,
      data: await this.system.resolveError(auditActor(user, req), fingerprint),
    };
  }

  @Roles("Admin")
  @Permission("audit.read")
  @ApiDoc({
    summary: "Domain events of the last 7 days, without payloads",
    tags: ["admin"],
  })
  @Get("system/events")
  async events(@ZQuery(eventsQuery) query: z.infer<typeof eventsQuery>) {
    return { success: true, data: await this.system.events(query) };
  }

  @Permission("users.read")
  @ApiDoc({
    summary: "Everything one member did, newest first (audited)",
    tags: ["admin"],
  })
  @Get("users/:id/activity")
  async activity(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
    @ZQuery(timelineQuery) query: z.infer<typeof timelineQuery>,
  ) {
    return {
      success: true,
      data: await this.system.timeline(auditActor(user, req), id, query),
    };
  }
}
