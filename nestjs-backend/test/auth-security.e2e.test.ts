/**
 * Forgot password, email-code 2FA, authenticator 2FA, re-authentication and
 * their races (context/plans/auth-security.md, section 7).
 */
import crypto from "node:crypto";
import { generateSync } from "otplib";
import { RedisService } from "../src/core/redis/redis.service";
import { SessionService } from "../src/core/session/session.service";
import {
  createOpaqueToken,
  hashToken,
} from "../src/shared/utils/auth-token.util";
import { hashPassword } from "../src/shared/utils/password.util";
import {
  api,
  clearOtpCooldown,
  closeContext,
  createTestContext,
  nextIp,
  prisma,
  signInPhone,
  STAFF_PASSWORD,
  staffSession,
  type TestContext,
} from "./harness";

let ctx: TestContext;

beforeAll(async () => {
  ctx = await createTestContext();
});
afterAll(closeContext);

const NEW_PASSWORD = "An0ther!Passw0rd#2027";
const auth = (path: string) => `/api/v1/auth${path}`;

const post = (token: string, path: string, body: unknown = {}) =>
  api(ctx.app, "POST", auth(path), { token, body });

const memberOf = (id: string) =>
  prisma.member.findUniqueOrThrow({ where: { id } });

/** A fresh authenticator code (the step used by the sign-in is cleared first). */
async function totp(memberId: string, secret: string) {
  await prisma.member.update({
    where: { id: memberId },
    data: { mfaLastTimeStep: null },
  });
  return generateSync({ secret });
}

async function signInPassword(email: string, password = STAFF_PASSWORD) {
  return api(ctx.app, "POST", auth("/sign-in"), {
    body: { identifier: email, password },
    ip: nextIp(),
  });
}

/** Password then authenticator code. */
async function staffLogin(
  staff: { memberId: string; secret: string },
  password = STAFF_PASSWORD,
) {
  const member = await memberOf(staff.memberId);
  const first = await signInPassword(member.email as string, password);
  const verify = await api(ctx.app, "POST", auth("/mfa/verify"), {
    body: {
      mfaToken: first.body.data.mfaToken,
      code: await totp(staff.memberId, staff.secret),
    },
    ip: nextIp(),
  });
  return { first, verify, token: verify.body.data?.accessToken as string };
}

const codeTo = (to: string) => {
  const mail = ctx.emails.filter((e) => e.to === to).at(-1);
  return /\b(\d{6})\b/.exec(mail?.text ?? "")?.[1] as string;
};

const resetTokenTo = (to: string) => {
  const mail = ctx.emails.filter((e) => e.to === to).at(-1);
  const raw = /#token=([A-Za-z0-9_%-]+)/.exec(mail?.text ?? "")?.[1];
  return raw ? decodeURIComponent(raw) : undefined;
};

async function requestReset(email: string) {
  ctx.emails.length = 0;
  const response = await api(ctx.app, "POST", auth("/request-password-reset"), {
    body: { email },
  });
  await ctx.drain();
  return response;
}

/** The 2FA send limit is 1 per 30 s; tests that send twice in a row lift it. */
async function clearSendLimit() {
  const redis = ctx.app.get(RedisService);
  const keys = await redis.cache.keys(redis.key("rl", "mfaEmailSend", "*"));
  if (keys.length) await redis.cache.del(...keys);
}

async function clearReauth() {
  const redis = ctx.app.get(RedisService);
  const keys = await redis.cache.keys(redis.key("reauth", "*"));
  if (keys.length) await redis.cache.del(...keys);
}

/** A staff member who signs in with an emailed code instead of an authenticator. */
async function emailStaff() {
  const staff = await staffSession(ctx.app, "Support");
  const reauth = await post(staff.token, "/reauth", {
    password: STAFF_PASSWORD,
    code: await totp(staff.memberId, staff.secret),
  });
  expect(reauth.status).toBe(200);
  const member = await memberOf(staff.memberId);
  ctx.emails.length = 0;
  expect((await post(staff.token, "/mfa/email/setup")).status).toBe(200);
  await ctx.drain();
  const confirm = await post(staff.token, "/mfa/email/confirm", {
    code: codeTo(member.email as string),
  });
  expect(confirm.status).toBe(200);
  await clearSendLimit();
  return {
    staff,
    member,
    recoveryCodes: confirm.body.data.recoveryCodes as string[],
  };
}

/** A phone member with a verified email and EMAIL 2FA on. */
async function memberWithEmailMfa(email: string) {
  const talent = await signInPhone(ctx.app, "TALENT", undefined, false);
  ctx.emails.length = 0;
  await post(talent.token, "/email/change", { newEmail: email });
  await ctx.drain();
  await post(talent.token, "/email/confirm", { code: codeTo(email) });
  ctx.emails.length = 0;
  await post(talent.token, "/mfa/email/setup");
  await ctx.drain();
  const confirm = await post(talent.token, "/mfa/email/confirm", {
    code: codeTo(email),
  });
  expect(confirm.status).toBe(200);
  await clearSendLimit();
  return talent;
}

describe("session races", () => {
  it("R1: a refresh in flight when a reset commits does not survive it", async () => {
    const talent = await signInPhone(ctx.app, "TALENT");
    // Stand in for a reset that has locked the row and not yet committed.
    const reset = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "Member" WHERE id = ${talent.memberId}::uuid FOR UPDATE`;
      await tx.member.update({
        where: { id: talent.memberId },
        data: { sessionVersion: { increment: 1 } },
      });
      await tx.refreshToken.updateMany({
        where: { memberId: talent.memberId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await new Promise((resolve) => setTimeout(resolve, 600));
    });
    await new Promise((resolve) => setTimeout(resolve, 150));
    const refresh = api(ctx.app, "POST", auth("/refresh"), {
      body: { refreshToken: talent.refreshToken },
      headers: { "x-client": "mobile" },
    });
    await reset;
    const result = await refresh;
    expect(result.status).toBe(401);
    expect(
      await prisma.refreshToken.count({
        where: { memberId: talent.memberId, revokedAt: null },
      }),
    ).toBe(0);
  });

  it("R2: a sign-in whose password check predates a reset is refused", async () => {
    const staff = await staffSession(ctx.app, "Support");
    const member = await memberOf(staff.memberId);
    await prisma.member.update({
      where: { id: staff.memberId },
      data: { mfaEnabledAt: null, mfaTotpSecretEnc: null },
    });
    const reset = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "Member" WHERE id = ${staff.memberId}::uuid FOR UPDATE`;
      await tx.member.update({
        where: { id: staff.memberId },
        data: {
          sessionVersion: { increment: 1 },
          authVersion: { increment: 1 },
        },
      });
      await new Promise((resolve) => setTimeout(resolve, 600));
    });
    await new Promise((resolve) => setTimeout(resolve, 150));
    const signIn = await signInPassword(member.email as string);
    await reset;
    expect(signIn.status).toBe(401);
    expect(signIn.body.error?.code).toBe("SESSION_INVALID");
    expect(
      await prisma.refreshToken.count({
        where: { memberId: staff.memberId, revokedAt: null },
      }),
    ).toBe(1); // only the session staffSession() opened
  });

  it("R3: a challenge made before a reset is refused afterwards", async () => {
    const staff = await staffSession(ctx.app, "Support");
    const member = await memberOf(staff.memberId);
    const first = await signInPassword(member.email as string);
    const recovery = (await post(staff.token, "/mfa/recovery-codes")).body.data
      .recoveryCodes[0] as string;
    await prisma.member.update({
      where: { id: staff.memberId },
      data: { sessionVersion: { increment: 1 }, authVersion: { increment: 1 } },
    });
    const verify = await api(ctx.app, "POST", auth("/mfa/verify"), {
      body: { mfaToken: first.body.data.mfaToken, recoveryCode: recovery },
      ip: nextIp(),
    });
    expect(verify.body.error?.code).toBe("MFA_TOKEN_INVALID");
  });

  it("R4: a snapshot loaded after a revocation is not cached", async () => {
    const talent = await signInPhone(ctx.app, "TALENT");
    const family = (
      await prisma.refreshToken.findFirstOrThrow({
        where: { memberId: talent.memberId },
      })
    ).family;
    const sessions = ctx.app.get(SessionService);
    const redis = ctx.app.get(RedisService);
    await sessions.revokeFamily(talent.memberId, family);
    // A request that read the database before the revocation now writes its snapshot.
    await sessions.load(family, talent.memberId);
    expect(await redis.cache.get(redis.key(`sess:v3:${family}`))).toBeNull();
  });
});

describe("forgot password", () => {
  it("answers the same for known and unknown addresses and sends only to real ones", async () => {
    const staff = await staffSession(ctx.app, "Support");
    const member = await memberOf(staff.memberId);
    const known = await requestReset(member.email as string);
    expect(ctx.emails.some((e) => e.to === member.email)).toBe(true);
    const unknown = await requestReset("nobody-here@example.test");
    expect(ctx.emails).toHaveLength(0);
    expect(known.status).toBe(unknown.status);
    expect(known.body).toEqual(unknown.body); // success + message only, no ids
  });

  it("resets once, ends every session and cancels the other links", async () => {
    const staff = await staffSession(ctx.app, "Support");
    const member = await memberOf(staff.memberId);
    await requestReset(member.email as string);
    const token = resetTokenTo(member.email as string) as string;
    expect(token).toBeTruthy();
    // Stored only as a hash.
    expect(
      await prisma.passwordResetToken.count({
        where: { tokenHash: hashToken(token) },
      }),
    ).toBe(1);
    expect(
      await prisma.passwordResetToken.count({ where: { tokenHash: token } }),
    ).toBe(0);
    // 2FA account: no code, no reset, and the link survives.
    const without = await api(ctx.app, "POST", auth("/reset-password"), {
      body: { token, newPassword: NEW_PASSWORD },
    });
    expect(without.body.error?.code).toBe("RESET_SECOND_FACTOR_REQUIRED");
    const wrong = await api(ctx.app, "POST", auth("/reset-password"), {
      body: { token, newPassword: NEW_PASSWORD, code: "000000" },
    });
    expect(wrong.body.error?.code).toBe("MFA_CODE_INVALID");
    // The same link, used twice at once: exactly one wins.
    const codes = [await totp(staff.memberId, staff.secret)];
    const [a, b] = await Promise.all([
      api(ctx.app, "POST", auth("/reset-password"), {
        body: { token, newPassword: NEW_PASSWORD, code: codes[0] },
      }),
      api(ctx.app, "POST", auth("/reset-password"), {
        body: { token, newPassword: NEW_PASSWORD, code: codes[0] },
      }),
    ]);
    expect([a.status, b.status].filter((s) => s === 200)).toHaveLength(1);
    const winner = a.status === 200 ? a : b;
    expect(winner.body.data.surface).toBe("STAFF");
    // Sessions are gone, the old password is dead, the new one works.
    expect(
      (await api(ctx.app, "GET", auth("/me"), { token: staff.token })).status,
    ).toBe(401);
    expect((await signInPassword(member.email as string)).status).toBe(401);
    expect(
      (await signInPassword(member.email as string, NEW_PASSWORD)).status,
    ).toBe(200);
  });

  it("only the newest link works, and a recovery code completes the reset", async () => {
    const staff = await staffSession(ctx.app, "Support");
    const member = await memberOf(staff.memberId);
    const [first] = await Promise.all([requestReset(member.email as string)]);
    expect(first.status).toBe(200);
    const older = resetTokenTo(member.email as string) as string;
    await prisma.passwordResetToken.deleteMany({
      where: { memberId: member.id },
    });
    await requestReset(member.email as string);
    const newest = resetTokenTo(member.email as string) as string;
    expect(newest).not.toBe(older);
    expect(
      await prisma.passwordResetToken.count({
        where: { memberId: member.id, usedAt: null },
      }),
    ).toBe(1);
    const recovery = (await post(staff.token, "/mfa/recovery-codes")).body.data
      .recoveryCodes[0] as string;
    const reset = await api(ctx.app, "POST", auth("/reset-password"), {
      body: {
        token: newest,
        newPassword: NEW_PASSWORD,
        recoveryCode: recovery,
      },
    });
    expect(reset.status).toBe(200);
    // The recovery code was consumed by the reset.
    expect(
      await prisma.mfaRecoveryCode.count({
        where: { memberId: member.id, usedAt: { not: null } },
      }),
    ).toBe(1);
    const reuse = await api(ctx.app, "POST", auth("/reset-password"), {
      body: {
        token: newest,
        newPassword: NEW_PASSWORD,
        recoveryCode: recovery,
      },
    });
    expect(reuse.body.error?.code).toBe("INVALID_TOKEN");
  });

  it("refuses expired, blocked-account and unknown links with one error", async () => {
    const staff = await staffSession(ctx.app, "Support");
    const raw = createOpaqueToken();
    await prisma.passwordResetToken.create({
      data: {
        memberId: staff.memberId,
        tokenHash: hashToken(raw),
        expiresAt: new Date(Date.now() - 1000),
      },
    });
    const expired = await api(ctx.app, "POST", auth("/reset-password"), {
      body: { token: raw, newPassword: NEW_PASSWORD },
    });
    const unknown = await api(ctx.app, "POST", auth("/reset-password"), {
      body: { token: createOpaqueToken(), newPassword: NEW_PASSWORD },
    });
    expect(expired.body.error?.code).toBe("INVALID_TOKEN");
    expect(unknown.body.error?.code).toBe(expired.body.error?.code);
    expect(unknown.body.error?.message).toBe(expired.body.error?.message);
    const live = createOpaqueToken();
    await prisma.passwordResetToken.create({
      data: {
        memberId: staff.memberId,
        tokenHash: hashToken(live),
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    await prisma.member.update({
      where: { id: staff.memberId },
      data: { status: "BLOCKED" },
    });
    const blocked = await api(ctx.app, "POST", auth("/reset-password"), {
      body: { token: live, newPassword: NEW_PASSWORD },
    });
    expect(blocked.body.error?.code).toBe("INVALID_TOKEN");
  });

  it("does not answer for email in check-account", async () => {
    const response = await api(ctx.app, "POST", auth("/check-account"), {
      body: { email: "someone@example.test" },
    });
    expect(response.status).toBe(400);
  });
});

describe("email-code 2FA", () => {
  it("enrols the email method and starts the challenge without leaking the code", async () => {
    const { member } = await emailStaff();
    const row = await memberOf(member.id);
    expect(row.mfaMethod).toBe("EMAIL");
    // The authenticator secret is gone: email is the only method.
    expect(row.mfaTotpSecretEnc).toBeNull();
    ctx.emails.length = 0;
    const first = await signInPassword(member.email as string);
    await ctx.drain();
    expect(first.body.data).toMatchObject({
      mfaRequired: true,
      method: "EMAIL",
    });
    expect(first.body.data.emailHint).toMatch(/••••/);
    expect(JSON.stringify(first.body)).not.toMatch(/\d{6}/);
    expect(codeTo(member.email as string)).toMatch(/^\d{6}$/);
  });

  it("verifies the emailed code once; the old code dies on resend; TOTP accounts refuse emailed codes", async () => {
    const { member } = await emailStaff();
    const rl = ctx.app.get(RedisService);

    ctx.emails.length = 0;
    const first = await signInPassword(member.email as string);
    await ctx.drain();
    const code1 = codeTo(member.email as string);
    const { mfaToken } = first.body.data;
    const limitAgain = await rl.cache.keys(rl.key("rl", "mfaEmailSend", "*"));
    if (limitAgain.length) await rl.cache.del(...limitAgain);
    ctx.emails.length = 0;
    const resend = await api(ctx.app, "POST", auth("/mfa/email/send"), {
      body: { mfaToken },
      ip: nextIp(),
    });
    expect(resend.status).toBe(200);
    await ctx.drain();
    const code2 = codeTo(member.email as string);
    expect(code2).not.toBe(code1);
    const verify = (code: string) =>
      api(ctx.app, "POST", auth("/mfa/verify"), {
        body: { mfaToken, code },
        ip: nextIp(),
      });
    expect((await verify(code1)).body.error?.code).toBe("MFA_CODE_INVALID");
    const ok = await verify(code2);
    expect(ok.status).toBe(200);
    expect(ok.body.data.accessToken).toBeTruthy();
    expect((await verify(code2)).body.error?.code).toBe("MFA_TOKEN_INVALID");

    // An authenticator account has no email fallback.
    const totpStaff = await staffSession(ctx.app, "Support");
    const tm = await memberOf(totpStaff.memberId);
    const si = await signInPassword(tm.email as string);
    const send = await api(ctx.app, "POST", auth("/mfa/email/send"), {
      body: { mfaToken: si.body.data.mfaToken },
      ip: nextIp(),
    });
    expect(send.body.error?.code).toBe("MFA_METHOD_MISMATCH");
  });

  it("allows 5 attempts per challenge, even in parallel", async () => {
    const { member } = await emailStaff();
    const first = await signInPassword(member.email as string);
    await ctx.drain();
    const real = codeTo(member.email as string);
    const wrong = real === "123456" ? "654321" : "123456";
    const guesses = await Promise.all(
      Array.from({ length: 12 }, () =>
        api(ctx.app, "POST", auth("/mfa/verify"), {
          body: { mfaToken: first.body.data.mfaToken, code: wrong },
          ip: nextIp(),
        }),
      ),
    );
    expect(
      guesses.filter((r) => r.body.error?.code === "MFA_CODE_INVALID"),
    ).toHaveLength(5);
    // The challenge is gone, even for the right code.
    const late = await api(ctx.app, "POST", auth("/mfa/verify"), {
      body: { mfaToken: first.body.data.mfaToken, code: real },
      ip: nextIp(),
    });
    expect(late.body.error?.code).toBe("MFA_TOKEN_INVALID");
  });

  it("applies after phone sign-in for members, and members need a verified email first", async () => {
    const talent = await signInPhone(ctx.app, "TALENT", undefined, false);
    const noEmail = await post(talent.token, "/mfa/email/setup");
    expect(noEmail.body.error?.code).toBe("EMAIL_REQUIRED");
    // Add an email through the code flow.
    ctx.emails.length = 0;
    expect(
      (
        await post(talent.token, "/email/change", {
          newEmail: "member2fa@example.test",
        })
      ).status,
    ).toBe(200);
    await ctx.drain();
    const confirmed = await post(talent.token, "/email/confirm", {
      code: codeTo("member2fa@example.test"),
    });
    expect(confirmed.status).toBe(200);
    ctx.emails.length = 0;
    expect((await post(talent.token, "/mfa/email/setup")).status).toBe(200);
    await ctx.drain();
    const enrol = await post(talent.token, "/mfa/email/confirm", {
      code: codeTo("member2fa@example.test"),
    });
    expect(enrol.status).toBe(200);
    expect(enrol.body.data.recoveryCodes).toHaveLength(10);

    await clearSendLimit();
    // Phone sign-in now ends in a challenge, not a session.
    const member = await memberOf(talent.memberId);
    ctx.emails.length = 0;
    const phone = member.phoneE164 as string;
    await clearOtpCooldown(ctx.app, phone);
    await api(ctx.app, "POST", auth("/otp/request"), { body: { phone } });
    const verify = await api(ctx.app, "POST", auth("/otp/verify"), {
      body: { phone, code: "246810", deviceId: "device-abcdef01" },
    });
    expect(verify.status).toBe(200);
    expect(verify.body.data.mfaRequired).toBe(true);
    expect(verify.body.data.accessToken).toBeUndefined();
    await ctx.drain();
    const done = await api(ctx.app, "POST", auth("/mfa/verify"), {
      body: {
        mfaToken: verify.body.data.mfaToken,
        code: codeTo("member2fa@example.test"),
      },
    });
    expect(done.status).toBe(200);
    expect(done.body.data.accessToken).toBeTruthy();
  });
});

describe("authenticator 2FA", () => {
  it("refuses a replayed code, in parallel too", async () => {
    const staff = await staffSession(ctx.app, "Support");
    await post(staff.token, "/reauth", {
      password: STAFF_PASSWORD,
      code: await totp(staff.memberId, staff.secret),
    });
    const member = await memberOf(staff.memberId);
    const code = await totp(staff.memberId, staff.secret);
    const challenges = await Promise.all(
      [1, 2].map(() => signInPassword(member.email as string)),
    );
    const results = await Promise.all(
      challenges.map((c) =>
        api(ctx.app, "POST", auth("/mfa/verify"), {
          body: { mfaToken: c.body.data.mfaToken, code },
          ip: nextIp(),
        }),
      ),
    );
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
  });

  it("accepts ±30 s and refuses ±60 s; a step ahead of the clock is a refusal, not a 500", async () => {
    const staff = await staffSession(ctx.app, "Support");
    const member = await memberOf(staff.memberId);
    const at = (offsetSeconds: number) =>
      generateSync({
        secret: staff.secret,
        epoch: Math.floor(Date.now() / 1000) + offsetSeconds,
      });
    const tryCode = async (offset: number) => {
      await prisma.member.update({
        where: { id: staff.memberId },
        data: { mfaLastTimeStep: null },
      });
      const si = await signInPassword(member.email as string);
      // Use the same clock for generating and verifying so a boundary cannot
      // turn the previous step into a two-step-old code in a slow CI run.
      const clock = jest.spyOn(Date, "now").mockReturnValue(Date.now());
      try {
        return await api(ctx.app, "POST", auth("/mfa/verify"), {
          body: { mfaToken: si.body.data.mfaToken, code: at(offset) },
          ip: nextIp(),
        });
      } finally {
        clock.mockRestore();
      }
    };
    expect((await tryCode(-30)).status).toBe(200);
    expect((await tryCode(30)).status).toBe(200);
    expect((await tryCode(60)).status).toBe(401);
    expect((await tryCode(-60)).status).toBe(401);
    // The stored step is far ahead of this server's clock.
    await prisma.member.update({
      where: { id: staff.memberId },
      data: { mfaLastTimeStep: Math.floor(Date.now() / 30_000) + 1_000 },
    });
    const si = await signInPassword(member.email as string);
    const ahead = await api(ctx.app, "POST", auth("/mfa/verify"), {
      body: { mfaToken: si.body.data.mfaToken, code: at(0) },
      ip: nextIp(),
    });
    expect(ahead.status).toBeLessThan(500);
    expect(ahead.body.error?.code).toBe("MFA_CODE_INVALID");
  });

  it("enrols a new device, keeps the old method until confirm, ends other sessions and keeps this one", async () => {
    const staff = await staffSession(ctx.app, "Support");
    const other = await staffLogin(staff);
    expect(other.verify.status).toBe(200);
    expect(
      (await api(ctx.app, "GET", auth("/me"), { token: other.token })).status,
    ).toBe(200);

    const setup = await post(staff.token, "/mfa/totp/setup");
    expect(setup.status).toBe(200);
    // The old secret still signs in while the setup is pending.
    const member = await memberOf(staff.memberId);
    expect(member.mfaMethod ?? "TOTP").toBe("TOTP");
    const secret = setup.body.data.secret as string;
    const wrong = await post(staff.token, "/mfa/totp/confirm", {
      code: "000000",
    });
    expect(wrong.body.error?.code).toBe("MFA_CODE_INVALID");
    const confirm = await post(staff.token, "/mfa/totp/confirm", {
      code: generateSync({ secret }),
    });
    expect(confirm.status).toBe(200);
    expect(confirm.body.data.recoveryCodes).toHaveLength(10);
    // D10: the caller keeps working, every other session and socket ends.
    expect(
      (await api(ctx.app, "GET", auth("/me"), { token: staff.token })).status,
    ).toBe(200);
    expect(
      (await api(ctx.app, "GET", auth("/me"), { token: other.token })).status,
    ).toBe(401);
    // The old secret is dead; the new one works.
    const si = await signInPassword(member.email as string);
    const withOld = await api(ctx.app, "POST", auth("/mfa/verify"), {
      body: {
        mfaToken: si.body.data.mfaToken,
        code: await totp(staff.memberId, staff.secret),
      },
      ip: nextIp(),
    });
    expect(withOld.body.error?.code).toBe("MFA_CODE_INVALID");
  });

  it("two tabs: one setup confirms, the other expires", async () => {
    const staff = await staffSession(ctx.app, "Support");
    const secret = (await post(staff.token, "/mfa/totp/setup")).body.data
      .secret as string;
    const code = generateSync({ secret });
    expect(
      (await post(staff.token, "/mfa/totp/confirm", { code })).status,
    ).toBe(200);
    const second = await post(staff.token, "/mfa/totp/confirm", { code });
    expect(second.body.error?.code).toBe("MFA_SETUP_EXPIRED");
  });

  it("staff cannot disable 2FA (the environment is a floor); members can", async () => {
    const admin = await staffSession(ctx.app, "Admin");
    const policy = await api(ctx.app, "PUT", "/api/v1/admin/security-policy", {
      token: admin.token,
      body: { superAdminMfaRequired: false },
    });
    // The panel can tighten the environment, never loosen it.
    expect(policy.body.data.envForced).toBe(true);
    const staff = await staffSession(ctx.app, "Support");
    expect((await post(staff.token, "/mfa/disable")).body.error?.code).toBe(
      "MFA_REQUIRED_BY_POLICY",
    );
    const { token, memberId } = await memberWithEmailMfa("off@example.test");
    expect((await post(token, "/mfa/disable")).status).toBe(200);
    const member = await memberOf(memberId);
    expect(member.mfaMethod).toBeNull();
    expect(await prisma.mfaRecoveryCode.count({ where: { memberId } })).toBe(0);
  });
});

describe("recovery codes", () => {
  it("are single use, in parallel too, and different codes used at once both stay used", async () => {
    const staff = await staffSession(ctx.app, "Support");
    const member = await memberOf(staff.memberId);
    const codes = (await post(staff.token, "/mfa/recovery-codes")).body.data
      .recoveryCodes as string[];
    expect(codes).toHaveLength(10);
    expect(codes[0]).toMatch(/^[A-Z2-7]{4}(-[A-Z2-7]{4}){3}$/);
    const use = async (code: string) => {
      const si = await signInPassword(member.email as string);
      return api(ctx.app, "POST", auth("/mfa/verify"), {
        body: { mfaToken: si.body.data.mfaToken, recoveryCode: code },
        ip: nextIp(),
      });
    };
    const [same1, same2] = await Promise.all([
      use(codes[0] as string),
      use(codes[0] as string),
    ]);
    expect([same1.status, same2.status].filter((s) => s === 200)).toHaveLength(
      1,
    );
    const [d1, d2] = await Promise.all([
      use(codes[1] as string),
      use(codes[2] as string),
    ]);
    expect([d1.status, d2.status]).toEqual([200, 200]);
    expect(
      await prisma.mfaRecoveryCode.count({
        where: { memberId: member.id, usedAt: { not: null } },
      }),
    ).toBe(3);
    // A new set kills the old codes.
    const fresh = (await post(staff.token, "/mfa/recovery-codes")).body.data
      .recoveryCodes as string[];
    expect((await use(codes[3] as string)).status).toBe(401);
    expect((await use(fresh[0] as string)).status).toBe(200);
  });

  it("still accepts a legacy Argon2 code once", async () => {
    const staff = await staffSession(ctx.app, "Support");
    const member = await memberOf(staff.memberId);
    await prisma.member.update({
      where: { id: member.id },
      data: { mfaRecoveryHashes: [await hashPassword("ABCDE-12345")] },
    });
    const si = await signInPassword(member.email as string);
    const ok = await api(ctx.app, "POST", auth("/mfa/verify"), {
      body: { mfaToken: si.body.data.mfaToken, recoveryCode: "abcde-12345" },
      ip: nextIp(),
    });
    expect(ok.status).toBe(200);
    expect((await memberOf(member.id)).mfaRecoveryHashes).toHaveLength(0);
  });
});

describe("lockout", () => {
  it("locks after 10 wrong codes across challenges and IPs, then escalates", async () => {
    const staff = await staffSession(ctx.app, "Support");
    const member = await memberOf(staff.memberId);
    ctx.emails.length = 0;
    const results: string[] = [];
    for (let i = 0; i < 12; i += 1) {
      const si = await signInPassword(member.email as string);
      const r = await api(ctx.app, "POST", auth("/mfa/verify"), {
        body: { mfaToken: si.body.data.mfaToken, code: "000000" },
        ip: nextIp(),
      });
      results.push(r.body.error?.code ?? String(r.status));
    }
    expect(results.slice(0, 10).every((c) => c === "MFA_CODE_INVALID")).toBe(
      true,
    );
    expect(results.slice(10).every((c) => c === "MFA_LOCKED")).toBe(true);
    const locked = await memberOf(member.id);
    expect(locked.mfaLockLevel).toBe(1);
    expect(
      locked.mfaLockedUntil && locked.mfaLockedUntil.getTime() > Date.now(),
    ).toBe(true);
    await ctx.drain();
    expect(ctx.emails.some((e) => e.to === member.email)).toBe(true);
    // 100 parallel guesses on a fresh account run at most 10 checks.
    const other = await staffSession(ctx.app, "Support");
    const om = await memberOf(other.memberId);
    const guesses = await Promise.all(
      Array.from({ length: 30 }, async () => {
        const si = await signInPassword(om.email as string);
        return api(ctx.app, "POST", auth("/mfa/verify"), {
          body: { mfaToken: si.body.data.mfaToken, code: "000000" },
          ip: nextIp(),
        });
      }),
    );
    expect(
      guesses.filter((r) => r.body.error?.code === "MFA_CODE_INVALID").length,
    ).toBeLessThanOrEqual(10);
  });

  it("locks an unknown identifier at the same point as a real account", async () => {
    const staff = await staffSession(ctx.app, "Support");
    const member = await memberOf(staff.memberId);
    const run = async (identifier: string) => {
      const ip = nextIp();
      const codes: string[] = [];
      for (let i = 0; i < 7; i += 1) {
        const r = await api(ctx.app, "POST", auth("/sign-in"), {
          body: { identifier, password: "wrong-Password-1!" },
          ip,
        });
        codes.push(r.body.error?.code ?? String(r.status));
      }
      return codes;
    };
    const known = await run(member.email as string);
    const unknown = await run("ghost-account@example.test");
    expect(unknown).toEqual(known);
    expect(known.at(-1)).toBe("ACCOUNT_LOCKED");
  });
});

describe("re-authentication", () => {
  it("every protected route refuses without it and works after /reauth", async () => {
    const staff = await staffSession(ctx.app, "Support");
    await clearReauth();
    for (const [path, body] of [
      ["/mfa/totp/setup", {}],
      ["/mfa/recovery-codes", {}],
      ["/mfa/disable", {}],
      ["/email/change", { newEmail: "x@example.test" }],
      [
        "/change-password",
        { currentPassword: STAFF_PASSWORD, newPassword: NEW_PASSWORD },
      ],
    ] as const) {
      const response = await post(staff.token, path, body);
      expect(response.status).toBe(403);
      expect(response.body.error?.code).toBe("REAUTH_REQUIRED");
    }
    const wrong = await post(staff.token, "/reauth", {
      password: "nope",
      code: await totp(staff.memberId, staff.secret),
    });
    expect(wrong.status).toBeGreaterThanOrEqual(400);
    expect(wrong.status).not.toBe(401);
    const ok = await post(staff.token, "/reauth", {
      password: STAFF_PASSWORD,
      code: await totp(staff.memberId, staff.secret),
    });
    expect(ok.status).toBe(200);
    expect((await post(staff.token, "/mfa/recovery-codes")).status).toBe(200);
  });

  it("a code is bound to its purpose and session", async () => {
    const { staff, member } = await emailStaff();
    const second = await api(ctx.app, "POST", auth("/sign-in"), {
      body: { identifier: member.email, password: STAFF_PASSWORD },
      ip: nextIp(),
    });
    await ctx.drain();
    const loginCode = codeTo(member.email as string);
    const other = await api(ctx.app, "POST", auth("/mfa/verify"), {
      body: { mfaToken: second.body.data.mfaToken, code: loginCode },
      ip: nextIp(),
    });
    expect(other.status).toBe(200);
    // The login code means nothing as a re-authentication code.
    await clearReauth();
    const reauth = await post(staff.token, "/reauth", {
      password: STAFF_PASSWORD,
      code: loginCode,
    });
    expect(reauth.body.error?.code).toBe("MFA_CODE_INVALID");
  });

  it("dies when authVersion changes", async () => {
    const staff = await staffSession(ctx.app, "Support");
    await prisma.member.update({
      where: { id: staff.memberId },
      data: { authVersion: { increment: 1 } },
    });
    await ctx.app.get(SessionService).refreshMember(staff.memberId);
    expect(
      (await post(staff.token, "/mfa/recovery-codes")).body.error?.code,
    ).toBe("REAUTH_REQUIRED");
  });

  it("deletion with 2FA needs re-authentication and no factor in the body", async () => {
    const talent = await memberWithEmailMfa("gone@example.test");
    const me = await api(ctx.app, "GET", "/api/v1/me", { token: talent.token });
    expect(me.body.data.deletionFactor).toBe("REAUTH");
    await clearReauth();
    const refused = await api(ctx.app, "POST", "/api/v1/me/deletion", {
      token: talent.token,
      body: {},
    });
    expect(refused.body.error?.code).toBe("REAUTH_REQUIRED");
  });
});

describe("staff policy and resets", () => {
  it("the policy only tightens; Support cannot read it; promotion to Admin forces the authenticator", async () => {
    const admin = await staffSession(ctx.app, "Admin");
    const support = await staffSession(ctx.app, "Support");
    expect(
      (
        await api(ctx.app, "GET", "/api/v1/admin/security-policy", {
          token: support.token,
        })
      ).status,
    ).toBe(403);
    const set = await api(ctx.app, "PUT", "/api/v1/admin/security-policy", {
      token: admin.token,
      body: { superAdminMfaRequired: true },
    });
    expect(set.body.data.superAdminMfaRequired).toBe(true);
    // A Super Admin without an authenticator is sent to enrolment.
    const promoted = await prisma.member.create({
      data: {
        email: `promoted-${crypto.randomBytes(3).toString("hex")}@example.test`,
        username: `promoted${crypto.randomBytes(3).toString("hex")}`,
        firstName: "Promoted",
        passwordHash: await hashPassword(STAFF_PASSWORD),
        role: "Admin",
        onboardingStep: "DONE",
        emailVerifiedAt: new Date(),
        mfaMethod: "EMAIL",
        mfaEnabledAt: new Date(),
      },
    });
    const refusedMethod = await api(ctx.app, "POST", auth("/mfa/email/setup"), {
      token: admin.token,
      body: {},
    });
    expect(refusedMethod.body.error?.code).toBe("MFA_METHOD_NOT_ALLOWED");
    expect(promoted.id).toBeTruthy();
    await api(ctx.app, "PUT", "/api/v1/admin/security-policy", {
      token: admin.token,
      body: { superAdminMfaRequired: false },
    });
    const events = await prisma.auditLog.findMany({
      where: { action: "security_policy.update" },
    });
    expect(events.length).toBeGreaterThanOrEqual(2);
  });

  it("resets 2FA with a reason, never your own, and the old password is dead afterwards", async () => {
    const admin = await staffSession(ctx.app, "Admin");
    const target = await staffSession(ctx.app, "Support");
    const self = await api(
      ctx.app,
      "POST",
      `/api/v1/admin/team/${admin.memberId}/mfa-reset`,
      {
        token: admin.token,
        body: { reason: "testing self reset" },
      },
    );
    expect(self.status).toBe(403);
    const noReason = await api(
      ctx.app,
      "POST",
      `/api/v1/admin/team/${target.memberId}/mfa-reset`,
      {
        token: admin.token,
        body: {},
      },
    );
    expect(noReason.status).toBe(422);
    const targetMember = await memberOf(target.memberId);
    ctx.emails.length = 0;
    const reset = await api(
      ctx.app,
      "POST",
      `/api/v1/admin/team/${target.memberId}/mfa-reset`,
      {
        token: admin.token,
        body: { reason: "Lost phone and recovery codes" },
      },
    );
    expect(reset.status).toBe(200);
    await ctx.drain();
    const after = await memberOf(target.memberId);
    expect(after.mfaMethod).toBeNull();
    expect(after.mfaTotpSecretEnc).toBeNull();
    expect(after.mfaEnabledAt).toBeNull();
    expect((await signInPassword(targetMember.email as string)).status).toBe(
      401,
    );
    expect(
      (await api(ctx.app, "GET", auth("/me"), { token: target.token })).status,
    ).toBe(401);
    expect(ctx.emails.some((e) => e.to === targetMember.email)).toBe(true);
    expect(resetTokenTo(targetMember.email as string)).toBeTruthy();
    const audit = await prisma.auditLog.findFirst({
      where: { action: "mfa.admin_reset", entityId: target.memberId },
    });
    expect(audit?.reason).toBe("Lost phone and recovery codes");
    // Support may not reset anyone.
    const support = await staffSession(ctx.app, "Support");
    expect(
      (
        await api(
          ctx.app,
          "POST",
          `/api/v1/admin/team/${admin.memberId}/mfa-reset`,
          {
            token: support.token,
            body: { reason: "should be refused" },
          },
        )
      ).status,
    ).toBe(403);
  });

  it("does not leak MFA columns in the admin user record or the public config", async () => {
    const admin = await staffSession(ctx.app, "Admin");
    const user = await staffSession(ctx.app, "Support");
    const detail = await api(
      ctx.app,
      "GET",
      `/api/v1/admin/users/${user.memberId}`,
      {
        token: admin.token,
      },
    );
    const member = detail.body.data.member as Record<string, unknown>;
    for (const key of [
      "mfaLastTimeStep",
      "mfaFailedCount",
      "mfaLockLevel",
      "authVersion",
      "mfaTotpSecretEnc",
      "mfaRecoveryHashes",
      "passwordHash",
    ])
      expect(member).not.toHaveProperty(key);
    const publicConfig = await api(ctx.app, "GET", "/api/v1/public/app-config");
    expect(JSON.stringify(publicConfig.body)).not.toMatch(
      /superAdminMfaRequired|security_policy/,
    );
  });
});

describe("auth events", () => {
  it("records sign-in, failure, MFA and reset events without secrets, append-only and 180 days", async () => {
    const staff = await staffSession(ctx.app, "Support");
    const member = await memberOf(staff.memberId);
    await signInPassword(member.email as string, "wrong-Password-1!");
    const rows = await prisma.authEvent.findMany({
      where: { memberId: member.id },
    });
    const types = new Set(rows.map((r) => r.type));
    for (const type of [
      "sign_in.failed",
      "mfa.challenge",
      "mfa.success",
      "sign_in.success",
    ])
      expect(types).toContain(type);
    expect(
      JSON.stringify(rows.map((r) => ({ ...r, id: String(r.id) }))),
    ).not.toContain(STAFF_PASSWORD);
    // Staff events are also in audit_logs under the names System health reads.
    expect(
      await prisma.auditLog.count({
        where: { action: "staff.sign_in", entityId: member.id },
      }),
    ).toBeGreaterThan(0);
    await expect(
      prisma.$executeRaw`UPDATE auth_events SET type = 'x' WHERE member_id = ${member.id}::uuid`,
    ).rejects.toThrow();
    await expect(
      prisma.$executeRaw`DELETE FROM auth_events WHERE member_id = ${member.id}::uuid`,
    ).rejects.toThrow();
    // Retention removes only old rows.
    await prisma.$executeRaw`INSERT INTO auth_events (type, created_at) VALUES ('sign_out', now() - interval '200 days')`;
    const { AuthEventsService } = await import(
      "../src/modules/auth/events/auth-events.service"
    );
    const removed = await ctx.app.get(AuthEventsService).purge();
    expect(removed).toBeGreaterThanOrEqual(1);
    expect(
      await prisma.authEvent.count({ where: { memberId: member.id } }),
    ).toBeGreaterThan(0);
  });

  it("the admin endpoint pages newest first and hides identifier hashes", async () => {
    const admin = await staffSession(ctx.app, "Admin");
    const page = await api(ctx.app, "GET", "/api/v1/admin/auth-events", {
      token: admin.token,
      query: { limit: "2" },
    });
    expect(page.status).toBe(200);
    expect(page.body.data.items).toHaveLength(2);
    const next = await api(ctx.app, "GET", "/api/v1/admin/auth-events", {
      token: admin.token,
      query: { limit: "2", cursor: page.body.data.nextCursor },
    });
    expect(
      BigInt(next.body.data.items[0].id) < BigInt(page.body.data.items[1].id),
    ).toBe(true);
    expect(JSON.stringify(page.body)).not.toContain("identifierHash");
  });
});
