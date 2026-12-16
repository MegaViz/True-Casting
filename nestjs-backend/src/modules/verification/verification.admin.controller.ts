/** Admin review queues: /api/v1/admin/verifications/{companies|kyc|minors}. */
import { Controller, Get, HttpCode, Post, Req } from "@nestjs/common";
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
import { reasonSchema, uuid } from "../../common/dto/common.dto";
import { auditActor } from "../../common/http/audit-actor";
import type { HttpRequest } from "../../common/http/http-adapter";
import {
  type AdminQueueQuery,
  adminQueueQuery,
  type VerificationType,
  verificationTypeParam,
} from "./dto/verification.dto";
import { RepresentativeIdService } from "./representative-id.service";
import { VerificationQueueService } from "./verification.queue";
import { VerificationService } from "./verification.service";

@Roles("Admin", "Support")
@Permission("verifications.review")
@Controller("api/v1/admin/verifications")
export class VerificationAdminController {
  constructor(
    private readonly verification: VerificationService,
    private readonly queues: VerificationQueueService,
    private readonly representatives: RepresentativeIdService,
  ) {}

  private decide(
    actor: ReturnType<typeof auditActor>,
    type: VerificationType,
    id: string,
    decision: "APPROVED" | "REJECTED",
    reason = "",
  ) {
    switch (type) {
      case "companies":
        return decision === "APPROVED"
          ? this.verification.approveCompany(actor, id)
          : this.verification.rejectCompany(actor, id, reason);
      case "kyc":
        return this.verification.decideKyc(
          actor,
          id,
          decision,
          reason || undefined,
        );
      case "minors":
        return this.verification.decideGuardian(
          actor,
          id,
          decision,
          reason || undefined,
        );
      default:
        return this.representatives.decide(
          actor,
          id,
          decision,
          reason || undefined,
        );
    }
  }

  @ApiDoc({ summary: "Review queue, oldest first", tags: ["admin"] })
  @Get(":type")
  async queue(
    @ZParam("type", verificationTypeParam) type: VerificationType,
    @ZQuery(adminQueueQuery) query: AdminQueueQuery,
  ) {
    return { success: true, data: await this.queues.queue(type, query) };
  }

  @Permission("documents.view")
  @ApiDoc({
    summary: "Generated guardian consent PDF, base64 (audited)",
    tags: ["admin"],
  })
  @Get("minors/:id/consent.pdf")
  async consentPdf(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
  ) {
    return {
      success: true,
      data: await this.verification.consentPdf(auditActor(user, req), id),
    };
  }

  @ApiDoc({
    summary: "Detail with 60-second document URLs (every view audited)",
    tags: ["admin"],
  })
  @Get(":type/:id")
  async detail(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("type", verificationTypeParam) type: VerificationType,
    @ZParam("id", uuid) id: string,
  ) {
    return {
      success: true,
      data: await this.verification.detail(auditActor(user, req), type, id),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @Post(":type/:id/approve")
  async approve(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("type", verificationTypeParam) type: VerificationType,
    @ZParam("id", uuid) id: string,
  ) {
    return {
      success: true,
      data: await this.decide(auditActor(user, req), type, id, "APPROVED"),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @ApiDoc({
    summary: "Reject with a reason shown to the member",
    tags: ["admin"],
  })
  @Post(":type/:id/reject")
  async reject(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("type", verificationTypeParam) type: VerificationType,
    @ZParam("id", uuid) id: string,
    @ZBody(reasonSchema) body: { reason: string },
  ) {
    return {
      success: true,
      data: await this.decide(
        auditActor(user, req),
        type,
        id,
        "REJECTED",
        body.reason,
      ),
    };
  }
}
