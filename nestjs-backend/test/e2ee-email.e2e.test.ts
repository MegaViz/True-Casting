/**
 * End-to-end encrypted chat Delivery Service (ADR 0008) and the email template
 * pipeline: device registry, single-use key packages, one commit per epoch,
 * per-device inbox, encrypted send rules (no plaintext ever stored), reports
 * with reporter-supplied text, metadata-only export, unsubscribe links and the
 * worker accepting both email job shapes.
 */
import crypto from "node:crypto";
import { FeatureFlagsService } from "../src/core/config/feature-flags.service";
import { decryptField } from "../src/core/crypto/field-encryption";
import { ChatService } from "../src/modules/chat/chat.service";
import { NotificationsProcessor } from "../src/modules/notifications/notifications.processor";
import { unsubscribeToken } from "../src/modules/notifications/unsubscribe-token";
import { templateEmail } from "../src/shared/emails/job";
import { encryptField } from "../src/core/crypto/field-encryption";
import {
  type Company,
  makeCompany,
  makeListing,
  makeTalent,
  type Talent,
  unlockChat,
} from "./fixtures";
import {
  api,
  closeContext,
  createTestContext,
  prisma,
  type TestContext,
} from "./harness";

let ctx: TestContext;
const ORIGIN = { origin: "http://localhost:3000" };
const b64 = (size: number) => crypto.randomBytes(size).toString("base64");

beforeAll(async () => {
  ctx = await createTestContext();
  await prisma.appConfig.upsert({
    where: { key: "feature_flags" },
    create: { key: "feature_flags", value: { e2eeChat: true } },
    update: { value: { e2eeChat: true } },
  });
  await ctx.app.get(FeatureFlagsService).invalidate();
});
afterAll(closeContext);

const call = (
  method: string,
  url: string,
  token: string,
  body?: unknown,
  query?: Record<string, string>,
) =>
  api(ctx.app, method, `/api/v1${url}`, {
    token,
    headers: { ...ORIGIN, "idempotency-key": crypto.randomUUID() },
    body,
    query,
  });

async function registerDevice(session: { token: string }, deviceId: string) {
  const registered = await call(
    "PUT",
    `/e2ee/devices/${deviceId}`,
    session.token,
    {
      platform: "WEB",
      credential: b64(32),
    },
  );
  expect(registered.status).toBe(200);
  const uploaded = await call(
    "POST",
    `/e2ee/devices/${deviceId}/key-packages`,
    session.token,
    { keyPackages: [b64(300), b64(300)] },
  );
  expect(uploaded.body.data).toMatchObject({ accepted: 2, available: 2 });
  return registered.body.data.id as string;
}

async function revealedThread() {
  const company = await makeCompany(ctx.app, { credits: 5 });
  const talent = await makeTalent(ctx.app);
  const listingId = await makeListing(company.companyId);
  const unlocked = await unlockChat(
    ctx.app,
    company,
    listingId,
    talent.talentId,
  );
  expect(unlocked.status).toBe(200);
  const threadId = unlocked.body.data.thread.id as string;
  return { company, talent, threadId };
}

const reveal = (threadId: string) =>
  prisma.chatThread.update({
    where: { id: threadId },
    data: { contactsRevealedAt: new Date() },
  });

describe("E2EE delivery service", () => {
  let company: Company;
  let talent: Talent;
  let threadId: string;
  let companyDevice: string;
  let talentDevice: string;

  beforeAll(async () => {
    ({ company, talent, threadId } = await revealedThread());
  });

  it("starts only after contacts are revealed and every participant has a device (Q-X1 c)", async () => {
    companyDevice = await registerDevice(company, "company-device-1");
    let info = await call(
      "GET",
      `/e2ee/threads/${threadId}/devices`,
      company.token,
    );
    expect(info.body.data).toMatchObject({
      encryption: "NONE",
      canStart: false,
    });
    talentDevice = await registerDevice(talent, "talent-device-1");
    info = await call("GET", `/e2ee/threads/${threadId}/devices`, talent.token);
    expect(info.body.data.canStart).toBe(false); // contacts not revealed yet
    await reveal(threadId);
    info = await call("GET", `/e2ee/threads/${threadId}/devices`, talent.token);
    expect(info.body.data.canStart).toBe(true);
    expect(info.body.data.devices).toHaveLength(2);
    expect(info.body.data.devices[0]).toHaveProperty("deviceId");
  });

  it("hands out each key package once and refuses outsiders", async () => {
    const first = await call(
      "POST",
      "/e2ee/key-packages/claim",
      company.token,
      {
        threadId,
        deviceIds: [talentDevice],
      },
    );
    const second = await call(
      "POST",
      "/e2ee/key-packages/claim",
      company.token,
      {
        threadId,
        deviceIds: [talentDevice],
      },
    );
    const third = await call(
      "POST",
      "/e2ee/key-packages/claim",
      company.token,
      {
        threadId,
        deviceIds: [talentDevice],
      },
    );
    expect(first.body.data.items[0].keyPackage).toBeTruthy();
    expect(second.body.data.items[0].keyPackage).toBeTruthy();
    expect(second.body.data.items[0].keyPackage).not.toBe(
      first.body.data.items[0].keyPackage,
    );
    expect(third.body.data.items[0].keyPackage).toBeNull();
    const outsider = await makeTalent(ctx.app);
    const refused = await call(
      "POST",
      "/e2ee/key-packages/claim",
      outsider.token,
      {
        threadId,
        deviceIds: [talentDevice],
      },
    );
    expect(refused.body.error.code).toBe("THREAD_NOT_FOUND");
  });

  it("accepts exactly one commit per epoch (first writer wins)", async () => {
    const create = {
      deviceId: "company-device-1",
      epoch: 0,
      groupId: "group-abcdefgh",
      welcome: b64(500),
      welcomeDeviceIds: [talentDevice],
    };
    const created = await call(
      "POST",
      `/e2ee/threads/${threadId}/commits`,
      company.token,
      create,
    );
    expect(created.body.data).toMatchObject({ epoch: "1" });
    const again = await call(
      "POST",
      `/e2ee/threads/${threadId}/commits`,
      talent.token,
      {
        ...create,
        deviceId: "talent-device-1",
        welcomeDeviceIds: [companyDevice],
      },
    );
    expect(again.body.error.code).toBe("E2EE_EPOCH_CONFLICT");

    const commit = {
      deviceId: "talent-device-1",
      epoch: 1,
      commit: b64(200),
      welcomeDeviceIds: [],
    };
    expect(
      (
        await call(
          "POST",
          `/e2ee/threads/${threadId}/commits`,
          talent.token,
          commit,
        )
      ).body.data,
    ).toMatchObject({ epoch: "2" });
    const stale = await call(
      "POST",
      `/e2ee/threads/${threadId}/commits`,
      company.token,
      {
        ...commit,
        deviceId: "company-device-1",
      },
    );
    expect(stale.body.error.code).toBe("E2EE_EPOCH_CONFLICT");
    const thread = await prisma.chatThread.findUniqueOrThrow({
      where: { id: threadId },
    });
    expect(thread.encryption).toBe("MLS");
    expect(thread.e2eeEpoch).toBe(2n);
  });

  it("queues the welcome and commits per device and clears them on ack", async () => {
    const talentInbox = await call(
      "GET",
      "/e2ee/inbox",
      talent.token,
      undefined,
      {
        deviceId: "talent-device-1",
      },
    );
    expect(talentInbox.body.data.items).toEqual([
      expect.objectContaining({ kind: "WELCOME", epoch: "1" }),
    ]);
    const companyInbox = await call(
      "GET",
      "/e2ee/inbox",
      company.token,
      undefined,
      {
        deviceId: "company-device-1",
      },
    );
    expect(companyInbox.body.data.items).toEqual([
      expect.objectContaining({ kind: "COMMIT", epoch: "2" }),
    ]);
    // Another member cannot read someone else's device inbox.
    const foreign = await call("GET", "/e2ee/inbox", company.token, undefined, {
      deviceId: "talent-device-1",
    });
    expect(foreign.body.error.code).toBe("E2EE_DEVICE_UNKNOWN");
    await call("POST", "/e2ee/inbox/ack", talent.token, {
      deviceId: "talent-device-1",
      upToId: Number(talentInbox.body.data.items[0].id),
    });
    const after = await call("GET", "/e2ee/inbox", talent.token, undefined, {
      deviceId: "talent-device-1",
    });
    expect(after.body.data.items).toHaveLength(0);
  });

  it("stores ciphertext only, at the current epoch, and never plaintext", async () => {
    const plain = await call(
      "POST",
      `/chat/threads/${threadId}/messages`,
      company.token,
      {
        clientMsgId: crypto.randomUUID(),
        text: "plain text is refused",
      },
    );
    expect(plain.body.error.code).toBe("E2EE_REQUIRED");
    const ciphertext = b64(400);
    const stale = await call(
      "POST",
      `/chat/threads/${threadId}/messages`,
      company.token,
      {
        clientMsgId: crypto.randomUUID(),
        ciphertext,
        epoch: 1,
        deviceId: "company-device-1",
      },
    );
    expect(stale.body.error.code).toBe("E2EE_EPOCH_CONFLICT");
    const sent = await call(
      "POST",
      `/chat/threads/${threadId}/messages`,
      company.token,
      {
        clientMsgId: crypto.randomUUID(),
        ciphertext,
        epoch: 2,
        deviceId: "company-device-1",
      },
    );
    expect(sent.status).toBe(201);
    expect(sent.body.data).toMatchObject({
      encrypted: true,
      text: "",
      ciphertext,
      epoch: "2",
      senderDeviceId: companyDevice,
    });
    const row = await prisma.chatMessage.findUniqueOrThrow({
      where: { id: BigInt(sent.body.data.id) },
    });
    expect(row.bodyMasked).toBe("");
    expect(row.bodyOriginalEnc).toBeNull();
    expect(Buffer.from(row.ciphertext as Uint8Array).toString("base64")).toBe(
      ciphertext,
    );
    const thread = await prisma.chatThread.findUniqueOrThrow({
      where: { id: threadId },
    });
    expect(thread.lastMessagePreview).toBe("");

    // Talent reply (with an unknown device) is refused.
    const unknown = await call(
      "POST",
      `/chat/threads/${threadId}/messages`,
      talent.token,
      {
        clientMsgId: crypto.randomUUID(),
        ciphertext,
        epoch: 2,
        deviceId: "not-registered-device",
      },
    );
    expect(unknown.body.error.code).toBe("E2EE_DEVICE_UNKNOWN");

    // Offline notification carries no text.
    await ctx.drain();
    const notification = await prisma.notification.findFirst({
      where: { memberId: talent.memberId, type: "chat.message_encrypted" },
    });
    expect(notification?.params).not.toHaveProperty("preview");

    // Data export keeps metadata only (Q-X8).
    const exported = await ctx.app
      .get(ChatService)
      .exportMessages(company.memberId);
    expect(exported.find((m) => m.id === sent.body.data.id)).toMatchObject({
      text: null,
      endToEndEncrypted: true,
    });

    // Reports carry the reporter's decrypted copy; staff see it labelled (Q-X4).
    const report = await call("POST", "/reports", talent.token, {
      targetType: "MESSAGE",
      targetId: sent.body.data.id,
      reason: "HARASSMENT",
      evidence: [{ messageId: sent.body.data.id, text: "the decrypted words" }],
    });
    expect(report.status).toBe(201);
    const stored = await prisma.report.findFirstOrThrow({
      where: { targetId: sent.body.data.id },
    });
    expect(stored.evidenceEnc).not.toContain("the decrypted words");
    expect(decryptField(stored.evidenceEnc as string)).toContain(
      "the decrypted words",
    );
    const context = await ctx.app
      .get(ChatService)
      .moderationContext("MESSAGE", sent.body.data.id, stored.evidenceEnc);
    expect(context?.messages.find((m) => m.anchor)).toMatchObject({
      text: "the decrypted words",
      reporterSupplied: true,
    });
  });

  it("refuses ciphertext in a thread that is not encrypted", async () => {
    const other = await revealedThread();
    const refused = await call(
      "POST",
      `/chat/threads/${other.threadId}/messages`,
      other.company.token,
      { clientMsgId: crypto.randomUUID(), ciphertext: b64(100), epoch: 1 },
    );
    expect(refused.body.error.code).toBe("E2EE_NOT_ENABLED");
  });

  it("drops revoked devices and devices whose session ended", async () => {
    await call("DELETE", "/e2ee/devices/company-device-1", company.token);
    let info = await call(
      "GET",
      `/e2ee/threads/${threadId}/devices`,
      talent.token,
    );
    expect(info.body.data.devices.map((d: { id: string }) => d.id)).toEqual([
      talentDevice,
    ]);
    await api(ctx.app, "POST", "/api/v1/auth/revoke-all", {
      token: talent.token,
    });
    info = await call(
      "GET",
      `/e2ee/threads/${threadId}/devices`,
      company.token,
    );
    expect(info.body.data.devices).toHaveLength(0);
  });

  it("keeps a backup the server cannot read", async () => {
    const owner = await makeTalent(ctx.app);
    const blob = b64(64);
    expect(
      (await call("PUT", "/e2ee/backup", owner.token, { version: 1, blob }))
        .status,
    ).toBe(200);
    expect(
      (await call("GET", "/e2ee/backup", owner.token)).body.data,
    ).toMatchObject({
      version: 1,
      blob,
    });
  });
});

describe("email templates and unsubscribe", () => {
  it("one-click unsubscribe switches one email category off; forged tokens fail", async () => {
    const member = await makeTalent(ctx.app);
    const token = unsubscribeToken(member.memberId, "MATCHES");
    const inspect = await api(ctx.app, "GET", "/api/v1/email/unsubscribe", {
      query: { token },
    });
    expect(inspect.body.data).toEqual({ category: "MATCHES" });
    // Mail providers POST without cookies or Origin.
    const done = await api(ctx.app, "POST", "/api/v1/email/unsubscribe", {
      query: { token },
    });
    expect(done.status).toBe(200);
    const pref = await prisma.notificationPreference.findUniqueOrThrow({
      where: {
        memberId_channel_category: {
          memberId: member.memberId,
          channel: "EMAIL",
          category: "MATCHES",
        },
      },
    });
    expect(pref.enabled).toBe(false);
    const forged = await api(ctx.app, "POST", "/api/v1/email/unsubscribe", {
      query: { token: `${token.split(".")[0]}.forged-signature-value` },
    });
    expect(forged.body.error.code).toBe("UNSUBSCRIBE_LINK_INVALID");
  });

  it("the worker renders template jobs and still accepts the old job shape", async () => {
    const processor = ctx.app.get(NotificationsProcessor);
    ctx.emails.length = 0;
    await processor.sendEmail(
      templateEmail(
        "otp",
        "otp@example.test",
        { purpose: "login_code", minutes: 10 },
        { locale: "te", secrets: { code: "482913" } },
      ),
    );
    await processor.sendEmail({
      to: "legacy@example.test",
      subject: "Old shape",
      heading: "Old shape",
      paragraphs: ["Queued before the deploy"],
      codeEnc: encryptField("135790"),
    });
    await processor.sendEmail(
      templateEmail(
        "notification",
        "notify@example.test",
        { title: "Company verified", paragraphs: ["Welcome aboard"] },
        {
          unsubscribe: {
            memberId: crypto.randomUUID(),
            category: "VERIFICATION",
          },
        },
      ),
    );
    const [otp, legacy, notify] = ctx.emails;
    expect(otp?.subject).toBe("మీ సైన్-ఇన్ కోడ్");
    expect(otp?.text).toContain("482913");
    expect(otp?.html).toContain('lang="te"');
    expect(legacy?.html).toContain("135790");
    expect(notify?.headers?.["List-Unsubscribe-Post"]).toBe(
      "List-Unsubscribe=One-Click",
    );
    expect(notify?.headers?.["List-Unsubscribe"]).toContain(
      "/api/v1/email/unsubscribe?token=",
    );
    expect(notify?.html).toContain("/auth/unsubscribe?token=");
  });

  it("verification email goes through the auth queue as a template", async () => {
    ctx.emails.length = 0;
    const email = `new-${crypto.randomBytes(4).toString("hex")}@example.test`;
    await api(ctx.app, "POST", "/api/auth/resend-verification", {
      headers: ORIGIN,
      body: { email },
    });
    await ctx.drain();
    // Unknown address: nothing is sent (no account oracle), and nothing crashes.
    expect(ctx.emails.filter((e) => e.to === email)).toHaveLength(0);
  });
});
