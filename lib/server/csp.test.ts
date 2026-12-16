import { afterEach, describe, expect, it } from "@jest/globals";
import { NextRequest } from "next/server";
import proxy from "../../proxy";

const ENV = { ...process.env };
afterEach(() => {
  process.env = { ...ENV };
});

function csp(path: string, host = "truecasting.in"): string {
  process.env.NODE_ENV = "production";
  process.env.NEXT_PUBLIC_ADMIN_URL = "https://admin.truecasting.in";
  process.env.NEXT_PUBLIC_MEDIA_URL = "https://media.truecasting.in";
  process.env.NEXT_PUBLIC_UPLOAD_ORIGINS =
    "https://s3.eu-central-003.backblazeb2.com";
  const response = proxy(
    new NextRequest(`https://${host}${path}`, { headers: { host } }),
  );
  return response.headers.get("content-security-policy") ?? "";
}

const directive = (policy: string, name: string) =>
  policy.split("; ").find((part) => part.startsWith(`${name} `)) ?? "";

describe("content security policy (WEB-01)", () => {
  it.each([
    ["/", "truecasting.in"],
    ["/home", "truecasting.in"],
    ["/", "admin.truecasting.in"],
  ])("never allows a bare https: source (%s on %s)", (path, host) => {
    const policy = csp(path, host);
    for (const name of ["img-src", "media-src", "frame-src", "connect-src"])
      expect(directive(policy, name).split(" ")).not.toContain("https:");
  });

  it("allows images and media only from self and the configured storage hosts", () => {
    const policy = csp("/home");
    expect(directive(policy, "img-src")).toContain(
      "https://media.truecasting.in",
    );
    expect(directive(policy, "img-src")).toContain(
      "https://s3.eu-central-003.backblazeb2.com",
    );
    expect(directive(policy, "media-src").split(" ")).not.toContain("https:");
  });

  it("lets only the configured embed hosts frame on the public site", () => {
    process.env.CSP_FRAME_ORIGINS = "https://www.youtube.com";
    const policy = csp("/");
    expect(directive(policy, "frame-src")).toContain("https://www.youtube.com");
  });

  it("limits framing on the admin host to the storage origins", () => {
    process.env.CSP_FRAME_ORIGINS = "https://www.youtube.com";
    const frame = directive(csp("/", "admin.truecasting.in"), "frame-src");
    expect(frame).not.toContain("youtube");
    expect(frame).not.toContain("'self'");
    expect(frame).toContain("https://s3.eu-central-003.backblazeb2.com");
  });
});

describe("admin host isolation (NV-02)", () => {
  const visit = (host: string, path: string) => {
    process.env.NODE_ENV = "production";
    delete process.env.ADMIN_ON_MAIN_HOST;
    return proxy(
      new NextRequest(`https://${host}${path}`, { headers: { host } }),
    );
  };

  it("404s /admin and staff sign-in on the public host when the admin URL is set", () => {
    process.env.NEXT_PUBLIC_ADMIN_URL = "https://admin.truecasting.in";
    expect(visit("truecasting.in", "/admin").status).toBe(404);
    expect(visit("truecasting.in", "/auth/staff").status).toBe(404);
  });

  it("404s them in production even when the admin URL is missing", () => {
    delete process.env.NEXT_PUBLIC_ADMIN_URL;
    expect(visit("truecasting.in", "/admin").status).toBe(404);
    expect(visit("evilvercel.app", "/admin").status).toBe(404);
  });

  it("allows /admin and staff sign-in on *.vercel.app when the admin URL is missing", () => {
    delete process.env.NEXT_PUBLIC_ADMIN_URL;
    const adminRes = visit("true-casting.vercel.app", "/admin");
    expect(adminRes.status).toBe(200);
    expect(adminRes.headers.get("x-robots-tag")).toContain("noindex");
    expect(visit("true-casting.vercel.app", "/auth/staff").status).toBe(200);
  });

  it("404s /admin on *.vercel.app when ADMIN_ON_MAIN_HOST=false or admin URL is set", () => {
    delete process.env.NEXT_PUBLIC_ADMIN_URL;
    process.env.NODE_ENV = "production";
    process.env.ADMIN_ON_MAIN_HOST = "false";
    expect(
      proxy(
        new NextRequest("https://true-casting.vercel.app/admin", {
          headers: { host: "true-casting.vercel.app" },
        }),
      ).status,
    ).toBe(404);

    process.env.NEXT_PUBLIC_ADMIN_URL = "https://admin.truecasting.in";
    expect(visit("true-casting.vercel.app", "/admin").status).toBe(404);
  });

  it("serves the admin host with noindex", () => {
    process.env.NEXT_PUBLIC_ADMIN_URL = "https://admin.truecasting.in";
    const res = visit("admin.truecasting.in", "/");
    expect(res.status).toBe(200);
    expect(res.headers.get("x-robots-tag")).toContain("noindex");
  });
});
