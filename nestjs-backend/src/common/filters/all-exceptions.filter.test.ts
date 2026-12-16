import type { ArgumentsHost } from "@nestjs/common";
import { ERROR_CODES } from "../../core/errors/codes";
import type { TelemetryService } from "../../core/observability/telemetry.service";
import { AllExceptionsFilter, statusFallback } from "./all-exceptions.filter";

describe("statusFallback", () => {
  it("gives plain copy, never framework text", () => {
    expect(statusFallback(404).code).toBe("NOT_FOUND");
    expect(statusFallback(401).code).toBe("AUTH_REQUIRED");
    expect(statusFallback(413)).toMatchObject({
      status: 413,
      code: "PAYLOAD_TOO_LARGE",
    });
    expect(statusFallback(415).code).toBe("UNSUPPORTED_MEDIA_TYPE");
    expect(statusFallback(502).code).toBe("INTERNAL_ERROR");
    const generic = statusFallback(400);
    expect(generic.code).toBe("BAD_REQUEST");
    expect(generic.message).toMatch(/try again/);
  });
});

describe("AllExceptionsFilter", () => {
  function runFilter(exception: unknown) {
    let statusCode = 0;
    let body: Record<string, unknown> = {};
    const reply = {
      status: (code: number) => {
        statusCode = code;
        return reply;
      },
      code: (code: number) => {
        statusCode = code;
        return reply;
      },
      send: (payload: Record<string, unknown>) => {
        body = payload;
        return reply;
      },
    };
    const req = {
      id: "req-1",
      method: "POST",
      routeOptions: { url: "/api/v1/admin/reports/1/resolve" },
      headers: {},
    };
    const host = {
      switchToHttp: () => ({
        getRequest: () => req,
        getResponse: () => reply,
      }),
    } as unknown as ArgumentsHost;
    const telemetry = {
      error: jest.fn(),
    } as unknown as TelemetryService;
    new AllExceptionsFilter(telemetry).catch(exception, host);
    return { statusCode, body };
  }

  it("masks raw Prisma/Postgres errors and source paths in 500 responses", () => {
    const prismaError = Object.assign(
      new Error(
        "Invalid `tx.outboxEvent.create()` invocation in /app/src/core/events/outbox.writer.ts:30:26: The column attempts of relation outbox_events does not exist",
      ),
      { name: "PrismaClientKnownRequestError", code: "P2022" },
    );

    const { statusCode, body } = runFilter(prismaError);
    expect(statusCode).toBe(500);
    expect(body.error).toMatchObject({
      code: "INTERNAL_ERROR",
      message: ERROR_CODES.INTERNAL_ERROR[1],
    });
    expect(JSON.stringify(body)).not.toContain("outbox_events");
    expect(JSON.stringify(body)).not.toContain("/app/src");
    expect(body.stack).toBeUndefined();
  });

  it("masks unhandled generic Error details in 500 responses", () => {
    const raw = new Error("Raw query failed. Code: 42P10. ON CONFLICT");
    const { statusCode, body } = runFilter(raw);
    expect(statusCode).toBe(500);
    expect(body.error).toMatchObject({
      code: "INTERNAL_ERROR",
      message: ERROR_CODES.INTERNAL_ERROR[1],
    });
    expect(JSON.stringify(body)).not.toContain("42P10");
  });
});
