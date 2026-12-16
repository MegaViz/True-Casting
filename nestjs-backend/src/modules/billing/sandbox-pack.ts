import type { PrismaClient } from "@prisma/client";
import { envConfig } from "../../config/env.validation";

export const sandboxCode = "QA_SANDBOX_10";

export async function ensureSandboxPack(
  prisma: Pick<PrismaClient, "creditPack">,
) {
  if (
    envConfig.DEPLOY_ENV === "production" ||
    envConfig.PAYMENTS_PROVIDER !== "fake"
  ) {
    throw new Error("Sandbox packs require a non-production fake gateway");
  }
  const pack = {
    labels: {
      en: "QA sandbox — 10 credits",
      te: "QA పరీక్ష — 10 క్రెడిట్‌లు",
      hi: "QA परीक्षण — 10 क्रेडिट",
    },
    credits: 10,
    pricePaise: 100_00n,
    active: true,
    validFrom: null,
    validTo: null,
  };
  return prisma.creditPack.upsert({
    where: { code: sandboxCode },
    update: pack,
    create: { code: sandboxCode, sort: 999, ...pack },
  });
}
