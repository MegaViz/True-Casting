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
  testVideo,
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

async function company(verified: boolean): Promise<Session> {
  const session = await signInPhone(ctx.app, "COMPANY");
  await prisma.companyProfile.update({
    where: { memberId: session.memberId },
    data: {
      companyName: `Studio ${session.memberId.slice(0, 4)}`,
      verificationStatus: verified ? "VERIFIED" : "NOT_SUBMITTED",
    },
  });
  await ctx.app.get(SessionService).refreshMember(session.memberId);
  return session;
}

async function talent(
  options: { minor?: boolean; kyc?: boolean } = {},
): Promise<Session & { talentId: string }> {
  const session = await signInPhone(ctx.app, "TALENT");
  const dob = options.minor
    ? `${new Date().getUTCFullYear() - 11}-03-03`
    : "1996-03-03";
  await api(ctx.app, "PUT", "/api/v1/talent/me/basic", {
    token: session.token,
    body: {
      displayName: `Talent ${session.memberId.slice(0, 5)}`,
      gender: "FEMALE",
      dob,
      cityId: city,
      languageCodes: ["te"],
      ...(options.minor
        ? { guardian: { name: "Parent", relationship: "PARENT" } }
        : {}),
    },
  });
  await api(ctx.app, "PUT", "/api/v1/talent/me/categories", {
    token: session.token,
    body: { categoryCodes: ["INFLUENCER", "ACTOR"] },
  });
  await api(ctx.app, "PUT", "/api/v1/talent/me/interests", {
    token: session.token,
    body: { interestCodes: ["FASHION"] },
  });
  const talentRow = await prisma.talentProfile.findUniqueOrThrow({
    where: { memberId: session.memberId },
  });
  // Onboarding shortcuts for this suite (profile steps are covered in profiles.e2e).
  await prisma.talentProfile.update({
    where: { id: talentRow.id },
    data: {
      visibility: "VISIBLE",
      kycStatus: options.kyc === false ? "NOT_SUBMITTED" : "APPROVED",
      followersTotal: 25_000n,
    },
  });
  await prisma.member.update({
    where: { id: session.memberId },
    data: { onboardingStep: "DONE" },
  });
  await ctx.app.get(SessionService).refreshMember(session.memberId);
  return { ...(await refreshMobile(ctx.app, session)), talentId: talentRow.id };
}

async function liveCollab(owner: Session) {
  const created = await api(ctx.app, "POST", "/api/v1/listings", {
    token: owner.token,
    body: { type: "COLLAB" },
  });
  const patched = await api(
    ctx.app,
    "PATCH",
    `/api/v1/listings/${created.body.data.id}`,
    {
      token: owner.token,
      body: {
        version: created.body.data.version,
        title: "Monsoon skincare launch",
        description:
          "Two reels for our monsoon skincare launch. WhatsApp me on 9848022222",
        categoryCodes: ["INFLUENCER"],
        languageCodes: ["te"],
        cityIds: [city],
        platforms: ["INSTAGRAM"],
        compensationType: "PAID",
        budgetMinPaise: 500_000,
        budgetMaxPaise: 1_500_000,
        deliverables: [{ kind: "IG_REEL", count: 2 }],
        applyBy: futureDate(10),
      },
    },
  );
  expect(patched.status).toBe(200);
  expect(patched.body.data.description).toContain("[number hidden]");
  expect(
    (
      await api(
        ctx.app,
        "POST",
        `/api/v1/listings/${created.body.data.id}/submit`,
        { token: owner.token },
      )
    ).status,
  ).toBe(200);
  expect(
    (
      await api(
        ctx.app,
        "POST",
        `/api/v1/admin/listings/${created.body.data.id}/approve`,
        { token: admin.token },
      )
    ).status,
  ).toBe(200);
  await ctx.drain();
  return created.body.data.id as string;
}

async function liveCasting(owner: Session, roles: Record<string, unknown>[]) {
  const created = await api(ctx.app, "POST", "/api/v1/listings", {
    token: owner.token,
    body: { type: "CASTING" },
  });
  const id = created.body.data.id as string;
  const patched = await api(ctx.app, "PATCH", `/api/v1/listings/${id}`, {
    token: owner.token,
    body: {
      version: created.body.data.version,
      title: "Telugu web series casting",
      description:
        "Casting for an eight-episode Telugu web series shooting in Hyderabad.",
      categoryCodes: ["ACTOR"],
      languageCodes: ["te"],
      cityIds: [city],
      compensationType: "PAID",
      applyBy: futureDate(5),
      sceneDisclosureCodes: [],
      sceneDisclosureConfirmed: true,
      projectType: "WEB_SERIES",
    },
  });
  const withRoles = await api(ctx.app, "PUT", `/api/v1/listings/${id}/roles`, {
    token: owner.token,
    body: { version: patched.body.data.version, roles },
  });
  expect(withRoles.status).toBe(200);
  expect(
    (
      await api(ctx.app, "POST", `/api/v1/listings/${id}/submit`, {
        token: owner.token,
      })
    ).status,
  ).toBe(200);
  expect(
    (
      await api(ctx.app, "POST", `/api/v1/admin/listings/${id}/approve`, {
        token: admin.token,
      })
    ).status,
  ).toBe(200);
  await ctx.drain();
  return {
    id,
    roles: withRoles.body.data.roles as { id: string; isChildRole: boolean }[],
  };
}

describe("listings", () => {
  it("locks casting calls for unverified companies", async () => {
    const owner = await company(false);
    const casting = await api(ctx.app, "POST", "/api/v1/listings", {
      token: owner.token,
      body: { type: "CASTING" },
    });
    expect(casting.body.error?.code).toBe("COMPANY_NOT_VERIFIED");
    const draft = await api(ctx.app, "POST", "/api/v1/listings", {
      token: owner.token,
      body: { type: "COLLAB" },
    });
    expect(draft.status).toBe(201);
    const deletableDraft = await api(ctx.app, "POST", "/api/v1/listings", {
      token: owner.token,
      body: { type: "COLLAB" },
    });
    expect(deletableDraft.status).toBe(201);
    expect(
      (
        await api(
          ctx.app,
          "DELETE",
          `/api/v1/listings/${deletableDraft.body.data.id}`,
          { token: owner.token },
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await api(
          ctx.app,
          "GET",
          `/api/v1/listings/${deletableDraft.body.data.id}`,
          { token: owner.token },
        )
      ).status,
    ).toBe(404);
    const publish = await api(
      ctx.app,
      "POST",
      `/api/v1/listings/${draft.body.data.id}/submit`,
      { token: owner.token },
    );
    expect(publish.body.error?.code).toBe("COMPANY_NOT_VERIFIED");
    const unlock = await api(ctx.app, "POST", "/api/v1/chat/unlock", {
      token: owner.token,
      headers: idem(),
      body: { listingId: draft.body.data.id, talentId: crypto.randomUUID() },
    });
    expect(unlock.body.error?.code).toBe("COMPANY_NOT_VERIFIED");
  });

  it("rejects stale versions and incomplete submissions, and hides other companies' drafts", async () => {
    const owner = await company(true);
    const created = await api(ctx.app, "POST", "/api/v1/listings", {
      token: owner.token,
      body: { type: "COLLAB" },
    });
    const id = created.body.data.id;
    expect(
      (
        await api(ctx.app, "PATCH", `/api/v1/listings/${id}`, {
          token: owner.token,
          body: { version: 1, title: "First title" },
        })
      ).status,
    ).toBe(200);
    const stale = await api(ctx.app, "PATCH", `/api/v1/listings/${id}`, {
      token: owner.token,
      body: { version: 1, title: "Second title" },
    });
    expect(stale.body.error?.code).toBe("VERSION_CONFLICT");
    const incomplete = await api(
      ctx.app,
      "POST",
      `/api/v1/listings/${id}/submit`,
      { token: owner.token },
    );
    expect(incomplete.body.error?.code).toBe("LISTING_INCOMPLETE");
    expect(incomplete.body.error?.details).toHaveProperty("platforms");
    const stranger = await company(true);
    expect(
      (
        await api(ctx.app, "GET", `/api/v1/listings/${id}/preview`, {
          token: stranger.token,
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await api(ctx.app, "GET", `/api/v1/listings/${id}`, {
          token: stranger.token,
        })
      ).status,
    ).toBe(404);
  });

  it("goes through review, notifies the company and publishes a share page", async () => {
    const owner = await company(true);
    const id = await liveCollab(owner);
    const listing = await prisma.listing.findUniqueOrThrow({ where: { id } });
    expect(listing.status).toBe("LIVE");
    expect(
      await prisma.notification.count({
        where: { memberId: owner.memberId, type: "listing.approved" },
      }),
    ).toBe(1);
    const share = await api(
      ctx.app,
      "GET",
      `/api/v1/public/listings/${listing.slug}`,
    );
    expect(share.status).toBe(200);
    expect(share.body.data).not.toHaveProperty("compensation");
    expect(share.body.data.id).toBe(id);
    expect(share.headers.etag).toBeTruthy();
    const indexUrl = "/api/v1/public/listings/index/shares";
    const index = await api(ctx.app, "GET", `${indexUrl}?type=COLLAB`);
    expect(index.status).toBe(200);
    expect(index.body.data.items).toContainEqual({
      slug: listing.slug,
      title: listing.title,
      type: "COLLAB",
      updatedAt: listing.updatedAt.toISOString(),
    });
    const next = await api(
      ctx.app,
      "GET",
      `${indexUrl}?after=${listing.slug}&limit=1`,
    );
    expect(
      next.body.data.items.every(
        (item: { slug: string }) => item.slug > listing.slug,
      ),
    ).toBe(true);
    expect((await api(ctx.app, "GET", `${indexUrl}?limit=0`)).status).toBe(422);

    const close = await api(ctx.app, "POST", `/api/v1/listings/${id}/close`, {
      token: owner.token,
    });
    expect(close.body.data.status).toBe("CLOSED");
    const closedIndex = await api(ctx.app, "GET", indexUrl);
    expect(closedIndex.body.data.items).not.toContainEqual(
      expect.objectContaining({ slug: listing.slug }),
    );

    expect(
      (
        await api(ctx.app, "POST", `/api/v1/listings/${id}/close`, {
          token: owner.token,
        })
      ).body.error?.code,
    ).toBe("INVALID_TRANSITION");
  });

  it("notifies matching talent once when a listing goes live (adults only)", async () => {
    const adult = await talent();
    const minor = await talent({ minor: true });
    const owner = await company(true);
    await liveCollab(owner);
    expect(
      await prisma.notification.count({
        where: { memberId: adult.memberId, type: "listing.match" },
      }),
    ).toBe(1);
    expect(
      await prisma.notification.count({
        where: { memberId: minor.memberId, type: "listing.match" },
      }),
    ).toBe(0);
  });
});

describe("feeds", () => {
  it("shows live collabs, hides blocked companies and gives minors child roles only", async () => {
    const owner = await company(true);
    const collabId = await liveCollab(owner);
    const { id: castingId } = await liveCasting(owner, [
      { title: "Lead", ageMin: 22, ageMax: 30 },
      { title: "Young Asha", isChildRole: true, ageMin: 9, ageMax: 12 },
    ]);
    const adult = await talent();
    const collabs = await api(ctx.app, "GET", "/api/v1/feed/collabs", {
      token: adult.token,
    });
    expect(collabs.body.data.items.map((i: { id: string }) => i.id)).toContain(
      collabId,
    );
    const filtered = await api(ctx.app, "GET", "/api/v1/feed/collabs", {
      token: adult.token,
      query: { payType: "BARTER" },
    });
    expect(
      filtered.body.data.items.map((i: { id: string }) => i.id),
    ).not.toContain(collabId);

    const minor = await talent({ minor: true });
    expect(
      (
        await api(ctx.app, "GET", "/api/v1/feed/collabs", {
          token: minor.token,
        })
      ).body.data.items,
    ).toHaveLength(0);
    const minorCasting = await api(ctx.app, "GET", "/api/v1/feed/casting", {
      token: minor.token,
    });
    expect(
      minorCasting.body.data.items.map((i: { id: string }) => i.id),
    ).toContain(castingId);

    const blocker = await talent();
    await api(ctx.app, "POST", "/api/v1/blocks", {
      token: blocker.token,
      body: { memberId: owner.memberId },
    });
    const hidden = await api(ctx.app, "GET", "/api/v1/feed/collabs", {
      token: blocker.token,
    });
    expect(
      hidden.body.data.items.map((i: { id: string }) => i.id),
    ).not.toContain(collabId);
    expect(
      (
        await api(ctx.app, "GET", `/api/v1/listings/${collabId}`, {
          token: blocker.token,
        })
      ).status,
    ).toBe(404);
  });

  it("listing detail carries disclosure texts and myApplication", async () => {
    const owner = await company(true);
    const id = await liveCollab(owner);
    const viewer = await talent();
    const detail = await api(ctx.app, "GET", `/api/v1/listings/${id}`, {
      token: viewer.token,
    });
    expect(detail.body.data.disclosureTexts.ad).toMatchObject({
      code: "ASCI_AD",
      version: 1,
    });
    expect(detail.body.data.myApplication).toEqual([]);
  });
});

describe("applications", () => {
  it("enforces disclosures, applies once (even under concurrency) and is idempotent", async () => {
    const owner = await company(true);
    const id = await liveCollab(owner);
    const applicant = await talent();
    const missing = await api(ctx.app, "POST", "/api/v1/applications", {
      token: applicant.token,
      headers: idem(),
      body: { listingId: id, quotePaise: 900_000 },
    });
    expect(missing.body.error?.code).toBe("DISCLOSURE_REQUIRED");
    const noKey = await api(ctx.app, "POST", "/api/v1/applications", {
      token: applicant.token,
      body: { listingId: id, disclosures: { ad: 1 } },
    });
    expect(noKey.body.error?.code).toBe("IDEMPOTENCY_KEY_REQUIRED");

    const body = {
      listingId: id,
      quotePaise: 900_000,
      pitch: "I love skincare! insta: asha_k",
      disclosures: { ad: 1 },
    };
    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        api(ctx.app, "POST", "/api/v1/applications", {
          token: applicant.token,
          headers: idem(),
          body,
        }),
      ),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(
      results.filter((r) => r.body.error?.code === "ALREADY_APPLIED").length,
    ).toBe(7);
    const created = results.find((r) => r.status === 201)?.body.data;
    expect(created.pitch).toContain("[handle hidden]");

    const key = idem();
    const other = await talent();
    const first = await api(ctx.app, "POST", "/api/v1/applications", {
      token: other.token,
      headers: key,
      body,
    });
    const replay = await api(ctx.app, "POST", "/api/v1/applications", {
      token: other.token,
      headers: key,
      body,
    });
    expect(replay.status).toBe(201);
    expect(replay.headers["idempotent-replayed"]).toBe("true");
    expect(replay.body.data.id).toBe(first.body.data.id);
    const mismatch = await api(ctx.app, "POST", "/api/v1/applications", {
      token: other.token,
      headers: key,
      body: { ...body, quotePaise: 1 },
    });
    expect(mismatch.body.error?.code).toBe("IDEMPOTENCY_MISMATCH");
  });

  it("requires onboarding, consent for minors, role fit and audition videos", async () => {
    const owner = await company(true);
    const { id, roles } = await liveCasting(owner, [
      {
        title: "Lead",
        ageMin: 22,
        ageMax: 30,
        auditionRequired: true,
        auditionInstructions: "Perform the attached monologue",
      },
      { title: "Young Asha", isChildRole: true, ageMin: 9, ageMax: 12 },
    ]);
    const lead = roles.find((r) => !r.isChildRole) as { id: string };
    const child = roles.find((r) => r.isChildRole) as { id: string };

    const fresh = await signInPhone(ctx.app, "TALENT");
    const notOnboarded = await api(ctx.app, "POST", "/api/v1/applications", {
      token: fresh.token,
      headers: idem(),
      body: { listingId: id, roleId: lead.id, disclosures: { scene: 1 } },
    });
    expect(notOnboarded.body.error?.code).toBe("ONBOARDING_INCOMPLETE");

    const unapproved = await talent({ kyc: false });
    const awaitingId = await api(ctx.app, "POST", "/api/v1/applications", {
      token: unapproved.token,
      headers: idem(),
      body: { listingId: id, roleId: lead.id, disclosures: { scene: 1 } },
    });
    expect(awaitingId.body.error?.code).toBe("KYC_NOT_APPROVED");

    const adult = await talent();
    const noRole = await api(ctx.app, "POST", "/api/v1/applications", {
      token: adult.token,
      headers: idem(),
      body: { listingId: id, disclosures: { scene: 1 } },
    });
    expect(noRole.body.error?.code).toBe("ROLE_REQUIRED");
    const childRole = await api(ctx.app, "POST", "/api/v1/applications", {
      token: adult.token,
      headers: idem(),
      body: {
        listingId: id,
        roleId: child.id,
        disclosures: { scene: 1, guardianNotice: true },
      },
    });
    expect(childRole.body.error?.code).toBe("ROLE_NOT_ELIGIBLE");
    const noAudition = await api(ctx.app, "POST", "/api/v1/applications", {
      token: adult.token,
      headers: idem(),
      body: { listingId: id, roleId: lead.id, disclosures: { scene: 1 } },
    });
    expect(noAudition.body.error?.code).toBe("AUDITION_REQUIRED");
    const audition = await uploadMedia(ctx, adult, {
      kind: "AUDITION",
      mime: "video/mp4",
      body: testVideo(),
    });
    const applied = await api(ctx.app, "POST", "/api/v1/applications", {
      token: adult.token,
      headers: idem(),
      body: {
        listingId: id,
        roleId: lead.id,
        auditionMediaId: audition,
        disclosures: { scene: 1 },
      },
    });
    expect(applied.status).toBe(201);
    expect(applied.body.data.audition.status).toBe("SUBMITTED");

    // Company watches the audition: VIEWED once, talent notified once.
    await api(
      ctx.app,
      "GET",
      `/api/v1/applications/${applied.body.data.id}/audition`,
      { token: owner.token },
    );
    const viewed = await api(
      ctx.app,
      "GET",
      `/api/v1/applications/${applied.body.data.id}/audition`,
      { token: owner.token },
    );
    expect(viewed.body.data.status).toBe("VIEWED");
    await ctx.drain();
    expect(
      await prisma.notification.count({
        where: { memberId: adult.memberId, type: "audition.viewed" },
      }),
    ).toBe(1);

    const minor = await talent({ minor: true });
    await prisma.talentProfile.update({
      where: { id: minor.talentId },
      data: { visibility: "HIDDEN_PENDING_CONSENT" },
    });
    const pending = await api(ctx.app, "POST", "/api/v1/applications", {
      token: minor.token,
      headers: idem(),
      body: {
        listingId: id,
        roleId: child.id,
        disclosures: { scene: 1, guardianNotice: true },
      },
    });
    expect(pending.body.error?.code).toBe("GUARDIAN_CONSENT_REQUIRED");
    await prisma.talentProfile.update({
      where: { id: minor.talentId },
      data: { visibility: "VISIBLE" },
    });
    const noNotice = await api(ctx.app, "POST", "/api/v1/applications", {
      token: minor.token,
      headers: idem(),
      body: { listingId: id, roleId: child.id, disclosures: { scene: 1 } },
    });
    expect(noNotice.body.error?.code).toBe("DISCLOSURE_REQUIRED");
    const minorOk = await api(ctx.app, "POST", "/api/v1/applications", {
      token: minor.token,
      headers: idem(),
      body: {
        listingId: id,
        roleId: child.id,
        disclosures: { scene: 1, guardianNotice: true },
      },
    });
    expect(minorOk.status).toBe(201);
  });

  it("runs the company pipeline with negotiation, the KYC gate and race-safe transitions", async () => {
    const owner = await company(true);
    const id = await liveCollab(owner);
    const applicant = await talent();
    const applied = await api(ctx.app, "POST", "/api/v1/applications", {
      token: applicant.token,
      headers: idem(),
      body: {
        listingId: id,
        quotePaise: 800_000,
        disclosures: { ad: 1 },
        negotiation: { requestedPaise: 1_000_000, reason: "Two reels" },
      },
    });
    const appId = applied.body.data.id as string;

    const list = await api(
      ctx.app,
      "GET",
      `/api/v1/listings/${id}/applicants`,
      { token: owner.token },
    );
    expect(list.body.data.items).toHaveLength(1);
    expect(list.body.data.counts.APPLIED).toBe(1);
    const stranger = await company(false);
    expect(
      (
        await api(ctx.app, "GET", `/api/v1/applications/${appId}`, {
          token: stranger.token,
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await api(ctx.app, "GET", `/api/v1/listings/${id}/applicants`, {
          token: stranger.token,
        })
      ).status,
    ).toBe(404);

    const mine = await api(ctx.app, "GET", "/api/v1/applications/mine", {
      token: applicant.token,
    });
    expect(mine.body.data.items[0]).toMatchObject({
      id: appId,
      listing: { companyName: expect.any(String) },
      negotiation: { status: "PENDING", requestedPaise: 1_000_000 },
      auditionStatus: null,
    });

    const shortlists = await Promise.all(
      [1, 2, 3].map(() =>
        api(ctx.app, "POST", `/api/v1/applications/${appId}/shortlist`, {
          token: owner.token,
        }),
      ),
    );
    expect(shortlists.filter((r) => r.status === 200)).toHaveLength(1);
    expect(
      shortlists.filter((r) => r.body.error?.code === "INVALID_TRANSITION"),
    ).toHaveLength(2);

    const negotiationId = applied.body.data.negotiations[0].id;
    const accepted = await api(
      ctx.app,
      "POST",
      `/api/v1/negotiations/${negotiationId}/accept`,
      { token: owner.token },
    );
    expect(accepted.body.data.agreedPaise).toBe(1_000_000);

    // A resubmitted ID puts KYC back under review: selection waits for it.
    await prisma.talentProfile.update({
      where: { id: applicant.talentId },
      data: { kycStatus: "PENDING" },
    });
    const gate = await api(
      ctx.app,
      "POST",
      `/api/v1/applications/${appId}/select`,
      { token: owner.token },
    );
    expect(gate.body.error?.code).toBe("KYC_REQUIRED");
    await ctx.drain();
    expect(
      await prisma.notification.count({
        where: {
          memberId: applicant.memberId,
          type: "application.kyc_required",
        },
      }),
    ).toBe(1);

    await prisma.talentProfile.update({
      where: { id: applicant.talentId },
      data: { kycStatus: "APPROVED" },
    });
    const selected = await api(
      ctx.app,
      "POST",
      `/api/v1/applications/${appId}/select`,
      { token: owner.token },
    );
    expect(selected.body.data.status).toBe("SELECTED");
    const timeline = await api(
      ctx.app,
      "GET",
      `/api/v1/applications/${appId}/timeline`,
      { token: applicant.token },
    );
    expect(
      timeline.body.data.items.map((e: { toStatus: string }) => e.toStatus),
    ).toEqual(["APPLIED", "SHORTLISTED", "SELECTED"]);
    expect(
      (
        await api(ctx.app, "POST", `/api/v1/applications/${appId}/withdraw`, {
          token: applicant.token,
        })
      ).body.error?.code,
    ).toBe("INVALID_TRANSITION");
    await ctx.drain();
    expect(
      await prisma.notification.count({
        where: { memberId: applicant.memberId, type: "application.selected" },
      }),
    ).toBe(1);
  });

  it("declines the remaining applicants in bulk", async () => {
    const owner = await company(true);
    const id = await liveCollab(owner);
    for (let i = 0; i < 3; i += 1) {
      const t = await talent();
      await api(ctx.app, "POST", "/api/v1/applications", {
        token: t.token,
        headers: idem(),
        body: { listingId: id, disclosures: { ad: 1 } },
      });
    }
    expect(
      (
        await api(
          ctx.app,
          "POST",
          `/api/v1/listings/${id}/applicants/decline-remaining`,
          { token: owner.token },
        )
      ).status,
    ).toBe(202);
    await ctx.drain();
    expect(
      await prisma.application.count({
        where: { listingId: id, status: "DECLINED" },
      }),
    ).toBe(3);
  });

  it("sends one hourly applicant digest per listing", async () => {
    const owner = await company(true);
    const id = await liveCollab(owner);
    const t = await talent();
    await api(ctx.app, "POST", "/api/v1/applications", {
      token: t.token,
      headers: idem(),
      body: { listingId: id, disclosures: { ad: 1 } },
    });
    await prisma.application.updateMany({
      where: { listingId: id },
      data: { createdAt: new Date(Date.now() - 3_600_000) },
    });
    const { ApplicationsProcessor } = await import(
      "../src/modules/applications/applications.processor"
    );
    const processor = ctx.app.get(ApplicationsProcessor);
    await processor.digest();
    await processor.digest();
    expect(
      await prisma.notification.count({
        where: { memberId: owner.memberId, type: "applicants.new_digest" },
      }),
    ).toBe(1);
  });
});

describe("talent search and shortlists", () => {
  it("filters, hides minors from unverified companies and respects blocks", async () => {
    const incomplete = await signInPhone(ctx.app, "TALENT");
    const incompleteProfile = await prisma.talentProfile.findUniqueOrThrow({
      where: { memberId: incomplete.memberId },
      select: { id: true },
    });
    const adult = await talent();
    await prisma.talentCreatorDetails.upsert({
      where: { talentId: adult.talentId },
      create: { talentId: adult.talentId, nicheCodes: ["LIFESTYLE"] },
      update: { nicheCodes: ["LIFESTYLE"] },
    });
    const minor = await talent({ minor: true });
    const viewer = await company(false);
    const search = await api(ctx.app, "GET", "/api/v1/talent-search", {
      token: viewer.token,
      query: { categories: "ACTOR", city: String(city), sort: "followers" },
    });
    const ids = search.body.data.items.map((i: { id: string }) => i.id);
    expect(ids).toContain(adult.talentId);
    expect(ids).not.toContain(minor.talentId);
    expect(ids).not.toContain(incompleteProfile.id);
    expect(search.body.data.total).toBeGreaterThan(0);

    const byNicheText = await api(ctx.app, "GET", "/api/v1/talent-search", {
      token: viewer.token,
      query: { q: "Lifestyle" },
    });
    expect(
      byNicheText.body.data.items.map((i: { id: string }) => i.id),
    ).toContain(adult.talentId);

    const verified = await company(true);
    const asVerified = await api(ctx.app, "GET", "/api/v1/talent-search", {
      token: verified.token,
      query: { categories: "ACTOR" },
    });
    expect(
      asVerified.body.data.items.map((i: { id: string }) => i.id),
    ).toContain(minor.talentId);

    const named = await api(ctx.app, "GET", "/api/v1/talent-search", {
      token: viewer.token,
      query: { q: `Talent ${adult.memberId.slice(0, 5)}` },
    });
    expect(named.body.data.items[0]?.id).toBe(adult.talentId);

    await api(ctx.app, "POST", "/api/v1/blocks", {
      token: adult.token,
      body: { memberId: viewer.memberId },
    });
    const afterBlock = await api(ctx.app, "GET", "/api/v1/talent-search", {
      token: viewer.token,
      query: { categories: "ACTOR" },
    });
    expect(
      afterBlock.body.data.items.map((i: { id: string }) => i.id),
    ).not.toContain(adult.talentId);
    expect(
      (
        await api(ctx.app, "GET", `/api/v1/talent/${adult.talentId}`, {
          token: viewer.token,
        })
      ).status,
    ).toBe(404);

    const page1 = await api(ctx.app, "GET", "/api/v1/talent-search", {
      token: verified.token,
      query: { limit: "1", sort: "followers" },
    });
    const page2 = await api(ctx.app, "GET", "/api/v1/talent-search", {
      token: verified.token,
      query: {
        limit: "1",
        sort: "followers",
        cursor: page1.body.data.nextCursor,
      },
    });
    expect(page2.body.data.items[0]?.id).not.toBe(page1.body.data.items[0]?.id);
  });

  it("manages shortlists scoped to the company", async () => {
    const owner = await company(false);
    const t = await talent();
    const list = await api(ctx.app, "POST", "/api/v1/shortlists", {
      token: owner.token,
      body: { name: "Leads" },
    });
    expect(
      (
        await api(ctx.app, "POST", "/api/v1/shortlists", {
          token: owner.token,
          body: { name: "Leads" },
        })
      ).body.error?.code,
    ).toBe("DUPLICATE_KEY");
    expect(
      (
        await api(
          ctx.app,
          "PUT",
          `/api/v1/shortlists/${list.body.data.id}/items/${t.talentId}`,
          { token: owner.token, body: { note: "Great energy" } },
        )
      ).status,
    ).toBe(200);
    const got = await api(
      ctx.app,
      "GET",
      `/api/v1/shortlists/${list.body.data.id}`,
      { token: owner.token },
    );
    expect(got.body.data.items[0]).toMatchObject({
      talentId: t.talentId,
      note: "Great energy",
    });
    const other = await company(false);
    expect(
      (
        await api(ctx.app, "GET", `/api/v1/shortlists/${list.body.data.id}`, {
          token: other.token,
        })
      ).status,
    ).toBe(404);
  });
});
