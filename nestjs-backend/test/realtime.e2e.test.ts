/**
 * Multi-process behaviour: two api instances share Socket.io rooms through
 * the Redis adapter, and side effects travel outbox → BullMQ → worker for real
 * (inline jobs are switched off in this file).
 */
process.env.JOBS_INLINE = "false";

import crypto from "node:crypto";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { Worker } from "bullmq";
import { io, type Socket } from "socket.io-client";
import { OutboxRelay } from "../src/core/events/outbox.relay";
import { JobRegistry } from "../src/core/queue/job-registry";
import { BULL_PREFIX, QueueService } from "../src/core/queue/queue.service";
import { RealtimeService } from "../src/core/realtime/realtime.service";
import { RedisService } from "../src/core/redis/redis.service";
import { SessionService } from "../src/core/session/session.service";
import {
  api,
  closeContext,
  createExtraApp,
  createTestContext,
  idem,
  prisma,
  signInPhone,
  type TestContext,
} from "./harness";

let ctx: TestContext;
let second: NestFastifyApplication;
let portA: number;
let portB: number;
const sockets: Socket[] = [];

const listen = async (app: NestFastifyApplication) => {
  await app.listen(0, "127.0.0.1");
  return (app.getHttpServer().address() as { port: number }).port;
};

/** Resolves with the handshake error (message and data.code carry the code). */
function connectError(
  port: number,
  auth: Record<string, unknown>,
): Promise<Error & { data?: { code?: string } }> {
  return new Promise((resolve, reject) => {
    const socket = io(`http://127.0.0.1:${port}/chat`, {
      transports: ["websocket"],
      auth,
      reconnection: false,
    });
    sockets.push(socket);
    socket.once("connect", () => reject(new Error("connected")));
    socket.once("connect_error", resolve);
  });
}

function connect(port: number, token: string): Promise<Socket> {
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

const nextEvent = <T>(socket: Socket, event: string, ms = 10_000) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`timeout waiting for ${event}`)),
      ms,
    );
    socket.once(event, (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });

beforeAll(async () => {
  ctx = await createTestContext();
  // These suites count single credits; outreach prices have their own tests.
  await prisma.pricingSetting.updateMany({
    where: { key: { in: ["outreach_cost_low", "outreach_cost_high"] } },
    data: { value: 1 },
  });
  second = await createExtraApp();
  portA = await listen(ctx.app);
  portB = await listen(second);
});

afterAll(async () => {
  for (const socket of sockets) socket.disconnect();
  await second.close();
  await closeContext();
});

async function openThread() {
  const company = await signInPhone(ctx.app, "COMPANY");
  const talent = await signInPhone(ctx.app, "TALENT");
  const companyRow = await prisma.companyProfile.update({
    where: { memberId: company.memberId },
    data: { companyName: "Reel Co", verificationStatus: "VERIFIED" },
  });
  await ctx.app.get(SessionService).refreshMember(company.memberId);
  await prisma.wallet.update({
    where: { companyId: companyRow.id },
    data: { balance: 3 },
  });
  const talentRow = await prisma.talentProfile.update({
    where: { memberId: talent.memberId },
    data: { displayName: "Meera", visibility: "VISIBLE" },
  });
  const listing = await prisma.listing.create({
    data: {
      companyId: companyRow.id,
      type: "COLLAB",
      status: "LIVE",
      slug: `rt-${crypto.randomBytes(5).toString("hex")}`,
      title: "Realtime test",
      publishedAt: new Date(),
    },
  });
  const unlocked = await api(ctx.app, "POST", "/api/v1/chat/unlock", {
    token: company.token,
    headers: idem(),
    body: { listingId: listing.id, talentId: talentRow.id },
  });
  return { company, talent, threadId: unlocked.body.data.thread.id as string };
}

describe("Socket.io across two api instances", () => {
  it("rejects a handshake without a valid token", async () => {
    await expect(connect(portA, "not-a-token")).rejects.toThrow();
  });

  it("delivers a message sent on instance A to a socket on instance B", async () => {
    const { company, talent, threadId } = await openThread();
    const talentSocket = await connect(portB, talent.token);
    const joined = await talentSocket.emitWithAck("thread.join", { threadId });
    expect(joined).toMatchObject({ ok: true });
    const companySocket = await connect(portA, company.token);
    expect(
      await companySocket.emitWithAck("thread.join", {
        threadId: crypto.randomUUID(),
      }),
    ).toMatchObject({ ok: false, error: { code: "THREAD_NOT_FOUND" } });

    const received = nextEvent<{ text: string }>(talentSocket, "message.new");
    const ack = await companySocket.emitWithAck("message.send", {
      threadId,
      clientMsgId: crypto.randomUUID(),
      text: "Hi Meera, call 9848022222",
    });
    expect(ack).toMatchObject({
      ok: true,
      message: { text: "Hi Meera, call [number hidden]" },
    });
    expect((await received).text).toBe("Hi Meera, call [number hidden]");

    const early = await talentSocket.emitWithAck("message.send", {
      threadId: crypto.randomUUID(),
      clientMsgId: crypto.randomUUID(),
      text: "x",
    });
    expect(early).toMatchObject({ ok: false });
  });

  it("disconnects sockets on every instance when the session is revoked", async () => {
    const { talent } = await openThread();
    const socket = await connect(portB, talent.token);
    const revoked = nextEvent(socket, "session.revoked");
    const disconnected = nextEvent(socket, "disconnect");
    await api(ctx.app, "POST", "/api/v1/auth/revoke-all", {
      token: talent.token,
    });
    await revoked;
    await disconnected;
  });
});

describe("socket abuse limits (BE-11)", () => {
  it("throttles thread.join per member", async () => {
    const talent = await signInPhone(ctx.app, "TALENT");
    const socket = await connect(portA, talent.token);
    let last: { ok: boolean; error?: { code: string } } = { ok: true };
    for (let i = 0; i < 61; i += 1)
      last = await socket.emitWithAck("thread.join", {
        threadId: crypto.randomUUID(),
      });
    expect(last).toMatchObject({ ok: false, error: { code: "RATE_LIMITED" } });
  });

  it("refuses an 11th concurrent socket for one member, on either instance", async () => {
    const talent = await signInPhone(ctx.app, "TALENT");
    for (let i = 0; i < 10; i += 1)
      await connect(i % 2 ? portA : portB, talent.token);
    await expect(connect(portA, talent.token)).rejects.toThrow();
    await expect(connect(portB, talent.token)).rejects.toThrow();
  });
});

describe("outbox → BullMQ → worker", () => {
  it("relays an event to the notify queue and a worker delivers the notification", async () => {
    const { talent } = await openThread();
    const relay = ctx.app.get(OutboxRelay);
    expect(await relay.drainOnce()).toBeGreaterThan(0);
    // Running the relay twice never duplicates jobs (deterministic job ids).
    await relay.drainOnce();

    const registry = ctx.app.get(JobRegistry);
    const redis = ctx.app.get(RedisService);
    const worker = new Worker(
      "notify",
      (job) => registry.run(job.name as never, job.data),
      { connection: redis.queue.duplicate(), prefix: BULL_PREFIX },
    );
    try {
      for (let i = 0; i < 100; i += 1) {
        if (
          (await prisma.notification.count({
            where: { memberId: talent.memberId, type: "chat.unlocked" },
          })) > 0
        )
          break;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      expect(
        await prisma.notification.count({
          where: { memberId: talent.memberId, type: "chat.unlocked" },
        }),
      ).toBe(1);
    } finally {
      await worker.close();
    }
    const counts = await ctx.app
      .get(QueueService)
      .queue("credits")
      .getJobCounts("delayed");
    expect(counts.delayed).toBeGreaterThanOrEqual(1);
  });
});

describe("handshake error codes (D1)", () => {
  it("sends AUTH_REQUIRED without a token and SESSION_INVALID for a bad one", async () => {
    const missing = await connectError(portA, {});
    expect(missing.message).toBe("AUTH_REQUIRED");
    expect(missing.data?.code).toBe("AUTH_REQUIRED");
    const bad = await connectError(portB, { token: "not-a-token" });
    expect(bad.message).toBe("SESSION_INVALID");
    expect(bad.data?.code).toBe("SESSION_INVALID");
  });

  it("sends TOO_MANY_CONNECTIONS past the per-member cap", async () => {
    const talent = await signInPhone(ctx.app, "TALENT");
    for (let i = 0; i < 10; i += 1) await connect(portA, talent.token);
    const refused = await connectError(portB, { token: talent.token });
    expect(refused.data?.code).toBe("TOO_MANY_CONNECTIONS");
  });
});

describe("receipts, presence and room cleanup", () => {
  async function joinedPair() {
    const opened = await openThread();
    const companySocket = await connect(portA, opened.company.token);
    const talentSocket = await connect(portB, opened.talent.token);
    for (const socket of [companySocket, talentSocket])
      expect(
        await socket.emitWithAck("thread.join", { threadId: opened.threadId }),
      ).toMatchObject({ ok: true });
    return { ...opened, companySocket, talentSocket };
  }

  it("emits delivered and read receipts to the other side, monotonically", async () => {
    const { threadId, companySocket, talentSocket, talent, company } =
      await joinedPair();
    const sent = await companySocket.emitWithAck("message.send", {
      threadId,
      clientMsgId: crypto.randomUUID(),
      text: "First",
    });
    const messageId = Number(sent.message.id);

    const delivered = nextEvent<Record<string, unknown>>(
      companySocket,
      "receipt.updated",
    );
    expect(
      await talentSocket.emitWithAck("delivered", {
        threadId,
        lastDeliveredMessageId: messageId,
      }),
    ).toMatchObject({ ok: true, advanced: true });
    expect(await delivered).toMatchObject({
      threadId,
      side: "TALENT",
      lastDeliveredMessageId: String(messageId),
    });
    // Lower ids never move the pointer back; ids past the last message are capped.
    expect(
      await talentSocket.emitWithAck("delivered", {
        threadId,
        lastDeliveredMessageId: 1,
      }),
    ).toMatchObject({ ok: true, advanced: false });
    await talentSocket.emitWithAck("delivered", {
      threadId,
      lastDeliveredMessageId: messageId + 1000,
    });
    const state = await prisma.chatReadState.findUniqueOrThrow({
      where: { threadId_memberId: { threadId, memberId: talent.memberId } },
    });
    expect(state.lastDeliveredMessageId).toBe(BigInt(messageId));

    const read = nextEvent<Record<string, unknown>>(
      companySocket,
      "receipt.updated",
    );
    await talentSocket.emitWithAck("read", {
      threadId,
      lastReadMessageId: messageId,
    });
    expect(await read).toMatchObject({
      side: "TALENT",
      lastReadMessageId: String(messageId),
    });
    const thread = await api(
      ctx.app,
      "GET",
      `/api/v1/chat/threads/${threadId}`,
      {
        token: company.token,
      },
    );
    expect(thread.body.data.peerReceipt).toMatchObject({
      lastDeliveredMessageId: String(messageId),
      lastReadMessageId: String(messageId),
    });
  });

  it("hides read receipts and presence when the talent turns activity off (Q-S1c)", async () => {
    const { threadId, companySocket, talentSocket, talent } =
      await joinedPair();
    expect(
      (
        await api(ctx.app, "PATCH", "/api/v1/me", {
          token: talent.token,
          headers: { origin: "http://localhost:3000" },
          body: { chatActivityVisible: false },
        })
      ).status,
    ).toBe(200);
    const sent = await companySocket.emitWithAck("message.send", {
      threadId,
      clientMsgId: crypto.randomUUID(),
      text: "Are you there?",
    });
    const receipt = nextEvent<Record<string, unknown>>(
      companySocket,
      "receipt.updated",
    );
    await talentSocket.emitWithAck("read", {
      threadId,
      lastReadMessageId: Number(sent.message.id),
    });
    const payload = await receipt;
    expect(payload.lastReadMessageId).toBeNull();
    expect(payload.lastDeliveredMessageId).toBe(String(sent.message.id));
    expect(
      await companySocket.emitWithAck("presence.query", { threadId }),
    ).toMatchObject({ ok: true, peers: [] });
  });

  it("reports the other side as online only while it has the thread open", async () => {
    const { threadId, companySocket, talentSocket, talent } =
      await joinedPair();
    expect(
      await companySocket.emitWithAck("presence.query", { threadId }),
    ).toMatchObject({ ok: true, peers: [{ memberId: talent.memberId }] });
    const offline = nextEvent<Record<string, unknown>>(
      companySocket,
      "presence.updated",
    );
    await talentSocket.emitWithAck("thread.leave", { threadId });
    expect(await offline).toMatchObject({
      memberId: talent.memberId,
      online: false,
    });
    expect(
      await companySocket.emitWithAck("presence.query", { threadId }),
    ).toMatchObject({ ok: true, peers: [] });
    // Outsiders can neither ask nor write receipts.
    const stranger = await connect(
      portA,
      (await signInPhone(ctx.app, "TALENT")).token,
    );
    expect(
      await stranger.emitWithAck("presence.query", { threadId }),
    ).toMatchObject({ ok: false, error: { code: "THREAD_NOT_FOUND" } });
    expect(
      await stranger.emitWithAck("delivered", {
        threadId,
        lastDeliveredMessageId: 1,
      }),
    ).toMatchObject({ ok: false, error: { code: "THREAD_NOT_FOUND" } });
  });

  it("removes every socket from the thread room when the thread is blocked (D4)", async () => {
    const { threadId, companySocket, talentSocket, company, talent } =
      await joinedPair();
    const updated = nextEvent(companySocket, "thread.updated");
    const blocked = await api(ctx.app, "POST", "/api/v1/blocks", {
      token: company.token,
      headers: { origin: "http://localhost:3000" },
      body: { memberId: talent.memberId },
    });
    expect(blocked.status).toBeLessThan(300);
    await updated;
    await new Promise((resolve) => setTimeout(resolve, 300));
    let typed = false;
    companySocket.once("typing", () => {
      typed = true;
    });
    const ack = await talentSocket.emitWithAck("typing", { threadId });
    expect(ack).toMatchObject({ ok: false, error: { code: "FORBIDDEN" } });
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(typed).toBe(false);
  });

  it("treats presence entries past their expiry as offline (crashed process, D2)", async () => {
    const realtime = ctx.app.get(RealtimeService);
    const redis = ctx.app.get(RedisService);
    const memberId = crypto.randomUUID();
    await redis.cache.zadd(
      realtime.presenceKey(memberId),
      Date.now() - 1_000,
      "dead-socket|MOBILE",
    );
    expect(await realtime.isOnline(memberId)).toBe(false);
    await realtime.touchPresence([
      [realtime.presenceKey(memberId), "live-socket|WEB"],
    ]);
    expect(await realtime.isOnline(memberId)).toBe(true);
    expect(await realtime.isOnline(memberId, "MOBILE")).toBe(false);
  });
});
