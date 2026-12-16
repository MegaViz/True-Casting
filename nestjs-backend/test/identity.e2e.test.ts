/** Google sign-in and social connect against stubbed provider endpoints. */
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { SocialConnectService } from "../src/modules/talent/social-connect.service";
import { makeTalent, type Talent } from "./fixtures";
import {
  api,
  CONSENTS,
  closeContext,
  createTestContext,
  nextIp,
  prisma,
  staffSession,
  type TestContext,
} from "./harness";

let ctx: TestContext;
const realFetch = globalThis.fetch;
const keys = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const otherKeys = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const JWKS = {
  keys: [{ ...keys.publicKey.export({ format: "jwk" }), kid: "k1" }],
};

type Reply = { status?: number; body: unknown };
let calls: { url: string; init?: RequestInit }[] = [];
let routes: [RegExp, (url: string, init?: RequestInit) => Reply][] = [];

beforeAll(async () => {
  ctx = await createTestContext();
  globalThis.fetch = (async (input: string, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.includes("/oauth2/v3/certs"))
      return new Response(JSON.stringify(JWKS), {
        headers: { "cache-control": "public, max-age=3600" },
      });
    const route = routes.find(([pattern]) => pattern.test(url));
    if (!route) throw new Error(`Unexpected request ${url}`);
    const { status = 200, body } = route[1](url, init);
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
});
beforeEach(() => {
  calls = [];
  routes = [];
});
afterAll(async () => {
  globalThis.fetch = realFetch;
  await closeContext();
});

const claims = (extra: Record<string, unknown> = {}) => ({
  iss: "https://accounts.google.com",
  aud: "web-client",
  sub: crypto.randomUUID(),
  email: `${crypto.randomUUID()}@example.test`,
  email_verified: true,
  given_name: "Asha",
  family_name: "Rao",
  jti: crypto.randomUUID(),
  ...extra,
});
const sign = (
  payload: Record<string, unknown>,
  options: jwt.SignOptions = {},
  key: jwt.Secret = keys.privateKey,
) => jwt.sign(payload, key, { algorithm: "RS256", keyid: "k1", ...options });

const google = (body: Record<string, unknown>) =>
  api(ctx.app, "POST", "/api/v1/auth/google", {
    body,
    ip: nextIp(),
    headers: { "x-client": "mobile" },
  });
const joinAs = (idToken: string, accountType = "TALENT") =>
  google({ idToken, accountType, consents: CONSENTS, deviceId: "device-123" });

describe("google sign-in", () => {
  it("creates a member with a verified email, then signs the same member in", async () => {
    const payload = claims();
    const first = await joinAs(sign(payload));
    expect(first.status).toBe(200);
    expect(first.body.data).toMatchObject({
      isNewMember: true,
      user: { email: payload.email, emailVerified: true, firstName: "Asha" },
    });
    const again = await google({
      idToken: sign({ ...payload, jti: "2", email: "changed@example.test" }),
    });
    expect(again.body.data).toMatchObject({
      isNewMember: false,
      user: { id: first.body.data.user.id },
    });
    const wrongSide = await joinAs(sign({ ...payload, jti: "3" }), "COMPANY");
    expect(wrongSide.body.error?.code).toBe("ACCOUNT_TYPE_MISMATCH");
    expect(
      await prisma.memberConsent.count({
        where: { memberId: first.body.data.user.id },
      }),
    ).toBe(2);
  });

  it("refuses every invalid token the same way", async () => {
    const now = Math.floor(Date.now() / 1000);
    const pem = keys.publicKey.export({ type: "spki", format: "pem" });
    const unsigned = `${Buffer.from(JSON.stringify({ alg: "none", kid: "k1" })).toString("base64url")}.${Buffer.from(JSON.stringify(claims({ iat: now, exp: now + 60 }))).toString("base64url")}.`;
    const hs256Head = Buffer.from(
      JSON.stringify({ alg: "HS256", kid: "k1", typ: "JWT" }),
    ).toString("base64url");
    const hs256Body = Buffer.from(
      JSON.stringify(claims({ iat: now, exp: now + 60 })),
    ).toString("base64url");
    const hs256 = `${hs256Head}.${hs256Body}.${crypto
      .createHmac("sha256", pem as string)
      .update(`${hs256Head}.${hs256Body}`)
      .digest("base64url")}`;
    const bad = [
      sign(claims({ aud: "someone-else" })),
      sign(claims({ iss: "https://evil.example" })),
      sign(claims({ email_verified: false })),
      sign(claims({ iat: now - 3600, exp: now - 60 })),
      sign(claims({ iat: now - 400, exp: now + 600 })),
      sign(claims(), {}, otherKeys.privateKey),
      sign(claims(), { keyid: "unknown" }),
      unsigned,
      hs256,
      "not-a-token-at-all-but-long-enough",
    ];
    for (const idToken of bad) {
      const response = await joinAs(idToken);
      expect(response.status).toBe(401);
      expect(response.body.error?.code).toBe("GOOGLE_TOKEN_INVALID");
    }
  });

  it("keeps the token usable until it succeeds, then refuses a replay", async () => {
    const token = sign(claims());
    expect((await google({ idToken: token })).body.error?.code).toBe(
      "NEW_MEMBER_ACCOUNT_TYPE_REQUIRED",
    );
    expect(
      (await google({ idToken: token, accountType: "TALENT" })).body.error
        ?.code,
    ).toBe("CONSENT_REQUIRED");
    expect((await joinAs(token)).status).toBe(200);
    expect((await joinAs(token)).body.error?.code).toBe("GOOGLE_TOKEN_INVALID");
  });

  it("links only a verified email and never a staff account", async () => {
    const unverified = claims();
    const verified = claims();
    const make = (email: string, emailVerifiedAt: Date | null) =>
      prisma.member.create({
        data: {
          username: `u_${crypto.randomUUID().slice(0, 8)}`,
          email,
          emailVerifiedAt,
          firstName: "A",
          role: "member",
          accountType: "COMPANY",
        },
      });
    await make(unverified.email, null);
    const owner = await make(verified.email, new Date());
    const taken = await joinAs(sign(unverified), "COMPANY");
    expect(taken.status).toBe(409);
    expect(taken.body.error?.code).toBe("GOOGLE_EMAIL_CONFLICT");
    const linked = await google({ idToken: sign(verified) });
    expect(linked.body.data.user.id).toBe(owner.id);
    expect(
      await prisma.memberIdentity.count({ where: { memberId: owner.id } }),
    ).toBe(1);
    // Another Google account with the same address cannot take the link over.
    const second = await google({
      idToken: sign(claims({ email: verified.email })),
    });
    expect(second.body.error?.code).toBe("GOOGLE_EMAIL_CONFLICT");

    const staff = await staffSession(ctx.app, "Support");
    const member = await prisma.member.update({
      where: { id: staff.memberId },
      data: { emailVerifiedAt: new Date() },
    });
    const byEmail = await joinAs(sign(claims({ email: member.email })));
    expect(byEmail.status).toBe(403);
    await prisma.memberIdentity.create({
      data: {
        memberId: staff.memberId,
        provider: "GOOGLE",
        subject: "staff-1",
      },
    });
    expect(
      (await google({ idToken: sign(claims({ sub: "staff-1" })) })).status,
    ).toBe(403);
  });

  it("creates one member for parallel first sign-ins", async () => {
    const payload = claims();
    const results = await Promise.all(
      Array.from({ length: 4 }, (_v, i) =>
        joinAs(sign({ ...payload, jti: `p${i}` })),
      ),
    );
    expect(results.map((r) => r.status)).toEqual([200, 200, 200, 200]);
    expect(new Set(results.map((r) => r.body.data.user.id)).size).toBe(1);
    expect(await prisma.member.count({ where: { email: payload.email } })).toBe(
      1,
    );
  });

  it("confirms deletion of a Google-only account with its own Google account", async () => {
    const payload = claims();
    const session = (await joinAs(sign(payload))).body.data;
    const call = (body: unknown) =>
      api(ctx.app, "POST", "/api/v1/me/deletion", {
        token: session.accessToken,
        body,
      });
    const me = await api(ctx.app, "GET", "/api/v1/me", {
      token: session.accessToken,
    });
    expect(me.body.data.deletionFactor).toBe("GOOGLE");
    expect((await call({})).body.error?.code).toBe("GOOGLE_TOKEN_INVALID");
    expect(
      (await call({ googleIdToken: sign(claims()) })).body.error?.code,
    ).toBe("GOOGLE_TOKEN_INVALID");
    expect(
      (await call({ googleIdToken: sign({ ...payload, jti: "del" }) })).status,
    ).toBe(200);
  });

  it("is off without the flag", async () => {
    await prisma.appConfig.create({
      data: { key: "feature_flags", value: { googleLogin: false } },
    });
    await (
      await import("../src/core/config/feature-flags.service")
    ).FeatureFlagsService.prototype.invalidate.call(
      ctx.app.get(
        (await import("../src/core/config/feature-flags.service"))
          .FeatureFlagsService,
      ),
    );
    expect((await joinAs(sign(claims()))).body.error?.code).toBe(
      "GOOGLE_LOGIN_DISABLED",
    );
    const config = await api(ctx.app, "GET", "/api/v1/auth/config");
    expect(config.body.data).toMatchObject({
      googleLogin: false,
      googleWebClientId: "web-client",
    });
  });
});

const youtube = (channelId: string): void => {
  routes = [
    [
      /oauth2\.googleapis\.com\/token/,
      () => ({
        body: { access_token: "at", refresh_token: "rt", expires_in: 3600 },
      }),
    ],
    [/oauth2\.googleapis\.com\/revoke/, () => ({ body: {} })],
    [
      /\/channels/,
      () => ({
        body: {
          items: [
            {
              id: channelId,
              snippet: { title: "Kiran", customUrl: "@kiran" },
              statistics: { subscriberCount: "12000" },
              contentDetails: { relatedPlaylists: { uploads: "UU1" } },
            },
          ],
        },
      }),
    ],
    [
      /\/playlistItems/,
      () => ({
        body: {
          items: [
            { contentDetails: { videoId: "a" } },
            { contentDetails: { videoId: "b" } },
          ],
        },
      }),
    ],
    [
      /\/videos/,
      () => ({
        body: {
          items: [
            {
              statistics: {
                viewCount: "1000",
                likeCount: "90",
                commentCount: "10",
              },
            },
            { statistics: { viewCount: "500", likeCount: "10" } },
          ],
        },
      }),
    ],
  ];
};

const connect = (t: Talent, platform = "YOUTUBE") =>
  api(ctx.app, "POST", `/api/v1/talent/me/social/${platform}/connect`, {
    token: t.token,
    body: {},
  });
const callback = (platform: string, query: Record<string, string>) =>
  api(ctx.app, "GET", `/api/v1/social/callback/${platform}`, { query });
async function connected(t: Talent, channelId: string) {
  youtube(channelId);
  const state = new URL((await connect(t)).body.data.url).searchParams.get(
    "state",
  ) as string;
  return { state, reply: await callback("YOUTUBE", { state, code: "c" }) };
}
const account = (t: Talent) =>
  prisma.socialAccount.findFirst({ where: { talentId: t.talentId } });

describe("social connect", () => {
  it("connects once per state, encrypts tokens and refuses manual edits", async () => {
    const t = await makeTalent(ctx.app);
    const url = new URL((await connect(t)).body.data.url);
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    const { state, reply } = await connected(t, "UC1");
    expect(reply.status).toBe(302);
    expect(reply.headers.location).toBe(
      "truecasting://social-connected?status=connected",
    );
    const row = await account(t);
    expect(row).toMatchObject({
      connection: "OAUTH",
      verified: true,
      externalId: "UC1",
      handle: "kiran",
      followers: 12000n,
      avgViews: 750n,
    });
    expect(Number(row?.engagementRate)).toBe(6);
    expect(row?.accessTokenEnc).not.toContain("at:");
    expect(row?.refreshTokenEnc).not.toBe("rt");
    const replay = await callback("YOUTUBE", { state, code: "c" });
    expect(replay.headers.location).toBe(
      "http://localhost:3000/home/profile?social=failed",
    );
    const edit = await api(ctx.app, "PUT", "/api/v1/talent/me/social/YOUTUBE", {
      token: t.token,
      body: { handle: "fake", followers: 9_000_000 },
    });
    expect(edit.body.error?.code).toBe("INVALID_TRANSITION");
    const own = await api(ctx.app, "GET", "/api/v1/talent/me", {
      token: t.token,
    });
    expect(own.body.data.socialConnect).toEqual([
      "YOUTUBE",
      "INSTAGRAM",
      "FACEBOOK",
    ]);
    expect(own.body.data.social[0].badge).toBe("verified");
    expect(own.raw).not.toContain("TokenEnc");
  });

  it("ignores a state of another platform, a missing code and any redirect parameter", async () => {
    const t = await makeTalent(ctx.app);
    youtube("UC9");
    const state = new URL((await connect(t)).body.data.url).searchParams.get(
      "state",
    ) as string;
    const wrong = await callback("FACEBOOK", {
      state,
      code: "c",
      redirect: "https://evil.example",
    });
    expect(wrong.headers.location).toBe(
      "truecasting://social-connected?status=failed",
    );
    expect((await callback("YOUTUBE", {})).headers.location).toBe(
      "http://localhost:3000/home/profile?social=failed",
    );
    expect(await account(t)).toBeNull();
  });

  it("refuses an account connected elsewhere, and minors", async () => {
    const [a, b] = [await makeTalent(ctx.app), await makeTalent(ctx.app)];
    await connected(a, "UC-TAKEN");
    const second = await connected(b, "UC-TAKEN");
    expect(second.reply.headers.location).toContain("status=taken");
    expect(await account(b)).toBeNull();
    const child = await makeTalent(ctx.app, {
      isMinor: true,
      dob: new Date("2015-01-01"),
    });
    expect((await connect(child)).status).toBe(403);
  });

  it("refreshes stale numbers, falls back when access is withdrawn, revokes on removal", async () => {
    const t = await makeTalent(ctx.app);
    await connected(t, "UC-REFRESH");
    const stale = () =>
      prisma.socialAccount.updateMany({
        where: { talentId: t.talentId },
        data: { lastSyncedAt: new Date(Date.now() - 2 * 86_400_000) },
      });
    const service = ctx.app.get(SocialConnectService);
    await stale();
    expect(await service.refreshStale()).toBe(1);
    expect(await service.refreshStale()).toBe(0);
    // A provider outage changes nothing.
    await stale();
    routes = [[/./, () => ({ status: 503, body: {} })]];
    expect(await service.refreshStale()).toBe(0);
    expect((await account(t))?.verified).toBe(true);
    routes = [
      [/token/, () => ({ status: 400, body: { error: "invalid_grant" } })],
    ];
    await service.refreshStale();
    expect(await account(t)).toMatchObject({
      connection: "MANUAL",
      verified: false,
      followers: 12000n,
      accessTokenEnc: null,
      refreshTokenEnc: null,
      externalId: null,
    });
    await connected(t, "UC-REFRESH");
    calls = [];
    const removed = await api(
      ctx.app,
      "DELETE",
      "/api/v1/talent/me/social/YOUTUBE",
      { token: t.token },
    );
    expect(removed.status).toBe(200);
    expect(calls.some((c) => c.url.includes("/revoke"))).toBe(true);
    expect(await account(t)).toBeNull();
  });

  it("reads an Instagram professional account through Meta", async () => {
    const t = await makeTalent(ctx.app);
    routes = [
      [
        /oauth\/access_token/,
        () => ({ body: { access_token: "long", expires_in: 5_184_000 } }),
      ],
      [
        /me\/accounts/,
        () => ({
          body: {
            data: [
              { id: "p1", name: "Page" },
              {
                id: "p2",
                name: "Page 2",
                instagram_business_account: {
                  id: "ig1",
                  username: "kiran.ig",
                  followers_count: 1000,
                },
              },
            ],
          },
        }),
      ],
      [
        /ig1\/media/,
        () => ({
          body: {
            data: [
              { like_count: 45, comments_count: 5 },
              { like_count: 100, comments_count: 0 },
            ],
          },
        }),
      ],
    ];
    const state = new URL(
      (await connect(t, "INSTAGRAM")).body.data.url,
    ).searchParams.get("state") as string;
    const reply = await callback("INSTAGRAM", { state, code: "c" });
    expect(reply.headers.location).toContain("status=connected");
    const row = await account(t);
    expect(row).toMatchObject({ handle: "kiran.ig", externalId: "ig1" });
    expect(Number(row?.engagementRate)).toBe(7.5);
    for (const { url } of calls) expect(url).not.toContain("meta-secret");
  });
});
