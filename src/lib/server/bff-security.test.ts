import { createHmac } from "node:crypto";
import { describe, expect, it } from "@jest/globals";
import {
  clientIpHeaders,
  firstForwardedIp,
  isTrustedOrigin,
  siteOrigins,
} from "@/lib/server/bff-security";

describe("origin checks", () => {
  const allowed = siteOrigins({
    NEXT_PUBLIC_FRONTEND_URL: "https://truecasting.in/",
    NEXT_PUBLIC_ADMIN_URL: "https://admin.truecasting.in",
    BFF_ALLOWED_ORIGINS: "https://preview.example.test, not a url",
  });

  it("collects the site origins", () => {
    expect(allowed).toEqual([
      "https://truecasting.in",
      "https://admin.truecasting.in",
      "https://preview.example.test",
    ]);
  });

  it("accepts site origins and the host the request was sent to", () => {
    expect(isTrustedOrigin("https://admin.truecasting.in", allowed, null)).toBe(
      true,
    );
    expect(
      isTrustedOrigin(
        "http://localhost:3000",
        allowed,
        "http://localhost:3000",
      ),
    ).toBe(true);
  });

  it("rejects foreign, missing and malformed origins", () => {
    expect(
      isTrustedOrigin(
        "https://evil.example",
        allowed,
        "https://truecasting.in",
      ),
    ).toBe(false);
    expect(isTrustedOrigin(null, allowed, "https://truecasting.in")).toBe(
      false,
    );
    expect(isTrustedOrigin("garbage", allowed, null)).toBe(false);
  });
});

describe("client IP signature", () => {
  it("signs ip|ts with HMAC-SHA256 the way the API verifies it", () => {
    const headers = clientIpHeaders("secret", "203.0.113.9", 1_700_000_000_000);
    const expected = createHmac("sha256", "secret")
      .update("203.0.113.9|1700000000000")
      .digest("hex");
    expect(headers).toEqual({
      "x-tc-client-ip": "203.0.113.9",
      "x-tc-ts": "1700000000000",
      "x-tc-sig": expected,
    });
  });

  it("sends nothing without a secret or an IP", () => {
    expect(clientIpHeaders(undefined, "203.0.113.9")).toEqual({});
    expect(clientIpHeaders("secret", null)).toEqual({});
  });

  it("takes the first valid forwarded address", () => {
    expect(firstForwardedIp("198.51.100.2, 10.0.0.1")).toBe("198.51.100.2");
    expect(firstForwardedIp("not-an-ip")).toBeNull();
    expect(firstForwardedIp(null)).toBeNull();
  });
});
