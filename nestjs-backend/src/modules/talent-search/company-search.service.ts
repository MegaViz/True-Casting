/** Header search of a company: talent, its own listings and applications. */
import { Injectable } from "@nestjs/common";
import type { AuthUser } from "../../common/auth/auth-user";
import { PrismaService } from "../../core/prisma/prisma.service";
import { BlocksService } from "../blocks/blocks.service";
import { TalentSearchService } from "../talent/talent-search.service";

const PER_GROUP = 5;

@Injectable()
export class CompanySearchService {
  constructor(
    private readonly db: PrismaService,
    private readonly talentSearch: TalentSearchService,
    private readonly blocks: BlocksService,
  ) {}

  async search(user: AuthUser, q: string) {
    const companyId = user.companyId as string;
    const contains = { contains: q, mode: "insensitive" as const };
    const blocked = await this.blocks.blockedPeersOfCompany(companyId);
    const [talent, listings, applications] = await Promise.all([
      this.talentSearch.search(user, {
        q,
        sort: "relevance",
        limit: PER_GROUP,
      }),
      this.db.listing.findMany({
        where: { companyId, title: contains },
        orderBy: { updatedAt: "desc" },
        take: PER_GROUP,
        select: { id: true, title: true, status: true },
      }),
      this.db.application.findMany({
        where: {
          companyId,
          talent: {
            OR: [{ displayName: contains }, { stageName: contains }],
            memberId: { notIn: blocked },
            ...(user.companyVerified ? {} : { isMinor: false }),
          },
        },
        orderBy: { createdAt: "desc" },
        take: PER_GROUP,
        select: {
          id: true,
          status: true,
          talent: { select: { displayName: true, stageName: true } },
          listing: { select: { title: true } },
        },
      }),
    ]);
    return {
      talent: talent.items.map((t) => ({
        id: t.id,
        handle: t.handle,
        name: t.stageName || t.displayName,
      })),
      listings,
      applications: applications.map((a) => ({
        id: a.id,
        talentName: a.talent.stageName || a.talent.displayName,
        listingTitle: a.listing.title,
        status: a.status,
      })),
    };
  }
}
