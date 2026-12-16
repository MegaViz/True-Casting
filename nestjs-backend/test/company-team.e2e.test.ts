import { randomUUID } from "node:crypto";
import { EntitlementsService } from "../src/modules/billing/entitlements.service";
import { makeCompany, makeListing, makeTalent, unlockChat } from "./fixtures";
import {
  api,
  closeContext,
  CONSENTS,
  createTestContext,
  idem,
  nextPhone,
  prisma,
  type TestContext,
} from "./harness";

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestContext();
});
afterAll(closeContext);

it("reserves seats atomically and shares conversations without sharing billing authority", async () => {
  const owner = await makeCompany(ctx.app, { credits: 8 });
  const other = await makeCompany(ctx.app);
  const listingId = await makeListing(owner.companyId);
  const otherListing = await makeListing(other.companyId);
  const talent = await makeTalent(ctx.app);
  const plan = await prisma.plan.create({
    data: {
      code: "TEAM_E2E",
      labels: { en: "Team" },
      pricePaise: 1_00_000n,
      interval: "MONTH",
      creditsPerPeriod: 0,
      featuredListingsPerPeriod: 0,
      perks: { seats: 2 },
    },
  });
  const subscription = await prisma.subscription.create({
    data: { companyId: owner.companyId, planId: plan.id, status: "ACTIVE" },
  });
  const request = (
    method: string,
    path: string,
    token?: string,
    body?: unknown,
    extra?: Record<string, string>,
  ) => api(ctx.app, method, `/api/v1${path}`, { token, body, headers: extra });
  const attempts = await Promise.all(
    ["team-a@example.test", "team-b@example.test"].map((email) =>
      request("POST", "/company/team/invites", owner.token, {
        email,
        name: "Team Person",
      }),
    ),
  );
  expect(attempts.map((r) => r.status).sort()).toEqual([201, 409]);
  expect(attempts.find((r) => r.status === 409)?.body.error?.code).toBe(
    "SEAT_LIMIT_REACHED",
  );
  const winner = attempts.find((r) => r.status === 201)?.body.data;
  await ctx.drain();
  const text =
    ctx.emails.find((message) => message.to === winner.email)?.html ?? "";
  const inviteToken = /company\/accept\?token=([A-Za-z0-9_-]{43})/.exec(
    text,
  )?.[1];
  expect(inviteToken).toBeDefined();
  expect(
    (await request("GET", `/auth/company-invites/${inviteToken}`)).body.data
      .name,
  ).toBe("Team Person");
  const phone = nextPhone();
  const deviceId = "team-test-device";
  expect(
    (await request("POST", "/auth/otp/request", undefined, { phone, deviceId }))
      .status,
  ).toBe(200);
  const joined = await request(
    "POST",
    "/auth/company-invites/accept",
    undefined,
    { token: inviteToken, phone, code: "246810", consents: CONSENTS, deviceId },
    { "x-client": "mobile" },
  );
  expect(joined.status).toBe(200);
  const { accessToken: member, user } = joined.body.data;
  expect((await request("GET", "/me", member)).body.data).toMatchObject({
    companyRole: "MEMBER",
    profile: { id: owner.companyId },
  });
  expect(
    (await request("GET", `/listings/${otherListing}`, member)).status,
  ).toBe(404);
  expect(
    (await request("PUT", "/company/me", member, {})).body.error?.code,
  ).toBe("COMPANY_OWNER_REQUIRED");
  expect(
    (await request("POST", "/billing/orders", member, {}, idem())).body.error
      ?.code,
  ).toBe("COMPANY_OWNER_REQUIRED");
  expect(
    (await request("DELETE", `/company/team/${user.id}`, other.token)).status,
  ).toBe(404);
  const unlocked = await unlockChat(ctx.app, owner, listingId, talent.talentId);
  const threadId = unlocked.body.data.thread.id;
  expect(
    (await request("GET", `/chat/threads/${threadId}`, member)).status,
  ).toBe(200);
  const send = (token: string, message: string) =>
    request(
      "POST",
      `/chat/threads/${threadId}/messages`,
      token,
      { text: message, clientMsgId: randomUUID() },
      idem(),
    );
  expect((await send(member, "Hello, are you available?")).status).toBe(201);
  const reply = await send(talent.token, "Yes, I am available.");
  expect(reply.status).toBe(201);
  expect(
    (await request("GET", `/chat/threads/${threadId}`, owner.token)).body.data
      .unread,
  ).toBe(1);
  expect(
    (await request("POST", "/blocks", talent.token, { memberId: user.id }))
      .status,
  ).toBe(201);
  expect(
    (await request("GET", `/listings/${listingId}`, talent.token)).status,
  ).toBe(404);
  expect(
    (await request("GET", `/talent/${talent.talentId}`, owner.token)).status,
  ).toBe(404);
  expect(
    (await request("GET", `/chat/threads/${threadId}`, member)).body.data
      .unread,
  ).toBe(1);
  expect(
    (
      await request("POST", `/chat/threads/${threadId}/read`, member, {
        lastReadMessageId: Number(reply.body.data.id),
      })
    ).status,
  ).toBe(200);
  expect(
    (await request("GET", `/chat/threads/${threadId}`, member)).body.data
      .unread,
  ).toBe(0);
  expect(
    (await request("GET", `/chat/threads/${threadId}`, owner.token)).body.data
      .unread,
  ).toBe(1);

  const entitlements = ctx.app.get(EntitlementsService);
  await prisma.subscription.update({
    where: { id: subscription.id },
    data: { status: "EXPIRED" },
  });
  await entitlements.invalidate(owner.companyId);
  expect((await request("GET", "/company/team", member)).body.error?.code).toBe(
    "COMPANY_SEAT_LOCKED",
  );
  await prisma.subscription.update({
    where: { id: subscription.id },
    data: { status: "ACTIVE" },
  });
  await entitlements.invalidate(owner.companyId);
  expect((await request("GET", "/company/team", member)).status).toBe(200);

  expect(
    (await request("DELETE", `/company/team/${user.id}`, owner.token)).status,
  ).toBe(200);
  expect(
    (await request("GET", `/chat/threads/${threadId}`, member)).status,
  ).toBe(401);
  expect(
    (await request("GET", `/chat/threads/${threadId}`, owner.token)).status,
  ).toBe(200);
});
