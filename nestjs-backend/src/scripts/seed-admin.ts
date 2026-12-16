/**
 * Creates the first Admin from SEED_ADMIN_* environment variables.
 * Idempotent: does nothing when the email already exists. Further staff are
 * invited through POST /api/v1/admin/team/invites. The Admin must enrol MFA
 * on first sign-in when STAFF_MFA_REQUIRED is on.
 * Usage: npm run db:seed
 */
import "../config/env.validation";
import { prisma } from "../config/db.config";
import { hashPassword } from "../shared/utils/password.util";

async function main() {
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const username = process.env.SEED_ADMIN_USERNAME?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;

  if (!email || !username || !password) {
    throw new Error(
      "Set SEED_ADMIN_EMAIL, SEED_ADMIN_USERNAME and SEED_ADMIN_PASSWORD to seed an admin.",
    );
  }
  if (password.length < 12) {
    throw new Error("SEED_ADMIN_PASSWORD must be at least 12 characters.");
  }

  const existing = await prisma.member.findUnique({ where: { email } });
  if (existing) {
    // biome-ignore lint/suspicious/noConsole: CLI script output
    console.log(`Admin ${email} already exists; nothing to do.`);
    return;
  }

  await prisma.member.create({
    data: {
      email,
      username,
      firstName: process.env.SEED_ADMIN_FIRST_NAME?.trim() || "Admin",
      lastName: process.env.SEED_ADMIN_LAST_NAME?.trim() || "",
      passwordHash: await hashPassword(password),
      passwordChangedAt: new Date(),
      role: "Admin",
      accountType: null,
      onboardingStep: "DONE",
      emailVerifiedAt: new Date(),
    },
  });
  // biome-ignore lint/suspicious/noConsole: CLI script output
  console.log(`Created admin ${email}.`);
}

main()
  .catch((error) => {
    // biome-ignore lint/suspicious/noConsole: CLI script output
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
