/**
 * Prometheus metrics (prom-client). One registry per process; the api serves
 * it on /metrics (internal network only) and the worker on WORKER_PORT.
 * Label values never contain PII: routes are templates, not raw URLs.
 */
import crypto from "node:crypto";
import client from "prom-client";
import { envConfig } from "../../config/env.validation";
import { project } from "../../config/project";

const prefix = `${project.metricsPrefix}_`;

/** True when no METRICS_TOKEN is configured (non-production), or the bearer header matches it. */
export function metricsAuthorized(authorization: string | undefined): boolean {
  if (!envConfig.METRICS_TOKEN) return true;
  const given = Buffer.from(authorization ?? "");
  const expected = Buffer.from(`Bearer ${envConfig.METRICS_TOKEN}`);
  return (
    given.length === expected.length && crypto.timingSafeEqual(given, expected)
  );
}

export const metricsRegistry = new client.Registry();
client.collectDefaultMetrics({ register: metricsRegistry, prefix });

const counter = (name: string, help: string, labelNames: string[] = []) =>
  new client.Counter({
    name: `${prefix}${name}`,
    help,
    labelNames,
    registers: [metricsRegistry],
  });

const gauge = (name: string, help: string, labelNames: string[] = []) =>
  new client.Gauge({
    name: `${prefix}${name}`,
    help,
    labelNames,
    registers: [metricsRegistry],
  });

export const metrics = {
  httpDuration: new client.Histogram({
    name: `${prefix}http_request_duration_seconds`,
    help: "HTTP request latency by route template",
    labelNames: ["method", "route", "status"],
    buckets: [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
    registers: [metricsRegistry],
  }),
  dbPool: gauge("db_pool_connections", "pg pool connections by state", [
    "state",
  ]),
  sockets: gauge(
    "socket_connections",
    "Connected Socket.io clients in this process",
  ),
  queueJobs: gauge("queue_jobs", "BullMQ jobs by queue and state", [
    "queue",
    "state",
  ]),
  otpRequested: counter("otp_requested_total", "OTP codes requested"),
  otpVerified: counter("otp_verified_total", "OTP codes verified"),
  otpFailed: counter("otp_failed_total", "OTP verification failures"),
  creditRefunds: counter(
    "credit_refunds_total",
    "72-hour no-reply credit refunds",
  ),
  outboxPublished: counter(
    "outbox_published_total",
    "Outbox events relayed to queues",
  ),
  outboxParked: counter(
    "outbox_parked_total",
    "Outbox events parked after failed delivery attempts",
  ),
  jobsProcessed: counter("jobs_processed_total", "Jobs processed", [
    "job",
    "outcome",
  ]),
  rateLimited: counter(
    "rate_limited_total",
    "Requests rejected by a rate-limit policy",
    ["policy"],
  ),
  cacheRequests: counter(
    "cache_requests_total",
    "Read-through cache lookups by result",
    ["result"],
  ),
  redisErrors: counter(
    "redis_command_errors_total",
    "Redis connection/command errors by instance",
    ["instance"],
  ),
  rateLimitFallback: counter(
    "rate_limit_fallback_total",
    "Rate-limit checks answered by the in-process fallback (Redis down)",
    ["policy"],
  ),
  presenceEntries: gauge(
    "presence_entries",
    "Presence entries this process refreshed on its last heartbeat",
  ),
  socketConnectErrors: counter(
    "socket_connect_errors_total",
    "Socket.io handshake rejections by code",
    ["code"],
  ),
  socketEvents: counter(
    "socket_events_total",
    "Socket.io client events by event and result",
    ["event", "result"],
  ),
  messageDeliveryLatency: new client.Histogram({
    name: `${prefix}message_delivery_latency_seconds`,
    help: "Chat message created → first recipient delivery receipt",
    buckets: [0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 15, 60],
    registers: [metricsRegistry],
  }),
  receipts: counter("receipts_total", "Chat receipts recorded", ["kind"]),
  pushSent: counter("push_sent_total", "Push sends by platform and result", [
    "platform",
    "result",
  ]),
  emailSent: counter("email_sent_total", "Emails by template and result", [
    "template",
    "result",
  ]),
  emailRender: new client.Histogram({
    name: `${prefix}email_render_seconds`,
    help: "React Email render time by template",
    labelNames: ["template"],
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5],
    registers: [metricsRegistry],
  }),
  e2eeCommitConflicts: counter(
    "e2ee_commit_conflicts_total",
    "E2EE group commits rejected because another commit won the epoch",
  ),
  e2eeDecryptFailures: counter(
    "e2ee_decrypt_failures_total",
    "Client-reported E2EE decrypt failures by coded reason",
    ["reason_code"],
  ),
  webVitals: new client.Histogram({
    name: `${prefix}web_vitals_ms`,
    help: "Client-reported Web Vitals (LCP, INP, FCP, TTFB) in milliseconds by metric and route",
    labelNames: ["metric", "route"],
    buckets: [50, 100, 250, 500, 1_000, 1_800, 2_500, 4_000, 8_000],
    registers: [metricsRegistry],
  }),
  webVitalCls: new client.Histogram({
    name: `${prefix}web_vital_cls`,
    help: "Client-reported Cumulative Layout Shift (CLS) by route",
    labelNames: ["route"],
    buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1],
    registers: [metricsRegistry],
  }),
};
