/**
 * Operational telemetry the admin panel reads: daily counters (daily_metrics)
 * and server errors / failed jobs grouped by fingerprint (error_events).
 * Buffered per process and flushed every 5 s, so an error storm costs one
 * statement per distinct error. Never throws: telemetry must not fail a request.
 */
import crypto from "node:crypto";
import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import Logger from "../../shared/utils/logger.util";
import { PrismaService } from "../prisma/prisma.service";

const FLUSH_MS = 5_000;
const MAX_BUFFERED = 500;

export interface ErrorInput {
  source: "API" | "JOB";
  /** Route template ("GET /api/v1/me") or job name; never a raw URL. */
  location: string;
  error: unknown;
  code?: string;
  requestId?: string;
}

interface BufferedError {
  source: string;
  location: string;
  name: string;
  code: string | null;
  message: string;
  requestId: string | null;
  count: number;
}

/** Removes personal data and volatile values, so equal errors group together. */
export function scrubMessage(raw: string): string {
  // Prisma prints the call with its arguments first; the cause is the last line.
  const line =
    raw
      .split(/\r?\n/)
      .map((part) => part.trim())
      .filter(Boolean)
      .at(-1) ?? "";
  return line
    .replace(/"[^"]*"|'[^']*'|`[^`]*`/g, "<value>")
    .replace(/\S+@\S+\.\S+/g, "<email>")
    .replace(/https?:\/\/\S+/g, "<url>")
    .replace(/\b[0-9a-f]{8}-[0-9a-f-]{27}\b/gi, "<id>")
    .replace(/[A-Za-z0-9_-]{24,}/g, "<token>")
    .replace(/\+?\d[\d\s-]{2,}\d/g, "<n>")
    .slice(0, 300);
}

@Injectable()
export class TelemetryService implements OnModuleDestroy {
  private readonly errors = new Map<string, BufferedError>();
  private readonly counters = new Map<
    string,
    { metric: string; dimension: string; value: number }
  >();
  private readonly timer = setInterval(() => void this.flush(), FLUSH_MS);

  constructor(private readonly db: PrismaService) {
    this.timer.unref();
  }

  /** Adds one to today's (IST) `metric`. */
  count(metric: string, dimension = ""): void {
    const key = `${metric}|${dimension}`;
    const entry = this.counters.get(key);
    if (entry) entry.value += 1;
    else this.counters.set(key, { metric, dimension, value: 1 });
  }

  error(input: ErrorInput): void {
    this.count("errors", input.source);
    const error = input.error instanceof Error ? input.error : undefined;
    const name = (error?.name ?? "Error").slice(0, 80);
    const message = scrubMessage(error?.message ?? String(input.error ?? ""));
    const location = input.location.slice(0, 200);
    const fingerprint = crypto
      .createHash("sha256")
      .update([input.source, location, name, message].join("|"))
      .digest("hex")
      .slice(0, 32);
    const entry = this.errors.get(fingerprint);
    if (entry) {
      entry.count += 1;
      entry.requestId = input.requestId ?? entry.requestId;
    } else if (this.errors.size < MAX_BUFFERED) {
      this.errors.set(fingerprint, {
        source: input.source,
        location,
        name,
        code: input.code?.slice(0, 64) ?? null,
        message,
        requestId: input.requestId?.slice(0, 64) ?? null,
        count: 1,
      });
    }
  }

  /** A failed flush drops its batch: the log line remains, and retrying would pile up. */
  async flush(): Promise<void> {
    const errors = [...this.errors];
    const counters = [...this.counters.values()];
    this.errors.clear();
    this.counters.clear();
    try {
      for (const c of counters)
        await this.db.$executeRaw`
          INSERT INTO daily_metrics (day, metric, dimension, value, updated_at)
          VALUES ((now() AT TIME ZONE 'Asia/Kolkata')::date, ${c.metric}, ${c.dimension}, ${c.value}::int, now())
          ON CONFLICT (day, metric, dimension)
          DO UPDATE SET value = daily_metrics.value + EXCLUDED.value, updated_at = now()`;
      for (const [fingerprint, e] of errors)
        await this.db.$executeRaw`
          INSERT INTO error_events (fingerprint, source, location, name, code, message, count, last_request_id)
          VALUES (${fingerprint}, ${e.source}, ${e.location}, ${e.name}, ${e.code}, ${e.message}, ${e.count}::int, ${e.requestId})
          ON CONFLICT (fingerprint) DO UPDATE SET
            count = error_events.count + EXCLUDED.count,
            last_seen_at = now(),
            last_request_id = COALESCE(EXCLUDED.last_request_id, error_events.last_request_id),
            resolved_at = NULL,
            resolved_by = NULL`;
    } catch (error) {
      Logger.warn("Telemetry flush failed", {
        message: (error as Error).message,
      });
    }
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.timer);
    await this.flush();
  }
}
