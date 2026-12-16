import sharp from "sharp";
import { envConfig } from "../src/config/env.validation";
import { gstinCheckDigit } from "../src/integrations/identity-local";
import {
  api,
  closeContext,
  createTestContext,
  hasFfmpeg,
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
let hyderabad: number;

const jpeg = (width = 800, height = 600) =>
  sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 200, g: 40, b: 60 },
    },
  })
    .jpeg()
    .withMetadata({ exif: { IFD0: { Copyright: "secret-exif" } } })
    .toBuffer();
const pdf = () =>
  Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF");
const gstin = (pan = "AABCU9603R") =>
  `36${pan}1Z${gstinCheckDigit(`36${pan}1Z`)}`;

beforeAll(async () => {
  ctx = await createTestContext();
  hyderabad = (
    await prisma.city.findFirstOrThrow({
      where: { stateCode: "36" },
      orderBy: { sort: "asc" },
    })
  ).id;
});
afterAll(closeContext);

const basic = (dob = "1998-04-10", extra: Record<string, unknown> = {}) => ({
  displayName: "Asha Rao",
  gender: "FEMALE",
  dob,
  cityId: hyderabad,
  languageCodes: ["te", "en"],
  bio: "Actor and model. Call me 98480 22222",
  ...extra,
});

async function completeCastingTalent(session: Session) {
  const t = session.token;
  expect(
    (
      await api(ctx.app, "PUT", "/api/v1/talent/me/basic", {
        token: t,
        body: basic(),
      })
    ).status,
  ).toBe(200);
  expect(
    (
      await api(ctx.app, "PUT", "/api/v1/talent/me/categories", {
        token: t,
        body: { categoryCodes: ["ACTOR"] },
      })
    ).status,
  ).toBe(200);
  expect(
    (
      await api(ctx.app, "PUT", "/api/v1/talent/me/interests", {
        token: t,
        body: { interestCodes: ["CINEMA"] },
      })
    ).status,
  ).toBe(200);
  const casting = await api(ctx.app, "PUT", "/api/v1/talent/me/casting", {
    token: t,
    body: {
      heightCm: 165,
      bodyType: "SLIM",
      screenAgeMin: 20,
      screenAgeMax: 28,
      sceneComfortCodes: [],
      sceneComfortConfirmed: true,
      skills: ["Kuchipudi"],
    },
  });
  expect(casting.status).toBe(200);
  for (let position = 0; position < 3; position += 1) {
    const mediaId = await uploadMedia(ctx, session, {
      kind: "CASTING_PHOTO",
      mime: "image/jpeg",
      body: await jpeg(),
    });
    const attach = await api(
      ctx.app,
      "PUT",
      `/api/v1/talent/me/media/CASTING_PHOTO/${position}`,
      { token: t, body: { mediaId } },
    );
    expect(attach.status).toBe(200);
  }
  const rates = await api(ctx.app, "PUT", "/api/v1/talent/me/rates", {
    token: t,
    body: { dayRatePaise: 1_500_000 },
  });
  expect(rates.status).toBe(200);
  return rates.body.data;
}

describe("talent onboarding", () => {
  it("walks every profile step to the required ID upload, masks contacts in the bio and denormalises rates", async () => {
    const session = await signInPhone(ctx.app, "TALENT");
    const steps: string[] = [];
    steps.push(
      (
        await api(ctx.app, "GET", "/api/v1/me/onboarding", {
          token: session.token,
        })
      ).body.data.step,
    );
    const profile = await completeCastingTalent(session);
    steps.push(profile.onboarding.step);
    // The ID upload is required: accounts are approved by an admin.
    expect(steps).toEqual(["BASIC_DETAILS", "KYC"]);
    expect(profile.bio).toContain("[number hidden]");
    expect(profile.dayRatePaise).toBe(1_500_000);
    expect(profile.media.castingPhotos).toHaveLength(3);
    const member = await prisma.member.findUniqueOrThrow({
      where: { id: session.memberId },
    });
    expect(member.onboardingStep).toBe("KYC");
  });

  it("creator tab needs social stats, a niche and two sample reels", async () => {
    const session = await signInPhone(ctx.app, "TALENT");
    const t = session.token;
    await api(ctx.app, "PUT", "/api/v1/talent/me/basic", {
      token: t,
      body: basic(),
    });
    await api(ctx.app, "PUT", "/api/v1/talent/me/categories", {
      token: t,
      body: { categoryCodes: ["INFLUENCER"] },
    });
    await api(ctx.app, "PUT", "/api/v1/talent/me/interests", {
      token: t,
      body: { interestCodes: ["FASHION"] },
    });
    const creator = await api(ctx.app, "PUT", "/api/v1/talent/me/creator", {
      token: t,
      body: {
        nicheCodes: ["FASHION"],
        rateCard: [{ deliverable: "IG_REEL", pricePaise: 800_000 }],
      },
    });
    expect(creator.body.data.onboarding.step).toBe("CREATOR");
    const social = await api(
      ctx.app,
      "PUT",
      "/api/v1/talent/me/social/INSTAGRAM",
      { token: t, body: { handle: "@asha.creates", followers: 52_000 } },
    );
    expect(social.body.data.social[0]).toMatchObject({
      handle: "asha.creates",
      badge: "self_reported",
    });
    expect(social.body.data.followersTotal).toBe(52_000);
    expect(social.body.data.minRatePaise).toBe(800_000);
    const smuggled = await api(
      ctx.app,
      "PUT",
      "/api/v1/talent/me/social/YOUTUBE",
      { token: t, body: { handle: "call 9848022222", followers: 1 } },
    );
    expect(smuggled.status).toBe(422);

    const badLink = await api(ctx.app, "PUT", "/api/v1/talent/me/creator", {
      token: t,
      body: {
        nicheCodes: ["FASHION"],
        sampleReelUrls: ["https://evil.example/x"],
      },
    });
    expect(badLink.status).toBe(422);
    const linked = await api(ctx.app, "PUT", "/api/v1/talent/me/creator", {
      token: t,
      body: {
        nicheCodes: ["FASHION"],
        rateCard: [{ deliverable: "IG_REEL", pricePaise: 800_000 }],
        sampleReelUrls: [
          "https://www.instagram.com/reel/abc/",
          "https://youtu.be/xyz",
        ],
      },
    });
    expect(linked.status).toBe(200);
    expect(linked.body.data.creator.sampleReelUrls).toHaveLength(2);
    expect(linked.body.data.onboarding.step).not.toBe("CREATOR");
  });

  it("validates catalog codes", async () => {
    const session = await signInPhone(ctx.app, "TALENT");
    const bad = await api(ctx.app, "PUT", "/api/v1/talent/me/categories", {
      token: session.token,
      body: { categoryCodes: ["ASTRONAUT"] },
    });
    expect(bad.status).toBe(422);
    expect(bad.body.error?.details).toHaveProperty("categoryCodes");
  });
});

describe("minors", () => {
  it("requires guardian details and hides the profile until consent", async () => {
    const session = await signInPhone(ctx.app, "TALENT");
    const childDob = `${new Date().getUTCFullYear() - 12}-01-15`;
    const missing = await api(ctx.app, "PUT", "/api/v1/talent/me/basic", {
      token: session.token,
      body: basic(childDob),
    });
    expect(missing.body.error?.code).toBe("GUARDIAN_DETAILS_REQUIRED");
    const ok = await api(ctx.app, "PUT", "/api/v1/talent/me/basic", {
      token: session.token,
      body: basic(childDob, {
        guardian: { name: "Lakshmi Rao", relationship: "PARENT" },
      }),
    });
    expect(ok.body.data).toMatchObject({
      isMinor: true,
      visibility: "HIDDEN_PENDING_CONSENT",
    });

    // Minors' uploads go to the private bucket.
    const refreshed = await refreshMobile(ctx.app, session);
    const photo = await uploadMedia(ctx, refreshed, {
      kind: "PROFILE_PHOTO",
      mime: "image/jpeg",
      body: await jpeg(),
    });
    expect(
      (await prisma.mediaAsset.findUniqueOrThrow({ where: { id: photo } }))
        .bucket,
    ).toBe("PRIVATE_MEDIA");

    const company = await signInPhone(ctx.app, "COMPANY");
    const view = await api(
      ctx.app,
      "GET",
      `/api/v1/talent/${ok.body.data.id}`,
      { token: company.token },
    );
    expect(view.status).toBe(404);
  });
});

describe("media pipeline", () => {
  it("finishes new and abandoned development uploads without a worker", async () => {
    const session = await signInPhone(ctx.app, "TALENT");
    const requester = await signInPhone(ctx.app, "TALENT");
    const image = {
      kind: "PROFILE_PHOTO",
      mime: "image/jpeg",
      body: await jpeg(),
    };
    const drain = jest.spyOn(ctx, "drain").mockResolvedValue(undefined);
    const deployEnv = envConfig.DEPLOY_ENV;
    const status = (mediaId: string, token: string) =>
      api(ctx.app, "GET", `/api/v1/media/${mediaId}`, { token });
    const waitForReady = async (readStatus: () => Promise<string>) => {
      const deadline = Date.now() + 5_000;
      do {
        const current = await readStatus();
        if (current === "READY") return;
        expect(["UPLOADED", "PROCESSING"]).toContain(current);
        await new Promise((resolve) => setTimeout(resolve, 100));
      } while (Date.now() < deadline);
      throw new Error("Media did not become READY");
    };
    try {
      const abandoned = await uploadMedia(ctx, session, image);
      await prisma.mediaAsset.update({
        where: { id: abandoned },
        data: {
          status: "PROCESSING",
          updatedAt: new Date(Date.now() - 11 * 60_000),
        },
      });

      envConfig.DEPLOY_ENV = "development";
      expect((await status(abandoned, requester.token)).status).toBe(404);
      const fresh = await uploadMedia(ctx, session, image);
      await waitForReady(
        async () =>
          (await prisma.mediaAsset.findUniqueOrThrow({ where: { id: fresh } }))
            .status,
      );
      await waitForReady(async () => {
        const response = await status(abandoned, session.token);
        expect(response.status).toBe(200);
        return response.body.data.status;
      });
    } finally {
      envConfig.DEPLOY_ENV = deployEnv;
      drain.mockRestore();
    }
  });

  it("strips EXIF, creates WebP variants and reports READY", async () => {
    const session = await signInPhone(ctx.app, "TALENT");
    const mediaId = await uploadMedia(ctx, session, {
      kind: "CASTING_PHOTO",
      mime: "image/jpeg",
      body: await jpeg(1600, 1200),
    });
    const media = await prisma.mediaAsset.findUniqueOrThrow({
      where: { id: mediaId },
    });
    expect(media.status).toBe("READY");
    expect(media.width).toBe(1600);
    expect(Object.keys(media.variants as object).sort()).toEqual([
      "w1280",
      "w320",
      "w720",
    ]);
    // The sanitised copy lives at a server-only key; the presigned upload key is gone.
    expect(media.objectKey).toMatch(/\.clean\.\d+\.jpg$/);
    expect(
      await ctx.storage.head(
        "tc-public",
        media.objectKey.replace(/\.clean\.\d+\.jpg$/, ""),
      ),
    ).toBeNull();
    const stored = await ctx.storage.getObject("tc-public", media.objectKey);
    expect(stored.toString("latin1")).not.toContain("secret-exif");
    expect((await sharp(stored).metadata()).exif).toBeUndefined();
    const view = await api(ctx.app, "GET", `/api/v1/media/${mediaId}`, {
      token: session.token,
    });
    expect(view.body.data.url).toMatch(/^https:\/\//);
  });

  it("fails content that does not match its declared type", async () => {
    const session = await signInPhone(ctx.app, "TALENT");
    const mediaId = await uploadMedia(ctx, session, {
      kind: "CASTING_PHOTO",
      mime: "image/png",
      body: await jpeg(),
    });
    const media = await prisma.mediaAsset.findUniqueOrThrow({
      where: { id: mediaId },
    });
    expect(media).toMatchObject({
      status: "FAILED",
      failureReason: "content_mismatch",
    });
  });

  it("refuses oversize declarations and uploads, and enforces kinds per account type", async () => {
    const session = await signInPhone(ctx.app, "TALENT");
    const declared = await api(ctx.app, "POST", "/api/v1/media/uploads", {
      token: session.token,
      body: {
        kind: "CASTING_PHOTO",
        mime: "image/jpeg",
        sizeBytes: 11 * 1024 * 1024,
      },
    });
    expect(declared.body.error?.code).toBe("MEDIA_TOO_LARGE");
    const wrongKind = await api(ctx.app, "POST", "/api/v1/media/uploads", {
      token: session.token,
      body: { kind: "LOGO", mime: "image/jpeg", sizeBytes: 1000 },
    });
    expect(wrongKind.body.error?.code).toBe("MEDIA_KIND_NOT_ALLOWED");

    // Declared small, uploaded big: HEAD catches it and the object is deleted.
    const created = await api(ctx.app, "POST", "/api/v1/media/uploads", {
      token: session.token,
      body: { kind: "SELFIE", mime: "image/jpeg", sizeBytes: 1000 },
    });
    const media = await prisma.mediaAsset.findUniqueOrThrow({
      where: { id: created.body.data.mediaId },
    });
    await ctx.storage.putObject(
      "tc-private",
      media.objectKey,
      Buffer.alloc(11 * 1024 * 1024, 1),
      "image/jpeg",
    );
    const complete = await api(
      ctx.app,
      "POST",
      `/api/v1/media/uploads/${media.id}/complete`,
      { token: session.token, body: {} },
    );
    expect(complete.body.error?.code).toBe("MEDIA_TOO_LARGE");
    expect(await ctx.storage.head("tc-private", media.objectKey)).toBeNull();
  });

  it("supports resumable multipart uploads", async () => {
    const session = await signInPhone(ctx.app, "TALENT");
    const body = Buffer.concat([
      Buffer.from([0, 0, 0, 0x18]),
      Buffer.from("ftypmp42"),
      Buffer.alloc(17 * 1024 * 1024, 5),
    ]);
    const created = await api(ctx.app, "POST", "/api/v1/media/uploads", {
      token: session.token,
      body: { kind: "SAMPLE_REEL", mime: "video/mp4", sizeBytes: body.length },
    });
    expect(created.body.data.upload.method).toBe("MULTIPART");
    expect(created.body.data.upload.parts).toHaveLength(3);
    const reissued = await api(
      ctx.app,
      "POST",
      `/api/v1/media/uploads/${created.body.data.mediaId}/parts`,
      { token: session.token, body: { partNumbers: [2] } },
    );
    expect(reissued.body.data.parts).toHaveLength(1);
    const outOfRange = await api(
      ctx.app,
      "POST",
      `/api/v1/media/uploads/${created.body.data.mediaId}/parts`,
      { token: session.token, body: { partNumbers: [9] } },
    );
    expect(outOfRange.status).toBe(422);
  });

  it("probes videos: duration, poster frame and the per-kind length limit", async () => {
    if (!hasFfmpeg()) return;
    const session = await signInPhone(ctx.app, "TALENT");
    const ok = await uploadMedia(ctx, session, {
      kind: "SAMPLE_REEL",
      mime: "video/mp4",
      body: testVideo(3),
    });
    const reel = await prisma.mediaAsset.findUniqueOrThrow({
      where: { id: ok },
    });
    expect(reel).toMatchObject({ status: "READY", width: 160, height: 120 });
    expect(reel.durationMs).toBeGreaterThanOrEqual(2900);
    expect(reel.variants).toHaveProperty("poster");
    const long = await uploadMedia(ctx, session, {
      kind: "SAMPLE_REEL",
      mime: "video/mp4",
      body: testVideo(95),
    });
    expect(
      await prisma.mediaAsset.findUniqueOrThrow({ where: { id: long } }),
    ).toMatchObject({ status: "FAILED", failureReason: "too_long" });
  });

  it("strips GPS and device metadata from videos and drops the upload key", async () => {
    if (!hasFfmpeg()) return;
    const { execFileSync } = await import("node:child_process");
    const fs = await import("node:fs");
    const os = await import("node:os");
    const path = await import("node:path");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tc-meta-"));
    try {
      const plain = path.join(dir, "plain.mp4");
      const tagged = path.join(dir, "tagged.mp4");
      fs.writeFileSync(plain, testVideo(2));
      execFileSync("ffmpeg", [
        "-v",
        "error",
        "-i",
        plain,
        "-metadata",
        "location=+17.3850+078.4867/",
        "-metadata",
        "com.apple.quicktime.model=iPhone",
        "-c",
        "copy",
        "-y",
        tagged,
      ]);
      const tags = (file: string) =>
        execFileSync("ffprobe", [
          "-v",
          "error",
          "-show_entries",
          "format_tags",
          "-of",
          "json",
          file,
        ]).toString();
      expect(tags(tagged)).toContain("location");

      const session = await signInPhone(ctx.app, "TALENT");
      const id = await uploadMedia(ctx, session, {
        kind: "SHOWREEL",
        mime: "video/mp4",
        body: fs.readFileSync(tagged),
      });
      const reel = await prisma.mediaAsset.findUniqueOrThrow({
        where: { id },
      });
      expect(reel.status).toBe("READY");
      expect(reel.objectKey).toMatch(/\.clean\.\d+\.mp4$/);
      expect(
        await ctx.storage.head(
          "tc-public",
          reel.objectKey.replace(/\.clean\.\d+\.mp4$/, ""),
        ),
      ).toBeNull();
      const cleaned = path.join(dir, "cleaned.mp4");
      fs.writeFileSync(
        cleaned,
        await ctx.storage.getObject("tc-public", reel.objectKey),
      );
      expect(tags(cleaned)).not.toMatch(/location|quicktime|iPhone/i);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("never exposes another member's private media (BOLA)", async () => {
    const owner = await signInPhone(ctx.app, "TALENT");
    const other = await signInPhone(ctx.app, "TALENT");
    const mediaId = await uploadMedia(ctx, owner, {
      kind: "SELFIE",
      mime: "image/jpeg",
      body: await jpeg(),
    });
    expect(
      (
        await api(ctx.app, "GET", `/api/v1/media/${mediaId}`, {
          token: other.token,
        })
      ).status,
    ).toBe(404);
    const attach = await api(
      ctx.app,
      "PUT",
      "/api/v1/talent/me/media/PORTFOLIO/0",
      { token: other.token, body: { mediaId } },
    );
    expect(attach.body.error?.code).toBe("MEDIA_NOT_READY");
  });
});

describe("company profile and work email", () => {
  it("completes the profile and verifies the work email with an emailed code", async () => {
    const session = await signInPhone(ctx.app, "COMPANY");
    const put = await api(ctx.app, "PUT", "/api/v1/company/me", {
      token: session.token,
      body: {
        companyName: "Glow Labs",
        representativeName: "Ravi",
        designation: "Brand manager",
        workEmail: "ravi@glowlabs.in",
        categoryCode: "D2C_BRAND",
        cityId: hyderabad,
      },
    });
    expect(put.status).toBe(200);
    // Business proof is the remaining required step.
    expect(put.body.data.onboarding.step).toBe("VERIFICATION");
    expect(put.body.data.billingStateCode).toBe("36");

    ctx.emails.length = 0;
    expect(
      (
        await api(ctx.app, "POST", "/api/v1/company/me/work-email/send-code", {
          token: session.token,
        })
      ).status,
    ).toBe(200);
    await ctx.drain();
    const mail = ctx.emails.find((e) => e.to === "ravi@glowlabs.in");
    const code = mail?.text.match(/\b(\d{6})\b/)?.[1] as string;
    expect(code).toMatch(/^\d{6}$/);
    expect(
      (
        await api(ctx.app, "POST", "/api/v1/company/me/work-email/verify", {
          token: session.token,
          body: { code: "000000" },
        })
      ).status,
    ).toBe(401);
    const verified = await api(
      ctx.app,
      "POST",
      "/api/v1/company/me/work-email/verify",
      { token: session.token, body: { code } },
    );
    expect(verified.body.data).toMatchObject({
      workEmailVerified: true,
      onboarding: { step: "VERIFICATION" },
    });
  });

  it("flags free-mail work addresses", async () => {
    const session = await signInPhone(ctx.app, "COMPANY");
    const put = await api(ctx.app, "PUT", "/api/v1/company/me", {
      token: session.token,
      body: {
        companyName: "Solo",
        representativeName: "Ravi",
        designation: "Owner",
        workEmail: "ravi@gmail.com",
        categoryCode: "AD_AGENCY",
        cityId: hyderabad,
      },
    });
    expect(put.body.data.workEmailIsFreemail).toBe(true);
  });

  it("keeps account types apart", async () => {
    const talent = await signInPhone(ctx.app, "TALENT");
    expect(
      (await api(ctx.app, "GET", "/api/v1/company/me", { token: talent.token }))
        .body.error?.code,
    ).toBe("ACCOUNT_TYPE_REQUIRED");
  });
});

describe("verification, KYC and guardian consent", () => {
  it("accepts a business proof without a GSTIN or designation", async () => {
    const company = await signInPhone(ctx.app, "COMPANY");
    const put = await api(ctx.app, "PUT", "/api/v1/company/me", {
      token: company.token,
      body: {
        companyName: "Proof Only Co",
        representativeName: "Asha",
        workEmail: "asha@proofonly.in",
        categoryCode: "D2C_BRAND",
        cityId: hyderabad,
      },
    });
    expect(put.status).toBe(200);
    expect(put.body.data.onboarding.step).toBe("VERIFICATION");
    const me = await api(ctx.app, "GET", "/api/v1/me", {
      token: company.token,
    });
    expect(me.body.data.user.firstName).toBe("Asha");
    const doc = await uploadMedia(ctx, company, {
      kind: "VERIFICATION_DOC",
      mime: "application/pdf",
      body: pdf(),
    });
    const submit = await api(
      ctx.app,
      "POST",
      "/api/v1/company/me/verification",
      { token: company.token, body: { documentMediaIds: [doc] } },
    );
    expect(submit.status).toBe(201);
    expect(submit.body.data.gstin).toBeNull();
    const onboarding = await api(ctx.app, "GET", "/api/v1/me/onboarding", {
      token: company.token,
    });
    expect(onboarding.body.data.step).toBe("DONE");
  });

  it("verifies a company once, grants sign-up credits once and audits document views", async () => {
    const admin = await staffSession(ctx.app, "Support");
    const company = await signInPhone(ctx.app, "COMPANY");
    const invalid = await api(
      ctx.app,
      "POST",
      "/api/v1/company/me/verification",
      {
        token: company.token,
        body: { gstin: "36AABCU9603R1ZX", documentMediaIds: [] },
      },
    );
    expect(invalid.status).toBe(422);
    const doc = await uploadMedia(ctx, company, {
      kind: "VERIFICATION_DOC",
      mime: "application/pdf",
      body: pdf(),
    });
    const submit = await api(
      ctx.app,
      "POST",
      "/api/v1/company/me/verification",
      {
        token: company.token,
        body: { gstin: gstin(), documentMediaIds: [doc] },
      },
    );
    expect(submit.status).toBe(201);
    const second = await api(
      ctx.app,
      "POST",
      "/api/v1/company/me/verification",
      {
        token: company.token,
        body: { gstin: gstin(), documentMediaIds: [doc] },
      },
    );
    expect(second.body.error?.code).toBe("VERIFICATION_ALREADY_OPEN");

    const queue = await api(
      ctx.app,
      "GET",
      "/api/v1/admin/verifications/companies",
      { token: admin.token },
    );
    expect(queue.body.data.items.map((i: { id: string }) => i.id)).toContain(
      submit.body.data.id,
    );
    const detail = await api(
      ctx.app,
      "GET",
      `/api/v1/admin/verifications/companies/${submit.body.data.id}`,
      { token: admin.token },
    );
    expect(detail.body.data.documents).toHaveLength(1);
    expect(
      await prisma.auditLog.count({
        where: { action: "documents.view", entityId: submit.body.data.id },
      }),
    ).toBe(1);

    const [a, b] = await Promise.all([
      api(
        ctx.app,
        "POST",
        `/api/v1/admin/verifications/companies/${submit.body.data.id}/approve`,
        { token: admin.token },
      ),
      api(
        ctx.app,
        "POST",
        `/api/v1/admin/verifications/companies/${submit.body.data.id}/approve`,
        { token: admin.token },
      ),
    ]);
    expect(
      [a.status, b.status].filter((s) => s === 200).length,
    ).toBeGreaterThanOrEqual(1);
    const again = await api(
      ctx.app,
      "POST",
      `/api/v1/admin/verifications/companies/${submit.body.data.id}/approve`,
      { token: admin.token },
    );
    expect(again.status).toBe(200);
    const companyRow = await prisma.companyProfile.findUniqueOrThrow({
      where: { memberId: company.memberId },
      include: { wallet: true },
    });
    expect(companyRow.verificationStatus).toBe("VERIFIED");
    expect(companyRow.wallet?.balance).toBe(5);
    expect(
      await prisma.creditLedger.count({
        where: { companyId: companyRow.id, reason: "SIGNUP_GRANT" },
      }),
    ).toBe(1);

    await ctx.drain();
    expect(
      await prisma.notification.count({
        where: { memberId: company.memberId, type: "company.verified" },
      }),
    ).toBe(1);
    // The verified flag reaches the session snapshot immediately.
    expect(
      (await api(ctx.app, "GET", "/api/v1/me", { token: company.token })).body
        .data.profile.verified,
    ).toBe(true);
  });

  it("requires a reason to reject", async () => {
    const admin = await staffSession(ctx.app, "Admin");
    const company = await signInPhone(ctx.app, "COMPANY");
    const doc = await uploadMedia(ctx, company, {
      kind: "VERIFICATION_DOC",
      mime: "application/pdf",
      body: pdf(),
    });
    const submit = await api(
      ctx.app,
      "POST",
      "/api/v1/company/me/verification",
      {
        token: company.token,
        body: { gstin: gstin("AAACR5055K"), documentMediaIds: [doc] },
      },
    );
    const noReason = await api(
      ctx.app,
      "POST",
      `/api/v1/admin/verifications/companies/${submit.body.data.id}/reject`,
      { token: admin.token, body: {} },
    );
    expect(noReason.status).toBe(422);
    const rejected = await api(
      ctx.app,
      "POST",
      `/api/v1/admin/verifications/companies/${submit.body.data.id}/reject`,
      { token: admin.token, body: { reason: "Document is blurry" } },
    );
    expect(rejected.status).toBe(200);
    const status = await api(
      ctx.app,
      "GET",
      "/api/v1/company/me/verification",
      { token: company.token },
    );
    expect(status.body.data).toMatchObject({
      status: "REJECTED",
      latest: { reason: "Document is blurry" },
    });
  });

  it("makes a minor visible to verified companies only after guardian KYC and consent", async () => {
    const admin = await staffSession(ctx.app, "Admin");
    const guardian = await signInPhone(ctx.app, "TALENT");
    const childDob = `${new Date().getUTCFullYear() - 10}-06-01`;
    const profile = await api(ctx.app, "PUT", "/api/v1/talent/me/basic", {
      token: guardian.token,
      body: basic(childDob, {
        guardian: { name: "Lakshmi", relationship: "PARENT" },
      }),
    });
    const session = await refreshMobile(ctx.app, guardian);
    const selfKyc = await api(ctx.app, "POST", "/api/v1/kyc/submissions", {
      token: session.token,
      body: {
        subject: "SELF",
        docType: "AADHAAR",
        idLast4: "1234",
        docMediaIds: [
          await uploadMedia(ctx, session, {
            kind: "KYC_DOC",
            mime: "application/pdf",
            body: pdf(),
          }),
        ],
      },
    });
    expect(selfKyc.status).toBe(422);

    const submissions: string[] = [];
    for (const subject of ["GUARDIAN", "CHILD"]) {
      const docId = await uploadMedia(ctx, session, {
        kind: "KYC_DOC",
        mime: "application/pdf",
        body: pdf(),
      });
      const kyc = await api(ctx.app, "POST", "/api/v1/kyc/submissions", {
        token: session.token,
        body: {
          subject,
          docType: "AADHAAR",
          idLast4: "4321",
          docMediaIds: [docId],
        },
      });
      expect(kyc.status).toBe(201);
      submissions.push(kyc.body.data.id);
    }
    const proof = await uploadMedia(ctx, session, {
      kind: "KYC_DOC",
      mime: "application/pdf",
      body: pdf(),
    });
    const consent = await api(ctx.app, "POST", "/api/v1/guardian-consent", {
      token: session.token,
      body: {
        guardianName: "Lakshmi",
        relationship: "PARENT",
        relationshipProofMediaId: proof,
        consentTextVersion: 1,
      },
    });
    expect(consent.status).toBe(201);

    const early = await api(
      ctx.app,
      "POST",
      `/api/v1/admin/verifications/minors/${profile.body.data.id}/approve`,
      { token: admin.token },
    );
    expect(early.body.error?.code).toBe("KYC_SUBMISSION_REQUIRED");
    for (const id of submissions) {
      expect(
        (
          await api(
            ctx.app,
            "POST",
            `/api/v1/admin/verifications/kyc/${id}/approve`,
            { token: admin.token },
          )
        ).status,
      ).toBe(200);
    }
    expect(
      (
        await api(
          ctx.app,
          "POST",
          `/api/v1/admin/verifications/minors/${profile.body.data.id}/approve`,
          { token: admin.token },
        )
      ).status,
    ).toBe(200);

    const unverified = await signInPhone(ctx.app, "COMPANY");
    expect(
      (
        await api(ctx.app, "GET", `/api/v1/talent/${profile.body.data.id}`, {
          token: unverified.token,
        })
      ).status,
    ).toBe(404);
    await prisma.companyProfile.update({
      where: { memberId: unverified.memberId },
      data: { verificationStatus: "VERIFIED" },
    });
    const verified = await refreshMobile(ctx.app, { ...unverified });
    await ctx.app
      .get((await import("../src/core/session/session.service")).SessionService)
      .refreshMember(unverified.memberId);
    const visible = await api(
      ctx.app,
      "GET",
      `/api/v1/talent/${profile.body.data.id}`,
      { token: verified.token },
    );
    expect(visible.status).toBe(200);
    expect(JSON.stringify(visible.body.data)).not.toMatch(/\+91|phone/i);
  });

  it("validates full ID numbers without storing them", async () => {
    const session = await signInPhone(ctx.app, "TALENT");
    await api(ctx.app, "PUT", "/api/v1/talent/me/basic", {
      token: session.token,
      body: basic(),
    });
    const docId = await uploadMedia(ctx, session, {
      kind: "KYC_DOC",
      mime: "application/pdf",
      body: pdf(),
    });
    const bad = await api(ctx.app, "POST", "/api/v1/kyc/submissions", {
      token: session.token,
      body: {
        subject: "SELF",
        docType: "PAN",
        idLast4: "234F",
        idNumber: "ABCXE1234F",
        docMediaIds: [docId],
      },
    });
    expect(bad.body.error?.code).toBe("ID_NUMBER_INVALID");
    const good = await api(ctx.app, "POST", "/api/v1/kyc/submissions", {
      token: session.token,
      body: {
        subject: "SELF",
        docType: "PAN",
        idLast4: "234F",
        idNumber: "ABCPE1234F",
        docMediaIds: [docId],
      },
    });
    expect(good.status).toBe(201);
    const row = await prisma.kycSubmission.findUniqueOrThrow({
      where: { id: good.body.data.id },
    });
    expect(JSON.stringify(row)).not.toContain("ABCPE1234F");
    expect(row.idHash).toMatch(/^[a-f0-9]{64}$/);
  });
});
