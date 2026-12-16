import type { MediaAsset } from "@prisma/client";
import type { AuthUser } from "../../common/auth/auth-user";
import type { OutboxWriter } from "../../core/events/outbox.writer";
import type { PrismaService } from "../../core/prisma/prisma.service";
import type { StorageService } from "../../core/storage/storage.service";
import { MediaService } from "./media.service";

const asset = (over: Partial<MediaAsset>): MediaAsset =>
  ({
    id: "m1",
    ownerMemberId: "owner",
    bucket: "PRIVATE_DOCS",
    status: "READY",
    objectKey: "k",
    variants: {},
    deletedAt: null,
    ...over,
  }) as MediaAsset;

function service(row: MediaAsset) {
  const db = {
    mediaAsset: {
      findFirst: jest.fn().mockResolvedValue(row),
      findMany: jest.fn().mockResolvedValue([row]),
    },
  } as unknown as PrismaService;
  const storage = {
    presignGet: jest.fn().mockResolvedValue("https://signed.test/x"),
    publicUrl: jest.fn(),
  } as unknown as StorageService;
  return new MediaService(db, storage, {} as OutboxWriter);
}

const user = (id: string, role: AuthUser["role"]) =>
  ({ id, role, permissions: [] }) as unknown as AuthUser;

describe("MediaService.get", () => {
  test("staff cannot read another member's private document", async () => {
    await expect(
      service(asset({})).get(user("staff", "Support"), "m1"),
    ).rejects.toMatchObject({ code: "MEDIA_NOT_FOUND" });
    await expect(
      service(asset({})).get(user("admin", "Admin"), "m1"),
    ).rejects.toMatchObject({ code: "MEDIA_NOT_FOUND" });
  });

  test("the owner reads their own private document", async () => {
    await expect(
      service(asset({})).get(user("owner", "member"), "m1"),
    ).resolves.toMatchObject({ id: "m1" });
  });

  test("ready public-bucket media is visible to anyone", async () => {
    await expect(
      service(asset({ bucket: "PUBLIC_MEDIA" })).get(
        user("other", "member"),
        "m1",
      ),
    ).resolves.toMatchObject({ id: "m1" });
  });
});
