import { afterEach, describe, expect, it, jest } from "@jest/globals";
import type { PublicMember, SessionPayload } from "@/lib/api/types";

type ChannelHandler = (event: MessageEvent) => void;

function makeUser(overrides: Partial<PublicMember>): PublicMember {
  return {
    id: "user-1",
    username: "user1",
    email: "user@example.com",
    phone: null,
    firstName: "User",
    lastName: "One",
    name: "User One",
    role: "member",
    accountType: "TALENT",
    status: "ACTIVE",
    statusReason: null,
    onboardingStep: "DONE",
    locale: "en",
    isActive: true,
    emailVerified: true,
    phoneVerified: true,
    mfaEnabled: false,
    mfaMethod: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeSession(
  accessToken: string,
  userOverrides: Partial<PublicMember>,
): SessionPayload {
  return {
    accessToken,
    expiresIn: 600,
    user: makeUser(userOverrides),
  };
}

function setupBrowserEnv(pathname = "/home") {
  const storage = new Map<string, string>();
  const channels = new Map<string, Set<{ onmessage: ChannelHandler | null }>>();

  class FakeBroadcastChannel {
    onmessage: ChannelHandler | null = null;
    constructor(readonly name: string) {
      let set = channels.get(name);
      if (!set) {
        set = new Set();
        channels.set(name, set);
      }
      set.add(this);
    }
    postMessage(data: unknown) {
      for (const peer of channels.get(this.name) ?? []) {
        if (peer !== this && peer.onmessage) {
          peer.onmessage({ data } as MessageEvent);
        }
      }
    }
    close() {
      channels.get(this.name)?.delete(this);
    }
  }

  Object.assign(globalThis, {
    window: { location: { pathname, host: "localhost:3000" } },
    localStorage: {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, v),
      removeItem: (k: string) => storage.delete(k),
    },
    BroadcastChannel: FakeBroadcastChannel,
  });

  return { storage, channels, FakeBroadcastChannel };
}

afterEach(() => {
  jest.restoreAllMocks();
  delete (globalThis as Record<string, unknown>).window;
  delete (globalThis as Record<string, unknown>).localStorage;
  delete (globalThis as Record<string, unknown>).BroadcastChannel;
});

describe("bff-api-client session scope isolation", () => {
  it("keeps member and staff tokens, broadcasts, and absent flags isolated", async () => {
    const { storage, FakeBroadcastChannel } = setupBrowserEnv("/home");
    const fetchMock = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        Response.json({ error: { code: "REFRESH_MISSING" } }, { status: 401 }),
      );

    await jest.isolateModulesAsync(async () => {
      const client = await import("@/lib/bff-api-client");
      const memberEvents: string[] = [];
      const staffEvents: string[] = [];
      client.onSessionEnd((r) => memberEvents.push(`end:${r}`), "member");
      client.onRemoteSession(
        (p) => memberEvents.push(`remote:${p.user.id}`),
        "member",
      );
      client.onSessionEnd((r) => staffEvents.push(`end:${r}`), "staff");
      client.onRemoteSession(
        (p) => staffEvents.push(`remote:${p.user.id}`),
        "staff",
      );

      client.setSession(
        makeSession("member-jwt", {
          id: "m1",
          role: "member",
          accountType: "TALENT",
        }),
        "member",
      );
      client.setSession(
        makeSession("staff-jwt", { id: "a1", role: "Admin" }),
        "staff",
      );

      expect(client.getAccessToken("member")).toBe("member-jwt");
      expect(client.getAccessToken("staff")).toBe("staff-jwt");

      // A remote broadcast on member channel must not affect staff.
      const peerMember = new FakeBroadcastChannel("tc-auth:member");
      peerMember.postMessage({
        type: "refreshed",
        payload: makeSession("member-jwt-2", { id: "m2", role: "member" }),
      });
      expect(client.getAccessToken("member")).toBe("member-jwt-2");
      expect(client.getAccessToken("staff")).toBe("staff-jwt");
      expect(memberEvents).toContain("remote:m2");
      expect(staffEvents).toEqual([]);

      // Signing out staff must not clear member.
      client.clearSession({ broadcast: true, scope: "staff" });
      expect(client.getAccessToken("staff")).toBeNull();
      expect(client.getAccessToken("member")).toBe("member-jwt-2");
      expect(storage.get("tc_session_absent_staff")).toBe("1");
      expect(storage.has("tc_session_absent")).toBe(false);

      // Refresh sends the requested X-Session-Scope header.
      fetchMock.mockResolvedValueOnce(
        Response.json({
          success: true,
          data: makeSession("staff-jwt-2", { id: "a1", role: "Admin" }),
        }),
      );
      const refreshed = await client.refreshAccessToken({ scope: "staff" });
      expect(refreshed?.accessToken).toBe("staff-jwt-2");
      const refreshCall = fetchMock.mock.calls.at(-1);
      expect(refreshCall?.[0]).toBe("/api/auth/refresh");
      expect(
        (refreshCall?.[1]?.headers as Record<string, string>)[
          "X-Session-Scope"
        ],
      ).toBe("staff");

      client.clearSession({ scope: "member" });
      client.clearSession({ scope: "staff" });
    });
  });

  describe("non-PII navigation hint & preloaded boot refresh (B_040)", () => {
    it("persists non-PII NavHint per scope on setSession, clears on expiry or clearSession", async () => {
      const { storage } = setupBrowserEnv("/home");
      await jest.isolateModulesAsync(async () => {
        const client = await import("@/lib/bff-api-client");
        const session = makeSession("member-jwt", {
          id: "user-secret-id",
          email: "secret@company.in",
          firstName: "Asha",
          lastName: "Rao",
          accountType: "COMPANY",
          role: "member",
          onboardingStep: "DONE",
          status: "ACTIVE",
        });
        client.setSession(session, "member");

        const raw = storage.get("tc_nav_hint");
        expect(raw).toBeTruthy();
        expect(raw).not.toContain("user-secret-id");
        expect(raw).not.toContain("secret@company.in");
        expect(raw).not.toContain("Asha");
        expect(raw).not.toContain("member-jwt");

        expect(client.readNavHint("member")).toMatchObject({
          accountType: "COMPANY",
          role: "member",
          onboardingStep: "DONE",
          status: "ACTIVE",
        });
        expect(client.readNavHint("staff")).toBeNull();

        client.clearSession({ scope: "member" });
        expect(client.readNavHint("member")).toBeNull();
      });
    });

    it("adopts window.__tcBootRefresh once when taking boot refresh", async () => {
      setupBrowserEnv("/home");
      const expected = makeSession("boot-jwt", { accountType: "TALENT" });
      const win = globalThis.window as Window & {
        __tcBootRefresh?: {
          scope: string;
          promise: Promise<{
            ok: boolean;
            status: number;
            body: { data: typeof expected };
          }>;
        };
      };
      win.__tcBootRefresh = {
        scope: "member",
        promise: Promise.resolve({
          ok: true,
          status: 200,
          body: { data: expected },
        }),
      };

      await jest.isolateModulesAsync(async () => {
        const reloaded = await import("@/lib/bff-api-client");
        const result = await reloaded.takeBootRefresh("member");
        expect(result?.accessToken).toBe("boot-jwt");
        expect(win.__tcBootRefresh).toBeUndefined();
        reloaded.clearSession({ scope: "member" });
      });
    });
  });
});
