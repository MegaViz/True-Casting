/**
 * Break-glass: resets two-factor authentication of a Super Admin who lost both
 * the device and the recovery codes when no other Super Admin can do it (D8).
 * Needs shell access to the server. Nobody can reset their own 2FA from the panel.
 *
 * It clears 2FA, replaces the password with random bytes nobody knows (so an
 * old password cannot enrol a device first), ends every session and writes an
 * audit row. Then use "Forgot password" for that address.
 *
 * Usage: npm run admin:reset-mfa -- --email admin@example.com --reason "Lost phone" --confirm
 */
import crypto from "node:crypto";
import "../config/env.validation";
import { prisma } from "../config/db.config";
import { hashPassword } from "../shared/utils/password.util";

const arg = (name: string): string | undefined => {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
};

async function main() {
  const email = arg("email")?.trim().toLowerCase();
  const reason = arg("reason")?.trim();
  if (!email || !reason || reason.length < 5)
    throw new Error(
      'Usage: npm run admin:reset-mfa -- --email <address> --reason "<why, at least 5 characters>" --confirm',
    );
  const member = await prisma.member.findUnique({ where: { email } });
  if (!member || member.role !== "Admin")
    throw new Error("No Super Admin has that email address.");

  // biome-ignore lint/suspicious/noConsole: CLI script output
  console.log(
    `This resets two-factor for Super Admin ${member.id} (${email}), replaces the password, signs them out everywhere and records the reason in the audit log.`,
  );
  if (!process.argv.includes("--confirm")) {
    // biome-ignore lint/suspicious/noConsole: CLI script output
    console.log("Nothing changed. Run again with --confirm to do it.");
    return;
  }

  const randomHash = await hashPassword(crypto.randomBytes(32).toString("hex"));
  await prisma.$transaction(async (tx) => {
    // Member row first, then everything that hangs off it.
    await tx.$queryRaw`SELECT 1 FROM "Member" WHERE id = ${member.id}::uuid FOR UPDATE`;
    await tx.member.update({
      where: { id: member.id },
      data: {
        mfaMethod: null,
        mfaTotpSecretEnc: null,
        mfaEnabledAt: null,
        mfaLastTimeStep: null,
        mfaRecoveryHashes: [],
        mfaFailedCount: 0,
        mfaLockLevel: 0,
        mfaLockedUntil: null,
        passwordHash: randomHash,
        passwordChangedAt: new Date(),
        sessionVersion: { increment: 1 },
        authVersion: { increment: 1 },
      },
    });
    await tx.mfaRecoveryCode.deleteMany({ where: { memberId: member.id } });
    await tx.refreshToken.updateMany({
      where: { memberId: member.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await tx.passwordResetToken.deleteMany({
      where: { memberId: member.id, usedAt: null },
    });
    await tx.auditLog.create({
      data: {
        actorMemberId: null,
        actorRole: "SYSTEM",
        action: "mfa.admin_reset",
        entityType: "member",
        entityId: member.id,
        after: { method: null, passwordReplaced: true, via: "script" },
        reason,
      },
    });
    await tx.authEvent.create({
      data: {
        type: "mfa.admin_reset",
        memberId: member.id,
        role: member.role,
        detail: { via: "script" },
      },
    });
  });
  // biome-ignore lint/suspicious/noConsole: CLI script output
  console.log(
    "Done. Ask them to use Forgot password on the sign-in page, then set up two-factor again.",
  );
}

main()
  .catch((error) => {
    // biome-ignore lint/suspicious/noConsole: CLI script output
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
