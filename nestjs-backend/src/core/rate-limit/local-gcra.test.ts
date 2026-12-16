/** In-process GCRA fallback (Redis down, fail-closed policies keep their limits per process). */
import { localGcra, RateLimiterService } from "./rate-limiter.service";

describe("localGcra", () => {
  it("allows the burst, then refuses until the interval passes", () => {
    const store = new Map<string, number>();
    const windowMs = 60_000;
    const limit = 5;
    const interval = windowMs / limit;
    const now = 1_000_000;
    for (let i = 0; i < limit; i++)
      expect(localGcra(store, "k", now, interval, windowMs)[0]).toBe(1);
    const [allowed, remaining, retryAfterMs] = localGcra(
      store,
      "k",
      now,
      interval,
      windowMs,
    );
    expect(allowed).toBe(0);
    expect(remaining).toBe(0);
    expect(retryAfterMs).toBe(interval);
    expect(localGcra(store, "k", now + interval, interval, windowMs)[0]).toBe(
      1,
    );
  });

  it("keeps keys apart and stays bounded", () => {
    const store = new Map<string, number>();
    expect(localGcra(store, "a", 0, 1_000, 1_000)[0]).toBe(1);
    expect(localGcra(store, "b", 0, 1_000, 1_000)[0]).toBe(1);
    expect(localGcra(store, "a", 0, 1_000, 1_000)[0]).toBe(0);
    for (let i = 0; i < 50_010; i++) localGcra(store, `x${i}`, 5_000, 1, 10);
    expect(store.size).toBeLessThanOrEqual(50_000);
  });
});

describe("RateLimiterService.consumeMany", () => {
  it("batches multiple policies/windows into one gcraBatch call", async () => {
    const gcraBatch = jest.fn().mockResolvedValue([1, 9, 0, 500, 10, 0]);
    const fakeRedis = {
      key: (...parts: (string | number)[]) => `tc:test:${parts.join(":")}`,
      cache: {
        defineCommand: jest.fn(),
        gcraBatch,
      },
    };
    const limiter = new RateLimiterService(fakeRedis as never);
    const res = await limiter.consumeMany([
      { name: "global", key: "127.0.0.1" },
      { name: "signIn", key: "127.0.0.1:a@b.com" },
    ]);
    expect(gcraBatch).toHaveBeenCalledTimes(1);
    expect(res).toMatchObject({ allowed: true, remaining: 9, limit: 10 });
  });

  it("falls back to localGcra for fail-closed policies when Redis throws", async () => {
    const gcraBatch = jest.fn().mockRejectedValue(new Error("redis down"));
    const fakeRedis = {
      key: (...parts: (string | number)[]) => `tc:test:${parts.join(":")}`,
      cache: {
        defineCommand: jest.fn(),
        gcraBatch,
      },
    };
    const limiter = new RateLimiterService(fakeRedis as never);
    for (let i = 0; i < 10; i++) {
      const ok = await limiter.consumeMany([
        { name: "global", key: "127.0.0.1" },
        { name: "signIn", key: "127.0.0.1:test@example.com" },
      ]);
      expect(ok.allowed).toBe(true);
    }
    const blocked = await limiter.consumeMany([
      { name: "global", key: "127.0.0.1" },
      { name: "signIn", key: "127.0.0.1:test@example.com" },
    ]);
    expect(blocked.allowed).toBe(false);
    expect(blocked.policy).toBe("signIn");
  });
});
