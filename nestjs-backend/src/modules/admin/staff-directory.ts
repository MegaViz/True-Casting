/** Which staff should hear about something: those who can open its section. */
import type { Permission } from "../../common/auth/permissions";
import { resolvePermissions } from "../../common/auth/permissions";
import type { PrismaService, Tx } from "../../core/prisma/prisma.service";

export async function staffWithPermission(
  db: Tx | PrismaService,
  permission: Permission,
): Promise<string[]> {
  const staff = await db.member.findMany({
    where: { role: { in: ["Admin", "Support"] }, status: "ACTIVE" },
    select: {
      id: true,
      role: true,
      staffRole: { select: { sections: true } },
    },
  });
  return staff
    .filter((member) =>
      resolvePermissions(
        member.role,
        member.staffRole?.sections ?? null,
      ).includes(permission),
    )
    .map((member) => member.id);
}
