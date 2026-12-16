/** /api/v1/admin: dashboard, users, team, audit, analytics, queues, documents, permissions. */
import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Patch,
  Post,
  Put,
  Req,
} from "@nestjs/common";
import { z } from "zod";
import type { AuthUser } from "../../common/auth/auth-user";
import { sectionsOf } from "../../common/auth/permissions";
import {
  AllowWithoutMfa,
  Permission,
  RequireReauth,
} from "../../common/decorators/access.decorators";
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
import {
  adminCursorQuery,
  isoDate,
  reasonSchema,
  uuid,
} from "../../common/dto/common.dto";
import { auditActor } from "../../common/http/audit-actor";
import { eventContext, type HttpRequest } from "../../common/http/http-adapter";
import { QUEUES, type QueueName } from "../../core/queue/queues";
import { StaffInvitesService } from "../auth/staff-invites/staff-invites.service";
import { MemberModerationService } from "../safety/member-moderation.service";
import { handleBodySchema } from "../handles/handles.dto";
import { AdminService } from "./admin.service";
import { StaffProfileService } from "./staff-profile.service";

const usersQuery = z
  .object({
    q: z.string().trim().min(2).max(100).optional(),
    type: z.enum(["TALENT", "COMPANY", "STAFF"]).optional(),
    status: z
      .enum(["ACTIVE", "SUSPENDED", "BLOCKED", "PENDING_DELETION", "DELETED"])
      .optional(),
    city: z.coerce.number().int().positive().optional(),
    verified: z.enum(["true", "false"]).optional(),
    ...adminCursorQuery,
  })
  .strict();
const searchQuery = z.object({ q: z.string().trim().min(2).max(100) }).strict();
const revenueTargetSchema = z
  .object({ paise: z.number().int().min(1).max(1e13).nullable() })
  .strict();
const staffPhoneSchema = z
  .object({
    phone: z
      .string()
      .regex(/^\+[1-9]\d{7,14}$/)
      .nullable(),
  })
  .strict();
const staffEmailSchema = z
  .object({
    newEmail: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  })
  .strict();
const staffEmailCodeSchema = z
  .object({ code: z.string().regex(/^\d{6}$/) })
  .strict();
const suspendSchema = z
  .object({
    reason: z.string().trim().min(3).max(2000),
    days: z.number().int().min(1).max(365).optional(),
  })
  .strict();
const inviteSchema = z
  .object({
    email: z.string().trim().max(254).pipe(z.email()),
    role: z.enum(["Admin", "Support"]).optional(),
    staffRoleId: z.uuid().optional(),
  })
  .strict()
  .refine((v) => v.role || v.staffRoleId, { message: "Choose a role" });
const roleSchema = z
  .object({
    role: z.enum(["Admin", "Support"]).optional(),
    staffRoleId: z.uuid().optional(),
  })
  .strict()
  .refine((v) => v.role || v.staffRoleId, { message: "Choose a role" });
const staffRoleSchema = z
  .object({
    name: z.string().trim().min(2).max(60),
    description: z.string().trim().max(200).optional(),
    sections: z.array(z.string().max(32)).max(20),
  })
  .strict();
const staffRoleUpdateSchema = staffRoleSchema.partial().strict();
const auditQuery = z
  .object({
    entityType: z.string().max(48).optional(),
    entityId: z.string().max(64).optional(),
    actorId: z.uuid().optional(),
    /** Exact action ("order.refund") or a prefix ending in a dot ("staff."). */
    action: z.string().trim().max(96).optional(),
    requestId: z.string().max(64).optional(),
    from: isoDate.optional(),
    to: isoDate.optional(),
    ...adminCursorQuery,
  })
  .strict();
const analyticsQuery = z
  .object({
    metric: z.string().trim().min(2).max(64),
    from: isoDate,
    to: isoDate,
  })
  .strict();
const queueParam = z.enum(Object.keys(QUEUES) as [QueueName, ...QueueName[]]);

@Roles("Admin", "Support")
@Controller("api/v1/admin")
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly moderation: MemberModerationService,
    private readonly invites: StaffInvitesService,
    private readonly profile: StaffProfileService,
  ) {}

  @AllowWithoutMfa()
  @ApiDoc({
    summary:
      "Permissions of the signed-in staff member (the admin UI hides the rest)",
    tags: ["admin"],
  })
  @Get("me/permissions")
  me(@CurrentUser() user: AuthUser) {
    return {
      success: true,
      data: {
        role: user.role,
        mfaEnabled: user.mfaEnabled,
        mfaMethod: user.mfaMethod,
        permissions: user.permissions,
        sections: sectionsOf(user.permissions),
        roleName: user.staffRoleName,
      },
    };
  }

  @Get("me")
  async ownProfile(@CurrentUser() user: AuthUser) {
    return { success: true, data: await this.profile.get(user) };
  }

  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @ApiDoc({ summary: "Own contact phone", tags: ["admin"] })
  @Patch("me")
  async updatePhone(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZBody(staffPhoneSchema) body: { phone: string | null },
  ) {
    return {
      success: true,
      data: await this.profile.setPhone(auditActor(user, req), body.phone),
    };
  }

  @RequireTrustedOrigin()
  @RequireReauth()
  @RateLimit("workEmailCode", "emailChange")
  @HttpCode(200)
  @ApiDoc({
    summary:
      "Start a work-email change (re-authentication required; code to the new address)",
    tags: ["admin"],
  })
  @Post("me/email")
  async startEmailChange(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZBody(staffEmailSchema) body: z.infer<typeof staffEmailSchema>,
  ) {
    return {
      success: true,
      data: await this.profile.startEmailChange(
        user,
        body.newEmail,
        eventContext(req),
      ),
    };
  }

  @RequireTrustedOrigin()
  @RequireReauth()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @Post("me/email/confirm")
  async confirmEmailChange(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZBody(staffEmailCodeSchema) body: { code: string },
  ) {
    return {
      success: true,
      data: await this.profile.confirmEmailChange(
        auditActor(user, req),
        body.code,
        eventContext(req),
      ),
    };
  }

  @RateLimit("search")
  @ApiDoc({
    summary: "Search the sections this staff member may open",
    tags: ["admin"],
  })
  @Get("search")
  async search(
    @CurrentUser() user: AuthUser,
    @ZQuery(searchQuery) query: { q: string },
  ) {
    return { success: true, data: await this.admin.search(user, query.q) };
  }

  @Permission("pricing.manage")
  @Get("revenue-target")
  async revenueTarget() {
    return {
      success: true,
      data: { revenueTargetPaise: await this.admin.revenueTarget() },
    };
  }

  @Permission("pricing.manage")
  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @Put("revenue-target")
  async setRevenueTarget(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZBody(revenueTargetSchema) body: { paise: number | null },
  ) {
    return {
      success: true,
      data: await this.admin.setRevenueTarget(
        auditActor(user, req),
        body.paise,
      ),
    };
  }

  @Permission("dashboard.read")
  @ApiDoc({
    summary: "Needs-attention counts and today's activity (cached 30 s)",
    tags: ["admin"],
  })
  @Get("dashboard")
  async dashboard() {
    return { success: true, data: await this.admin.dashboard() };
  }

  @Permission("users.read")
  @Get("users")
  async users(@ZQuery(usersQuery) query: z.infer<typeof usersQuery>) {
    return { success: true, data: await this.admin.users(query) };
  }

  @Permission("users.read")
  @ApiDoc({
    summary:
      "Member 360°: profile, sessions, applications, listings, threads, reports, ledger (audited)",
    tags: ["admin"],
  })
  @Get("users/:id")
  async user(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
  ) {
    return {
      success: true,
      data: await this.admin.user(auditActor(user, req), id),
    };
  }

  @Permission("users.moderate")
  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @ApiDoc({
    summary:
      "Rename a member's public handle (audited; skips the 30-day limit)",
    tags: ["admin"],
  })
  @Put("users/:id/handle")
  async renameHandle(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
    @ZBody(handleBodySchema) body: { handle: string },
  ) {
    return {
      success: true,
      data: await this.admin.renameHandle(
        auditActor(user, req),
        id,
        body.handle,
      ),
    };
  }

  @Permission("users.moderate")
  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @Post("users/:id/warn")
  async warn(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
    @ZBody(reasonSchema) body: { reason: string },
  ) {
    await this.moderation.warn(auditActor(user, req), id, body.reason);
    return { success: true, data: { memberId: id, warned: true } };
  }

  @Permission("users.moderate")
  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @ApiDoc({
    summary: "Suspend (read-only); optional days make it timed",
    tags: ["admin"],
  })
  @Post("users/:id/suspend")
  async suspend(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
    @ZBody(suspendSchema) body: z.infer<typeof suspendSchema>,
  ) {
    return {
      success: true,
      data: await this.moderation.setStatus(
        auditActor(user, req),
        id,
        "SUSPENDED",
        body.reason,
        { days: body.days },
      ),
    };
  }

  @Permission("users.moderate")
  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @Post("users/:id/block")
  async block(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
    @ZBody(reasonSchema) body: { reason: string },
  ) {
    return {
      success: true,
      data: await this.moderation.setStatus(
        auditActor(user, req),
        id,
        "BLOCKED",
        body.reason,
      ),
    };
  }

  @Permission("users.moderate")
  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @Post("users/:id/reactivate")
  async reactivate(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
    @ZBody(reasonSchema) body: { reason: string },
  ) {
    return {
      success: true,
      data: await this.moderation.setStatus(
        auditActor(user, req),
        id,
        "ACTIVE",
        body.reason,
      ),
    };
  }

  @Permission("users.moderate")
  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @Post("users/:id/revoke-sessions")
  async revoke(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
    @ZBody(reasonSchema) body: { reason: string },
  ) {
    return {
      success: true,
      data: await this.moderation.revokeSessions(
        auditActor(user, req),
        id,
        body.reason,
      ),
    };
  }

  @Permission("documents.view")
  @ApiDoc({ summary: "60-second document link (audited)", tags: ["admin"] })
  @Get("media/:id/view")
  async document(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
  ) {
    return {
      success: true,
      data: await this.admin.viewDocument(auditActor(user, req), id),
    };
  }

  // ------------------------------------------------------------------ Admin only

  @Permission("team.manage")
  @Get("team")
  async team() {
    return {
      success: true,
      data: {
        items: await this.admin.team(),
        invites: await this.admin.invites(),
      },
    };
  }

  @Roles("Admin")
  @Permission("team.manage")
  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(201)
  @ApiDoc({
    summary: "Invite a staff member by email (72-hour link)",
    tags: ["admin"],
  })
  @Post("team/invites")
  async invite(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZBody(inviteSchema) body: z.infer<typeof inviteSchema>,
  ) {
    const next = await this.admin.resolveStaffRole(body);
    return {
      success: true,
      data: await this.invites.invite(
        user,
        { email: body.email, ...next },
        {
          ip: auditActor(user, req).ip,
          userAgent: req.headers["user-agent"],
        },
      ),
    };
  }

  @Roles("Admin")
  @Permission("team.manage")
  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @Delete("team/invites/:id")
  async revokeInvite(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
  ) {
    await this.admin.revokeInvite(auditActor(user, req), id);
    return { success: true, message: "Invite revoked" };
  }

  @Permission("team.manage")
  @Get("roles")
  async roles() {
    return { success: true, data: { items: await this.admin.roles() } };
  }

  @Roles("Admin")
  @Permission("team.manage")
  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(201)
  @ApiDoc({
    summary: "Create a staff role (the admin sections it opens)",
    tags: ["admin"],
  })
  @Post("roles")
  async createRole(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZBody(staffRoleSchema) body: z.infer<typeof staffRoleSchema>,
  ) {
    return {
      success: true,
      data: await this.admin.createRole(auditActor(user, req), body),
    };
  }

  @Roles("Admin")
  @Permission("team.manage")
  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @Put("roles/:id")
  async updateRole(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
    @ZBody(staffRoleUpdateSchema) body: z.infer<typeof staffRoleUpdateSchema>,
  ) {
    return {
      success: true,
      data: await this.admin.updateRole(auditActor(user, req), id, body),
    };
  }

  @Roles("Admin")
  @Permission("team.manage")
  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @Delete("roles/:id")
  async deleteRole(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
  ) {
    await this.admin.deleteRole(auditActor(user, req), id);
    return { success: true, message: "Role deleted" };
  }

  @Roles("Admin")
  @Permission("team.manage")
  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @Patch("team/:id")
  async role(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
    @ZBody(roleSchema) body: z.infer<typeof roleSchema>,
  ) {
    return {
      success: true,
      data: await this.admin.changeRole(auditActor(user, req), id, body),
    };
  }

  @Roles("Admin")
  @Permission("team.manage")
  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @Post("team/:id/deactivate")
  async deactivate(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
    @ZBody(reasonSchema) body: { reason: string },
  ) {
    return {
      success: true,
      data: await this.admin.deactivateStaff(
        auditActor(user, req),
        id,
        body.reason,
      ),
    };
  }

  @Roles("Admin")
  @Permission("audit.read")
  @Get("audit-logs")
  async auditLogs(@ZQuery(auditQuery) query: z.infer<typeof auditQuery>) {
    return { success: true, data: await this.admin.auditLogs(query) };
  }

  @Permission("analytics.read")
  @ApiDoc({
    summary: "Daily metric series from daily_metrics",
    tags: ["admin"],
  })
  @Get("analytics")
  async analytics(
    @ZQuery(analyticsQuery) query: z.infer<typeof analyticsQuery>,
  ) {
    return { success: true, data: await this.admin.analytics(query) };
  }

  @Permission("queues.read")
  @ApiDoc({
    summary: "Job counts per queue (Support: read-only)",
    tags: ["admin"],
  })
  @Get("queues")
  async queues() {
    return { success: true, data: { items: await this.admin.queueStats() } };
  }

  @Permission("queues.read")
  @Get("queues/:queue/failed")
  async failed(@ZParam("queue", queueParam) queue: QueueName) {
    return {
      success: true,
      data: { items: await this.admin.failedJobs(queue) },
    };
  }

  @Roles("Admin")
  @Permission("queues.manage")
  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @Post("queues/:queue/jobs/:jobId/retry")
  async retry(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("queue", queueParam) queue: QueueName,
    @ZParam("jobId", z.string().max(200)) jobId: string,
  ) {
    return {
      success: true,
      data: await this.admin.retryJob(auditActor(user, req), queue, jobId),
    };
  }
}
