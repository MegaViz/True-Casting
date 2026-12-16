import sharp from "sharp";
import {
  api,
  closeContext,
  createTestContext,
  prisma,
  signInPhone,
  staffSession,
  type TestContext,
} from "./harness";

let ctx: TestContext;

beforeAll(async () => {
  ctx = await createTestContext();
});
afterAll(closeContext);

/** A custom role as it could exist in production data (the API no longer creates "team" roles). */
const legacyTeamRole = () =>
  prisma.staffRole.create({
    data: {
      name: `Team lead ${Date.now()}-${Math.random()}`,
      sections: ["team", "reports"],
    },
  });

describe("BE-01: staff cannot mint Super Admins", () => {
  test("a role holding the team section does not get team.manage", async () => {
    const role = await legacyTeamRole();
    const lead = await staffSession(ctx.app, "Support", role.id);
    const perms = await api(ctx.app, "GET", "/api/v1/admin/me/permissions", {
      token: lead.token,
    });
    expect(perms.status).toBe(200);
    expect(perms.body.data.permissions).not.toContain("team.manage");
    expect(perms.body.data.sections).not.toContain("team");
  });

  test("Support cannot invite an Admin, change roles or edit their own role", async () => {
    const role = await legacyTeamRole();
    const lead = await staffSession(ctx.app, "Support", role.id);
    const invite = await api(ctx.app, "POST", "/api/v1/admin/team/invites", {
      token: lead.token,
      body: { email: `evil-${Date.now()}@example.test`, role: "Admin" },
    });
    expect(invite.status).toBe(403);
    const editOwn = await api(
      ctx.app,
      "PUT",
      `/api/v1/admin/roles/${role.id}`,
      { token: lead.token, body: { sections: ["dashboard", "payments"] } },
    );
    expect(editOwn.status).toBe(403);
    const other = await staffSession(ctx.app, "Support");
    const promote = await api(
      ctx.app,
      "PATCH",
      `/api/v1/admin/team/${other.memberId}`,
      { token: lead.token, body: { role: "Admin" } },
    );
    expect(promote.status).toBe(403);
    expect(
      (await prisma.staffRole.findUniqueOrThrow({ where: { id: role.id } }))
        .sections,
    ).toEqual(["team", "reports"]);
  });

  test("the service refuses a non-Admin actor even past the route guards", async () => {
    const { StaffInvitesService } = await import(
      "../src/modules/auth/staff-invites/staff-invites.service"
    );
    const service = ctx.app.get(StaffInvitesService);
    const support = await staffSession(ctx.app, "Support");
    const actor = await prisma.member.findUniqueOrThrow({
      where: { id: support.memberId },
    });
    await expect(
      service.invite(
        { id: actor.id, role: actor.role } as never,
        { email: `x-${Date.now()}@example.test`, role: "Admin" },
        {},
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  test("Admins can still manage the team, but not create team roles", async () => {
    const admin = await staffSession(ctx.app, "Admin");
    const invite = await api(ctx.app, "POST", "/api/v1/admin/team/invites", {
      token: admin.token,
      body: { email: `ok-${Date.now()}@example.test`, role: "Admin" },
    });
    expect(invite.status).toBe(201);
    const teamRole = await api(ctx.app, "POST", "/api/v1/admin/roles", {
      token: admin.token,
      body: { name: `Sneaky ${Date.now()}`, sections: ["team"] },
    });
    expect(teamRole.status).toBe(422);
  });
});

describe("BE-02: private documents only through the audited admin route", () => {
  async function kycDocument() {
    const owner = await signInPhone(ctx.app, "TALENT");
    const body = await sharp({
      create: {
        width: 400,
        height: 300,
        channels: 3,
        background: { r: 10, g: 20, b: 30 },
      },
    })
      .jpeg()
      .toBuffer();
    const created = await api(ctx.app, "POST", "/api/v1/media/uploads", {
      token: owner.token,
      body: { kind: "KYC_DOC", mime: "image/jpeg", sizeBytes: body.length },
    });
    expect(created.status).toBe(201);
    const id = created.body.data.mediaId as string;
    const row = await prisma.mediaAsset.findUniqueOrThrow({ where: { id } });
    await ctx.storage.putObject(
      "tc-private",
      row.objectKey,
      body,
      "image/jpeg",
    );
    const completed = await api(
      ctx.app,
      "POST",
      `/api/v1/media/uploads/${id}/complete`,
      { token: owner.token, body: {} },
    );
    expect(completed.status).toBe(200);
    await ctx.drain();
    expect(
      (await prisma.mediaAsset.findUniqueOrThrow({ where: { id } })).status,
    ).toBe("READY");
    return { owner, id };
  }

  test("staff get 404 from the member endpoint; the admin route is permissioned and audited", async () => {
    const { owner, id } = await kycDocument();
    const reports = await prisma.staffRole.create({
      data: { name: `Reports only ${Date.now()}`, sections: ["reports"] },
    });
    const moderator = await staffSession(ctx.app, "Support", reports.id);
    const admin = await staffSession(ctx.app, "Admin");

    for (const token of [moderator.token, admin.token]) {
      const res = await api(ctx.app, "GET", `/api/v1/media/${id}`, { token });
      expect(res.status).toBe(404);
    }
    expect(
      (
        await api(ctx.app, "GET", `/api/v1/media/${id}`, {
          token: owner.token,
        })
      ).status,
    ).toBe(200);

    expect(
      (
        await api(ctx.app, "GET", `/api/v1/admin/media/${id}/view`, {
          token: moderator.token,
        })
      ).status,
    ).toBe(403);
    const viewed = await api(ctx.app, "GET", `/api/v1/admin/media/${id}/view`, {
      token: admin.token,
    });
    expect(viewed.status).toBe(200);
    expect(
      await prisma.auditLog.count({
        where: { action: "documents.view", entityId: id },
      }),
    ).toBe(1);
  });

  test("the audited route refuses media kinds staff never review", async () => {
    const owner = await signInPhone(ctx.app, "TALENT");
    const photo = await prisma.mediaAsset.create({
      data: {
        ownerMemberId: owner.memberId,
        kind: "PROFILE_PHOTO",
        bucket: "PUBLIC_MEDIA",
        objectKey: `public/test-${Date.now()}.jpg`,
        mime: "image/jpeg",
        sizeBytes: 10n,
        status: "READY",
      },
    });
    const admin = await staffSession(ctx.app, "Admin");
    const res = await api(
      ctx.app,
      "GET",
      `/api/v1/admin/media/${photo.id}/view`,
      { token: admin.token },
    );
    expect(res.status).toBe(404);
  });
});
