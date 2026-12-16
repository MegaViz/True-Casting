/**
 * Worker-side outbox relay: claims unpublished rows with
 * `FOR UPDATE SKIP LOCKED`, enqueues their jobs (deterministic job ids, so a
 * crash between enqueue and commit only produces deduplicated retries) and
 * marks them published. Delivery is at-least-once; consumers are idempotent.
 */
import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import Logger from "../../shared/utils/logger.util";
import { metrics } from "../observability/metrics";
import { PrismaService } from "../prisma/prisma.service";
import type { JobData } from "../queue/job-registry";
import { type EnqueueOptions, QueueService } from "../queue/queue.service";
import type { JobName } from "../queue/queues";
import {
  type DomainEventType,
  EVENT_JOBS,
  type NotificationIntent,
} from "./domain-events";

interface OutboxRow {
  id: bigint;
  event_type: string;
  aggregate_id: string;
  payload: Record<string, unknown> & { notify?: NotificationIntent[] };
  attempts: number;
}

const POLL_MS = 500;
export const MAX_OUTBOX_ATTEMPTS = 5;
export const OUTBOX_PARKED_CODE = "OUTBOX_PARKED";

@Injectable()
export class OutboxRelay {
  private running = false;
  private loop?: Promise<void>;

  constructor(
    private readonly db: PrismaService,
    private readonly queues: QueueService,
  ) {}

  /** Relays one batch; returns the number of events published. */
  async drainOnce(batchSize = 100): Promise<number> {
    const { published, parked } = await this.db.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<OutboxRow[]>`
        SELECT id, event_type, aggregate_id, payload, attempts
          FROM outbox_events
         WHERE published_at IS NULL AND attempts < ${MAX_OUTBOX_ATTEMPTS}
         ORDER BY id
         LIMIT ${batchSize}
           FOR UPDATE SKIP LOCKED`;
      const { done, parked } = await this.publish(tx, rows);
      if (done.length > 0) {
        await tx.$executeRaw`
          UPDATE outbox_events SET published_at = now(), last_error = NULL
           WHERE id = ANY(${done}::bigint[])`;
      }
      return { published: done.length, parked };
    });
    if (published > 0) metrics.outboxPublished.inc(published);
    if (parked > 0) metrics.outboxParked.inc(parked);
    return published;
  }

  private async publish(tx: Prisma.TransactionClient, rows: OutboxRow[]) {
    try {
      // Batch by queue while holding the row locks.
      await this.queues.addBulk(rows.flatMap((row) => this.jobsFor(row)));
      return { done: rows.map((row) => row.id), parked: 0 };
    } catch {
      Logger.warn("Outbox bulk enqueue failed; retrying row by row");
    }
    const done: bigint[] = [];
    let parked = 0;
    for (const row of rows) {
      try {
        await this.queues.addBulk(this.jobsFor(row));
        done.push(row.id);
      } catch {
        // Keep payloads and provider error text out of the database and staff panel.
        const lastError = "Could not prepare or enqueue the outbox jobs";
        const attempts = row.attempts + 1;
        await tx.outboxEvent.update({
          where: { id: row.id },
          data: { attempts, lastError },
        });
        Logger.warn("Outbox event could not be enqueued", {
          id: row.id.toString(),
          attempts,
        });
        // Keep retry order until the failed event is parked.
        if (attempts < MAX_OUTBOX_ATTEMPTS) break;
        await tx.errorEvent.create({
          data: {
            fingerprint: `outbox:${row.id}`,
            source: "JOB",
            location: "outbox.relay",
            name: "Outbox delivery",
            code: OUTBOX_PARKED_CODE,
            message: `Outbox event ${row.id} (${row.event_type}) parked after ${attempts} attempts. ${lastError}.`,
            count: 1,
          },
        });
        parked += 1;
      }
    }
    return { done, parked };
  }

  private jobsFor(
    row: OutboxRow,
  ): { name: JobName; data: JobData; options: EnqueueOptions }[] {
    const eventId = row.id.toString();
    const { notify = [], ...payload } = row.payload;
    const base = {
      ...payload,
      eventId,
      eventType: row.event_type,
      aggregateId: row.aggregate_id,
    };
    const jobs: { name: JobName; data: JobData; options: EnqueueOptions }[] =
      [];
    for (const route of EVENT_JOBS[row.event_type as DomainEventType] ?? []) {
      const until = route.delayUntilField
        ? payload[route.delayUntilField]
        : undefined;
      const delayMs =
        typeof until === "string"
          ? Math.max(0, Date.parse(until) - Date.now())
          : 0;
      jobs.push({
        name: route.job,
        data: base,
        options: { jobId: `outbox:${eventId}:${route.job}`, delayMs },
      });
    }
    for (const [index, intent] of notify.entries()) {
      jobs.push({
        name: "notify.dispatch",
        data: {
          ...intent,
          eventId,
          eventType: row.event_type,
          intentIndex: index,
        },
        options: { jobId: `outbox:${eventId}:notify:${index}` },
      });
    }
    return jobs;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.loop = (async () => {
      while (this.running) {
        let published = 0;
        try {
          published = await this.drainOnce();
        } catch (error) {
          Logger.error("Outbox relay batch failed", error);
        }
        if (published === 0)
          await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      }
    })();
  }

  async stop(): Promise<void> {
    this.running = false;
    await this.loop;
  }
}
