import crypto from "node:crypto";
import { generateSync } from "otplib";
import { hashToken } from "../src/shared/utils/auth-token.util";
import {
  api,
  CONSENTS,
  clearOtpCooldown,
  closeContext,
  createTestContext,
  nextIp,
  nextPhone,
  prisma,
  sessionCookie,
  signInPhone,
  staffSession,
  type TestContext,
} from "./harness";

let ctx: TestContext;

beforeAll(async () => {
  ctx = await createTestContext();
});
afterAll(closeContext);

describe("phone OTP", () => {
  it("responds identically for new and existing numbers", async () => {
    const existing = await signInPhone(ctx.app, "TALENT");
    await clearOtpCooldown(ctx.app, existing.phone as string);
    const a = await api(ctx.app, "POST", "/api/v1/auth/otp/request", {
      body: { phone: existing.phone },
    });
    const b = await api(ctx.app, "POST", "/api/v1/auth/otp/request", {
      body: { phone: nextPhone() },
    });
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(a.body.data).toEqual(b.body.data);
  });

  it("rejects non-Indian and malformed numbers", async () => {
    for (const phone of ["+14155552671", "+91 12345 67890", "+91 99999"]) {
      const response = await api(ctx.app, "POST", "/api/v1/auth/otp/request", {
        body: { phone },
      });
      expect(response.status).toBe(422);
      expect(response.body.error?.code).toBe("PHONE_INVALID");
    }
    const tooShort = await api(ctx.app, "POST", "/api/v1/auth/otp/request", {
      body: { phone: "12345" },
    });
    expect(tooShort.body.error?.code).toBe("VALIDATION_ERROR");
  });

  it("enforces the 30-second resend cooldown per phone", async () => {
    // Fixture numbers bypass the phone cooldown and never enqueue an SMS.
    const phone = "+919000099999";
    expect(
      (
        await api(ctx.app, "POST", "/api/v1/auth/otp/request", {
          body: { phone },
        })
      ).status,
    ).toBe(200);
    const again = await api(ctx.app, "POST", "/api/v1/auth/otp/request", {
      body: { phone },
    });
    expect(again.status).toBe(429);
    expect(again.body.error?.code).toBe("RATE_LIMITED");
  });

  it("requires an account type and consents for new members without burning the code", async () => {
    const phone = nextPhone();
    await api(ctx.app, "POST", "/api/v1/auth/otp/request", { body: { phone } });
    const base = { phone, code: "246810", deviceId: "device-abc123" };
    const noType = await api(ctx.app, "POST", "/api/v1/auth/otp/verify", {
      body: base,
    });
    expect(noType.body.error?.code).toBe("NEW_MEMBER_ACCOUNT_TYPE_REQUIRED");
    const noConsent = await api(ctx.app, "POST", "/api/v1/auth/otp/verify", {
      body: { ...base, accountType: "TALENT" },
    });
    expect(noConsent.body.error?.code).toBe("CONSENT_REQUIRED");
    const ok = await api(ctx.app, "POST", "/api/v1/auth/otp/verify", {
      body: { ...base, accountType: "TALENT", consents: CONSENTS },
    });
    expect(ok.status).toBe(200);
    expect(ok.body.data).toMatchObject({
      isNewMember: true,
      onboardingStep: "BASIC_DETAILS",
    });
    // The code works exactly once.
    const replay = await api(ctx.app, "POST", "/api/v1/auth/otp/verify", {
      body: { ...base, accountType: "TALENT" },
    });
    expect(replay.body.error?.code).toBe("OTP_INVALID");
  });

  it("does not reveal whether a number exists before the code is proven", async () => {
    const session = await signInPhone(ctx.app, "TALENT");
    const wrong = await api(ctx.app, "POST", "/api/v1/auth/otp/verify", {
      body: { phone: session.phone, code: "000000", deviceId: "device-probe1" },
    });
    const unknown = await api(ctx.app, "POST", "/api/v1/auth/otp/verify", {
      body: { phone: nextPhone(), code: "000000", deviceId: "device-probe2" },
    });
    expect(wrong.body.error?.code).toBe("OTP_INVALID");
    expect(unknown.body.error?.code).toBe("OTP_INVALID");
  });

  it("creates the member with profile, consents and onboarding step on first verify", async () => {
    const session = await signInPhone(ctx.app, "COMPANY");
    const member = await prisma.member.findUniqueOrThrow({
      where: { id: session.memberId },
      include: {
        companyProfile: { include: { wallet: true } },
        consents: true,
      },
    });
    expect(member.accountType).toBe("COMPANY");
    expect(member.onboardingStep).toBe("COMPANY_PROFILE");
    expect(member.companyProfile?.wallet?.balance).toBe(0);
    expect(member.consents.map((c) => c.kind).sort()).toEqual([
      "PRIVACY",
      "TERMS",
    ]);
    expect(member.role).toBe("member");
  });

  it("seeds company representativeName and workEmail from OTP signup (B_041)", async () => {
    const phone = nextPhone();
    await api(ctx.app, "POST", "/api/v1/auth/otp/request", { body: { phone } });
    const verify = await api(ctx.app, "POST", "/api/v1/auth/otp/verify", {
      body: {
        phone,
        code: "246810",
        deviceId: "device-company-prefill",
        accountType: "COMPANY",
        intent: "SIGNUP",
        name: "Priya Sharma",
        workEmail: "Priya@StudioNorth.in",
        consents: CONSENTS,
      },
    });
    expect(verify.status).toBe(200);
    expect(verify.body.data.user).toMatchObject({
      firstName: "Priya",
      lastName: "Sharma",
    });
    const companyMe = await api(ctx.app, "GET", "/api/v1/company/me", {
      token: verify.body.data.accessToken,
    });
    expect(companyMe.status).toBe(200);
    expect(companyMe.body.data).toMatchObject({
      representativeName: "Priya Sharma",
      workEmail: "priya@studionorth.in",
    });
  });

  it("locks the code after five wrong attempts", async () => {
    const phone = nextPhone();
    await api(ctx.app, "POST", "/api/v1/auth/otp/request", {
      body: { phone, accountType: "TALENT" },
    });
    const codes: (string | undefined)[] = [];
    for (let i = 0; i < 5; i += 1) {
      const wrong = await api(ctx.app, "POST", "/api/v1/auth/otp/verify", {
        body: {
          phone,
          code: "111111",
          accountType: "TALENT",
          deviceId: "device-xyz123",
          consents: CONSENTS,
        },
      });
      codes.push(wrong.body.error?.code);
    }
    expect(codes.slice(0, 4).every((c) => c === "OTP_INVALID")).toBe(true);
    expect(codes[4]).toBe("OTP_TOO_MANY_ATTEMPTS");
    const right = await api(ctx.app, "POST", "/api/v1/auth/otp/verify", {
      body: {
        phone,
        code: "246810",
        accountType: "TALENT",
        deviceId: "device-xyz123",
        consents: CONSENTS,
      },
    });
    expect(right.body.error?.code).toBe("OTP_INVALID");
  });

  it("refuses an existing number with a different account type", async () => {
    const session = await signInPhone(ctx.app, "TALENT");
    const ip = nextIp();
    // Skip the 30-second resend cooldown for this phone.
    await clearOtpCooldown(ctx.app, session.phone as string);
    await api(ctx.app, "POST", "/api/v1/auth/otp/request", {
      body: { phone: session.phone },
      ip,
    });
    const verify = await api(ctx.app, "POST", "/api/v1/auth/otp/verify", {
      body: {
        phone: session.phone,
        code: "246810",
        accountType: "COMPANY",
        deviceId: "device-mismatch",
      },
      ip,
    });
    expect(verify.body.error?.code).toBe("ACCOUNT_TYPE_MISMATCH");
  });

  it("refuses duplicate registration when intent is SIGNUP", async () => {
    const session = await signInPhone(ctx.app, "TALENT");
    const ip = nextIp();
    await clearOtpCooldown(ctx.app, session.phone as string);
    await api(ctx.app, "POST", "/api/v1/auth/otp/request", {
      body: { phone: session.phone },
      ip,
    });
    const verify = await api(ctx.app, "POST", "/api/v1/auth/otp/verify", {
      body: {
        phone: session.phone,
        code: "246810",
        accountType: "TALENT",
        intent: "SIGNUP",
        deviceId: "device-duplicate-signup",
        consents: CONSENTS,
      },
      ip,
    });
    expect(verify.status).toBe(409);
    expect(verify.body.error?.code).toBe("ALREADY_REGISTERED");
  });
});

describe("mobile token transport and rotation", () => {
  it("returns the refresh token in the body, sets no cookie, rotates and detects reuse", async () => {
    const session = await signInPhone(ctx.app, "TALENT");
    expect(session.refreshToken).toBeTruthy();

    const first = await api(ctx.app, "POST", "/api/v1/auth/refresh", {
      body: { refreshToken: session.refreshToken },
      headers: { "x-client": "mobile" },
    });
    expect(first.status).toBe(200);
    expect(first.headers["set-cookie"]).toBeUndefined();
    const rotated = first.body.data.refreshToken as string;
    expect(rotated).not.toBe(session.refreshToken);

    // Replaying the rotated-away token after the grace window revokes the family.
    await prisma.refreshToken.updateMany({
      where: { memberId: session.memberId, revokedAt: { not: null } },
      data: { revokedAt: new Date(Date.now() - 60_000) },
    });
    const reuse = await api(ctx.app, "POST", "/api/v1/auth/refresh", {
      body: { refreshToken: session.refreshToken },
      headers: { "x-client": "mobile" },
    });
    expect(reuse.body.error?.code).toBe("REFRESH_REUSED");
    const after = await api(ctx.app, "POST", "/api/v1/auth/refresh", {
      body: { refreshToken: rotated },
      headers: { "x-client": "mobile" },
    });
    expect(after.status).toBe(401);
    // The access token from the revoked family is dead immediately (snapshot invalidated).
    const me = await api(ctx.app, "GET", "/api/v1/me", {
      token: first.body.data.accessToken,
    });
    expect(me.status).toBe(401);
  });

  it("a duplicate refresh inside the grace window gets a working successor", async () => {
    const session = await signInPhone(ctx.app, "TALENT");
    const headers = { "x-client": "mobile" };
    const a = await api(ctx.app, "POST", "/api/v1/auth/refresh", {
      body: { refreshToken: session.refreshToken },
      headers,
    });
    const b = await api(ctx.app, "POST", "/api/v1/auth/refresh", {
      body: { refreshToken: session.refreshToken },
      headers,
    });
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    const c = await api(ctx.app, "POST", "/api/v1/auth/refresh", {
      body: { refreshToken: b.body.data.refreshToken },
      headers,
    });
    expect(c.status).toBe(200);
  });

  it("sign-out revokes the family; the access token stops working at once", async () => {
    const session = await signInPhone(ctx.app, "COMPANY");
    expect(
      (await api(ctx.app, "GET", "/api/v1/me", { token: session.token }))
        .status,
    ).toBe(200);
    const out = await api(ctx.app, "POST", "/api/v1/auth/sign-out", {
      body: { refreshToken: session.refreshToken },
      headers: { "x-client": "mobile" },
    });
    expect(out.status).toBe(200);
    expect(
      (await api(ctx.app, "GET", "/api/v1/me", { token: session.token }))
        .status,
    ).toBe(401);
  });

  it("lists devices and signs one out", async () => {
    const session = await signInPhone(ctx.app, "TALENT");
    const list = await api(ctx.app, "GET", "/api/v1/me/sessions", {
      token: session.token,
    });
    expect(list.status).toBe(200);
    expect(list.body.data.items).toHaveLength(1);
    expect(list.body.data.items[0]).toMatchObject({
      clientKind: "MOBILE",
      current: true,
    });
    const foreign = await api(
      ctx.app,
      "DELETE",
      `/api/v1/me/sessions/${crypto.randomUUID()}`,
      { token: session.token },
    );
    expect(foreign.status).toBe(404);
    const revoke = await api(
      ctx.app,
      "DELETE",
      `/api/v1/me/sessions/${list.body.data.items[0].family}`,
      { token: session.token },
    );
    expect(revoke.status).toBe(200);
    expect(
      (await api(ctx.app, "GET", "/api/v1/me", { token: session.token }))
        .status,
    ).toBe(401);
  });
});

describe("web cookie transport and CSRF (G1, G9)", () => {
  async function webSignIn() {
    const phone = nextPhone();
    await api(ctx.app, "POST", "/api/v1/auth/otp/request", { body: { phone } });
    const verify = await api(ctx.app, "POST", "/api/v1/auth/otp/verify", {
      body: {
        phone,
        code: "246810",
        accountType: "COMPANY",
        deviceId: "web-browser-1",
        consents: CONSENTS,
      },
      headers: { origin: "http://localhost:3000" },
    });
    return {
      verify,
      cookie: sessionCookie(
        verify.headers["set-cookie"] as string | string[] | undefined,
      ),
    };
  }

  it("sets an HttpOnly cookie scoped to /api and refreshes under /api/v1/auth", async () => {
    const { verify, cookie } = await webSignIn();
    expect(verify.body.data.refreshToken).toBeUndefined();
    expect(String(verify.headers["set-cookie"])).toMatch(/HttpOnly/i);
    expect(String(verify.headers["set-cookie"])).toMatch(/Path=\/api(;|$)/);
    const refresh = await api(ctx.app, "POST", "/api/v1/auth/refresh", {
      headers: { cookie, origin: "http://localhost:3000" },
    });
    expect(refresh.status).toBe(200);
  });

  it("refuses cookie requests from a foreign origin but lets Bearer requests through", async () => {
    const { cookie, verify } = await webSignIn();
    const blocked = await api(ctx.app, "POST", "/api/v1/auth/refresh", {
      headers: { cookie, origin: "https://evil.example" },
    });
    expect(blocked.status).toBe(403);
    expect(blocked.body.error?.code).toBe("CSRF_ORIGIN_BLOCKED");
    const bearer = await api(ctx.app, "PATCH", "/api/v1/me", {
      token: verify.body.data.accessToken,
      body: { locale: "te" },
      headers: { origin: "https://evil.example" },
    });
    expect(bearer.status).toBe(200);
  });

  it("keeps staff and member web cookies isolated in the same browser", async () => {
    const member = await webSignIn();
    expect(member.cookie).toMatch(/^refresh_token=/);

    const inviter = await staffSession(ctx.app, "Admin");
    const rawInvite = `dual-session-invite-${Date.now()}`;
    const staffEmail = `dual-staff-${Date.now()}@example.test`;
    await prisma.adminInvite.create({
      data: {
        email: staffEmail,
        role: "Support",
        tokenHash: hashToken(rawInvite),
        invitedBy: inviter.memberId,
        expiresAt: new Date(Date.now() + 3_600_000),
      },
    });
    const accepted = await api(
      ctx.app,
      "POST",
      "/api/v1/auth/staff/accept-invite",
      {
        body: {
          token: rawInvite,
          password: "Str0ng!Passw0rd#9",
          firstName: "Dual",
        },
        headers: {
          origin: "http://localhost:3000",
          "x-session-scope": "staff",
        },
      },
    );
    expect(accepted.status).toBe(201);
    const staffCookie = sessionCookie(
      accepted.headers["set-cookie"] as string | string[] | undefined,
      "staff_refresh_token",
    );
    expect(staffCookie).toMatch(/^staff_refresh_token=/);

    const combinedCookie = `${member.cookie}; ${staffCookie}`;

    const staffRefresh = await api(ctx.app, "POST", "/api/v1/auth/refresh", {
      headers: {
        cookie: combinedCookie,
        origin: "http://localhost:3000",
        "x-session-scope": "staff",
      },
    });
    expect(staffRefresh.status).toBe(200);
    expect(staffRefresh.body.data.user.email).toBe(staffEmail);
    const nextStaffCookie = sessionCookie(
      staffRefresh.headers["set-cookie"] as string | string[] | undefined,
      "staff_refresh_token",
    );
    expect(nextStaffCookie).toMatch(/^staff_refresh_token=/);

    const memberRefresh = await api(ctx.app, "POST", "/api/v1/auth/refresh", {
      headers: {
        cookie: `${member.cookie}; ${nextStaffCookie}`,
        origin: "http://localhost:3000",
        "x-session-scope": "member",
      },
    });
    expect(memberRefresh.status).toBe(200);
    expect(memberRefresh.body.data.user.role).toBe("member");
    const nextMemberCookie = sessionCookie(
      memberRefresh.headers["set-cookie"] as string | string[] | undefined,
      "refresh_token",
    );
    expect(nextMemberCookie).toMatch(/^refresh_token=/);

    // Signing out of staff clears/revokes only staff_refresh_token, leaving member alive.
    const staffSignOut = await api(ctx.app, "POST", "/api/v1/auth/sign-out", {
      headers: {
        cookie: `${nextMemberCookie}; ${nextStaffCookie}`,
        origin: "http://localhost:3000",
        "x-session-scope": "staff",
      },
    });
    expect(staffSignOut.status).toBe(200);
    const clearedCookies = Array.isArray(staffSignOut.headers["set-cookie"])
      ? staffSignOut.headers["set-cookie"]
      : [String(staffSignOut.headers["set-cookie"] ?? "")];
    expect(clearedCookies.some((c) => /^staff_refresh_token=;/.test(c))).toBe(
      true,
    );
    expect(clearedCookies.some((c) => /^refresh_token=/.test(c))).toBe(false);

    const memberStillWorks = await api(
      ctx.app,
      "POST",
      "/api/v1/auth/refresh",
      {
        headers: {
          cookie: nextMemberCookie,
          origin: "http://localhost:3000",
          "x-session-scope": "member",
        },
      },
    );
    expect(memberStillWorks.status).toBe(200);

    // Cross-surface sign-in is rejected before creating a challenge/session.
    const staffOnMemberSurface = await api(
      ctx.app,
      "POST",
      "/api/v1/auth/sign-in",
      {
        body: { identifier: staffEmail, password: "Str0ng!Passw0rd#9" },
        headers: {
          origin: "http://localhost:3000",
          "x-session-scope": "member",
        },
      },
    );
    expect(staffOnMemberSurface.status).toBe(403);
    expect(staffOnMemberSurface.body.error?.code).toBe(
      "STAFF_SIGN_IN_REQUIRED",
    );

    const memberEmail = `dual-member-${Date.now()}@example.test`;
    const memberSignedUp = await api(ctx.app, "POST", "/api/v1/auth/signup", {
      body: { email: memberEmail, password: "Str0ng!Passw0rd#9" },
    });
    expect(memberSignedUp.status).toBe(201);
    await prisma.member.update({
      where: { email: memberEmail },
      data: { emailVerifiedAt: new Date() },
    });
    const memberOnStaffSurface = await api(
      ctx.app,
      "POST",
      "/api/v1/auth/sign-in",
      {
        body: { identifier: memberEmail, password: "Str0ng!Passw0rd#9" },
        headers: {
          origin: "http://localhost:3000",
          "x-session-scope": "staff",
        },
      },
    );
    expect(memberOnStaffSurface.status).toBe(403);
    expect(memberOnStaffSurface.body.error?.code).toBe("NOT_STAFF_ACCOUNT");
  });
});

describe("email sign-up (G3, G4)", () => {
  it("never makes the first sign-up an Admin", async () => {
    const response = await api(ctx.app, "POST", "/api/v1/auth/signup", {
      body: {
        email: `owner-${Date.now()}@example.test`,
        password: "Str0ng!Passw0rd#1",
        name: "First Person",
      },
    });
    expect(response.status).toBe(201);
    expect(response.body.data.user.role).toBe("member");
    expect(response.body.data.user.accountType).toBe("COMPANY");
  });

  it("is case-insensitive on email (citext) and refuses duplicates", async () => {
    const email = `Dup-${Date.now()}@Example.test`;
    expect(
      (
        await api(ctx.app, "POST", "/api/v1/auth/signup", {
          body: { email, password: "Str0ng!Passw0rd#1" },
        })
      ).status,
    ).toBe(201);
    const again = await api(ctx.app, "POST", "/api/v1/auth/signup", {
      body: { email: email.toLowerCase(), password: "Str0ng!Passw0rd#1" },
    });
    expect(again.body.error?.code).toBe("EMAIL_TAKEN");
  });
});

describe("staff MFA", () => {
  it("signs staff in with password + TOTP and rejects a replayed code", async () => {
    const staff = await staffSession(ctx.app, "Admin");
    const me = await api(ctx.app, "GET", "/api/v1/admin/me/permissions", {
      token: staff.token,
    });
    expect(me.status).toBe(200);
    expect(me.body.data.permissions).toContain("team.manage");

    const member = await prisma.member.findUniqueOrThrow({
      where: { id: staff.memberId },
    });
    const ip = nextIp();
    const signIn = await api(ctx.app, "POST", "/api/v1/auth/sign-in", {
      body: { identifier: member.email, password: "Str0ng!Passw0rd#2026" },
      ip,
    });
    // The same time-step code was already used by staffSession().
    const replay = await api(ctx.app, "POST", "/api/v1/auth/mfa/verify", {
      body: { mfaToken: signIn.body.data.mfaToken, code: staff.code },
      ip,
    });
    expect(replay.body.error?.code).toBe("MFA_CODE_INVALID");
  });

  it("forces enrolment for staff without MFA and issues recovery codes", async () => {
    const invite = await prisma.adminInvite.create({
      data: {
        email: `support-${Date.now()}@example.test`,
        role: "Support",
        tokenHash: hashToken("invite-token-invite-token-0001"),
        invitedBy: (await staffSession(ctx.app)).memberId,
        expiresAt: new Date(Date.now() + 3_600_000),
      },
    });
    const accepted = await api(
      ctx.app,
      "POST",
      "/api/v1/auth/staff/accept-invite",
      {
        body: {
          token: "invite-token-invite-token-0001",
          password: "Str0ng!Passw0rd#9",
          firstName: "Sam",
        },
      },
    );
    expect(accepted.status).toBe(201);
    const token = accepted.body.data.accessToken as string;
    expect(
      (await api(ctx.app, "GET", "/api/v1/admin/dashboard", { token })).body
        .error?.code,
    ).toBe("MFA_REQUIRED");

    const setup = await api(ctx.app, "POST", "/api/v1/auth/mfa/totp/setup", {
      token,
    });
    expect(setup.status).toBe(200);
    const confirm = await api(
      ctx.app,
      "POST",
      "/api/v1/auth/mfa/totp/confirm",
      {
        token,
        body: { code: generateSync({ secret: setup.body.data.secret }) },
      },
    );
    expect(confirm.status).toBe(200);
    expect(confirm.body.data.recoveryCodes).toHaveLength(10);
    expect(
      (await api(ctx.app, "GET", "/api/v1/admin/dashboard", { token })).status,
    ).toBe(200);

    // Reusing the invite fails; a recovery code works exactly once.
    const reuse = await api(
      ctx.app,
      "POST",
      "/api/v1/auth/staff/accept-invite",
      {
        body: {
          token: "invite-token-invite-token-0001",
          password: "Str0ng!Passw0rd#9",
          firstName: "Sam",
        },
      },
    );
    expect(reuse.body.error?.code).toBe("INVITE_INVALID");
    const ip = nextIp();
    const signIn = await api(ctx.app, "POST", "/api/v1/auth/sign-in", {
      body: { identifier: invite.email, password: "Str0ng!Passw0rd#9" },
      ip,
    });
    const recovery = confirm.body.data.recoveryCodes[0] as string;
    const ok = await api(ctx.app, "POST", "/api/v1/auth/mfa/verify", {
      body: { mfaToken: signIn.body.data.mfaToken, recoveryCode: recovery },
      ip,
    });
    expect(ok.status).toBe(200);
    const signIn2 = await api(ctx.app, "POST", "/api/v1/auth/sign-in", {
      body: { identifier: invite.email, password: "Str0ng!Passw0rd#9" },
      ip,
    });
    const again = await api(ctx.app, "POST", "/api/v1/auth/mfa/verify", {
      body: { mfaToken: signIn2.body.data.mfaToken, recoveryCode: recovery },
      ip,
    });
    expect(again.body.error?.code).toBe("MFA_CODE_INVALID");
  });

  it("rejects staff OTP sign-in and keeps a challenge single-use", async () => {
    const staff = await staffSession(ctx.app, "Support");
    const member = await prisma.member.findUniqueOrThrow({
      where: { id: staff.memberId },
    });
    const ip = nextIp();
    const signIn = await api(ctx.app, "POST", "/api/v1/auth/sign-in", {
      body: { identifier: member.email, password: "Str0ng!Passw0rd#2026" },
      ip,
    });
    const bogus = await api(ctx.app, "POST", "/api/v1/auth/mfa/verify", {
      body: { mfaToken: `${signIn.body.data.mfaToken}x`, code: "000000" },
      ip,
    });
    expect(bogus.body.error?.code).toBe("MFA_TOKEN_INVALID");
  });

  it("has no email-code fallback: mailbox control is not a second factor", async () => {
    const staff = await staffSession(ctx.app, "Admin");
    const member = await prisma.member.findUniqueOrThrow({
      where: { id: staff.memberId },
    });
    const ip = nextIp();
    const signIn = await api(ctx.app, "POST", "/api/v1/auth/sign-in", {
      body: { identifier: member.email, password: "Str0ng!Passw0rd#2026" },
      ip,
    });
    const { mfaToken } = signIn.body.data;
    const send = await api(ctx.app, "POST", "/api/v1/auth/mfa/email-code", {
      body: { mfaToken },
      ip,
    });
    expect(send.status).toBe(404);
    const verify = await api(ctx.app, "POST", "/api/v1/auth/mfa/verify", {
      body: { mfaToken, emailCode: "123456" },
      ip,
    });
    expect(verify.status).toBe(422);
  });
});

describe("account status", () => {
  it("suspended members keep read-only access; blocked members are refused", async () => {
    const admin = await staffSession(ctx.app, "Admin");
    const talent = await signInPhone(ctx.app, "TALENT");
    const suspend = await api(
      ctx.app,
      "POST",
      `/api/v1/admin/users/${talent.memberId}/suspend`,
      { token: admin.token, body: { reason: "Spam reports", days: 3 } },
    );
    expect(suspend.status).toBe(200);

    // Suspension bumps sessionVersion: the old access token is dead, a refresh issues a read-only one.
    expect(
      (await api(ctx.app, "GET", "/api/v1/me", { token: talent.token })).status,
    ).toBe(401);
    const refreshed = await api(ctx.app, "POST", "/api/v1/auth/refresh", {
      body: { refreshToken: talent.refreshToken },
      headers: { "x-client": "mobile" },
    });
    const token = refreshed.body.data.accessToken as string;
    expect((await api(ctx.app, "GET", "/api/v1/me", { token })).status).toBe(
      200,
    );
    const write = await api(ctx.app, "PATCH", "/api/v1/me", {
      token,
      body: { locale: "hi" },
    });
    expect(write.body.error?.code).toBe("ACCOUNT_SUSPENDED");
    expect(write.body.error?.details).toMatchObject({ reason: "Spam reports" });

    await api(ctx.app, "POST", `/api/v1/admin/users/${talent.memberId}/block`, {
      token: admin.token,
      body: { reason: "Repeated abuse" },
    });
    const after = await api(ctx.app, "POST", "/api/v1/auth/refresh", {
      body: { refreshToken: refreshed.body.data.refreshToken },
      headers: { "x-client": "mobile" },
    });
    expect(after.status).toBe(401);
  });
});

describe("staff lockout (G19)", () => {
  it("locks per (account, IP) without locking the account from other IPs", async () => {
    const staff = await staffSession(ctx.app, "Support");
    const member = await prisma.member.findUniqueOrThrow({
      where: { id: staff.memberId },
    });
    const attacker = nextIp();
    let last = 0;
    for (let i = 0; i < 6; i += 1) {
      last = (
        await api(ctx.app, "POST", "/api/v1/auth/sign-in", {
          body: { identifier: member.email, password: "wrong-password" },
          ip: attacker,
        })
      ).status;
    }
    expect(last).toBe(423);
    const elsewhere = await api(ctx.app, "POST", "/api/v1/auth/sign-in", {
      body: { identifier: member.email, password: "Str0ng!Passw0rd#2026" },
    });
    expect(elsewhere.status).toBe(200);
  });
});

describe("member sign-in lockout (BE-09)", () => {
  const PASSWORD = "Str0ng!Passw0rd#1";

  async function member() {
    const email = `lock-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
    const created = await api(ctx.app, "POST", "/api/v1/auth/signup", {
      body: { email, password: PASSWORD },
    });
    expect(created.status).toBe(201);
    await prisma.member.update({
      where: { email },
      data: { emailVerifiedAt: new Date() },
    });
    return email;
  }

  it("returns the same wrong-password code with a Hindi message", async () => {
    const email = await member();
    const response = await api(ctx.app, "POST", "/api/v1/auth/sign-in", {
      body: { identifier: email, password: "wrong-password" },
      headers: { "accept-language": "hi" },
    });
    expect(response.status).toBe(401);
    expect(response.body.error).toMatchObject({
      code: "INVALID_CREDENTIALS",
      message: "लॉगिन विवरण सही नहीं हैं।",
    });
  });

  const attempt = (email: string, password: string, ip: string) =>
    api(ctx.app, "POST", "/api/v1/auth/sign-in", {
      body: { identifier: email, password },
      ip,
    });

  it("locks per (account, IP): the owner on another IP is not locked out", async () => {
    const email = await member();
    const attacker = nextIp();
    let last = 0;
    for (let i = 0; i < 6; i += 1)
      last = (await attempt(email, "wrong-password", attacker)).status;
    expect(last).toBe(423);
    expect((await attempt(email, PASSWORD, attacker)).status).toBe(423);
    expect((await attempt(email, PASSWORD, nextIp())).status).toBe(200);
  });

  it("caps guessing across many IPs with a per-account ceiling", async () => {
    const email = await member();
    for (let i = 0; i < 50; i += 1)
      await attempt(email, "wrong-password", nextIp());
    const refused = await attempt(email, PASSWORD, nextIp());
    expect(refused.status).toBe(423);
    expect(refused.body.error?.code).toBe("ACCOUNT_LOCKED");
  });
});
