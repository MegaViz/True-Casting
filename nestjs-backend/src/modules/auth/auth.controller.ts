/**
 * /api/auth endpoints (also reachable under /api/v1/auth). Every mutation is
 * rate limited and CSRF origin-checked when cookies are present; business
 * rules live in AuthService / OtpService / MfaService / StaffInvitesService.
 *
 * Mobile clients send `X-Client: mobile`: the refresh token is returned in
 * the body (`refreshToken`) and accepted from the body; no cookie is set.
 */
import { Controller, Get, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Member } from "@prisma/client";
import type { AuthUser } from "../../common/auth/auth-user";
import {
  AllowSuspended,
  AllowWithoutMfa,
  RequireReauth,
} from "../../common/decorators/access.decorators";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Public } from "../../common/decorators/public.decorator";
import { RateLimit } from "../../common/decorators/rate-limit.decorator";
import { RequireTrustedOrigin } from "../../common/decorators/trusted-origin.decorator";
import { ApiDoc, ZBody } from "../../common/decorators/validation.decorators";
import {
  clientIp,
  eventContext,
  type HttpReply,
  type HttpRequest,
  toSessionContext,
} from "../../common/http/http-adapter";
import { envConfig } from "../../config/env.validation";
import { FeatureFlagsService } from "../../core/config/feature-flags.service";
import {
  type IssuedSession,
  publicMember,
} from "../../shared/utils/auth-session.util";
import { AuthService, type SignInResult } from "./auth.service";
import {
  type AcceptInviteDto,
  acceptInviteSchema,
  changePasswordSchema,
  checkAccountSchema,
  emailOnlySchema,
  type GoogleSignInDto,
  googleSignInSchema,
  type MfaVerifyDto,
  mfaEmailSendSchema,
  mfaVerifySchema,
  type OtpRequestDto,
  type OtpVerifyDto,
  otpRequestSchema,
  otpVerifySchema,
  refreshSchema,
  resetPasswordSchema,
  type SignInDto,
  type SignUpDto,
  signInSchema,
  signUpSchema,
  verifyEmailSchema,
} from "./dto/auth.dto";
import { GoogleAuthService } from "./google/google-auth.service";
import { MfaService } from "./mfa/mfa.service";
import { OtpService } from "./otp/otp.service";
import { StaffInvitesService } from "./staff-invites/staff-invites.service";

export const sessionBody = (member: Member, session: IssuedSession) => ({
  accessToken: session.accessToken,
  tokenType: "Bearer",
  expiresIn: session.expiresIn,
  ...(session.refreshToken
    ? {
        refreshToken: session.refreshToken,
        refreshExpiresAt: session.refreshExpiresAt.toISOString(),
      }
    : {}),
  user: publicMember(member),
});

/** The response of any first or second factor: a session, or a challenge for the next step. */
export const signInBody = (
  result: SignInResult,
  extra: Record<string, unknown> = {},
) => {
  if (result.kind === "mfa") {
    const { kind: _kind, ...challenge } = result;
    return { ...challenge, ...extra };
  }
  return { ...sessionBody(result.member, result.session), ...extra };
};

@Controller(["api/auth", "api/v1/auth"])
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly otp: OtpService,
    private readonly mfa: MfaService,
    private readonly invites: StaffInvitesService,
    private readonly google: GoogleAuthService,
    private readonly flags: FeatureFlagsService,
  ) {}

  @Public()
  @RequireTrustedOrigin()
  @RateLimit("signUp")
  @HttpCode(201)
  @ApiDoc({
    summary:
      "Email + password sign-up (web companies; disabled unless EMAIL_SIGNUP_ENABLED)",
    tags: ["auth"],
  })
  @Post("signup")
  async signUp(
    @ZBody(signUpSchema) body: SignUpDto,
    @Req() req: HttpRequest,
    @Res({ passthrough: true }) reply: HttpReply,
  ) {
    const { member, session } = await this.auth.signUp(
      body,
      toSessionContext(req, reply),
    );
    return {
      success: true,
      message: session
        ? "Account created successfully"
        : "Account created. Check your email to verify your address.",
      data: session
        ? { ...sessionBody(member, session), requiresEmailVerification: false }
        : { user: publicMember(member), requiresEmailVerification: true },
    };
  }

  @Public()
  @RequireTrustedOrigin()
  @RateLimit("availability")
  @HttpCode(200)
  @ApiDoc({
    summary: "Username availability (email is deliberately not answered)",
    tags: ["auth"],
  })
  @Post("check-account")
  async checkAccount(@ZBody(checkAccountSchema) body: { username?: string }) {
    return { success: true, data: await this.auth.checkAvailability(body) };
  }

  @Public()
  @RequireTrustedOrigin()
  @RateLimit("signInBurst", "signIn")
  @HttpCode(200)
  @ApiDoc({
    summary:
      "Email/username + password sign-in; staff with MFA get an mfaToken",
    tags: ["auth"],
  })
  @Post("sign-in")
  async signIn(
    @ZBody(signInSchema) body: SignInDto,
    @Req() req: HttpRequest,
    @Res({ passthrough: true }) reply: HttpReply,
  ) {
    const identifier = body.identifier ?? body.email ?? body.usernameOrEmail;
    const result = await this.auth.signIn(
      String(identifier),
      body.password,
      toSessionContext(req, reply, { deviceId: body.deviceId }),
    );
    reply.header("cache-control", "no-store");
    return { success: true, data: signInBody(result) };
  }

  @Public()
  @RequireTrustedOrigin()
  @RateLimit("refresh")
  @HttpCode(200)
  @ApiDoc({
    summary: "Rotate the refresh token (cookie on web, body on mobile)",
    tags: ["auth"],
  })
  @Post("refresh")
  async refresh(
    @ZBody(refreshSchema) body: { refreshToken?: string },
    @Req() req: HttpRequest,
    @Res({ passthrough: true }) reply: HttpReply,
  ) {
    const { member, session } = await this.auth.refresh(
      toSessionContext(req, reply, { refreshToken: body.refreshToken }),
    );
    return { success: true, data: sessionBody(member, session) };
  }

  @Public()
  @RequireTrustedOrigin()
  @RateLimit("refresh")
  @HttpCode(200)
  @ApiDoc({ summary: "Revoke this session family", tags: ["auth"] })
  @Post("sign-out")
  async signOut(
    @ZBody(refreshSchema) body: { refreshToken?: string },
    @Req() req: HttpRequest,
    @Res({ passthrough: true }) reply: HttpReply,
  ) {
    await this.auth.signOut(
      toSessionContext(req, reply, { refreshToken: body.refreshToken }),
    );
    return { success: true, message: "Signed out" };
  }

  @RequireTrustedOrigin()
  @RequireReauth()
  @RateLimit("reauth", "memberWrite")
  @HttpCode(200)
  @ApiDoc({
    summary: "Change the password (ends every session)",
    tags: ["auth"],
  })
  @Post("change-password")
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZBody(changePasswordSchema)
    body: { currentPassword: string; newPassword: string },
  ) {
    await this.auth.changePassword(
      user.id,
      body.currentPassword,
      body.newPassword,
      eventContext(req),
    );
    return { success: true, message: "Password updated. Please sign in." };
  }

  @RequireTrustedOrigin()
  @RateLimit("refresh")
  @AllowSuspended()
  @AllowWithoutMfa()
  @HttpCode(200)
  @ApiDoc({ summary: "Sign out of every device", tags: ["auth"] })
  @Post("revoke-all")
  async revokeAll(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @Res({ passthrough: true }) reply: HttpReply,
  ) {
    await this.auth.signOutEverywhere(user.id, toSessionContext(req, reply));
    return { success: true, message: "Signed out of all devices" };
  }

  @AllowSuspended()
  @AllowWithoutMfa()
  @ApiDoc({ summary: "The signed-in member", tags: ["auth"] })
  @Get("me")
  async me(@CurrentUser() user: AuthUser) {
    return {
      success: true,
      data: { user: publicMember(await this.auth.memberById(user.id)) },
    };
  }

  @Public()
  @ApiDoc({ summary: "Public auth configuration", tags: ["auth"] })
  @Get("config")
  async config() {
    return {
      success: true,
      data: {
        emailVerificationRequired: envConfig.EMAIL_VERIFICATION_REQUIRED,
        emailSignupEnabled: envConfig.EMAIL_SIGNUP_ENABLED,
        googleLogin: await this.flags.isEnabled("googleLogin"),
        googleWebClientId: this.google.webClientId,
      },
    };
  }

  @Public()
  @RequireTrustedOrigin()
  @RateLimit("tokenRedeem")
  @HttpCode(200)
  @Post("verify-email")
  async verifyEmail(@ZBody(verifyEmailSchema) body: { token: string }) {
    await this.auth.verifyEmail(body.token);
    return { success: true, message: "Email verified" };
  }

  @Public()
  @RequireTrustedOrigin()
  @RateLimit("emailAction")
  @HttpCode(200)
  @Post("resend-verification")
  async resendVerification(@ZBody(emailOnlySchema) body: { email: string }) {
    await this.auth.resendVerification(body.email);
    return {
      success: true,
      message: "If that account needs verification, an email is on its way.",
    };
  }

  @Public()
  @RequireTrustedOrigin()
  @RateLimit("passwordResetIp")
  @HttpCode(200)
  @ApiDoc({
    summary:
      "Request a password reset link (same answer and same work for every address)",
    tags: ["auth"],
  })
  @Post("request-password-reset")
  async requestPasswordReset(@ZBody(emailOnlySchema) body: { email: string }) {
    await this.auth.requestPasswordReset(body.email);
    return {
      success: true,
      message:
        "If an account exists for that email, a reset link has been sent.",
    };
  }

  @Public()
  @RequireTrustedOrigin()
  @RateLimit("tokenRedeem")
  @HttpCode(200)
  @Post("reset-password")
  async resetPassword(
    @ZBody(resetPasswordSchema)
    body: {
      token: string;
      newPassword: string;
      code?: string;
      recoveryCode?: string;
    },
    @Req() req: HttpRequest,
    @Res({ passthrough: true }) reply: HttpReply,
  ) {
    reply.header("cache-control", "no-store");
    const data = await this.auth.resetPassword(
      body.token,
      body.newPassword,
      { code: body.code, recoveryCode: body.recoveryCode },
      eventContext(req),
    );
    return {
      success: true,
      message: "Password updated. Please sign in.",
      data,
    };
  }

  // ------------------------------------------------------------------ phone OTP

  @Public()
  @RequireTrustedOrigin()
  @RateLimit("otpRequestIp")
  @HttpCode(200)
  @ApiDoc({
    summary:
      "Request a sign-in code by SMS (same response for new and existing numbers)",
    tags: ["auth"],
  })
  @Post("otp/request")
  async otpRequest(
    @ZBody(otpRequestSchema) body: OtpRequestDto,
    @Req() req: HttpRequest,
  ) {
    const data = await this.otp.request({
      phone: body.phone,
      deviceId: body.deviceId,
      captchaToken: body.captchaToken,
      ip: clientIp(req),
    });
    return { success: true, data };
  }

  @Public()
  @RequireTrustedOrigin()
  @RateLimit("otpVerifyIp")
  @HttpCode(200)
  @ApiDoc({
    summary: "Verify the code; creates the member on first sign-in",
    tags: ["auth"],
  })
  @Post("otp/verify")
  async otpVerify(
    @ZBody(otpVerifySchema) body: OtpVerifyDto,
    @Req() req: HttpRequest,
    @Res({ passthrough: true }) reply: HttpReply,
  ) {
    const { result, member, isNewMember } = await this.otp.verify(
      body,
      toSessionContext(req, reply, { deviceId: body.deviceId }),
    );
    reply.header("cache-control", "no-store");
    return {
      success: true,
      data: signInBody(
        result,
        result.kind === "session"
          ? { isNewMember, onboardingStep: member.onboardingStep }
          : {},
      ),
    };
  }

  // ------------------------------------------------------------------ Google

  @Public()
  @RequireTrustedOrigin()
  @RateLimit("googleSignIn")
  @HttpCode(200)
  @ApiDoc({
    summary: "Sign in with a Google ID token; creates the member on first use",
    tags: ["auth"],
  })
  @Post("google")
  async googleSignIn(
    @ZBody(googleSignInSchema) body: GoogleSignInDto,
    @Req() req: HttpRequest,
    @Res({ passthrough: true }) reply: HttpReply,
  ) {
    const { result, member, isNewMember } = await this.google.signIn(
      body,
      toSessionContext(req, reply, { deviceId: body.deviceId }),
    );
    reply.header("cache-control", "no-store");
    return {
      success: true,
      data: signInBody(
        result,
        result.kind === "session"
          ? { isNewMember, onboardingStep: member.onboardingStep }
          : {},
      ),
    };
  }

  // ------------------------------------------------------------------ second factor

  @Public()
  @RequireTrustedOrigin()
  @RateLimit("mfaVerify")
  @HttpCode(200)
  @ApiDoc({
    summary:
      "Second factor of a sign-in: authenticator or emailed code, or a recovery code",
    tags: ["auth"],
  })
  @Post("mfa/verify")
  async mfaVerify(
    @ZBody(mfaVerifySchema) body: MfaVerifyDto,
    @Req() req: HttpRequest,
    @Res({ passthrough: true }) reply: HttpReply,
  ) {
    const ctx = toSessionContext(req, reply, { deviceId: body.deviceId });
    const { member, expected } = await this.mfa.verifyChallenge(body, ctx);
    this.auth.assertCanSignIn(member);
    // The versions come from the challenge: a reset or 2FA change since the first factor refuses (S3).
    const result = await this.auth.openSession(member, ctx, "mfa", expected);
    reply.header("cache-control", "no-store");
    return { success: true, data: signInBody(result) };
  }

  @Public()
  @RequireTrustedOrigin()
  @RateLimit("mfaVerify")
  @HttpCode(200)
  @ApiDoc({
    summary: "Send (or replace) the sign-in code of an EMAIL account",
    tags: ["auth"],
  })
  @Post("mfa/email/send")
  async mfaEmailSend(
    @ZBody(mfaEmailSendSchema) body: { mfaToken: string },
    @Req() req: HttpRequest,
    @Res({ passthrough: true }) reply: HttpReply,
  ) {
    reply.header("cache-control", "no-store");
    return {
      success: true,
      data: await this.mfa.resendChallengeEmail(
        body.mfaToken,
        eventContext(req),
      ),
    };
  }

  @Public()
  @RequireTrustedOrigin()
  @RateLimit("tokenRedeem")
  @HttpCode(201)
  @ApiDoc({
    summary: "Accept a staff invitation and set a password",
    tags: ["auth"],
  })
  @Post("staff/accept-invite")
  async acceptInvite(
    @ZBody(acceptInviteSchema) body: AcceptInviteDto,
    @Req() req: HttpRequest,
    @Res({ passthrough: true }) reply: HttpReply,
  ) {
    const member = await this.invites.accept(body);
    // A new member has no 2FA; setting the password just now counts as proof for enrolment.
    const result = await this.auth.openSession(
      member,
      toSessionContext(req, reply),
      "invite",
      {
        sessionVersion: member.sessionVersion,
        authVersion: member.authVersion,
      },
    );
    reply.header("cache-control", "no-store");
    return {
      success: true,
      data: {
        ...sessionBody(result.member, result.session),
        mfaEnrolmentRequired: envConfig.STAFF_MFA_REQUIRED,
      },
    };
  }
}
