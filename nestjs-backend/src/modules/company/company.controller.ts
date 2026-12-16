/** Company profile and work-email verification. */
import { Controller, Get, HttpCode, Post, Put } from "@nestjs/common";
import type { AuthUser } from "../../common/auth/auth-user";
import {
  AccountType,
  CompanyOwner,
} from "../../common/decorators/access.decorators";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RateLimit } from "../../common/decorators/rate-limit.decorator";
import { RequireTrustedOrigin } from "../../common/decorators/trusted-origin.decorator";
import { ApiDoc, ZBody } from "../../common/decorators/validation.decorators";
import { handleBodySchema } from "../handles/handles.dto";
import { CompanyService } from "./company.service";
import {
  type UpdateCompanyDto,
  updateCompanySchema,
  workEmailCodeSchema,
} from "./dto/company.dto";

@AccountType("COMPANY")
@Controller("api/v1/company/me")
export class CompanyController {
  constructor(private readonly company: CompanyService) {}

  @ApiDoc({
    summary: "Own company profile with onboarding status",
    tags: ["company"],
  })
  @Get()
  async me(@CurrentUser() user: AuthUser) {
    return { success: true, data: await this.company.getMe(user) };
  }

  @RequireTrustedOrigin()
  @CompanyOwner()
  @RateLimit("memberWrite")
  @ApiDoc({
    summary: "Update the company profile; a new work email must be re-verified",
    tags: ["company"],
  })
  @Put()
  async update(
    @CurrentUser() user: AuthUser,
    @ZBody(updateCompanySchema) body: UpdateCompanyDto,
  ) {
    return { success: true, data: await this.company.updateMe(user, body) };
  }

  @RequireTrustedOrigin()
  @CompanyOwner()
  @RateLimit("memberWrite")
  @ApiDoc({
    summary:
      "Change the public /c/ handle (once per 30 days; the old handle redirects)",
    tags: ["company"],
  })
  @Put("handle")
  async handle(
    @CurrentUser() user: AuthUser,
    @ZBody(handleBodySchema) body: { handle: string },
  ) {
    return {
      success: true,
      data: await this.company.updateHandle(user, body.handle),
    };
  }

  @RequireTrustedOrigin()
  @CompanyOwner()
  @RateLimit("workEmailCode")
  @HttpCode(200)
  @ApiDoc({
    summary: "Email a 6-digit code to the work email (10 minutes)",
    tags: ["company"],
  })
  @Post("work-email/send-code")
  async sendCode(@CurrentUser() user: AuthUser) {
    return { success: true, data: await this.company.sendWorkEmailCode(user) };
  }

  @RequireTrustedOrigin()
  @CompanyOwner()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @Post("work-email/verify")
  async verify(
    @CurrentUser() user: AuthUser,
    @ZBody(workEmailCodeSchema) body: { code: string },
  ) {
    return {
      success: true,
      data: await this.company.verifyWorkEmail(user, body.code),
    };
  }
}
