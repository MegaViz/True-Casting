/** Support conversations, appeals, staff inbox, realtime and account deletion. */
import crypto from "node:crypto";
import { io, type Socket } from "socket.io-client";
import { LifecycleProcessor } from "../src/modules/accounts/lifecycle.processor";
import { SupportService } from "../src/modules/support/support.service";
import { makeCompany, makeTalent, type Talent } from "./fixtures";
import {
  api,
  closeContext,
  createTestContext,
  prisma,
  refreshMobile,
  type Session,
  staffSession,
  type TestContext,
} from "./harness";

let ctx: TestContext;
let port: number;
let agent: Session;
let outsider: Session;
const sockets: Socket[] = [];

beforeAll(async () => {
  ctx = await createTestContext();
  await ctx.app.listen(0, "127.0.0.1");
  port = (ctx.app.getHttpServer().address() as { port: number }).port;
  const role = async (sections: string[]) =>
    staffSession(
      ctx.app,
      "Support",
      (
        await prisma.staffRole.create({
          data: { name: `S${crypto.randomUUID()}`, sections },
        })
      ).id,
    );
  agent = await role(["support"]);
  outsider = await role(["dashboard", "users"]);
});
afterAll(async () => {
  for (const socket of sockets) socket.disconnect();
  await closeContext();
});

const get = (s: Session, url: string, query?: Record<string, string>) =>
  api(ctx.app, "GET", `/api/v1${url}`, { token: s.token, query });
const post = (s: Session, url: string, body: unknown = {}) =>
  api(ctx.app, "POST", `/api/v1${url}`, { token: s.token, body });
const open = (s: Session, extra: Record<string, unknown> = {}) =>
  post(s, "/support/threads", {
    category: "ACCOUNT",
    subject: "Cannot upload",
    text: "Hello <script>alert(1)</script>",
    clientMsgId: crypto.randomUUID(),
    ...extra,
  });
const send = (s: Session, id: string, text: string, clientMsgId?: string) =>
  post(s, `/support/threads/${id}/messages`, {
    text,
    clientMsgId: clientMsgId ?? crypto.randomUUID(),
  });

function connect(token: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = io(`http://127.0.0.1:${port}/chat`, {
      transports: ["websocket"],
      auth: { token },
      reconnection: false,
    });
    sockets.push(socket);
    socket.once("connect", () => resolve(socket));
    socket.once("connect_error", reject);
  });
}

async function suspend(t: Talent): Promise<Talent> {
  const admin = await staffSession(ctx.app, "Admin");
  await post(admin, `/admin/users/${t.memberId}/suspend`, {
    reason: "Reported by companies",
  });
  return { ...t, ...(await refreshMobile(ctx.app, t)) };
}

describe("conversations", () => {
  it("stores the exact text encrypted, counts unread on both sides and reopens", async () => {
    const t = await makeTalent(ctx.app);
    const text = "  Hello\n<b>bold</b> & 9848022222  ";
    const created = await open(t, { text });
    expect(created.status).toBe(201);
    const id = created.body.data.id as string;
    const stored = await prisma.supportMessage.findFirstOrThrow({
      where: { threadId: id },
    });
    expect(stored.bodyEnc).not.toContain("Hello");
    expect(
      (await get(t, `/support/threads/${id}/messages`)).body.data.items[0],
    ).toMatchObject({ text, fromStaff: false });
    const inboxRow = async () =>
      (await get(agent, "/admin/support/threads")).body.data.items.find(
        (i: any) => i.id === id,
      );
    expect(await inboxRow()).toMatchObject({ unread: 1, status: "OPEN" });
    expect(
      (
        await post(agent, `/admin/support/threads/${id}/messages`, {
          text: "We are on it",
          clientMsgId: crypto.randomUUID(),
        })
      ).status,
    ).toBe(201);
    const mine = async () =>
      (await get(t, "/support/threads")).body.data.items[0];
    expect(await mine()).toMatchObject({ unread: 1, status: "WAITING_USER" });
    await post(agent, `/admin/support/threads/${id}/read`);
    expect(await inboxRow()).toMatchObject({
      unread: 0,
      assignedTo: agent.memberId,
    });
    await post(t, `/support/threads/${id}/read`);
    expect(await mine()).toMatchObject({ unread: 0 });
    await post(agent, `/admin/support/threads/${id}/resolve`);
    expect(await mine()).toMatchObject({ status: "RESOLVED" });
    await send(t, id, "One more thing");
    expect(await mine()).toMatchObject({ status: "OPEN", resolvedAt: null });
    expect(await inboxRow()).toMatchObject({ unread: 1 });
    await ctx.drain();
    expect(
      await prisma.notification.count({
        where: { memberId: t.memberId, type: "support.reply" },
      }),
    ).toBe(1);
    expect(
      await prisma.notification.count({
        where: { memberId: agent.memberId, type: "admin.support_message" },
      }),
    ).toBe(2);
    expect(
      await prisma.notification.count({
        where: { memberId: outsider.memberId, type: "admin.support_message" },
      }),
    ).toBe(0);
  });

  it("is idempotent by client message id", async () => {
    const t = await makeTalent(ctx.app);
    const clientMsgId = crypto.randomUUID();
    const first = await open(t, { clientMsgId });
    const again = await open(t, { clientMsgId });
    expect(again.body.data.id).toBe(first.body.data.id);
    const id = first.body.data.id;
    const key = crypto.randomUUID();
    const results = await Promise.all(
      Array.from({ length: 4 }, () => send(t, id, "Once", key)),
    );
    expect(new Set(results.map((r) => r.body.data.id)).size).toBe(1);
    expect(await prisma.supportMessage.count({ where: { threadId: id } })).toBe(
      2,
    );
    const thread = await prisma.supportThread.findUniqueOrThrow({
      where: { id },
    });
    expect(thread.unreadStaff).toBe(2);
    const other = await open(t);
    expect(
      (await send(t, other.body.data.id, "Once", key)).body.error?.code,
    ).toBe("IDEMPOTENCY_MISMATCH");
  });

  it("never shows or accepts another member's conversation", async () => {
    const t = await makeTalent(ctx.app);
    const company = await makeCompany(ctx.app);
    const id = (await open(t)).body.data.id;
    for (const response of [
      await get(company, `/support/threads/${id}`),
      await get(company, `/support/threads/${id}/messages`),
      await send(company, id, "Hi"),
      await post(company, `/support/threads/${id}/read`),
    ]) {
      expect(response.status).toBe(404);
      expect(response.body.error?.code).toBe("THREAD_NOT_FOUND");
    }
    expect((await get(company, "/support/threads")).body.data.items).toEqual(
      [],
    );
    for (const path of ["", `/${id}`])
      expect((await get(company, `/admin/support/threads${path}`)).status).toBe(
        403,
      );
    expect((await open(agent)).status).toBe(403);
    expect((await get(agent, `/support/threads/${id}`)).status).toBe(403);
  });

  it("allows five unresolved conversations, also under parallel opens", async () => {
    const t = await makeTalent(ctx.app);
    const service = ctx.app.get(SupportService);
    const user = {
      id: t.memberId,
      role: "member",
      status: "ACTIVE",
      companyId: null,
    } as never;
    const results = await Promise.allSettled(
      Array.from({ length: 8 }, () =>
        service.open(user, {
          category: "OTHER",
          subject: "Hello",
          text: "x",
          clientMsgId: crypto.randomUUID(),
        }),
      ),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(5);
    expect((await open(t)).body.error?.code).toBe("SUPPORT_LIMIT_REACHED");
  });

  it("validates text and rate limits opening", async () => {
    const t = await makeTalent(ctx.app);
    expect((await open(t, { text: "   " })).status).toBe(422);
    expect((await open(t, { text: "x".repeat(4001) })).status).toBe(422);
    expect((await open(t, { subject: "x".repeat(121) })).status).toBe(422);
    for (let i = 0; i < 3; i += 1) await open(t);
    expect((await open(t)).body.error?.code).toBe("RATE_LIMITED");
  });
});

describe("suspended and blocked accounts", () => {
  it("suspended can write and appeal once; blocked cannot", async () => {
    const t = await makeTalent(ctx.app);
    expect((await open(t, { category: "APPEAL" })).body.error?.code).toBe(
      "APPEAL_NOT_AVAILABLE",
    );
    const suspended = await suspend(t);
    expect((await get(suspended, "/feed/collabs")).body.error?.code).toBe(
      "ACCOUNT_SUSPENDED",
    );
    const appeal = await open(suspended, {
      category: "APPEAL",
      subject: "Please review",
    });
    expect(appeal.status).toBe(201);
    expect(
      (await open(suspended, { category: "APPEAL" })).body.error?.code,
    ).toBe("APPEAL_NOT_AVAILABLE");
    expect(
      (await send(suspended, appeal.body.data.id, "More detail")).status,
    ).toBe(201);
    await ctx.drain();
    expect(
      await prisma.notification.count({
        where: { memberId: agent.memberId, type: "admin.appeal_received" },
      }),
    ).toBe(1);
    const admin = await staffSession(ctx.app, "Admin");
    await post(admin, `/admin/users/${t.memberId}/block`, {
      reason: "Confirmed abuse",
    });
    expect((await open(suspended)).status).toBeGreaterThanOrEqual(401);
  });
});

describe("staff inbox", () => {
  it("filters, puts priority first, assigns, and audits every open", async () => {
    const company = await makeCompany(ctx.app);
    const plan = await prisma.plan.create({
      data: {
        code: "PRIO",
        labels: { en: "Prio" },
        pricePaise: 1n,
        interval: "MONTH",
        creditsPerPeriod: 0,
        perks: { prioritySupport: true },
      },
    });
    await prisma.subscription.create({
      data: { companyId: company.companyId, planId: plan.id, status: "ACTIVE" },
    });
    const priority = (
      await open(company, { category: "PAYMENT", subject: "Invoice question" })
    ).body.data.id;
    const later = await makeTalent(ctx.app, { displayName: "Findable Person" });
    const plain = (await open(later)).body.data.id;
    const list = async (query: Record<string, string> = {}) =>
      (await get(agent, "/admin/support/threads", query)).body.data;
    const all = (await list()).items;
    expect(all[0]).toMatchObject({ id: priority, priority: true });
    expect((await list()).unreadThreads).toBeGreaterThan(1);
    expect((await list({ q: "findable" })).items.map((i: any) => i.id)).toEqual(
      [plain],
    );
    expect(
      (await list({ category: "PAYMENT", priority: "true" })).items,
    ).toHaveLength(1);
    expect((await list({ q: "findable", assigned: "me" })).items).toEqual([]);
    await post(agent, `/admin/support/threads/${plain}/assign`);
    expect((await list({ q: "findable", assigned: "me" })).items).toHaveLength(
      1,
    );
    const seen = new Set<string>();
    let cursor: string | undefined;
    do {
      const page = await list({ limit: "2", ...(cursor ? { cursor } : {}) });
      for (const item of page.items) {
        expect(seen.has(item.id)).toBe(false);
        seen.add(item.id);
      }
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
    expect(seen.size).toBe(all.length);
    const view = await get(agent, `/admin/support/threads/${plain}`);
    expect(view.body.data.member).toMatchObject({ name: "Findable Person" });
    expect(
      await prisma.auditLog.count({
        where: { action: "support.read", entityId: plain },
      }),
    ).toBe(1);
    for (const response of [
      await get(outsider, "/admin/support/threads"),
      await get(outsider, `/admin/support/threads/${plain}`),
      await post(outsider, `/admin/support/threads/${plain}/resolve`),
      await post(outsider, `/admin/support/threads/${plain}/messages`, {
        text: "x",
        clientMsgId: crypto.randomUUID(),
      }),
    ])
      expect(response.status).toBe(403);
  });
});

describe("realtime", () => {
  it("reaches the member and permitted staff, nobody else", async () => {
    const [t, stranger] = [
      await makeTalent(ctx.app),
      await makeTalent(ctx.app),
    ];
    const [own, staff, other, notPermitted] = await Promise.all([
      connect(t.token),
      connect(agent.token),
      connect(stranger.token),
      connect(outsider.token),
    ]);
    const leaked: string[] = [];
    other.on("support.message", () => leaked.push("stranger"));
    notPermitted.on("support.message", () => leaked.push("outsider"));
    const received = Promise.all(
      [own, staff].map(
        (socket) =>
          new Promise<any>((resolve) =>
            socket.once("support.message", resolve),
          ),
      ),
    );
    await new Promise((resolve) => setTimeout(resolve, 300));
    const id = (await open(t)).body.data.id;
    for (const payload of await received) expect(payload.threadId).toBe(id);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(leaked).toEqual([]);
  });
});

describe("account lifecycle", () => {
  it("exports the member's messages and deletes them with the account", async () => {
    const t = await makeTalent(ctx.app);
    await open(t, { text: "Remember me" });
    const service = ctx.app.get(SupportService);
    expect((await service.exportMessages(t.memberId))[0]?.text).toBe(
      "Remember me",
    );
    await prisma.member.update({
      where: { id: t.memberId },
      data: { status: "PENDING_DELETION" },
    });
    await prisma.accountDeletionRequest.create({
      data: { memberId: t.memberId, scheduledFor: new Date() },
    });
    await ctx.app.get(LifecycleProcessor).anonymise(t.memberId);
    expect(
      await prisma.supportThread.count({ where: { memberId: t.memberId } }),
    ).toBe(0);
    expect(await service.exportMessages(t.memberId)).toEqual([]);
  });
});

describe("team messaging", () => {
  it("starts a private team conversation only on staff send and accepts replies", async () => {
    const t = await makeTalent(ctx.app);
    const other = await makeCompany(ctx.app);
    const path = `/admin/support/threads/team/${t.memberId}/messages`;
    const input = { text: "Welcome", clientMsgId: crypto.randomUUID() };
    expect((await get(agent, path)).body.data.items).toEqual([]);
    expect((await post(outsider, path, input)).status).toBe(403);
    expect((await post(t, path, input)).status).toBe(403);
    await open(t, { subject: "Team Broadcasting" });
    expect(
      (await get(t, "/support/threads/team/summary")).body.data.thread,
    ).toBeNull();
    const first = await post(agent, path, input);
    expect(first.status).toBe(201);
    expect((await post(agent, path, input)).body.data.id).toBe(
      first.body.data.id,
    );
    expect(
      (await get(t, "/support/threads/team/summary")).body.data.thread,
    ).toMatchObject({ unread: 1, preview: "Welcome" });
    expect((await send(other, t.memberId, "wrong recipient")).status).toBe(404);
    expect((await send(t, t.memberId, "Thanks")).status).toBe(201);
    expect((await get(agent, path)).body.data.items).toHaveLength(2);
  });
});
