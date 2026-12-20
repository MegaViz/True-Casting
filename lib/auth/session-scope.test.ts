import { describe, expect, it } from "@jest/globals";
import { sessionScopeForLocation } from "@/lib/auth/session-scope";

describe("sessionScopeForLocation", () => {
  it("routes staff and admin paths to the staff scope", () => {
    expect(sessionScopeForLocation("/admin")).toBe("staff");
    expect(sessionScopeForLocation("/admin/users")).toBe("staff");
    expect(sessionScopeForLocation("/auth/staff")).toBe("staff");
    expect(sessionScopeForLocation("/auth/staff/mfa-setup")).toBe("staff");
    expect(sessionScopeForLocation("/auth/staff/accept?token=abc")).toBe(
      "staff",
    );
    expect(sessionScopeForLocation("/super-admin")).toBe("staff");
    expect(sessionScopeForLocation("/superadmin/settings")).toBe("staff");
  });

  it("routes member, company, and public paths to the member scope", () => {
    expect(sessionScopeForLocation("/")).toBe("member");
    expect(sessionScopeForLocation("/home")).toBe("member");
    expect(sessionScopeForLocation("/home/chat")).toBe("member");
    expect(sessionScopeForLocation("/company")).toBe("member");
    expect(sessionScopeForLocation("/company/listings")).toBe("member");
    expect(sessionScopeForLocation("/auth/sign-in")).toBe("member");
    expect(sessionScopeForLocation("/auth/signup")).toBe("member");
    expect(sessionScopeForLocation("/settings/account")).toBe("member");
  });

  it("does not treat similarly prefixed paths as staff", () => {
    expect(sessionScopeForLocation("/administrator")).toBe("member");
    expect(sessionScopeForLocation("/auth/staffing")).toBe("member");
  });

  it("treats every path on the configured admin host as staff", () => {
    expect(
      sessionScopeForLocation(
        "/",
        "admin.truecasting.in",
        "https://admin.truecasting.in",
      ),
    ).toBe("staff");
    expect(
      sessionScopeForLocation(
        "/users",
        "ADMIN.TRUECASTING.IN",
        "https://admin.truecasting.in",
      ),
    ).toBe("staff");
    expect(
      sessionScopeForLocation(
        "/home",
        "truecasting.in",
        "https://admin.truecasting.in",
      ),
    ).toBe("member");
  });
});
