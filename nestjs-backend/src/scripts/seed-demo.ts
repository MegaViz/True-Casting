import { ensureSandboxPack } from "../modules/billing/sandbox-pack";
/**
 * Staging demo data so the web (Phase 2) and mobile (Phase 3) teams can try
 * every flow: talents (adults + a minor), companies (verified + unverified),
 * listings in every status, applications in every status, a chat thread, a
 * ledger history and a report. Phones are OTP test numbers +91900000xxxx
 * (sign in with OTP_TEST_CODE). Idempotent by phone number.
 *
 * Refuses to run in production. Usage: npm run db:seed:demo
 */
import crypto from "node:crypto";
import type { ApplicationStatus, ListingStatus, Prisma } from "@prisma/client";
import { prisma } from "../config/db.config";
import { envConfig } from "../config/env.validation";
import { seedReferenceData } from "./reference-data";

if (envConfig.DEPLOY_ENV === "production") {
  throw new Error("The demo seed never runs in production");
}

const phone = (n: number) => `+919000000${String(n).padStart(3, "0")}`;

async function member(n: number, accountType: "TALENT" | "COMPANY") {
  const existing = await prisma.member.findUnique({
    where: { phoneE164: phone(n) },
  });
  if (existing) return existing;
  return prisma.member.create({
    data: {
      username: `demo_${n}`,
      firstName: "",
      phoneE164: phone(n),
      phoneVerifiedAt: new Date(),
      role: "member",
      accountType,
      onboardingStep: "DONE",
      consents: {
        create: [
          { kind: "TERMS", version: "1" },
          { kind: "PRIVACY", version: "1" },
        ],
      },
    },
  });
}

async function talent(
  n: number,
  name: string,
  options: { minor?: boolean; categories: string[]; kyc?: boolean },
) {
  const m = await member(n, "TALENT");
  const city = await prisma.city.findFirstOrThrow({
    where: { stateCode: "36" },
  });
  const dob = options.minor
    ? new Date(Date.UTC(new Date().getUTCFullYear() - 12, 4, 1))
    : new Date("1997-08-15");
  return prisma.talentProfile.upsert({
    where: { memberId: m.id },
    update: {},
    create: {
      memberId: m.id,
      handle: `demo_talent_${n}`,
      handles: { create: { handle: `demo_talent_${n}` } },
      displayName: name,
      gender: "FEMALE",
      dob,
      cityId: city.id,
      languageCodes: ["te", "en"],
      categoryCodes: options.categories,
      interestCodes: ["FASHION", "CINEMA"],
      isMinor: options.minor ?? false,
      guardianName: options.minor ? "Demo Parent" : null,
      guardianRelationship: options.minor ? "PARENT" : null,
      visibility: "VISIBLE",
      kycStatus: options.kyc ? "APPROVED" : "NOT_SUBMITTED",
      followersTotal: BigInt(10_000 * n),
      dayRatePaise: 1_500_000n,
      completeness: 80,
      creator: {
        create: {
          nicheCodes: ["FASHION"],
          rateCard: [{ deliverable: "IG_REEL", pricePaise: 800_000 }],
        },
      },
      casting: {
        create: {
          heightCm: 165,
          bodyType: "SLIM",
          screenAgeMin: options.minor ? 10 : 22,
          screenAgeMax: options.minor ? 13 : 30,
          sceneComfortConfirmed: true,
        },
      },
      socialAccounts: {
        create: [
          {
            platform: "INSTAGRAM",
            handle: `demo_talent_${n}`,
            followers: BigInt(10_000 * n),
          },
        ],
      },
    },
  });
}

async function company(n: number, name: string, verified: boolean) {
  const m = await member(n, "COMPANY");
  const city = await prisma.city.findFirstOrThrow({
    where: { stateCode: "36" },
  });
  const profile = await prisma.companyProfile.upsert({
    where: { memberId: m.id },
    update: {},
    create: {
      memberId: m.id,
      handle: `demo_company_${n}`,
      handles: { create: { handle: `demo_company_${n}` } },
      companyName: name,
      representativeName: "Demo Manager",
      designation: "Marketing lead",
      workEmail: `team${n}@demo-company.test`,
      workEmailVerifiedAt: new Date(),
      categoryCode: "D2C_BRAND",
      cityId: city.id,
      billingStateCode: "36",
      verificationStatus: verified ? "VERIFIED" : "NOT_SUBMITTED",
      verifiedAt: verified ? new Date() : null,
      wallet: { create: { balance: 0 } },
    },
  });
  const grants = await prisma.creditLedger.count({
    where: { companyId: profile.id },
  });
  if (grants === 0 && verified) {
    await prisma.$transaction([
      prisma.wallet.update({
        where: { companyId: profile.id },
        data: { balance: 5 },
      }),
      prisma.creditLedger.create({
        data: {
          companyId: profile.id,
          delta: 5,
          balanceAfter: 5,
          reason: "SIGNUP_GRANT",
          refType: "COMPANY",
          refId: profile.id,
          note: "Demo sign-up credits",
        },
      }),
    ]);
  }
  return profile;
}

async function listing(
  companyId: string,
  type: "COLLAB" | "CASTING",
  status: ListingStatus,
  title: string,
) {
  const existing = await prisma.listing.findFirst({
    where: { companyId, title },
  });
  if (existing) return existing;
  const city = await prisma.city.findFirstOrThrow({
    where: { stateCode: "36" },
  });
  const data: Prisma.ListingUncheckedCreateInput = {
    companyId,
    type,
    status,
    title,
    slug: `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${crypto.randomBytes(3).toString("hex")}`,
    description: `${title}: demo listing for staging. Apply with a short pitch.`,
    categoryCodes: type === "COLLAB" ? ["INFLUENCER"] : ["ACTOR"],
    languageCodes: ["te"],
    cityIds: [city.id],
    platforms: type === "COLLAB" ? ["INSTAGRAM"] : [],
    compensationType: "PAID",
    budgetMinPaise: 500_000n,
    budgetMaxPaise: 1_500_000n,
    deliverables: type === "COLLAB" ? [{ kind: "IG_REEL", count: 2 }] : [],
    applyBy: new Date(Date.now() + 14 * 86_400_000),
    sceneDisclosureConfirmed: type === "CASTING",
    projectType: type === "CASTING" ? ("WEB_SERIES" as const) : null,
    submittedAt: status === "DRAFT" ? null : new Date(),
    publishedAt: ["LIVE", "CLOSED", "COMPLETED"].includes(status)
      ? new Date()
      : null,
    rejectReason: status === "REJECTED" ? "Please add the deliverables" : null,
    hasChildRoles: type === "CASTING",
  };
  const created = await prisma.listing.create({ data });
  if (type === "CASTING") {
    await prisma.listingRole.createMany({
      data: [
        {
          listingId: created.id,
          title: "Lead",
          ageMin: 22,
          ageMax: 30,
          sort: 0,
        },
        {
          listingId: created.id,
          title: "Young lead",
          isChildRole: true,
          ageMin: 9,
          ageMax: 13,
          sort: 1,
        },
      ],
    });
  }
  return created;
}

async function main(): Promise<void> {
  await seedReferenceData(prisma, envConfig.SUPPORT_EMAIL);
  // Only the fake gateway may expose the QA pack. Never activate a real
  // payment product or change an administrator's existing price schedule.
  if (envConfig.PAYMENTS_PROVIDER === "fake") {
    await ensureSandboxPack(prisma);
  } else {
    await prisma.creditPack.updateMany({
      where: { code: "QA_SANDBOX_10" },
      data: { active: false },
    });
  }
  const asha = await talent(1, "Asha (demo)", {
    categories: ["INFLUENCER", "ACTOR"],
    kyc: true,
  });
  const ravi = await talent(2, "Ravi (demo)", { categories: ["ACTOR"] });
  const kid = await talent(3, "Chinni (demo minor)", {
    minor: true,
    categories: ["ACTOR"],
  });
  const verified = await company(101, "Glow Labs (demo, verified)", true);
  const unverified = await company(102, "Fresh Brew (demo, unverified)", false);

  const statuses: ListingStatus[] = [
    "DRAFT",
    "UNDER_REVIEW",
    "LIVE",
    "CLOSED",
    "COMPLETED",
    "REJECTED",
    "REMOVED",
  ];
  for (const status of statuses) {
    await listing(
      unverified.id,
      "COLLAB",
      status,
      `Collab ${status.toLowerCase()}`,
    );
  }
  const casting = await listing(verified.id, "CASTING", "LIVE", "Casting live");
  const collab = await listing(
    verified.id,
    "COLLAB",
    "LIVE",
    "Collab live (verified)",
  );

  const appStatuses: [string, ApplicationStatus][] = [
    [asha.id, "SELECTED"],
    [ravi.id, "SHORTLISTED"],
  ];
  for (const [talentId, status] of appStatuses) {
    await prisma.application.upsert({
      where: {
        id:
          (
            await prisma.application.findFirst({
              where: { listingId: collab.id, talentId },
            })
          )?.id ?? crypto.randomUUID(),
      },
      update: {},
      create: {
        listingId: collab.id,
        talentId,
        companyId: verified.id,
        status,
        quotePaise: 900_000n,
        pitch: "Demo pitch",
        profileSnapshot: {},
        adDisclosureVersion: 1,
        adDisclosureAcceptedAt: new Date(),
        events: {
          create: [
            { toStatus: "APPLIED", actorKind: "TALENT" },
            { fromStatus: "APPLIED", toStatus: status, actorKind: "COMPANY" },
          ],
        },
      },
    });
  }
  const childRole = await prisma.listingRole.findFirst({
    where: { listingId: casting.id, isChildRole: true },
  });
  if (
    childRole &&
    !(await prisma.application.findFirst({
      where: { listingId: casting.id, talentId: kid.id },
    }))
  ) {
    await prisma.application.create({
      data: {
        listingId: casting.id,
        roleId: childRole.id,
        talentId: kid.id,
        companyId: verified.id,
        profileSnapshot: {},
        sceneDisclosureVersion: 1,
        sceneDisclosureAcceptedAt: new Date(),
        guardianNoticeAckAt: new Date(),
        events: { create: [{ toStatus: "APPLIED", actorKind: "TALENT" }] },
      },
    });
  }

  const companyMember = await prisma.companyProfile.findUniqueOrThrow({
    where: { id: verified.id },
  });
  const existingThread = await prisma.chatThread.findFirst({
    where: { listingId: collab.id, talentId: asha.id },
  });
  if (!existingThread) {
    await prisma.chatThread.create({
      data: {
        listingId: collab.id,
        companyId: verified.id,
        talentId: asha.id,
        companyMemberId: companyMember.memberId,
        talentMemberId: asha.memberId,
        refundDueAt: new Date(Date.now() + 72 * 3_600_000),
        firstCompanyMsgAt: new Date(),
        firstTalentReplyAt: new Date(),
        refundStatus: "NOT_DUE",
        contactsRevealedAt: new Date(),
        messages: {
          create: [
            {
              senderMemberId: companyMember.memberId,
              bodyMasked: "Hi Asha, loved your reels!",
            },
            {
              senderMemberId: asha.memberId,
              bodyMasked: "Thank you! Happy to collaborate.",
            },
          ],
        },
        readStates: {
          create: [
            { memberId: companyMember.memberId },
            { memberId: asha.memberId },
          ],
        },
      },
    });
  }
  // biome-ignore lint/suspicious/noConsole: CLI script output
  console.log(
    "Demo data ready. Sign in with +919000000001 (talent) or +919000000101 (company) and OTP_TEST_CODE.",
  );
}

main()
  .catch((error) => {
    // biome-ignore lint/suspicious/noConsole: CLI script output
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
