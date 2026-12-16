/** Match, applicant and talent filters, company search, live editing, views, dashboard. */
import { PlatformProcessor } from "../src/modules/platform/platform.processor";
import {
  applyTo,
  type Company,
  makeCompany,
  makeListing,
  makeTalent,
  type Talent,
  unlockChat,
} from "./fixtures";
import {
  api,
  closeContext,
  createTestContext,
  prisma,
  staffSession,
  type TestContext,
} from "./harness";

let ctx: TestContext;
let cities: number[];

beforeAll(async () => {
  ctx = await createTestContext();
  cities = (
    await prisma.city.findMany({ orderBy: { id: "asc" }, take: 2 })
  ).map((c) => c.id);
});
afterAll(closeContext);

const get = (token: string, url: string, query?: Record<string, string>) =>
  api(ctx.app, "GET", `/api/v1${url}`, { token, query });
const post = (token: string, url: string, body: unknown = {}) =>
  api(ctx.app, "POST", `/api/v1${url}`, { token, body });
const ids = (response: { body: { data?: any } }) =>
  (response.body.data?.items ?? []).map((i: any) => i.talent?.id ?? i.id);

describe("match", () => {
  it("appears on feed, applicants, search and profile, never for minors", async () => {
    const owner = await makeCompany(ctx.app);
    const listingId = await makeListing(owner.companyId, {
      categoryCodes: ["DANCER"],
      isRemote: true,
    });
    const t = await makeTalent(ctx.app, { categoryCodes: ["DANCER"] });
    const minor = await makeTalent(ctx.app, {
      categoryCodes: ["DANCER"],
      isMinor: true,
    });
    await applyTo(listingId, owner.companyId, t.talentId);
    await applyTo(listingId, owner.companyId, minor.talentId);
    const feed = await get(t.token, "/feed/collabs");
    expect(
      feed.body.data.items.find((i: any) => i.id === listingId).matchPercent,
    ).toBe(100);
    const applicants = await get(
      owner.token,
      `/listings/${listingId}/applicants`,
    );
    const byId = new Map<string, any>(
      applicants.body.data.items.map((i: any) => [i.talent.id, i]),
    );
    expect(byId.get(t.talentId).matchPercent).toBe(100);
    expect(byId.get(minor.talentId).matchPercent).toBeNull();
    const search = await get(owner.token, "/talent-search", {
      categories: "DANCER",
    });
    expect(
      search.body.data.items.find((i: any) => i.id === t.talentId).matchPercent,
    ).toBe(100);
    expect(
      (await get(owner.token, `/talent/${t.talentId}`, { listingId })).body.data
        .matchPercent,
    ).toBe(100);
    const other = await makeCompany(ctx.app);
    expect(
      (await get(other.token, `/talent/${t.talentId}`, { listingId })).body
        .error?.code,
    ).toBe("LISTING_NOT_FOUND");
    expect(
      (await get(other.token, "/talent-search", { listingId })).body.error
        ?.code,
    ).toBe("LISTING_NOT_FOUND");
    expect(
      (await get(other.token, `/talent/${t.talentId}`)).body.data.matchPercent,
    ).toBeNull();
  });
});

describe("applicant filters", () => {
  let owner: Company;
  let listingId: string;
  let young: Talent;
  let star: Talent;

  beforeAll(async () => {
    owner = await makeCompany(ctx.app);
    listingId = await makeListing(owner.companyId);
    young = await makeTalent(ctx.app, {
      dob: new Date(`${new Date().getUTCFullYear() - 21}-01-01`),
      cityId: cities[0],
      languageCodes: ["te"],
      followersTotal: 12_000n,
      minRatePaise: 800_000n,
      gender: "FEMALE",
    });
    star = await makeTalent(ctx.app, {
      dob: new Date(`${new Date().getUTCFullYear() - 40}-01-01`),
      cityId: cities[1],
      languageCodes: ["hi"],
      followersTotal: 900_000n,
      dayRatePaise: 5_000_000n,
      gender: "MALE",
      kycStatus: "NOT_SUBMITTED",
      primaryPlatform: "YOUTUBE",
    });
    await prisma.socialAccount.createMany({
      data: [
        {
          talentId: star.talentId,
          platform: "INSTAGRAM",
          handle: "a",
          followers: 800_000n,
          engagementRate: 1.5,
        },
        {
          talentId: star.talentId,
          platform: "YOUTUBE",
          handle: "b",
          followers: 100_000n,
          engagementRate: 6.5,
        },
      ],
    });
    await applyTo(listingId, owner.companyId, young.talentId);
    const starApplication = await applyTo(
      listingId,
      owner.companyId,
      star.talentId,
      { status: "SHORTLISTED" },
    );
    await prisma.negotiation.create({
      data: { applicationId: starApplication, requestedPaise: 1_800_000n },
    });
  });

  const list = (query: Record<string, string>) =>
    get(owner.token, `/listings/${listingId}/applicants`, query);

  it.each<[Record<string, string> | (() => Record<string, string>), string]>([
    [{ verified: "true" }, "young"],
    [() => ({ city: String(cities[1]) }), "star"],
    [{ languages: "te" }, "young"],
    [{ followersMin: "100000" }, "star"],
    [{ followersMax: "50000" }, "young"],
    [{ ageMin: "35" }, "star"],
    [{ ageMin: "18", ageMax: "24" }, "young"],
    [{ gender: "MALE" }, "star"],
    [{ rateMin: "2500000" }, "star"],
    [{ rateMax: "1000000" }, "young"],
    [{ languages: "te", gender: "FEMALE", verified: "true" }, "young"],
  ])("%j", async (query, who) => {
    const response = await list(typeof query === "function" ? query() : query);
    expect(ids(response)).toEqual([
      who === "star" ? star.talentId : young.talentId,
    ]);
    // Counts ignore filters.
    expect(response.body.data.counts).toMatchObject({
      APPLIED: 1,
      SHORTLISTED: 1,
    });
  });

  it("combines filters with the cursor and returns the new card fields", async () => {
    const first = await list({ limit: "1", ageMin: "18" });
    const second = await list({
      limit: "1",
      ageMin: "18",
      cursor: first.body.data.nextCursor,
    });
    expect(new Set([...ids(first), ...ids(second)])).toEqual(
      new Set([young.talentId, star.talentId]),
    );
    const card = (await list({ gender: "MALE" })).body.data.items[0];
    expect(card).toMatchObject({
      pendingNegotiationPaise: 1_800_000,
      talent: { engagementRate: 6.5, cityId: cities[1] },
    });
  });

  it("counts an application as reviewed once the company opened it", async () => {
    expect((await list({})).body.data.reviewed).toBe(0);
    const id = (await list({ gender: "MALE" })).body.data.items[0].id;
    const before = await prisma.application.findUniqueOrThrow({
      where: { id },
    });
    await get(owner.token, `/applications/${id}`);
    await get(owner.token, `/applications/${id}`);
    const after = await prisma.application.findUniqueOrThrow({ where: { id } });
    expect(after.updatedAt).toEqual(before.updatedAt);
    expect((await list({})).body.data.reviewed).toBe(1);
  });
});

describe("my posts", () => {
  it("filters by type and counts applicants the company has not opened", async () => {
    const owner = await makeCompany(ctx.app);
    const collab = await makeListing(owner.companyId);
    const casting = await makeListing(owner.companyId, {
      type: "CASTING",
      title: "Web series",
    });
    const a = await makeTalent(ctx.app);
    const b = await makeTalent(ctx.app);
    const c = await makeTalent(ctx.app);
    await applyTo(collab, owner.companyId, a.talentId);
    await applyTo(collab, owner.companyId, b.talentId, {
      reviewedAt: new Date(),
    });
    await applyTo(collab, owner.companyId, c.talentId, {
      status: "SHORTLISTED",
    });

    const castings = await get(owner.token, "/listings/mine", {
      type: "CASTING",
    });
    expect(ids(castings)).toEqual([casting]);
    expect(castings.body.data.items[0].newApplicantsCount).toBe(0);

    const collabs = await get(owner.token, "/listings/mine", {
      type: "COLLAB",
      status: "LIVE",
    });
    expect(collabs.body.data.items).toEqual([
      expect.objectContaining({
        id: collab,
        applicationsCount: 3,
        newApplicantsCount: 1,
      }),
    ]);
    expect(
      (await get(owner.token, "/listings/mine", { type: "OTHER" })).status,
    ).toBe(422);
  });
});

describe("talent search", () => {
  it("filters and searches by skill, category label and city", async () => {
    const owner = await makeCompany(ctx.app);
    const t = await makeTalent(ctx.app, {
      displayName: "Zzqx Person",
      categoryCodes: ["MAKEUP"],
      cityId: cities[1],
      dob: new Date("1980-01-01"),
    });
    await prisma.talentCastingDetails.create({
      data: {
        talentId: t.talentId,
        screenAgeMin: 20,
        screenAgeMax: 30,
        skills: ["Horse riding", "Willing to travel"],
      },
    });
    await prisma.talentCreatorDetails.create({
      data: {
        talentId: t.talentId,
        nicheCodes: ["BEAUTY"],
        rateCard: [{ deliverable: "IG_REEL", pricePaise: 1_800_000 }],
      },
    });
    await prisma.socialAccount.create({
      data: {
        talentId: t.talentId,
        platform: "INSTAGRAM",
        handle: "x",
        followers: 10n,
        engagementRate: 5,
        verified: true,
      },
    });
    const found = async (query: Record<string, string>) =>
      ids(await get(owner.token, "/talent-search", query)).includes(t.talentId);
    expect(await found({ q: "horse rid" })).toBe(true);
    expect(await found({ q: "makeup" })).toBe(true);
    const city = await prisma.city.findUniqueOrThrow({
      where: { id: cities[1] },
    });
    expect(await found({ q: (city.labels as { en: string }).en })).toBe(true);
    expect(await found({ q: "100%_x" })).toBe(false);
    const only = { categories: "MAKEUP" };
    expect(await found({ ...only, engagementMin: "4" })).toBe(true);
    expect(await found({ ...only, engagementMin: "6" })).toBe(false);
    expect(await found({ ...only, willingToTravel: "true" })).toBe(true);
    expect(await found({ ...only, verifiedStats: "true" })).toBe(true);
    // Screen age, not real age.
    expect(
      await found({ ...only, screenAgeMin: "18", screenAgeMax: "24" }),
    ).toBe(true);
    expect(await found({ ...only, screenAgeMin: "31" })).toBe(false);
    const list = await post(owner.token, "/shortlists", { name: "A" });
    await api(
      ctx.app,
      "PUT",
      `/api/v1/shortlists/${list.body.data.id}/items/${t.talentId}`,
      { token: owner.token, body: {} },
    );
    const row = (await get(owner.token, "/talent-search", only)).body.data
      .items[0];
    expect(row).toMatchObject({
      engagementRate: 5,
      nicheCodes: ["BEAUTY"],
      reelRatePaise: 1_800_000,
      shortlistIds: [list.body.data.id],
    });
    const lists = await get(owner.token, "/shortlists");
    expect(lists.body.data.items[0].preview[0]).toMatchObject({
      talentId: t.talentId,
    });
    const other = await makeCompany(ctx.app);
    const foreign = (await get(other.token, "/talent-search", only)).body.data
      .items[0];
    expect(foreign.shortlistIds).toEqual([]);
  });

  it("never shows minors to unverified companies, whatever the filter", async () => {
    const unverified = await makeCompany(ctx.app, { verified: false });
    const minor = await makeTalent(ctx.app, {
      isMinor: true,
      categoryCodes: ["VOICE"],
      displayName: "Minor Voice",
    });
    for (const query of [{}, { q: "voice" }, { categories: "VOICE" }])
      expect(
        ids(
          await get(
            unverified.token,
            "/talent-search",
            query as Record<string, string>,
          ),
        ),
      ).not.toContain(minor.talentId);
  });
});

describe("company search", () => {
  it("returns only the company's own posts and applications", async () => {
    const [mine, other] = await Promise.all([
      makeCompany(ctx.app),
      makeCompany(ctx.app),
    ]);
    const t = await makeTalent(ctx.app, { displayName: "Searchable Sana" });
    const a = await makeListing(mine.companyId, { title: "Sana skincare" });
    const b = await makeListing(other.companyId, { title: "Sana secret" });
    await applyTo(a, mine.companyId, t.talentId);
    await applyTo(b, other.companyId, t.talentId);
    const found = (await get(mine.token, "/company/search", { q: "sana" })).body
      .data;
    expect(found.talent.map((x: any) => x.id)).toContain(t.talentId);
    expect(found.listings.map((x: any) => x.id)).toEqual([a]);
    expect(found.applications).toHaveLength(1);
    expect(JSON.stringify(found)).not.toContain("secret");
    expect((await get(t.token, "/company/search", { q: "sana" })).status).toBe(
      403,
    );
  });
});

describe("editing a live post", () => {
  async function liveCasting(owner: Company) {
    const listingId = await makeListing(owner.companyId, {
      type: "CASTING",
      title: "Web series casting",
      description: "Casting for a Telugu web series in Hyderabad.",
      platforms: [],
      projectType: "WEB_SERIES",
      applyBy: new Date(Date.now() + 5 * 86_400_000),
      sceneDisclosureConfirmed: true,
    });
    const role = await prisma.listingRole.create({
      data: { listingId, title: "Lead", ageMin: 20, ageMax: 30 },
    });
    return { listingId, roleId: role.id };
  }
  const roleBody = (id: string | undefined, extra = {}) => ({
    ...(id ? { id } : {}),
    title: "Lead actor",
    ageMin: 20,
    ageMax: 32,
    ...extra,
  });

  it("keeps applications, threads and slug through revise, edit, submit and approve", async () => {
    const admin = await staffSession(ctx.app, "Admin");
    const owner = await makeCompany(ctx.app, { credits: 5 });
    const t = await makeTalent(ctx.app);
    const { listingId, roleId } = await liveCasting(owner);
    const before = await prisma.listing.findUniqueOrThrow({
      where: { id: listingId },
    });
    await applyTo(listingId, owner.companyId, t.talentId, { roleId });
    const revised = await post(owner.token, `/listings/${listingId}/revise`);
    expect(revised.body.data).toMatchObject({
      status: "DRAFT",
      previouslyPublished: true,
    });
    expect(
      (await post(owner.token, `/listings/${listingId}/revise`)).body.error
        ?.code,
    ).toBe("INVALID_TRANSITION");
    // Hidden meanwhile, but the talent who applied still sees it.
    const stranger = await makeTalent(ctx.app);
    expect((await get(stranger.token, `/listings/${listingId}`)).status).toBe(
      404,
    );
    expect((await get(t.token, `/listings/${listingId}`)).status).toBe(200);
    expect(
      (await api(ctx.app, "GET", `/api/v1/public/listings/${before.slug}`))
        .status,
    ).toBe(404);
    // Unlocking an applicant still works.
    expect(
      (await unlockChat(ctx.app, owner, listingId, t.talentId)).status,
    ).toBe(200);

    const roles = (version: number, list: unknown[]) =>
      api(ctx.app, "PUT", `/api/v1/listings/${listingId}/roles`, {
        token: owner.token,
        body: { version, roles: list },
      });
    const version = revised.body.data.version;
    expect((await roles(version, [roleBody(undefined)])).body.error?.code).toBe(
      "ROLE_HAS_APPLICANTS",
    );
    expect(
      (
        await roles(version, [
          roleBody(roleId, { isChildRole: true, ageMax: 16, ageMin: 8 }),
        ])
      ).body.error?.code,
    ).toBe("ROLE_HAS_APPLICANTS");
    expect((await roles(version, [roleBody(crypto.randomUUID())])).status).toBe(
      422,
    );
    expect(await prisma.application.count({ where: { listingId } })).toBe(1);
    const saved = await roles(version, [
      roleBody(roleId),
      roleBody(undefined, { title: "Friend" }),
    ]);
    expect(saved.status).toBe(200);
    expect(saved.body.data.roles.map((r: any) => r.title)).toEqual([
      "Lead actor",
      "Friend",
    ]);
    expect((await roles(version, [roleBody(roleId)])).body.error?.code).toBe(
      "VERSION_CONFLICT",
    );

    expect(
      (await post(owner.token, `/listings/${listingId}/submit`)).status,
    ).toBe(200);
    await prisma.outboxEvent.deleteMany();
    expect(
      (await post(admin.token, `/admin/listings/${listingId}/approve`)).status,
    ).toBe(200);
    expect(
      await prisma.outboxEvent.count({
        where: { eventType: "listing.published" },
      }),
    ).toBe(0);
    const after = await prisma.listing.findUniqueOrThrow({
      where: { id: listingId },
    });
    expect(after).toMatchObject({
      status: "LIVE",
      slug: before.slug,
      publishedAt: before.publishedAt,
      acceptingApplications: true,
    });
    expect(await prisma.application.count({ where: { listingId } })).toBe(1);
    expect(await prisma.chatThread.count({ where: { listingId } })).toBe(1);
  });

  it("requires a project type for casting and keeps fields on the right kind", async () => {
    const owner = await makeCompany(ctx.app);
    const { listingId } = await liveCasting(owner);
    await prisma.listing.update({
      where: { id: listingId },
      data: { status: "DRAFT", projectType: null },
    });
    const refused = await post(owner.token, `/listings/${listingId}/submit`);
    expect(refused.body.error?.details).toHaveProperty("projectType");
    const patch = (id: string, body: Record<string, unknown>) =>
      api(ctx.app, "PATCH", `/api/v1/listings/${id}`, {
        token: owner.token,
        body: { version: 1, ...body },
      });
    expect((await patch(listingId, { adDisclosureText: "#ad" })).status).toBe(
      422,
    );
    const collab = await makeListing(owner.companyId, { status: "DRAFT" });
    expect((await patch(collab, { projectType: "AD_TVC" })).status).toBe(422);
    expect(
      (await patch(collab, { followerMin: 100, followerMax: 50 })).status,
    ).toBe(422);
    const ok = await patch(collab, {
      followerMin: 50,
      followerMax: 100,
      adDisclosureText: "Use #ad, call 9848022222",
    });
    expect(ok.body.data.requirements.followerMax).toBe(100);
    expect(ok.body.data.disclosures.adText).not.toContain("9848022222");
  });
});

describe("views, dashboard and metrics", () => {
  it("counts each talent once a day and reports the pipeline", async () => {
    const owner = await makeCompany(ctx.app);
    const listingId = await makeListing(owner.companyId);
    const [a, b] = await Promise.all([
      makeTalent(ctx.app, { cityId: cities[0] }),
      makeTalent(ctx.app),
    ]);
    await get(a.token, `/listings/${listingId}`);
    await get(a.token, `/listings/${listingId}`);
    await get(b.token, `/listings/${listingId}`);
    await get(owner.token, `/listings/${listingId}`);
    const applicationId = await applyTo(
      listingId,
      owner.companyId,
      a.talentId,
      { shortlistedAt: new Date(), status: "SHORTLISTED" },
    );
    await applyTo(listingId, owner.companyId, b.talentId);
    await get(owner.token, `/applications/${applicationId}`);
    const data = (await get(owner.token, "/company/dashboard")).body.data;
    expect(data).toMatchObject({
      newApplicants: 1,
      newApplicantsThisWeek: 2,
      shortlisted: 1,
      shortlistedListings: 1,
      views7d: 2,
      viewsPrev7d: 0,
      unreadReplies: 0,
      liveListing: {
        id: listingId,
        applied: 2,
        reviewed: 1,
        shortlisted: 1,
        selected: 0,
        newSinceYesterday: 2,
      },
    });
    const other = await makeCompany(ctx.app);
    expect(
      (await get(other.token, "/company/dashboard")).body.data,
    ).toMatchObject({ newApplicants: 0, liveListing: null });

    await ctx.app.get(PlatformProcessor).rollup(0);
    const metric = (name: string, dimension: string) =>
      prisma.dailyMetric.findFirst({ where: { metric: name, dimension } });
    expect(
      Number((await metric("shortlists", ""))?.value ?? 0),
    ).toBeGreaterThanOrEqual(1);
    expect(
      Number(
        (await metric("applications_by_city", String(cities[0])))?.value ?? 0,
      ),
    ).toBeGreaterThanOrEqual(1);
  });
});
