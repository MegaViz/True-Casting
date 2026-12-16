/** Member-side verification: company GSTIN, talent KYC, guardian consent, adult hand-over. */
import { Controller, Get, HttpCode, Post, Req } from "@nestjs/common";
import type { AuthUser } from "../../common/auth/auth-user";
import {
  AccountType,
  CompanyOwner,
} from "../../common/decorators/access.decorators";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RateLimit } from "../../common/decorators/rate-limit.decorator";
import { RequireTrustedOrigin } from "../../common/decorators/trusted-origin.decorator";
import { ApiDoc, ZBody } from "../../common/decorators/validation.decorators";
import { clientIp, type HttpRequest } from "../../common/http/http-adapter";
import {
  type CompanyVerificationDto,
  companyVerificationSchema,
  type GuardianConsentDto,
  guardianConsentSchema,
  type KycSubmissionDto,
  kycSubmissionSchema,
  type RepresentativeIdDto,
  representativeIdSchema,
} from "./dto/verification.dto";
import { RepresentativeIdService } from "./representative-id.service";
import { VerificationService } from "./verification.service";

@Controller("api/v1")
export class VerificationController {
  constructor(
    private readonly verification: VerificationService,
    private readonly representatives: RepresentativeIdService,
  ) {}

  @AccountType("COMPANY")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(201)
  @ApiDoc({
    summary: "Submit GSTIN + documents for review (one open request at a time)",
    tags: ["verification"],
  })
  @CompanyOwner()
  @Post("company/me/verification")
  async submitCompany(
    @CurrentUser() user: AuthUser,
    @ZBody(companyVerificationSchema) body: CompanyVerificationDto,
  ) {
    return {
      success: true,
      data: await this.verification.submitCompany(user, body),
    };
  }

  @AccountType("COMPANY")
  @ApiDoc({
    summary: "Verification status with the rejection reason, if any",
    tags: ["verification"],
  })
  @Get("company/me/verification")
  async companyStatus(@CurrentUser() user: AuthUser) {
    return { success: true, data: await this.verification.companyStatus(user) };
  }

  @AccountType("COMPANY")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(201)
  @ApiDoc({
    summary: "Submit the representative's ID (optional, unlocks nothing)",
    tags: ["verification"],
  })
  @CompanyOwner()
  @Post("company/me/representative-id")
  async submitRepresentative(
    @CurrentUser() user: AuthUser,
    @ZBody(representativeIdSchema) body: RepresentativeIdDto,
  ) {
    return {
      success: true,
      data: await this.representatives.submit(user, body),
    };
  }

  @AccountType("COMPANY")
  @Get("company/me/representative-id")
  async representative(@CurrentUser() user: AuthUser) {
    return { success: true, data: await this.representatives.latest(user) };
  }

  @AccountType("TALENT")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(201)
  @ApiDoc({
    summary:
      "Submit KYC (masked Aadhaar or PAN); minors submit GUARDIAN and CHILD",
    tags: ["verification"],
  })
  @Post("kyc/submissions")
  async submitKyc(
    @CurrentUser() user: AuthUser,
    @ZBody(kycSubmissionSchema) body: KycSubmissionDto,
  ) {
    return {
      success: true,
      data: await this.verification.submitKyc(user, body),
    };
  }

  @AccountType("TALENT")
  @Get("kyc/submissions/mine")
  async mine(@CurrentUser() user: AuthUser) {
    return {
      success: true,
      data: { items: await this.verification.mySubmissions(user) },
    };
  }

  @AccountType("TALENT")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(201)
  @ApiDoc({
    summary:
      "Guardian consent for a minor (requires GUARDIAN and CHILD KYC submissions)",
    tags: ["verification"],
  })
  @Post("guardian-consent")
  async guardian(
    @CurrentUser() user: AuthUser,
    @ZBody(guardianConsentSchema) body: GuardianConsentDto,
    @Req() req: HttpRequest,
  ) {
    return {
      success: true,
      data: await this.verification.submitGuardianConsent(user, body, {
        ip: clientIp(req),
        userAgent: req.headers["user-agent"],
      }),
    };
  }

  @AccountType("TALENT")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @ApiDoc({
    summary: "Switch a profile that turned 18 to adult mode (own KYC required)",
    tags: ["verification"],
  })
  @Post("talent/me/adult-handover")
  async handover(@CurrentUser() user: AuthUser) {
    return { success: true, data: await this.verification.adultHandover(user) };
  }
}
