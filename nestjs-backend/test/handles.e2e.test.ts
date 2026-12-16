/** Public handles: availability, changes, redirects and public profile visibility. */
import { makeCompany, makeListing, makeTalent } from "./fixtures";
import {
  api,
  closeContext,
  createTestContext,
  prisma,
  staffSession,
  type TestContext,
} from "./harness";

let ctx: TestContext;

beforeAll(async () => {
  ctx = await createTestContext();
});
afterAll(closeContext);

const unique = () =>
  `h${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;

const setHandle = (token: string, handle: string, kind = "talent") =>
  api(
    ctx.app,
    "PUT",
    kind === "talent"
      ? "/api/v1/talent/me/handle"
      : "/api/v1/company/me/handle",
    { token, body: { handle } },
  );

const profile = (handle: string) =>
  api(ctx.app, "GET", `/api/v1/public/profiles/${encodeURIComponent(handle)}`);

describe("profile handles", () => {
  test("every new profile gets a current handle in the shared namespace", async () => {
    const talent = await makeTalent(ctx.app);
    const company = await makeCompany(ctx.app);
    const t = await prisma.talentProfile.findUniqueOrThrow({
      where: { id: talent.talentId },
    });
    const c = await prisma.companyProfile.findUniqueOrThrow({
      where: { id: company.companyId },
    });
    expect(t.handle).toMatch(/^[a-z0-9._]{3,30}$/);
    expect(c.handle).not.toBe(t.handle);
    expect(
      await prisma.profileHandle.findUniqueOrThrow({
        where: { handle: t.handle },
      }),
    ).toMatchObject({ talentId: t.id, isCurrent: true });
    const me = await api(ctx.app, "GET", "/api/v1/talent/me", {
      token: talent.token,
    });
    expect(me.body.data).toMatchObject({
      handle: t.handle,
      nextHandleChangeAt: null,
    });
  });

  test("availability explains why a handle cannot be used", async () => {
    const talent = await makeTalent(ctx.app);
    const taken = (
      await prisma.talentProfile.findUniqueOrThrow({
        where: { id: talent.talentId },
      })
    ).handle;
    const check = (handle: string) =>
      api(ctx.app, "GET", "/api/v1/public/handles/check", {
        query: { handle },
      });

    expect((await check(`@${unique()}`)).body.data.available).toBe(true);
    expect((await check("ab")).body.data).toMatchObject({
      available: false,
      reason: "HANDLE_INVALID",
    });
    expect((await check("settings")).body.data.reason).toBe("HANDLE_RESERVED");
    const takenCheck = (await check(taken.toUpperCase())).body.data;
    expect(takenCheck).toMatchObject({
      available: false,
      reason: "HANDLE_TAKEN",
    });
    expect(takenCheck.suggestions.length).toBeGreaterThan(0);
    expect(takenCheck.suggestions).not.toContain(taken);

    const suggest = await api(
      ctx.app,
      "GET",
      "/api/v1/public/handles/suggestions",
      {
        query: { name: "Priya Sharma" },
      },
    );
    expect(suggest.body.data.suggestions[0]).toMatch(/^priya_sharma\d*$/);
  });

  test("a change is free once, then limited to every 30 days; old handles redirect", async () => {
    const talent = await makeTalent(ctx.app);
    const first = (
      await prisma.talentProfile.findUniqueOrThrow({
        where: { id: talent.talentId },
      })
    ).handle;
    const next = unique();

    const changed = await setHandle(talent.token, `@${next.toUpperCase()}`);
    expect(changed.status).toBe(200);
    expect(changed.body.data.handle).toBe(next);
    expect(changed.body.data.nextHandleChangeAt).toBeTruthy();

    const again = await setHandle(talent.token, unique());
    expect(again.status).toBe(409);
    expect(again.body.error?.code).toBe("HANDLE_CHANGE_TOO_SOON");
    expect(again.body.error?.details?.nextChangeAt).toBeTruthy();

    // Setting the same handle again is a no-op, not a change.
    expect((await setHandle(talent.token, next)).status).toBe(200);

    expect((await profile(first)).body.data).toEqual({
      status: "moved",
      type: "talent",
      handle: next,
    });
    expect((await profile(next.toUpperCase())).body.data).toMatchObject({
      status: "live",
      handle: next,
    });

    // The retired handle stays reserved for everyone else.
    const other = await makeTalent(ctx.app);
    const stolen = await setHandle(other.token, first);
    expect(stolen.status).toBe(409);
    expect(stolen.body.error?.code).toBe("HANDLE_TAKEN");
  });

  test("an owner can take back a retired handle after the wait", async () => {
    const talent = await makeTalent(ctx.app);
    const first = (
      await prisma.talentProfile.findUniqueOrThrow({
        where: { id: talent.talentId },
      })
    ).handle;
    expect((await setHandle(talent.token, unique())).status).toBe(200);
    await prisma.talentProfile.update({
      where: { id: talent.talentId },
      data: { handleChangedAt: new Date(Date.now() - 31 * 86_400_000) },
    });
    const back = await setHandle(talent.token, first);
    expect(back.status).toBe(200);
    expect((await profile(first)).body.data.status).toBe("live");
    expect(
      await prisma.profileHandle.count({
        where: { talentId: talent.talentId, isCurrent: true },
      }),
    ).toBe(1);
  });

  test("bad handles are rejected with specific codes", async () => {
    const talent = await makeTalent(ctx.app);
    expect((await setHandle(talent.token, "a..b")).body.error?.code).toBe(
      "HANDLE_INVALID",
    );
    expect(
      (await setHandle(talent.token, "truecasting_help")).body.error?.code,
    ).toBe("HANDLE_RESERVED");
  });

  test("public talent pages hide minors, hidden profiles and private fields", async () => {
    const adult = await makeTalent(ctx.app, { bio: "Stage actor" });
    const minor = await makeTalent(ctx.app, {
      dob: new Date(Date.UTC(new Date().getUTCFullYear() - 12, 0, 1)),
      isMinor: true,
    });
    const hidden = await makeTalent(ctx.app, { visibility: "HIDDEN_BY_USER" });
    const handleOf = async (id: string) =>
      (await prisma.talentProfile.findUniqueOrThrow({ where: { id } })).handle;

    const page = await profile(await handleOf(adult.talentId));
    expect(page.status).toBe(200);
    expect(page.body.data.talent).toMatchObject({ bio: "Stage actor" });
    for (const key of [
      "social",
      "links",
      "dob",
      "gender",
      "age",
      "minRatePaise",
      "dayRatePaise",
      "creator",
      "casting",
    ])
      expect(page.body.data.talent).not.toHaveProperty(key);

    const minorPage = await profile(await handleOf(minor.talentId));
    const hiddenPage = await profile(await handleOf(hidden.talentId));
    const unknown = await profile(unique());
    for (const res of [minorPage, hiddenPage, unknown]) {
      expect(res.status).toBe(404);
      expect(res.body.error?.code).toBe("PROFILE_NOT_FOUND");
    }
  });

  test("deleted accounts answer 410 and keep their handle reserved", async () => {
    const talent = await makeTalent(ctx.app);
    const handle = (
      await prisma.talentProfile.findUniqueOrThrow({
        where: { id: talent.talentId },
      })
    ).handle;
    await prisma.member.update({
      where: { id: talent.memberId },
      data: { status: "DELETED" },
    });
    const res = await profile(handle);
    expect(res.status).toBe(410);
    expect(res.body.error?.code).toBe("PROFILE_GONE");
    const check = await api(ctx.app, "GET", "/api/v1/public/handles/check", {
      query: { handle },
    });
    expect(check.body.data.reason).toBe("HANDLE_TAKEN");
  });

  test("company pages list live listings; listing shares link the company handle", async () => {
    const company = await makeCompany(ctx.app);
    const handle = unique();
    const renamed = await setHandle(company.token, handle, "company");
    expect(renamed.status).toBe(200);
    expect(renamed.body.data.handle).toBe(handle);
    const listingId = await makeListing(company.companyId);
    await makeListing(company.companyId, {
      status: "DRAFT",
      slug: `d-${unique()}`,
    });

    const page = await profile(handle);
    expect(page.body.data.type).toBe("company");
    expect(page.body.data.company.listings).toHaveLength(1);
    expect(page.body.data.company).not.toHaveProperty("gstin");
    expect(page.body.data.company).not.toHaveProperty("workEmail");

    const listing = await prisma.listing.findUniqueOrThrow({
      where: { id: listingId },
    });
    const share = await api(
      ctx.app,
      "GET",
      `/api/v1/public/listings/${listing.slug}`,
    );
    expect(share.body.data.company.handle).toBe(handle);
  });

  test("the sitemap index lists public profiles only", async () => {
    const adult = await makeTalent(ctx.app);
    const minor = await makeTalent(ctx.app, { isMinor: true });
    const handles = async (id: string) =>
      (await prisma.talentProfile.findUniqueOrThrow({ where: { id } })).handle;
    const seen: string[] = [];
    let after: string | undefined;
    do {
      const res = await api(ctx.app, "GET", "/api/v1/public/profiles/index", {
        query: { type: "talent", limit: "500", ...(after ? { after } : {}) },
      });
      seen.push(
        ...res.body.data.items.map((i: { handle: string }) => i.handle),
      );
      after = res.body.data.nextCursor ?? undefined;
    } while (after);
    expect(seen).toContain(await handles(adult.talentId));
    expect(seen).not.toContain(await handles(minor.talentId));
  });

  test("staff can rename a handle without the limit; the rename is audited", async () => {
    const talent = await makeTalent(ctx.app);
    expect((await setHandle(talent.token, unique())).status).toBe(200);
    const staff = await staffSession(ctx.app);
    const handle = unique();
    const res = await api(
      ctx.app,
      "PUT",
      `/api/v1/admin/users/${talent.memberId}/handle`,
      {
        token: staff.token,
        body: { handle },
      },
    );
    expect(res.status).toBe(200);
    expect(res.body.data.handle).toBe(handle);
    expect(res.body.data.history.length).toBe(3);
    expect(
      await prisma.auditLog.count({
        where: { action: "profile.handle_rename", entityId: talent.talentId },
      }),
    ).toBe(1);
  });
});
