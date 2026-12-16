/**
 * Single exit point for thrown errors. Produces the canonical envelope
 *   { success: false, error: { code, message, requestId, timestamp, details? } }
 * mapping DomainError, Prisma (unique/check constraints by name,
 * pool timeouts), JWT and JSON errors to HTTP statuses. 5xx messages are
 * masked in production; messages are localised by Accept-Language when a
 * translation exists.
 */
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
} from "@nestjs/common";
import { envConfig } from "../../config/env.validation";
import {
  CONSTRAINT_ERROR_CODES,
  ERROR_CODES,
  type ErrorCode,
} from "../../core/errors/codes";
import { DomainError } from "../../core/errors/domain-error";
import { resolveLocale, translate } from "../../core/i18n/i18n.service";
import { requestContext } from "../../core/observability/request-context";
import { TelemetryService } from "../../core/observability/telemetry.service";
import { isRetryableTxError } from "../../core/prisma/prisma.service";
import Logger from "../../shared/utils/logger.util";
import {
  type HttpReply,
  type HttpRequest,
  sendJson,
} from "../http/http-adapter";

type ErrorLike = Error & {
  statusCode?: number;
  status?: number;
  code?: string;
  meta?: Record<string, unknown>;
};

interface Mapped {
  status: number;
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

const fromCatalogue = (code: ErrorCode): Mapped => ({
  status: ERROR_CODES[code][0],
  code,
  message: ERROR_CODES[code][1],
});

/** Finds a known constraint name anywhere in a Prisma / driver-adapter error. */
export function constraintCode(error: unknown): ErrorCode | undefined {
  let text: string;
  try {
    text = `${(error as Error)?.message ?? ""} ${JSON.stringify((error as ErrorLike)?.meta ?? {})} ${JSON.stringify((error as { cause?: unknown })?.cause ?? {})}`;
  } catch {
    return undefined;
  }
  for (const [constraint, code] of Object.entries(CONSTRAINT_ERROR_CODES)) {
    if (text.includes(constraint)) return code;
  }
  return undefined;
}

function mapPrisma(err: ErrorLike): Mapped | undefined {
  const isPrismaError =
    err.name === "PrismaClientKnownRequestError" ||
    err.name === "PrismaClientUnknownRequestError" ||
    err.name === "PrismaClientRustPanicError" ||
    err.name === "PrismaClientInitializationError" ||
    err.name === "DriverAdapterError";
  if (!isPrismaError) {
    if (err.name === "PrismaClientValidationError")
      return fromCatalogue("VALIDATION_ERROR");
    return undefined;
  }
  switch (err.code) {
    case "P2025":
      return fromCatalogue("NOT_FOUND");
    case "P2002":
      return fromCatalogue(constraintCode(err) ?? "DUPLICATE_KEY");
    case "P2004":
      return fromCatalogue(constraintCode(err) ?? "INVALID_TRANSITION");
    case "P2024":
      return fromCatalogue("DB_BUSY");
    case "P2034":
      return fromCatalogue("DB_BUSY");
    default: {
      const known = constraintCode(err);
      return fromCatalogue(known ?? "INTERNAL_ERROR");
    }
  }
}

/** Plain-language copy for client errors that carry no code of ours. */
export function statusFallback(status: number): Mapped {
  if (status === 401) return fromCatalogue("AUTH_REQUIRED");
  if (status === 403) return fromCatalogue("FORBIDDEN");
  if (status === 404) return fromCatalogue("NOT_FOUND");
  if (status === 413)
    return {
      status,
      code: "PAYLOAD_TOO_LARGE",
      message:
        "This is too large to send. Shorten the text or choose a smaller file.",
    };
  if (status === 415)
    return {
      status,
      code: "UNSUPPORTED_MEDIA_TYPE",
      message: "This file or request type isn't supported.",
    };
  if (status === 429) return fromCatalogue("RATE_LIMITED");
  if (status >= 500) return fromCatalogue("INTERNAL_ERROR");
  return {
    status,
    code: "BAD_REQUEST",
    message:
      "We couldn't process this request. Refresh the page and try again.",
  };
}

function mapHttpException(exception: HttpException): Mapped {
  const status = exception.getStatus();
  const body = exception.getResponse() as {
    error?: {
      code?: string;
      message?: string;
      details?: Record<string, unknown>;
    };
  } | null;
  // Our guards throw the envelope shape; keep their code and message.
  const own = typeof body === "object" ? body?.error : undefined;
  if (own && typeof own === "object" && own.code) {
    return {
      status,
      code: own.code,
      message: own.message ?? statusFallback(status).message,
      ...(own.details ? { details: own.details } : {}),
    };
  }
  // Nest's built-in messages ("Cannot GET /x") are technical: log, don't show.
  return statusFallback(status);
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(private readonly telemetry: TelemetryService) {}

  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: the single exit point maps every error family in one ordered chain
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<HttpRequest>();
    const reply = ctx.getResponse<HttpReply>();
    const err = (exception ?? {}) as ErrorLike;

    let mapped: Mapped = {
      status: err.statusCode || err.status || 500,
      code: err.code || "INTERNAL_ERROR",
      message: err.message || ERROR_CODES.INTERNAL_ERROR[1],
    };

    if (exception instanceof HttpException) {
      mapped = mapHttpException(exception);
    } else if (exception instanceof DomainError) {
      mapped = {
        status: exception.statusCode,
        code: exception.code,
        message: exception.message,
      };
      mapped.details = exception.details;
    } else if (isRetryableTxError(err)) {
      // Retries were exhausted: tell the client to retry rather than report a crash.
      mapped = fromCatalogue("DB_BUSY");
    } else {
      const prismaMapped = mapPrisma(err);
      if (prismaMapped) mapped = prismaMapped;
      else if (err instanceof SyntaxError && err.message.includes("JSON")) {
        mapped = {
          status: 400,
          code: "INVALID_JSON",
          message:
            "We couldn't read this request. Refresh the page and try again.",
        };
      } else if (
        err.name === "JsonWebTokenError" ||
        err.name === "TokenExpiredError"
      ) {
        mapped = fromCatalogue("AUTH_REQUIRED");
      } else if (typeof err.code === "string" && err.code.startsWith("FST_")) {
        // Fastify errors (body too large, bad content type) are client errors;
        // their text names internals, so it goes to the log only.
        Logger.warn("Rejected malformed request", {
          fastifyCode: err.code,
          detail: err.message,
        });
        mapped = statusFallback(err.statusCode ?? 400);
      } else {
        mapped.status = 500;
        mapped.code = "INTERNAL_ERROR";
        mapped.message = ERROR_CODES.INTERNAL_ERROR[1];
      }
    }

    if (mapped.status >= 500) {
      Logger.error(
        "Unhandled server error",
        exception instanceof Error ? exception : undefined,
        {
          code: mapped.code,
        },
      );
      // Maintenance is a switch an admin turned on, not a fault.
      if (mapped.code !== "MAINTENANCE")
        this.telemetry.error({
          source: "API",
          location: `${req.method} ${req.routeOptions?.url ?? "unmatched"}`,
          error: exception,
          code: mapped.code,
          requestId: requestContext.get()?.requestId,
        });
      // Only catalogue copy leaves the server for 5xx; raw database, Prisma,
      // and driver messages stay in server logs.
      if (mapped.code === "INTERNAL_ERROR" || !(mapped.code in ERROR_CODES)) {
        mapped.message = ERROR_CODES.INTERNAL_ERROR[1];
      }
    }

    const locale = resolveLocale(
      req.user?.locale,
      req.headers?.["accept-language"],
    );
    const localised =
      locale === "en"
        ? undefined
        : translate(`errors.${mapped.code}`, {}, locale);

    const body: Record<string, unknown> = {
      success: false,
      error: {
        code: mapped.code,
        message: localised ?? mapped.message,
        requestId: requestContext.get()?.requestId ?? req.id,
        timestamp: new Date().toISOString(),
        ...(mapped.details ? { details: mapped.details } : {}),
      },
    };
    if (
      !envConfig.IS_NODE_PRODUCTION &&
      envConfig.DEPLOY_ENV !== "production" &&
      envConfig.DEPLOY_ENV !== "staging" &&
      envConfig.EXPOSE_STACK_TRACES &&
      mapped.status >= 500
    ) {
      body.stack = err.stack;
    }
    void sendJson(reply, mapped.status, body);
  }
}
