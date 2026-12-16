import type { ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { RateLimiterService } from "../../core/rate-limit/rate-limiter.service";
import { RateLimit } from "../decorators/rate-limit.decorator";
import { MemberRateLimitGuard, RateLimitGuard } from "./rate-limit.guard";

function contextFor(authorization?: string) {
  class Route {}
  RateLimit("signIn", "signInBurst", "memberWrite")(Route);
  const header = jest.fn();
  const context = {
    getType: () => "http",
    getHandler: () => Route,
    getClass: () => Route,
    switchToHttp: () => ({
      getRequest: () => ({
        method: "POST",
        url: "/api/v1/auth/sign-in",
        ip: "10.0.0.1",
        headers: { authorization },
        body: { identifier: " Ada@Example.Test " },
        user: { id: "member-1" },
      }),
      getResponse: () => ({ header }),
    }),
  } as unknown as ExecutionContext;
  return { context, header };
}

test.each([
  [undefined, "global"],
  ["Bearer token", "globalBearerIp"],
])(
  "selects IP and identifier policies with Authorization %s",
  async (authorization, base) => {
    const consumeMany = jest.fn().mockResolvedValue({
      allowed: true,
      limit: 10,
      remaining: 9,
      resetMs: 2000,
    });
    const limiter = { consumeMany } as unknown as RateLimiterService;
    const { context, header } = contextFor(authorization);
    await expect(
      new RateLimitGuard(new Reflector(), limiter).canActivate(context),
    ).resolves.toBe(true);
    expect(consumeMany).toHaveBeenCalledWith([
      { name: base, key: "10.0.0.1" },
      { name: "signIn", key: "10.0.0.1:ada@example.test" },
      { name: "signInBurst", key: "10.0.0.1" },
    ]);
    expect(header).toHaveBeenCalledWith("RateLimit-Remaining", 9);
  },
);

test("limits the authenticated member and rounds up Retry-After", async () => {
  const consumeMany = jest.fn().mockResolvedValue({
    allowed: false,
    limit: 10,
    remaining: 0,
    resetMs: 5000,
    retryAfterMs: 1001,
  });
  const limiter = { consumeMany } as unknown as RateLimiterService;
  const { context, header } = contextFor("Bearer token");
  await expect(
    new MemberRateLimitGuard(new Reflector(), limiter).canActivate(context),
  ).rejects.toMatchObject({
    status: 429,
    response: { error: { code: "RATE_LIMITED" } },
  });
  expect(consumeMany).toHaveBeenCalledWith([
    { name: "globalMember", key: "member-1" },
    { name: "memberWrite", key: "member-1" },
  ]);
  expect(header).toHaveBeenCalledWith("Retry-After", 2);
});
