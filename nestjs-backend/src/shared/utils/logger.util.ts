/**
 * Structured logger facade backed by pino.
 *
 * - JSON in production (or LOG_FORMAT=json), pino-pretty in development,
 *   silent in tests.
 * - Every line carries the request context (requestId, memberId, client) from
 *   AsyncLocalStorage, so service-level logs are correlated automatically.
 * - PII and secrets are redacted by key name at any depth (authorization,
 *   cookies, passwords, tokens, OTP codes, phone numbers, emails, message text).
 */
import pino from "pino";
import { project } from "../../config/project";
import { requestContext } from "../../core/observability/request-context";

const isTest = process.env.NODE_ENV === "test";
const isProduction = process.env.NODE_ENV === "production";
const json = process.env.LOG_FORMAT === "json" || isProduction;

const REDACTED = "[REDACTED]";
const SENSITIVE_EXACT = new Set([
  "authorization",
  "cookie",
  "set-cookie",
  "code",
  "otp",
  "phone",
  "phonee164",
  "email",
  "workemail",
  "text",
  "body",
  "mfatoken",
]);
const SENSITIVE_PARTIAL = [
  "password",
  "token",
  "secret",
  "jwt",
  "apikey",
  "cookie",
];

function isSensitiveKey(key: string): boolean {
  const lower = key.toLowerCase();
  return (
    SENSITIVE_EXACT.has(lower) ||
    SENSITIVE_PARTIAL.some((p) => lower.includes(p))
  );
}

/** Recursive key-based redaction (pino's path redaction cannot match any depth). */
export function sanitizeForLog(value: unknown, depth = 0): unknown {
  if (depth > 6) return "[Truncated]";
  if (typeof value === "string") return value.replace(/[\r\n]+/g, " ");
  if (typeof value === "bigint") return value.toString();
  if (Array.isArray(value))
    return value.map((item) => sanitizeForLog(item, depth + 1));
  if (!value || typeof value !== "object") return value;
  if (value instanceof Date) return value.toISOString();
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    out[key] = isSensitiveKey(key) ? REDACTED : sanitizeForLog(item, depth + 1);
  }
  return out;
}

function createPino(): pino.Logger {
  const level = isTest
    ? "silent"
    : (process.env.LOG_LEVEL || "info").toLowerCase();
  const options: pino.LoggerOptions = {
    level,
    base: {
      service:
        process.env.SERVICE_NAME ||
        `${project.slug}-${process.env.PROCESS_ROLE || "api"}`,
    },
    timestamp: pino.stdTimeFunctions.isoTime,
    formatters: { level: (label) => ({ level: label }) },
    mixin: () => {
      const ctx = requestContext.get();
      return ctx ? { ...ctx } : {};
    },
  };
  if (!json && !isTest) {
    try {
      return pino({
        ...options,
        transport: {
          target: "pino-pretty",
          options: {
            colorize: true,
            translateTime: "HH:MM:ss",
            ignore: "pid,hostname,service",
          },
        },
      });
    } catch {
      // pino-pretty is a dev dependency; fall back to JSON when it is absent.
    }
  }
  return pino(options);
}

const root = createPino();

type Context = Record<string, unknown> | undefined;

const ctx = (context?: unknown): Record<string, unknown> =>
  context === undefined
    ? {}
    : { context: sanitizeForLog(context) as Record<string, unknown> };

class Logger {
  static debug(message: string, context?: unknown): void {
    root.debug(ctx(context), message);
  }

  static info(message: string, context?: unknown): void {
    root.info(ctx(context), message);
  }

  /** Completed startup and background work. */
  static success(message: string, context?: unknown): void {
    root.info({ ...ctx(context), outcome: "success" }, message);
  }

  static warn(message: string, context?: unknown): void {
    root.warn(ctx(context), message);
  }

  static error(message: string, error?: unknown, context?: unknown): void {
    const err =
      error instanceof Error
        ? {
            err: {
              name: error.name,
              message: error.message,
              stack: isProduction ? undefined : error.stack,
            },
          }
        : error !== undefined
          ? { detail: sanitizeForLog(error) }
          : {};
    root.error({ ...err, ...ctx(context) }, message);
  }

  /** Security-relevant events (lockouts, token reuse, signature failures). */
  static security(message: string, context?: unknown): void {
    root.warn({ ...ctx(context), security: true }, message);
  }

  static performance(
    message: string,
    durationMs: number,
    context?: Context,
  ): void {
    root.info({ ...ctx(context), durationMs }, message);
  }

  /** One line per HTTP request (access log). */
  static request(
    method: string,
    route: string,
    statusCode: number,
    durationMs: number,
    context?: Context,
  ): void {
    const level =
      statusCode >= 500 ? "error" : statusCode >= 400 ? "warn" : "info";
    root[level](
      { http: { method, route, statusCode, durationMs }, ...ctx(context) },
      "request completed",
    );
  }

  static audit(
    action: string,
    actor: { id?: string; type: string },
    details?: unknown,
  ): void {
    root.info({ audit: { action, actor }, ...ctx(details) }, `audit ${action}`);
  }
}

export default Logger;
