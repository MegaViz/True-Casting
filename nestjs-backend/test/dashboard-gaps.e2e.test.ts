import sharp from "sharp";
import { SessionService } from "../src/core/session/session.service";
import {
  api,
  closeContext,
  createTestContext,
  idem,
  prisma,
  refreshMobile,
  type Session,
  signInPhone,
  staffSession,
  type TestContext,
  uploadMedia,
} from "./harness";

let ctx: TestContext;
let city: number;
let admin: Session;

const futureDate = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const jpeg = () =>
  sharp({
    create: { width: 400, height: 400, channels: 3, background: "#888" },
  })
    .jpeg()
    .toBuffer();

beforeAll(async () => {
  ctx = await createTestContext();
  city = (await prisma.city.findFirstOrThrow({ where: { stateCode: "36" } }))
    .id;
  admin = await staffSession(ctx.app, "Admin");
});
afterAll(closeContext);

async function makeVerifiedCompany(): Promise<Session> {
  const session = await signInPhone(ctx.app, "COMPANY");
  await prisma.companyProfile.update({
    where: { memberId: session.memberId },
    data: {
      companyName: `Brand ${session.memberId.slice(0, 4)}`,
      verificationStatus: "VERIFIED",
    },
  });
  await ctx.app.get(SessionService).refreshMember(session.memberId);
  return session;
}

async function makeTalent(): Promise<Session & { talentId: string }> {
  const session = await signInPhone(ctx.app, "TALENT");
  await api(ctx.app, "PUT", "/api/v1/talent/me/basic", {
    token: session.token,
    body: {
      displayName: `Talent ${session.memberId.slice(0, 5)}`,
      gender: "FEMALE",
      dob: "1996-03-03",
      cityId: city,
      languageCodes: ["te", "en"],
    },
  });
  await api(ctx.app, "PUT", "/api/v1/talent/me/categories", {
    token: session.token,
    body: { categoryCodes: ["INFLUENCER", "ACTOR"] },
  });
  await api(ctx.app, "PUT", "/api/v1/talent/me/interests", {
    token: session.token,
    body: { interestCodes: ["FASHION", "MUSIC_VIDEOS", "SHORT_FILMS"] },
  });
  const row = await prisma.talentProfile.findUniqueOrThrow({
    where: { memberId: session.memberId },
  });
  await prisma.talentProfile.update({
    where: { id: row.id },
    data: {
      visibility: "VISIBLE",
      kycStatus: "APPROVED",
      followersTotal: 25_000n,
    },
  });
  await prisma.member.update({
    where: { id: session.memberId },
    data: { onboardingStep: "DONE" },
  });
  await ctx.app.get(SessionService).refreshMember(session.memberId);
  return { ...(await refreshMobile(ctx.app, session)), talentId: row.id };
}

describe("dashboard PDF gaps end-to-end", () => {
  test("feed/all, feed/summary, bookmarks, stats, USAGE_ADDON, PASSPORT KYC, available dates & liveListings", async () => {
    const companySession = await makeVerifiedCompany();
    const talentSession = await makeTalent();

    // 1. Creator USAGE_ADDON & Casting baseCityId
    const creatorRes = await api(ctx.app, "PUT", "/api/v1/talent/me/creator", {
      token: talentSession.token,
      body: {
        nicheCodes: ["FASHION"],
        rateCard: [
          { deliverable: "IG_REEL", pricePaise: 1_000_000 },
          { deliverable: "USAGE_ADDON", pricePaise: 400_000 },
        ],
        sampleReelUrls: ["https://instagram.com/reel/Cxyz1234"],
        sampleReelTitles: ["Skincare launch reel"],
      },
    });
    expect(creatorRes.status).toBe(200);
    expect(
      creatorRes.body.data.creator.rateCard.some(
        (r: { deliverable: string }) => r.deliverable === "USAGE_ADDON",
      ),
    ).toBe(true);

    const castingPhoto = await uploadMedia(ctx, talentSession, {
      kind: "CASTING_PHOTO",
      mime: "image/jpeg",
      body: await jpeg(),
    });
    const castingRes = await api(ctx.app, "PUT", "/api/v1/talent/me/casting", {
      token: talentSession.token,
      body: {
        heightCm: 170,
        bodyType: "ATHLETIC",
        screenAgeMin: 22,
        screenAgeMax: 30,
        sceneComfortCodes: [],
        sceneComfortConfirmed: true,
        baseCityId: city,
        showreelUrl: "https://youtube.com/watch?v=dQw4w9WgXcQ",
      },
    });
    expect(castingRes.status).toBe(200);
    expect(castingRes.body.data.casting.baseCityId).toBe(city);
    expect(castingPhoto).toBeTruthy();

    // 2. KYC PASSPORT submission
    const unverifiedTalent = await makeTalent();
    const docId = await uploadMedia(ctx, unverifiedTalent, {
      kind: "KYC_DOC",
      mime: "image/jpeg",
      body: await jpeg(),
    });
    const selfieId = await uploadMedia(ctx, unverifiedTalent, {
      kind: "SELFIE",
      mime: "image/jpeg",
      body: await jpeg(),
    });
    const kycRes = await api(ctx.app, "POST", "/api/v1/kyc/submissions", {
      token: unverifiedTalent.token,
      body: {
        subject: "SELF",
        docType: "PASSPORT",
        idLast4: "4567",
        idNumber: "A1234567",
        docMediaIds: [docId],
        selfieMediaId: selfieId,
      },
    });
    expect(kycRes.status).toBe(201);
    expect(kycRes.body.data.docType).toBe("PASSPORT");

    // 3. Create & approve live campaign with USAGE_ADDON deliverable
    const created = await api(ctx.app, "POST", "/api/v1/listings", {
      token: companySession.token,
      body: { type: "COLLAB" },
    });
    const listingId = created.body.data.id as string;
    const patched = await api(
      ctx.app,
      "PATCH",
      `/api/v1/listings/${listingId}`,
      {
        token: companySession.token,
        body: {
          version: created.body.data.version,
          title: "Festive Couture Campaign",
          description:
            "Looking for fashion creators to showcase festive silhouettes in Reels and Stories.",
          categoryCodes: ["INFLUENCER"],
          languageCodes: ["en"],
          cityIds: [city],
          platforms: ["INSTAGRAM"],
          compensationType: "PAID",
          budgetMinPaise: 1_000_000,
          budgetMaxPaise: 2_500_000,
          deliverables: [
            { kind: "IG_REEL", count: 1 },
            { kind: "USAGE_ADDON", count: 1 },
          ],
          applyBy: futureDate(10),
        },
      },
    );
    expect(patched.status).toBe(200);
    expect(
      (
        await api(ctx.app, "POST", `/api/v1/listings/${listingId}/submit`, {
          token: companySession.token,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await api(
          ctx.app,
          "POST",
          `/api/v1/admin/listings/${listingId}/approve`,
          { token: admin.token },
        )
      ).status,
    ).toBe(200);
    await ctx.drain();

    // 4. Unified feed/all, sort=recent, feed/summary, saved bookmarks
    const feedAll = await api(ctx.app, "GET", "/api/v1/feed/all?sort=recent", {
      token: talentSession.token,
    });
    expect(feedAll.status).toBe(200);
    expect(
      feedAll.body.data.items.some((i: { id: string }) => i.id === listingId),
    ).toBe(true);

    const summaryRes = await api(ctx.app, "GET", "/api/v1/feed/summary", {
      token: talentSession.token,
    });
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.data.newMatches).toBeGreaterThanOrEqual(1);
    expect(typeof summaryRes.body.data.topMatchPercent).toBe("number");

    const saveRes = await api(
      ctx.app,
      "PUT",
      `/api/v1/feed/saved/${listingId}`,
      { token: talentSession.token, body: {} },
    );
    expect(saveRes.status).toBe(200);
    expect(saveRes.body.data.saved).toBe(true);

    const savedList = await api(ctx.app, "GET", "/api/v1/feed/saved", {
      token: talentSession.token,
    });
    expect(savedList.status).toBe(200);
    expect(
      savedList.body.data.items.map((i: { id: string }) => i.id),
    ).toContain(listingId);

    const detailRes = await api(
      ctx.app,
      "GET",
      `/api/v1/listings/${listingId}`,
      { token: talentSession.token },
    );
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.isSaved).toBe(true);

    const unsaveRes = await api(
      ctx.app,
      "DELETE",
      `/api/v1/feed/saved/${listingId}`,
      { token: talentSession.token },
    );
    expect(unsaveRes.status).toBe(200);
    expect(unsaveRes.body.data.saved).toBe(false);

    // 5. Apply with availableFrom & availableTo + company dashboard & mine enrichment
    const applyRes = await api(ctx.app, "POST", "/api/v1/applications", {
      token: talentSession.token,
      headers: idem("gap-apply-1"),
      body: {
        listingId,
        quotePaise: 1_500_000,
        pitch: "Excited to collaborate!",
        availableFrom: futureDate(3),
        availableTo: futureDate(14),
        disclosures: { ad: 1 },
      },
    });
    expect(applyRes.status).toBe(201);
    expect(String(applyRes.body.data.availableFrom).slice(0, 10)).toBe(
      futureDate(3),
    );
    expect(String(applyRes.body.data.availableTo).slice(0, 10)).toBe(
      futureDate(14),
    );

    const dashboardRes = await api(
      ctx.app,
      "GET",
      "/api/v1/company/dashboard",
      { token: companySession.token },
    );
    expect(dashboardRes.status).toBe(200);
    expect(Array.isArray(dashboardRes.body.data.liveListings)).toBe(true);
    const liveCard = dashboardRes.body.data.liveListings.find(
      (l: { id: string }) => l.id === listingId,
    );
    expect(liveCard).toBeDefined();
    expect(liveCard.applied).toBe(1);

    const mineRes = await api(ctx.app, "GET", "/api/v1/listings/mine", {
      token: companySession.token,
    });
    expect(mineRes.status).toBe(200);
    const mineItem = mineRes.body.data.items.find(
      (l: { id: string }) => l.id === listingId,
    );
    expect(mineItem.categoryCodes).toEqual(["INFLUENCER"]);
    expect(mineItem.shortlistedCount).toBe(0);

    // 6. Company views talent profile -> talent/me/stats increments
    const viewProfile = await api(
      ctx.app,
      "GET",
      `/api/v1/talent/${talentSession.talentId}`,
      { token: companySession.token },
    );
    expect(viewProfile.status).toBe(200);

    const statsRes = await api(ctx.app, "GET", "/api/v1/talent/me/stats", {
      token: talentSession.token,
    });
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.data.profileViews7d).toBeGreaterThanOrEqual(1);
    expect(statsRes.body.data.profileViewsTotal).toBeGreaterThanOrEqual(1);
  });
});
