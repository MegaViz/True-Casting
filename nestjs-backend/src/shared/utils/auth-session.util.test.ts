import { describe, expect, it } from "@jest/globals";
import {
  clearRefreshCookie,
  getRefreshTokenFromContext,
  REFRESH_COOKIE_NAME,
  type SessionContext,
  type SessionScope,
  STAFF_REFRESH_COOKIE_NAME,
} from "./auth-session.util";

function makeContext(
  cookies: Record<string, string>,
  sessionScope?: SessionScope,
): { ctx: SessionContext; cleared: Array<{ name: string; path: string }> } {
  const cleared: Array<{ name: string; path: string }> = [];
  const ctx: SessionContext = {
    clientKind: "WEB",
    sessionScope,
    getCookie: (name) => cookies[name],
    setCookie: () => {},
    clearCookie: (name, spec) => {
      cleared.push({ name, path: spec.path });
    },
  };
  return { ctx, cleared };
}

describe("auth-session.util scoped cookies", () => {
  it("reads only the cookie belonging to the requested sessionScope", () => {
    const cookies = {
      [REFRESH_COOKIE_NAME]: "member-rt",
      [STAFF_REFRESH_COOKIE_NAME]: "staff-rt",
    };
    expect(getRefreshTokenFromContext(makeContext(cookies, "member").ctx)).toBe(
      "member-rt",
    );
    expect(getRefreshTokenFromContext(makeContext(cookies, "staff").ctx)).toBe(
      "staff-rt",
    );
  });

  it("clears only the cookie for the requested scope or target", () => {
    const cookies = {
      [REFRESH_COOKIE_NAME]: "member-rt",
      [STAFF_REFRESH_COOKIE_NAME]: "staff-rt",
    };

    const staff = makeContext(cookies, "staff");
    clearRefreshCookie(staff.ctx);
    expect(staff.cleared).toEqual([
      { name: STAFF_REFRESH_COOKIE_NAME, path: "/api" },
    ]);

    const member = makeContext(cookies, "member");
    clearRefreshCookie(member.ctx);
    expect(member.cleared).toEqual([
      { name: REFRESH_COOKIE_NAME, path: "/api" },
      { name: REFRESH_COOKIE_NAME, path: "/api/auth" },
    ]);

    const explicitTarget = makeContext(cookies, "member");
    clearRefreshCookie(explicitTarget.ctx, "ADMIN");
    expect(explicitTarget.cleared).toEqual([
      { name: STAFF_REFRESH_COOKIE_NAME, path: "/api" },
    ]);
  });
});
