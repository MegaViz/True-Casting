import sharp from "sharp";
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
  refreshMobile,
  signInPhone,
  type TestContext,
  uploadMedia,
} from "./harness";

let ctx: TestContext;
let cityId: number;

beforeAll(async () => {
  ctx = await createTestContext();
  cityId = (await prisma.city.findFirstOrThrow()).id;
});
afterAll(closeContext);

const addLink = (t: Talent, body: Record<string, unknown>) =>
  api(ctx.app, "POST", "/api/v1/talent/me/links", { token: t.token, body });

describe("profile links", () => {
  it("adds, types, limits and removes links", async () => {
    const t = await makeTalent(ctx.app);
    const first = await addLink(t, {
      kind: "PORTFOLIO",
      url: "https://www.youtube.com/@me",
    });
    expect(first.status).toBe(201);
    expect(first.body.data).toMatchObject({
      label: "YouTube portfolio",
      type: "SHOWREEL",
    });
    expect(
      (
        await addLink(t, {
          kind: "PORTFOLIO",
          url: "https://www.youtube.com/@me",
        })
      ).body.error?.code,
    ).toBe("DUPLICATE_KEY");
    // A brand needs a name; contact details in it are masked.
    expect(
      (await addLink(t, { kind: "PAST_BRAND", url: "https://brand.example" }))
        .status,
    ).toBe(422);
    const brand = await addLink(t, {
      kind: "PAST_BRAND",
      url: "https://brand.example.com",
      label: "Call 9848022222",
    });
    expect(brand.body.data.label).not.toContain("9848022222");

    for (let i = 0; i < 9; i += 1)
      expect(
        (
          await addLink(t, {
            kind: "PORTFOLIO",
            url: `https://example.com/${i}`,
          })
        ).status,
      ).toBe(201);
    expect(
      (await addLink(t, { kind: "PORTFOLIO", url: "https://example.com/x" }))
        .body.error?.code,
    ).toBe("LINK_LIMIT_REACHED");

    const other = await makeTalent(ctx.app);
    const path = `/api/v1/talent/me/links/${first.body.data.id}`;
    expect(
      (await api(ctx.app, "DELETE", path, { token: other.token })).status,
    ).toBe(404);
    expect(
      (await api(ctx.app, "DELETE", path, { token: t.token })).status,
    ).toBe(200);
  });

  it("refuses unsafe links", async () => {
    const t = await makeTalent(ctx.app);
    for (const url of [
      "http://example.com",
      "https://127.0.0.1",
      "https://localhost",
      "https://a:b@example.com",
    ])
      expect((await addLink(t, { kind: "PORTFOLIO", url })).status).toBe(422);
  });
});

describe("handles and links are hidden until unlocked", () => {
  let talent: Talent;
  let owner: Company;
  let other: Company;
  let listingId: string;
  let applicationId: string;
  let shortlistId: string;

  beforeAll(async () => {
    talent = await makeTalent(ctx.app);
    await prisma.socialAccount.create({
      data: {
        talentId: talent.talentId,
        platform: "INSTAGRAM",
        handle: "kiran.official",
        profileUrl: "https://www.instagram.com/kiran.official",
        followers: 50_000n,
        engagementRate: 4.2,
      },
    });
    await addLink(talent, { kind: "PORTFOLIO", url: "https://kiran.example" });
    await addLink(talent, {
      kind: "PORTFOLIO",
      url: "https://kiran.example.com/a.pdf",
    });
    [owner, other] = await Promise.all([
      makeCompany(ctx.app, { credits: 5 }),
      makeCompany(ctx.app, { credits: 5 }),
    ]);
    listingId = await makeListing(owner.companyId);
    applicationId = await applyTo(listingId, owner.companyId, talent.talentId);
    const list = await api(ctx.app, "POST", "/api/v1/shortlists", {
      token: owner.token,
      body: { name: "Leads" },
    });
    shortlistId = list.body.data.id;
    await api(
      ctx.app,
      "PUT",
      `/api/v1/shortlists/${shortlistId}/items/${talent.talentId}`,
      { token: owner.token, body: {} },
    );
  });

  const views = async (company: Company) => {
    const profile = await api(
      ctx.app,
      "GET",
      `/api/v1/talent/${talent.talentId}`,
      { token: company.token },
    );
    const result = [profile.body.data];
    if (company === owner) {
      const application = await api(
        ctx.app,
        "GET",
        `/api/v1/applications/${applicationId}`,
        { token: company.token },
      );
      const list = await api(
        ctx.app,
        "GET",
        `/api/v1/shortlists/${shortlistId}`,
        { token: company.token },
      );
      result.push(
        application.body.data.profile,
        list.body.data.items[0].profile,
      );
    }
    return result;
  };

  const expectLocked = async (company: Company) => {
    for (const view of await views(company)) {
      expect(view.socialLocked).toBe(true);
      expect(view.social[0]).toMatchObject({
        handle: null,
        profileUrl: null,
        followers: 50_000,
        engagementRate: 4.2,
      });
      expect(view.links[0].url).toBeNull();
      expect(JSON.stringify(view)).not.toContain("kiran.official");
      expect(JSON.stringify(view)).not.toContain("kiran.example");
    }
  };

  it("locked without a conversation", async () => {
    await expectLocked(owner);
    await expectLocked(other);
  });

  it("unlocked only for the company that unlocked, locked again after a refund", async () => {
    expect(
      (await unlockChat(ctx.app, owner, listingId, talent.talentId)).status,
    ).toBe(200);
    for (const view of await views(owner)) {
      expect(view.socialLocked).toBe(false);
      expect(view.social[0].handle).toBe("kiran.official");
      expect(view.links[0].url).toContain("kiran.example");
    }
    await expectLocked(other);

    await prisma.chatThread.updateMany({
      where: { companyId: owner.companyId },
      data: { refundStatus: "REFUNDED" },
    });
    await expectLocked(owner);

    const own = await api(ctx.app, "GET", "/api/v1/talent/me", {
      token: talent.token,
    });
    expect(own.body.data.social[0].handle).toBe("kiran.official");
  });
});

describe("availability, reels and feed totals", () => {
  it("saves the switch, showreel link and reel titles", async () => {
    const t = await makeTalent(ctx.app);
    const off = await api(ctx.app, "PUT", "/api/v1/talent/me/availability", {
      token: t.token,
      body: { openToOpportunities: false },
    });
    expect(off.body.data.openToOpportunities).toBe(false);
    const creator = await api(ctx.app, "PUT", "/api/v1/talent/me/creator", {
      token: t.token,
      body: {
        nicheCodes: ["FASHION"],
        sampleReelUrls: [
          "https://www.instagram.com/reel/1",
          "https://youtu.be/2",
        ],
        sampleReelTitles: ["Diwali ad"],
      },
    });
    expect(creator.body.data.creator.sampleReelTitles).toEqual([
      "Diwali ad",
      "",
    ]);
    const casting = await api(ctx.app, "PUT", "/api/v1/talent/me/casting", {
      token: t.token,
      body: {
        heightCm: 165,
        bodyType: "SLIM",
        screenAgeMin: 20,
        screenAgeMax: 30,
        sceneComfortCodes: [],
        sceneComfortConfirmed: true,
        showreelUrl: "https://youtu.be/reel",
      },
    });
    expect(casting.body.data.casting.showreelUrl).toBe("https://youtu.be/reel");
  });

  it("reports the feed total", async () => {
    const owner = await makeCompany(ctx.app);
    await makeListing(owner.companyId);
    const t = await makeTalent(ctx.app);
    const feed = await api(ctx.app, "GET", "/api/v1/feed/collabs", {
      token: t.token,
      query: { limit: "1" },
    });
    expect(feed.body.data.total).toBeGreaterThanOrEqual(1);
    expect(feed.body.data.totalCapped).toBe(false);
  });

  it("ranks people open to opportunities first", async () => {
    const owner = await makeCompany(ctx.app);
    const niche = { categoryCodes: ["EDITOR"] };
    const closed = await makeTalent(ctx.app, {
      ...niche,
      openToOpportunities: false,
      completeness: 50,
      followersTotal: 900_000n,
    });
    const open = await makeTalent(ctx.app, { ...niche, completeness: 40 });
    const found = await api(ctx.app, "GET", "/api/v1/talent-search", {
      token: owner.token,
      query: { categories: "EDITOR" },
    });
    expect(found.body.data.items.map((i: { id: string }) => i.id)).toEqual([
      open.talentId,
      closed.talentId,
    ]);
  });

  it("accepts a handle as company website", async () => {
    const owner = await makeCompany(ctx.app);
    const save = (website: string) =>
      api(ctx.app, "PUT", "/api/v1/company/me", {
        token: owner.token,
        body: {
          companyName: "Lens Studio",
          representativeName: "Asha Rao",
          workEmail: "asha@lens.example",
          categoryCode: "D2C_BRAND",
          cityId,
          website,
        },
      });
    expect((await save("@lens.studio")).body.data.website).toBe("@lens.studio");
    expect((await save("https://lens.example.com")).status).toBe(200);
    expect((await save("javascript:alert(1)")).status).toBe(422);
    expect((await save("@a b")).status).toBe(422);
  });
});

describe("child documents", () => {
  it("accepts certificates for a child only, without an id number", async () => {
    const jpeg = await sharp({
      create: { width: 300, height: 300, channels: 3, background: "#777" },
    })
      .jpeg()
      .toBuffer();
    const first = await signInPhone(ctx.app, "TALENT");
    await api(ctx.app, "PUT", "/api/v1/talent/me/basic", {
      token: first.token,
      body: {
        displayName: "Chinna",
        gender: "MALE",
        dob: `${new Date().getUTCFullYear() - 10}-02-02`,
        cityId,
        languageCodes: ["te"],
        guardian: { name: "Lakshmi", relationship: "PARENT" },
      },
    });
    const minor = await refreshMobile(ctx.app, first);
    const doc = await uploadMedia(ctx, minor, {
      kind: "KYC_DOC",
      mime: "image/jpeg",
      body: jpeg,
    });
    const submit = (body: Record<string, unknown>) =>
      api(ctx.app, "POST", "/api/v1/kyc/submissions", {
        token: minor.token,
        body: { docMediaIds: [doc], ...body },
      });
    expect(
      (await submit({ subject: "GUARDIAN", docType: "BIRTH_CERTIFICATE" }))
        .status,
    ).toBe(422);
    expect(
      (
        await submit({
          subject: "CHILD",
          docType: "SCHOOL_ID",
          idLast4: "1234",
        })
      ).status,
    ).toBe(422);
    expect(
      (await submit({ subject: "CHILD", docType: "SCHOOL_ID", idNumber: "9" }))
        .status,
    ).toBe(422);
    expect(
      (await submit({ subject: "GUARDIAN", docType: "AADHAAR" })).status,
    ).toBe(422);
    const ok = await submit({ subject: "CHILD", docType: "BIRTH_CERTIFICATE" });
    expect(ok.status).toBe(201);
    expect(ok.body.data).toMatchObject({
      docType: "BIRTH_CERTIFICATE",
      idLast4: null,
    });
    const row = await prisma.kycSubmission.findUniqueOrThrow({
      where: { id: ok.body.data.id },
    });
    expect(row.idHash).toBeNull();
  });
});
