import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { PrismaService, type Tx } from "../../core/prisma/prisma.service";

export const activeCompanyMembership = {
  status: "ACTIVE",
  member: { status: "ACTIVE" },
  company: { member: { status: "ACTIVE" } },
} satisfies Prisma.CompanyMemberWhereInput;

@Injectable()
export class CompanyDirectoryService {
  constructor(private readonly db: PrismaService) {}

  async activeMemberIds(companyId: string, client: Tx = this.db) {
    const rows = await client.companyMember.findMany({
      where: { companyId, ...activeCompanyMembership },
      select: { memberId: true },
    });
    return rows.map(({ memberId }) => memberId);
  }

  async isActiveMember(companyId: string, memberId: string) {
    return (
      (await this.db.companyMember.count({
        where: { companyId, memberId, ...activeCompanyMembership },
      })) > 0
    );
  }

  async ownerId(companyId: string) {
    return (
      await this.db.companyProfile.findUniqueOrThrow({
        where: { id: companyId },
        select: { memberId: true },
      })
    ).memberId;
  }
}
