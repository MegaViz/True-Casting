import { describe, expect, it, jest } from "@jest/globals";
import { buildQueryString } from "@/lib/api/client";
import { ApiError, errorMessage, hasCode, isRetryable } from "@/lib/api/errors";

describe("ApiError", () => {
  it("keeps the code and per-field validation messages", () => {
    const error = new ApiError(422, {
      code: "VALIDATION_ERROR",
      message: "Validation failed",
      details: { title: "Too short", nested: { x: 1 } },
    });
    expect(error.fieldErrors).toEqual({ title: "Too short" });
    expect(errorMessage(error)).toBe("Too short");
  });

  it("derives a code from the status when the body has none", () => {
    expect(new ApiError(429, {}).code).toBe("RATE_LIMITED");
    expect(new ApiError(0, {}).code).toBe("NETWORK_ERROR");
  });

  it("maps known codes to UI copy, not server text", () => {
    const error = new ApiError(402, {
      code: "INSUFFICIENT_CREDITS",
      message: "x",
    });
    expect(errorMessage(error)).toBe("You do not have enough credits.");
    expect(hasCode(error, "INSUFFICIENT_CREDITS")).toBe(true);
  });

  it("maps every common status to plain copy with a next step", () => {
    expect(errorMessage(new ApiError(0, {}))).toMatch(/internet connection/);
    expect(errorMessage(new ApiError(0, { code: "TIMEOUT" }))).toMatch(
      /too long/,
    );
    expect(errorMessage(new ApiError(401, {}))).toMatch(/sign in/);
    expect(errorMessage(new ApiError(403, {}))).toMatch(/permission/);
    expect(errorMessage(new ApiError(404, {}))).toMatch(/couldn't find/);
    expect(errorMessage(new ApiError(500, {}))).toMatch(/our side/);
    expect(errorMessage(new ApiError(503, {}))).toMatch(/temporarily/);
  });

  it("hides runtime errors behind the fallback", () => {
    const spy = jest.spyOn(console, "error").mockImplementation(() => {});
    expect(errorMessage(new TypeError("x is undefined"), "Try again.")).toBe(
      "Try again.",
    );
    expect(errorMessage(new TypeError("x is undefined"))).toBe(
      "Something went wrong on this page. Reload it and try again.",
    );
    expect(errorMessage(new TypeError("Failed to fetch"))).toMatch(
      /internet connection/,
    );
    expect(errorMessage(new Error("Pick a role first."))).toBe(
      "Pick a role first.",
    );
    spy.mockRestore();
  });

  it("includes Retry-After for rate limits", () => {
    const error = new ApiError(
      429,
      { code: "RATE_LIMITED" },
      { retryAfterSeconds: 12 },
    );
    expect(errorMessage(error)).toContain("12 s");
  });

  it("retries only transient failures", () => {
    expect(isRetryable(new ApiError(0, { code: "NETWORK_ERROR" }))).toBe(true);
    expect(isRetryable(new ApiError(503, { code: "DB_BUSY" }))).toBe(true);
    expect(isRetryable(new ApiError(409, { code: "VERSION_CONFLICT" }))).toBe(
      false,
    );
  });
});

describe("buildQueryString", () => {
  it("drops empty values and repeats arrays", () => {
    expect(
      buildQueryString({ a: 1, b: "", c: undefined, d: null, e: ["x", "y"] }),
    ).toBe("?a=1&e=x&e=y");
    expect(buildQueryString({})).toBe("");
  });
});
