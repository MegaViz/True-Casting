import type { ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { signAccessToken } from "../../shared/utils/auth-token.util";
import type { CacheService } from "../cache/cache.service";
import type { PrismaService } from "../prisma/prisma.service";
import { CHANNELS, type RedisService } from "../redis/redis.service";
import { SessionService } from "./session.service";

const member = {
  id: "member",
  role: "member",
  accountType: "TALENT",
  status: "ACTIVE",
  sessionVersion: 2,
  authVersion: 1,
} as const;

function fixture() {
  const cached = new Map<string, string>();
  const commands: (() => unknown)[] = [];
  const pipeline = {
    set: jest.fn((key: string, value: string) =>
      commands.push(() => cached.set(key, value)),
    ),
    del: jest.fn((key: string) => commands.push(() => cached.delete(key))),
    exec: jest.fn(async () => commands.splice(0).map((command) => command())),
  };
  const cache = {
    get: jest.fn(async (key: string) => {
      const value = cached.get(key);
      return value ? JSON.parse(value) : undefined;
    }),
  };
  const client = {
    multi: jest.fn(() => pipeline),
    eval: jest.fn(
      async (
        script: string,
        _count: number,
        tomb: string,
        key: string,
        value: string,
      ) => {
        expect(script).toContain(
          "redis.call('EXISTS', KEYS[1]) == 1 then return 0",
        );
        if (cached.has(tomb) || cached.has(key)) return 0;
        cached.set(key, value);
        return 1;
      },
    ),
  };
  const redis = {
    cache: client,
    publish: jest.fn().mockResolvedValue(1),
    key: (key: string) => key,
  };
  const db = {
    member: { findUnique: jest.fn().mockResolvedValue(member) },
    refreshToken: {
      findFirst: jest.fn().mockResolvedValue({
        expiresAt: new Date(Date.now() + 60_000),
        clientKind: "WEB",
      }),
      findMany: jest
        .fn()
        .mockResolvedValue([{ family: "keep" }, { family: "end" }]),
    },
  };
  const sessions = new SessionService(
    db as unknown as PrismaService,
    cache as unknown as CacheService,
    redis as unknown as RedisService,
  );
  return { sessions, db, redis, pipeline, cached };
}

test("a version bump invalidates an old access token after the snapshot is evicted", async () => {
  const { sessions, db } = fixture();
  db.member.findUnique.mockResolvedValueOnce({ ...member, sessionVersion: 1 });
  const token = signAccessToken({
    ...member,
    sessionVersion: 1,
    sessionFamilyId: "family",
  });
  expect(await sessions.load("family", member.id)).toMatchObject({
    sessionVersion: 1,
  });
  await sessions.revokeFamily(member.id, "family");
  class Route {}
  const context = {
    getType: () => "http",
    getHandler: () => Route,
    getClass: () => Route,
    switchToHttp: () => ({
      getRequest: () => ({ headers: { authorization: `Bearer ${token}` } }),
    }),
  } as unknown as ExecutionContext;
  await expect(
    new JwtAuthGuard(new Reflector(), sessions).canActivate(context),
  ).rejects.toMatchObject({ code: "SESSION_INVALID" });
});

test("the tombstone blocks a snapshot whose database read started before revocation", async () => {
  const { sessions, db, pipeline, redis, cached } = fixture();
  let finishRead!: (value: typeof member) => void;
  const pending = new Promise<typeof member>((resolve) => {
    finishRead = resolve;
  });
  db.member.findUnique.mockReturnValueOnce(pending);
  const load = sessions.load("family", member.id);
  await Promise.resolve();
  expect(db.member.findUnique).toHaveBeenCalled();
  await sessions.revokeFamily(member.id, "family");
  finishRead(member);
  await load;
  expect(pipeline.set).toHaveBeenCalledWith("sess:tomb:family", "1", "EX", 60);
  expect(redis.cache.eval).toHaveBeenCalledWith(
    expect.any(String),
    2,
    "sess:tomb:family",
    "sess:v3:family",
    expect.any(String),
    60,
  );
  expect(cached.has("sess:v3:family")).toBe(false);
});

test("revokeOthers preserves the caller and disconnects only other families", async () => {
  const { sessions, redis, pipeline } = fixture();
  await sessions.revokeOthers(member.id, "keep");
  expect(pipeline.del.mock.calls).toEqual([["sess:v3:end"]]);
  expect(redis.publish.mock.calls).toEqual([
    [CHANNELS.sessionRevoked, { memberId: member.id, sid: "end" }],
  ]);
});
