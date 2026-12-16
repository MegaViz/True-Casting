/**
 * Maps job names to handlers. Processors register in onModuleInit; the worker
 * (BullMQ) and the inline test runner both dispatch through `run`. Handlers
 * must be idempotent: every job may run more than once.
 */
import { Injectable } from "@nestjs/common";
import { metrics } from "../observability/metrics";
import type { JobName } from "./queues";

export type JobData = Record<string, unknown>;
export type JobHandler = (data: JobData) => Promise<unknown>;

@Injectable()
export class JobRegistry {
  private readonly handlers = new Map<JobName, JobHandler>();

  register(name: JobName, handler: JobHandler): void {
    if (this.handlers.has(name))
      throw new Error(`Duplicate job handler: ${name}`);
    this.handlers.set(name, handler);
  }

  has(name: JobName): boolean {
    return this.handlers.has(name);
  }

  registered(): JobName[] {
    return [...this.handlers.keys()];
  }

  async run(name: JobName, data: JobData): Promise<void> {
    const handler = this.handlers.get(name);
    if (!handler) throw new Error(`No handler registered for job ${name}`);
    try {
      await handler(data);
      metrics.jobsProcessed.inc({ job: name, outcome: "ok" });
    } catch (error) {
      metrics.jobsProcessed.inc({ job: name, outcome: "error" });
      throw error;
    }
  }
}
