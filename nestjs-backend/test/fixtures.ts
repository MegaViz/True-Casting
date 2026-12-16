/** Ready-made members and listings for e2e suites (onboarding is covered elsewhere). */
import crypto from "node:crypto";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import type { Prisma } from "@prisma/client";
import { SessionService } from "../src/core/session/session.service";
import {
  api,
  idem,
  prisma,
  refreshMobile,
  type Session,
  signInPhone,
} from "./harness";

export type Company = Session & { companyId: string };
export type Talent = Session & { talentId: string };

export async function makeCompany(
  app: NestFastifyApplication,
  options: { credits?: number; verified?: boolean } = {},
): Promise<Company> {
  const session = await signInPhone(app, "COMPANY");
  const company = await prisma.companyProfile.update({
    where: { memberId: session.memberId },
    data: {
      companyName: `Lens Studio ${session.memberId.slice(-4)}`,
      representativeName: "Asha Rao",
      billingStateCode: "36",
      verificationStatus:
        options.verified === false ? "NOT_SUBMITTED" : "VERIFIED",
    },
  });
  await prisma.member.update({
    where: { id: session.memberId },
    data: { onboardingStep: "DONE" },
  });
  await prisma.wallet.update({
    where: { companyId: company.id },
    data: { balance: options.credits ?? 0 },
  });
  await app.get(SessionService).refreshMember(session.memberId);
  return { ...(await refreshMobile(app, session)), companyId: company.id };
}

export async function makeTalent(
  app: NestFastifyApplication,
  data: Prisma.TalentProfileUncheckedUpdateInput = {},
): Promise<Talent> {
  const session = await signInPhone(app, "TALENT");
  const row = await prisma.talentProfile.update({
    where: { memberId: session.memberId },
    data: {
      displayName: `Kiran ${session.memberId.slice(-4)}`,
      dob: new Date("1996-03-03"),
      gender: "FEMALE",
      visibility: "VISIBLE",
      kycStatus: "APPROVED",
      categoryCodes: ["ACTOR", "INFLUENCER"],
      languageCodes: ["te"],
      ...data,
    },
  });
  await prisma.member.update({
    where: { id: session.memberId },
    data: { onboardingStep: "DONE" },
  });
  await app.get(SessionService).refreshMember(session.memberId);
  return { ...(await refreshMobile(app, session)), talentId: row.id };
}

export async function makeListing(
  companyId: string,
  data: Partial<Prisma.ListingUncheckedCreateInput> = {},
): Promise<string> {
  const listing = await prisma.listing.create({
    data: {
      companyId,
      type: "COLLAB",
      status: "LIVE",
      slug: `l-${crypto.randomBytes(6).toString("hex")}`,
      title: "Festive campaign",
      description: "A festive campaign for our brand.",
      categoryCodes: ["ACTOR"],
      languageCodes: ["te"],
      platforms: ["INSTAGRAM"],
      compensationType: "PAID",
      isRemote: true,
      publishedAt: new Date(),
      ...data,
    },
  });
  return listing.id;
}

export async function applyTo(
  listingId: string,
  companyId: string,
  talentId: string,
  data: Partial<Prisma.ApplicationUncheckedCreateInput> = {},
): Promise<string> {
  const row = await prisma.application.create({
    data: { listingId, companyId, talentId, profileSnapshot: {}, ...data },
  });
  return row.id;
}

export const unlockChat = (
  app: NestFastifyApplication,
  company: Session,
  listingId: string,
  talentId: string,
  extra: Record<string, unknown> = {},
) =>
  api(app, "POST", "/api/v1/chat/unlock", {
    token: company.token,
    headers: idem(),
    body: { listingId, talentId, ...extra },
  });
