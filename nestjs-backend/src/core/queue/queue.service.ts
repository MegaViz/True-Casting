/**
 * Job producer. In production jobs go to BullMQ on redis-queue. With
 * JOBS_INLINE=true (tests) jobs are kept in memory and executed by `drain()`
 * through the same JobRegistry, so e2e tests exercise the real handlers
 * deterministically without timing races.
 */
import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import { type JobsOptions, Queue } from "bullmq";
import Logger from "../../shared/utils/logger.util";
import { KEY_PREFIX, RedisService } from "../redis/redis.service";
import { type JobData, JobRegistry } from "./job-registry";
import {
  defaultJobOptions,
  JOBS,
  type JobName,
  type QueueName,
} from "./queues";

export const BULL_PREFIX = `${KEY_PREFIX}bull`;

interface InlineJob {
  name: JobName;
  data: JobData;
  jobId?: string;
  runAt: number;
}

export interface EnqueueOptions {
  jobId?: string;
  delayMs?: number;
}

@Injectable()
export class QueueService implements OnModuleDestroy {
  private readonly queues = new Map<QueueName, Queue>();
  private readonly inline = process.env.JOBS_INLINE === "true";
  private readonly pending: InlineJob[] = [];
  private readonly seenIds = new Set<string>();

  constructor(
    private readonly redis: RedisService,
    private readonly registry: JobRegistry,
  ) {}

  queue(name: QueueName): Queue {
    let queue = this.queues.get(name);
    if (!queue) {
      queue = new Queue(name, {
        connection: this.redis.queue,
        prefix: BULL_PREFIX,
        defaultJobOptions: defaultJobOptions(name),
      });
      queue.on("error", (error: Error) => {
        Logger.warn("BullMQ queue error", {
          queue: name,
          message: error.message,
        });
      });
      this.queues.set(name, queue);
    }
    return queue;
  }

  async add(
    name: JobName,
    data: JobData,
    options: EnqueueOptions = {},
  ): Promise<void> {
    if (this.inline) {
      // BullMQ dedupes on jobId; mirror that so tests see the same semantics.
      if (options.jobId) {
        if (this.seenIds.has(options.jobId)) return;
        this.seenIds.add(options.jobId);
      }
      this.pending.push({
        name,
        data,
        jobId: options.jobId,
        runAt: Date.now() + (options.delayMs ?? 0),
      });
      return;
    }
    await this.redis.waitForQueueReady?.();
    const jobOptions: JobsOptions = {};
    // BullMQ forbids ':' in custom ids.
    if (options.jobId) jobOptions.jobId = options.jobId.replace(/:/g, "_");
    if (options.delayMs && options.delayMs > 0)
      jobOptions.delay = options.delayMs;
    await this.queue(JOBS[name]).add(name, data, jobOptions);
  }

  /**
   * Enqueues many jobs with one Redis round trip per queue. Same semantics as
   * `add` (deterministic job ids dedupe).
   */
  async addBulk(
    jobs: { name: JobName; data: JobData; options?: EnqueueOptions }[],
  ): Promise<void> {
    if (this.inline) {
      for (const job of jobs) await this.add(job.name, job.data, job.options);
      return;
    }
    await this.redis.waitForQueueReady?.();
    const byQueue = new Map<
      QueueName,
      { name: string; data: JobData; opts: JobsOptions }[]
    >();
    for (const { name, data, options = {} } of jobs) {
      const opts: JobsOptions = {};
      if (options.jobId) opts.jobId = options.jobId.replace(/:/g, "_");
      if (options.delayMs && options.delayMs > 0) opts.delay = options.delayMs;
      const list = byQueue.get(JOBS[name]) ?? [];
      list.push({ name, data, opts });
      byQueue.set(JOBS[name], list);
    }
    await Promise.all(
      [...byQueue].map(([queue, list]) => this.queue(queue).addBulk(list)),
    );
  }

  /**
   * Inline mode only: runs queued jobs (and jobs they enqueue) until none are
   * due. Delayed jobs run only when `includeDelayed` is set.
   */
  async drain(options: { includeDelayed?: boolean } = {}): Promise<number> {
    let ran = 0;
    for (;;) {
      const now = Date.now();
      const index = this.pending.findIndex(
        (job) => options.includeDelayed || job.runAt <= now,
      );
      if (index < 0) return ran;
      const [job] = this.pending.splice(index, 1);
      if (!job) return ran;
      if (!this.registry.has(job.name)) {
        Logger.debug("Inline job without handler skipped", { job: job.name });
        continue;
      }
      await this.registry.run(job.name, job.data);
      ran += 1;
    }
  }

  /** Inline mode only: forget pending jobs and dedupe ids (between tests). */
  resetInline(): void {
    this.pending.length = 0;
    this.seenIds.clear();
  }

  pendingInline(): readonly { name: JobName; data: JobData }[] {
    return this.pending;
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all(
      [...this.queues.values()].map((queue) =>
        queue.close().catch(() => undefined),
      ),
    );
  }
}
