import { Controller, Get, HttpCode, Post, Req, Res } from "@nestjs/common";
import { Public } from "../../common/decorators/public.decorator";
import { RateLimit } from "../../common/decorators/rate-limit.decorator";
import { RequireTrustedOrigin } from "../../common/decorators/trusted-origin.decorator";
import {
  ApiDoc,
  ZBody,
  ZParam,
} from "../../common/decorators/validation.decorators";
import {
  type HttpReply,
  type HttpRequest,
  toSessionContext,
} from "../../common/http/http-adapter";
import { issueSession } from "../../shared/utils/auth-session.util";
import { ConsentsService } from "../accounts/consents.service";
import { CompanyTeamService } from "../company/company-team.service";
import { sessionBody } from "./auth.controller";
import {
  type CompanyInviteAcceptDto,
  companyInviteAcceptSchema,
  companyInviteToken,
} from "./dto/auth.dto";
import { normalisePhone, OtpService } from "./otp/otp.service";

@Controller(["api/auth/company-invites", "api/v1/auth/company-invites"])
export class CompanyInvitesController {
  constructor(
    private readonly team: CompanyTeamService,
    private readonly otp: OtpService,
    private readonly consents: ConsentsService,
  ) {}

  @Public()
  @RateLimit("tokenRedeem")
  @ApiDoc({ summary: "Preview a company invitation", tags: ["auth"] })
  @Get(":token")
  async preview(
    @ZParam("token", companyInviteToken) token: string,
    @Res({ passthrough: true }) reply: HttpReply,
  ) {
    reply.header("cache-control", "no-store");
    return { success: true, data: await this.team.preview(token) };
  }

  @Public()
  @RequireTrustedOrigin()
  @RateLimit("tokenRedeem", "otpVerifyIp")
  @HttpCode(200)
  @ApiDoc({
    summary: "Join the company using a new phone number",
    tags: ["auth"],
  })
  @Post("accept")
  async accept(
    @ZBody(companyInviteAcceptSchema) input: CompanyInviteAcceptDto,
    @Req() req: HttpRequest,
    @Res({ passthrough: true }) reply: HttpReply,
  ) {
    await this.team.preview(input.token);
    const phone = normalisePhone(input.phone);
    await this.otp.checkRegistrationCode(phone, input.code);
    const context = toSessionContext(req, reply, { deviceId: input.deviceId });
    const member = await this.team.accept(input.token, phone, (tx, id) =>
      this.consents.recordSignupConsents(tx, id, input.consents, context),
    );
    return {
      success: true,
      data: sessionBody(member, await issueSession(member, context)),
    };
  }
}
