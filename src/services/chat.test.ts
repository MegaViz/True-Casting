import type { InfiniteData } from "@tanstack/react-query";
import type { ChatMessage, ChatThread, Page } from "@/lib/api/types";
import {
  patchThreadsOnMessage,
  patchThreadsOnThreadUpdate,
  patchThreadsOnUnread,
} from "@/services/chat";

function makeThread(
  id: string,
  overrides: Partial<ChatThread> = {},
): ChatThread {
  return {
    id,
    listing: null,
    company: {
      id: "c1",
      handle: "acme",
      name: "Acme",
      verified: true,
      categoryCode: null,
      cityId: null,
      logoUrl: null,
    },
    talent: { id: "t1", displayName: "Asha" },
    role: "COMPANY",
    status: "OPEN",
    canSend: true,
    contactsRevealed: false,
    unlockedAt: null,
    lastMessageAt: "2026-12-01T00:00:00.000Z",
    lastMessagePreview: "old",
    unread: 0,
    peerReceipt: null,
    ...overrides,
  };
}

function makeMessage(
  threadId: string,
  overrides: Partial<ChatMessage> = {},
): ChatMessage {
  return {
    id: "10",
    threadId,
    senderMemberId: "peer-1",
    kind: "TEXT",
    text: "Hello there!",
    masked: false,
    removed: false,
    meta: null,
    clientMsgId: null,
    createdAt: "2026-12-05T10:00:00.000Z",
    ...overrides,
  };
}

describe("chat thread cache patching", () => {
  it("patches the matching thread, increments unread for peer messages, and moves it to the top", () => {
    const data: InfiniteData<Page<ChatThread>, string | undefined> = {
      pages: [
        { items: [makeThread("t-1")], nextCursor: "t-1" },
        { items: [makeThread("t-2", { unread: 2 })], nextCursor: null },
      ],
      pageParams: [undefined, "t-1"],
    };

    const res = patchThreadsOnMessage(data, makeMessage("t-2"), "me-1");
    expect(res.found).toBe(true);
    expect(res.data?.pages[0]?.items.map((t) => t.id)).toEqual(["t-2", "t-1"]);
    expect(res.data?.pages[1]?.items).toEqual([]);
    expect(res.data?.pages[0]?.items[0]).toMatchObject({
      id: "t-2",
      lastMessageAt: "2026-12-05T10:00:00.000Z",
      lastMessagePreview: "Hello there!",
      unread: 3,
    });
  });

  it("does not increment unread for messages sent by the current user", () => {
    const data: InfiniteData<Page<ChatThread>, string | undefined> = {
      pages: [{ items: [makeThread("t-1", { unread: 1 })], nextCursor: null }],
      pageParams: [undefined],
    };

    const res = patchThreadsOnMessage(
      data,
      makeMessage("t-1", { senderMemberId: "me-1", encrypted: true, text: "" }),
      "me-1",
    );
    expect(res.found).toBe(true);
    expect(res.data?.pages[0]?.items[0]).toMatchObject({
      lastMessagePreview: "Encrypted message",
      unread: 1,
    });
  });

  it("returns found=false when the thread is not in cache", () => {
    const data: InfiniteData<Page<ChatThread>, string | undefined> = {
      pages: [{ items: [makeThread("t-1")], nextCursor: null }],
      pageParams: [undefined],
    };
    const res = patchThreadsOnMessage(data, makeMessage("t-missing"), "me-1");
    expect(res.found).toBe(false);
    expect(res.data).toBe(data);
  });

  it("patches preview and unread on thread.updated and unread.count", () => {
    const data: InfiniteData<Page<ChatThread>, string | undefined> = {
      pages: [
        {
          items: [makeThread("t-1"), makeThread("t-2", { unread: 0 })],
          nextCursor: null,
        },
      ],
      pageParams: [undefined],
    };

    const updated = patchThreadsOnThreadUpdate(
      data,
      {
        threadId: "t-2",
        lastMessageAt: "2026-12-05T11:00:00.000Z",
        preview: "New reply",
      },
      true,
    );
    expect(updated.found).toBe(true);
    expect(updated.data?.pages[0]?.items.map((t) => t.id)).toEqual([
      "t-2",
      "t-1",
    ]);
    expect(updated.data?.pages[0]?.items[0]?.unread).toBe(1);

    const cleared = patchThreadsOnUnread(updated.data, "t-2", 0);
    expect(cleared.found).toBe(true);
    expect(cleared.data?.pages[0]?.items[0]?.unread).toBe(0);
  });
});
