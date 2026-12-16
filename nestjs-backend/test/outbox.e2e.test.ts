import { OutboxRelay } from "../src/core/events/outbox.relay";
import { metrics } from "../src/core/observability/metrics";
import { PrismaService } from "../src/core/prisma/prisma.service";
import { QueueService } from "../src/core/queue/queue.service";
import {
  api,
  closeContext,
  createTestContext,
  prisma,
  staffSession,
  type TestContext,
} from "./harness";

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestContext();
});
afterAll(closeContext);

test("parks a failed delivery durably and publishes the healthy event behind it", async () => {
  const admin = await staffSession(ctx.app, "Admin");
  await ctx.drain();
  const event = {
    aggregateType: "test",
    aggregateId: "test",
    eventType: "invoice.requested",
    payload: {},
  };
  const poison = await prisma.outboxEvent.create({ data: event });
  const healthy = await prisma.outboxEvent.create({ data: event });
  const queues = ctx.app.get(QueueService);
  const enqueue = queues.addBulk.bind(queues);
  const failure = jest
    .spyOn(queues, "addBulk")
    .mockImplementation(async (jobs) => {
      if (jobs.some((job) => job.data.eventId === poison.id.toString()))
        throw new Error("Simulated enqueue failure");
      await enqueue(jobs);
    });
  const parkedCount = async () =>
    (await metrics.outboxParked.get()).values[0]?.value ?? 0;
  const before = await parkedCount();
  const db = ctx.app.get(PrismaService);

  try {
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const relay = new OutboxRelay(db, queues);
      await expect(relay.drainOnce()).resolves.toBe(attempt < 5 ? 0 : 1);
      expect(
        await prisma.outboxEvent.findUnique({ where: { id: poison.id } }),
      ).toMatchObject({
        attempts: attempt,
        publishedAt: null,
        lastError: expect.any(String),
      });
    }
    await expect(new OutboxRelay(db, queues).drainOnce()).resolves.toBe(0);
  } finally {
    failure.mockRestore();
  }

  expect(await parkedCount()).toBe(before + 1);
  expect(
    await prisma.outboxEvent.findUnique({ where: { id: healthy.id } }),
  ).toMatchObject({ attempts: 0, publishedAt: expect.any(Date) });
  expect(queues.pendingInline()).toContainEqual(
    expect.objectContaining({
      data: expect.objectContaining({ eventId: healthy.id.toString() }),
    }),
  );
  const errors = await api(ctx.app, "GET", "/api/v1/admin/system/errors", {
    token: admin.token,
    query: { source: "JOB" },
  });
  expect(errors.status).toBe(200);
  expect(errors.body.data.items).toContainEqual(
    expect.objectContaining({
      code: "OUTBOX_PARKED",
      location: "outbox.relay",
    }),
  );
});
